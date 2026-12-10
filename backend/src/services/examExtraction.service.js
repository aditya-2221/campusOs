import { GoogleGenAI, Type } from "@google/genai";

// Problems with the uploaded file itself (not server faults) use 422.
export class ExamExtractionError extends Error {
    constructor(message, statusCode = 422) {
        super(message);
        this.name = "ExamExtractionError";
        this.statusCode = statusCode;
    }
}

const getGeminiClient = () => {
    if (!process.env.GEMINI_API_KEY) {
        throw new Error("GEMINI_API_KEY is missing");
    }

    return new GoogleGenAI({
        apiKey: process.env.GEMINI_API_KEY
    });
};

const examSchema = {
    type: Type.OBJECT,
    properties: {
        isExamSchedule: {
            type: Type.BOOLEAN,
            description:
                "True only if the document is an examination date sheet listing exams with dates. False for class timetables, syllabi, notices or anything else."
        },
        title: {
            type: Type.STRING,
            description:
                "Name of the examination, e.g. Mid-Semester Examination. Empty if not printed."
        },
        entries: {
            type: Type.ARRAY,
            items: {
                type: Type.OBJECT,
                properties: {
                    date: {
                        type: Type.STRING,
                        description: "Exam date in YYYY-MM-DD format"
                    },
                    subject: {
                        type: Type.STRING,
                        description: "Full course name"
                    },
                    subjectCode: {
                        type: Type.STRING,
                        description: "Course code, empty if unavailable"
                    },
                    startTime: {
                        type: Type.STRING,
                        description: "Start time in HH:mm 24-hour format"
                    },
                    endTime: {
                        type: Type.STRING,
                        description:
                            "End time in HH:mm 24-hour format, empty if not printed"
                    },
                    venue: {
                        type: Type.STRING,
                        description: "Hall, room or venue, empty if unavailable"
                    }
                },
                required: [
                    "date",
                    "subject",
                    "subjectCode",
                    "startTime",
                    "endTime",
                    "venue"
                ],
                propertyOrdering: [
                    "date",
                    "subject",
                    "subjectCode",
                    "startTime",
                    "endTime",
                    "venue"
                ]
            }
        }
    },
    required: ["isExamSchedule", "title", "entries"],
    propertyOrdering: ["isExamSchedule", "title", "entries"]
};

// "NECC 101", "necc-101" and "NECC101" are the same course code.
export const normalizeCode = (code) =>
    String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");

const normalizeName = (name) =>
    String(name || "").toLowerCase().replace(/[^a-z0-9]/g, "");

const buildCourseFilter = (courses) => {
    if (!courses.length) return "";

    const list = courses
        .map((course) => `- ${course.courseCode} : ${course.courseName}`)
        .join("\n");

    return `
STUDENT'S REGISTERED COURSES (the ONLY exams to extract):
${list}

COURSE FILTER RULES (these override rule 1 below):
A. Extract an exam ONLY if it belongs to one of the registered courses above. Skip every other row of the schedule completely.
B. Match primarily by course code, ignoring case, spaces and hyphens ("NECC 101", "necc-101" and "NECC101" are the same course).
C. A row whose code cell is empty, a dash ("-"), "N/A" or unreadable is STILL a candidate. Do not skip it: compare its course name with the names in the list above and include it when it refers to the same course. Names may differ slightly (abbreviations such as "Engg.", different capitalisation, extra punctuation).
D. For every matched exam, set subjectCode to the registered code EXACTLY as written in the list above, and subject to the course name as printed in the document.
E. Never output an exam for a course that is not in the list, and never invent an exam for a listed course that is not in the document. A listed course may legitimately have no exam in this document.
F. FINAL CHECK before answering: go through the registered courses one by one. For each, search the whole document, first by code and then by name, including rows with a missing code. If you find an exam for it that is not yet in your output, add it. Only leave a course out when it truly does not appear anywhere in the document.
`;
};

const buildPrompt = (todayIso, courses = []) => `
You are an expert exam-schedule data extraction system.

Analyze the uploaded examination schedule. It is usually a table or list in which every row is ONE exam: a date, a time or session, a course code and a course name, and sometimes a venue.

TODAY'S DATE IS ${todayIso}. Use it ONLY to pick the year when the document prints a date without a year.

FIRST decide what the document is. An exam schedule lists exams with specific calendar dates. A weekly class timetable (Monday to Friday with time slots), a syllabus, a notice or an unrelated document is NOT an exam schedule. In that case set isExamSchedule to false and return an empty entries array. Never turn class periods into exams.

EXTRACTION RULES:
1. Create exactly one entry per exam. Never merge two exams and never invent one.
2. Convert every date to YYYY-MM-DD. Read day-month order from the document (Indian schedules are day-first: 05/10/2026 is 5 October 2026).
3. Convert every time to 24-hour HH:mm. 9:00 AM becomes 09:00, 2:00 PM becomes 14:00.
4. If only a start time is printed, return an empty string for endTime. Never guess an end time.
5. If only a session such as Forenoon or Afternoon is printed, use the start time the document defines for that session (look for a legend or note). Never invent a time that is not printed anywhere in the document.
6. Keep the complete course name and course code exactly as printed.
7. Return an empty string for any optional field that is not printed (subjectCode, endTime, venue).
8. If the same course appears on two dates, output two entries.
9. Ignore headers, instructions, signatures and notices that are not exams.
10. title is the examination name if one is printed (for example "Mid-Semester Examination 2026"), otherwise an empty string.
${buildCourseFilter(courses)}
Before answering, check every row against the original image: each entry must match the date, time and course of exactly one printed row.

Return ONLY valid JSON matching the provided schema.
`;

const DAYS_IN_MONTH_OK = (date) => {
    const [y, m, d] = date.split("-").map(Number);
    const parsed = new Date(Date.UTC(y, m - 1, d));

    return (
        parsed.getUTCFullYear() === y &&
        parsed.getUTCMonth() === m - 1 &&
        parsed.getUTCDate() === d
    );
};

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

export const validateExamEntries = (entries) => {
    if (!Array.isArray(entries)) {
        throw new ExamExtractionError(
            "Could not read the exam schedule. Please upload a clearer file."
        );
    }

    const validated = [];
    const seen = new Set();

    for (const [index, entry] of entries.entries()) {
        const endTime = entry.endTime || "";

        const valid =
            typeof entry.date === "string" &&
            DATE_REGEX.test(entry.date) &&
            DAYS_IN_MONTH_OK(entry.date) &&
            typeof entry.subject === "string" &&
            entry.subject.trim().length > 0 &&
            TIME_REGEX.test(entry.startTime) &&
            (endTime === "" ||
                (TIME_REGEX.test(endTime) && entry.startTime < endTime));

        if (!valid) {
            throw new ExamExtractionError(
                `Could not read exam ${index + 1} correctly. Please upload a clearer exam schedule.`
            );
        }

        // Drop exact duplicates the model may repeat.
        const key = `${entry.date}|${entry.startTime}|${(entry.subjectCode || entry.subject)
            .trim()
            .toLowerCase()}`;

        if (seen.has(key)) continue;
        seen.add(key);

        validated.push({
            date: entry.date,
            subject: entry.subject.trim(),
            subjectCode: (entry.subjectCode || "").trim(),
            startTime: entry.startTime,
            endTime,
            venue: (entry.venue || "").trim()
        });
    }

    return validated.sort(
        (a, b) =>
            a.date.localeCompare(b.date) ||
            a.startTime.localeCompare(b.startTime)
    );
};

export const extractExamSchedule = async (
    fileBuffer,
    mimeType,
    registeredCourses = []
) => {
    const supportedTypes = [
        "application/pdf",
        "image/jpeg",
        "image/png"
    ];

    if (!supportedTypes.includes(mimeType)) {
        throw new ExamExtractionError("Unsupported exam schedule file type");
    }

    const model = process.env.GEMINI_MODEL;

    if (!model) {
        throw new Error("GEMINI_MODEL is missing from environment variables");
    }

    const ai = getGeminiClient();

    // One entry per course code; ignore blanks.
    const courses = [
        ...new Map(
            registeredCourses
                .filter((course) => normalizeCode(course.courseCode))
                .map((course) => [normalizeCode(course.courseCode), course])
        ).values()
    ];

    const todayIso = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Kolkata"
    }).format(new Date());

    const response = await ai.models.generateContent({
        model,
        contents: [
            {
                inlineData: {
                    mimeType,
                    data: fileBuffer.toString("base64")
                }
            },
            buildPrompt(todayIso, courses)
        ],
        config: {
            temperature: 0,
            responseMimeType: "application/json",
            responseJsonSchema: examSchema
        }
    });

    if (!response.text) {
        throw new Error("Gemini returned an empty response");
    }

    let parsedResponse;

    try {
        parsedResponse = JSON.parse(response.text);
    } catch {
        throw new Error("Failed to parse Gemini exam schedule response");
    }

    if (parsedResponse.isExamSchedule === false) {
        throw new ExamExtractionError(
            "This doesn't look like an exam schedule (no exam dates found). If it's your weekly class timetable, upload it in Today's Schedule instead."
        );
    }

    let entries = validateExamEntries(parsedResponse.entries);

    if (entries.length === 0 && courses.length === 0) {
        throw new ExamExtractionError(
            "No exams could be found in this file. Please upload your exam date sheet."
        );
    }

    // Safety net: the prompt already filters, but never trust the model alone.
    // Keep only exams whose code belongs to a registered course.
    let missingCourses = [];

    if (courses.length) {
        const byCode = new Map(
            courses.map((course) => [normalizeCode(course.courseCode), course])
        );

        // Match by code first. If the row has no usable code, fall back to the
        // course name (exact, ignoring case and punctuation).
        const findCourse = (entry) => {
            const byCodeMatch = byCode.get(normalizeCode(entry.subjectCode));
            if (byCodeMatch) return byCodeMatch;

            const name = normalizeName(entry.subject);
            if (!name || normalizeCode(entry.subjectCode)) return null;

            return (
                courses.find(
                    (course) => normalizeName(course.courseName) === name
                ) || null
            );
        };

        entries = entries
            .map((entry) => {
                const course = findCourse(entry);

                // Use the registered code so it matches the rest of the app.
                return course
                    ? { ...entry, subjectCode: course.courseCode }
                    : null;
            })
            .filter(Boolean);

        const found = new Set(entries.map((entry) => normalizeCode(entry.subjectCode)));

        missingCourses = courses
            .filter((course) => !found.has(normalizeCode(course.courseCode)))
            .map((course) => ({
                courseCode: course.courseCode,
                courseName: course.courseName
            }));

        if (entries.length === 0) {
            throw new ExamExtractionError(
                `None of your registered courses (${courses
                    .map((course) => course.courseCode)
                    .join(", ")}) were found in this exam schedule. Check that you uploaded the right file, or sync your courses again.`
            );
        }
    }

    return {
        title: (parsedResponse.title || "").trim(),
        entries,
        totalExtracted: entries.length,
        filtered: courses.length > 0,
        registeredCourseCount: courses.length,
        missingCourses
    };
};