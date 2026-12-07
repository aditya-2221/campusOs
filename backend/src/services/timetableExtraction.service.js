
import {
    generateText,
    getAIConfig,
    buildFilePart
} from "../config/ai.js";
import { extractPdfText } from "./ai/pdfExtractor.service.js";

const timetableSchema = {
    type: "object",
    properties: {
        entries: {
            type: "array",
            items: {
                type: "object",
                properties: {
                    day: {
                        type: "string",
                        description: "Weekday of the class"
                    },
                    subject: {
                        type: "string",
                        description: "Full subject or course name"
                    },
                    subjectCode: {
                        type: "string",
                        description: "Course code, empty if unavailable"
                    },
                    startTime: {
                        type: "string",
                        description: "Start time in HH:mm 24-hour format"
                    },
                    endTime: {
                        type: "string",
                        description: "End time in HH:mm 24-hour format"
                    },
                    room: {
                        type: "string",
                        description: "Classroom or lab, empty if unavailable"
                    },
                    faculty: {
                        type: "string",
                        description: "Faculty name, empty if unavailable"
                    }
                },
                required: [
                    "day",
                    "subject",
                    "subjectCode",
                    "startTime",
                    "endTime",
                    "room",
                    "faculty"
                ],
                additionalProperties: false
            }
        }
    },
    required: ["entries"],
};

const prompt = `

You are an expert timetable data extraction system.

Analyze the uploaded timetable carefully. It is a weekly timetable arranged as a grid.

IMPORTANT EXTRACTION RULES:

1. The first column contains time slots.
2. The remaining columns represent weekdays: Monday, Tuesday, Wednesday, Thursday, Friday, etc.
3. Read the timetable row by row and column by column.
4. Each occupied cell represents exactly ONE class entry.
5. NEVER merge two adjacent time slots, even if they contain the same subject.
6. NEVER extend a class across multiple rows.
7. NEVER assign a subject to an empty cell.
8. Extract the exact start and end times from the corresponding row labels.
9. Assign the subject only to the weekday column in which its cell appears.
10. Preserve the complete subject name, subject code, room and faculty if available.
11. Do not guess missing information. Return an empty string for unavailable optional fields.
12. If a cell is unclear, do not invent its contents.

TIME RULES:
- Convert times to 24-hour HH:mm format.
- 8:00 – 8:50 becomes 08:00 – 08:50.
- 2:00 – 2:50 becomes 14:00 – 14:50.
- 6:00 – 6:50 becomes 18:00 – 18:50.
- Use the exact time range printed in the timetable row.
- Never combine consecutive time rows into one longer class.
CELL-LEVEL EXTRACTION — CRITICAL:

Treat the timetable as a two-dimensional matrix.

For every time row:
1. Read the time interval from the first column.
2. Inspect Monday's cell.
3. Inspect Tuesday's cell.
4. Inspect Wednesday's cell.
5. Inspect Thursday's cell.
6. Inspect Friday's cell.
7. Create one entry for each non-empty cell.

A cell occupying one row must produce one entry with that row's exact time.

If the same subject appears in two consecutive rows, output two
separate entries.

Example:
08:00-08:50 Communication System Lab
09:00-09:50 Communication System Lab

Must produce TWO entries, not one entry from 08:00-09:50.

Never infer a class duration from the subject name.
Never combine rows based on matching subject names.
STRICT COLUMN POSITION VALIDATION:

The timetable has exactly five weekday columns in this order:

Column 1 = Monday
Column 2 = Tuesday
Column 3 = Wednesday
Column 4 = Thursday
Column 5 = Friday

For every occupied cell, determine its weekday from its
HORIZONTAL POSITION, not from the subject name or surrounding entries.

Never move an entry from one weekday column to another.

After extraction, independently verify every row against the
original timetable image.

Pay special attention to empty cells:
- An empty Thursday cell must remain empty.
- A Friday entry must never be assigned to Thursday.
- Do not assume that similar subjects appear on the same weekdays.

If the weekday position is uncertain, do not guess.

VALIDATION:
Before returning the result:
- Check every weekday column separately.
- Check every occupied cell.
- Ensure that every occupied cell has exactly one entry.
- Ensure that no empty cell has an entry.
- Ensure that adjacent classes have not been merged.
- Ensure that the weekday and time match the actual cell position.

Return ONLY valid JSON matching the provided schema.

`;

const DAYS = [
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
    "Sunday"
];

const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;


const validateEntries = (entries) => {
  if (!Array.isArray(entries)) {
    throw new Error("The AI returned invalid timetable entries");
  }

  const validated = [];

  for (const [index, entry] of entries.entries()) {
    const valid =
      DAYS.includes(entry.day) &&
      typeof entry.subject === "string" &&
      entry.subject.trim().length > 0 &&
      TIME_REGEX.test(entry.startTime) &&
      TIME_REGEX.test(entry.endTime) &&
      entry.startTime < entry.endTime;

    if (!valid) {
      throw new Error(
        `Invalid timetable entry at position ${index + 1}. Please review the uploaded timetable.`
      );
    }

    const startMinutes =
      Number(entry.startTime.slice(0, 2)) * 60 +
      Number(entry.startTime.slice(3, 5));

    const endMinutes =
      Number(entry.endTime.slice(0, 2)) * 60 +
      Number(entry.endTime.slice(3, 5));

    const duration = endMinutes - startMinutes;

    // Flag merged or suspiciously long periods.
    if (duration > 60) {
      throw new Error(
        `Suspicious class duration detected: ${entry.day}, ${entry.subject}, ${entry.startTime}-${entry.endTime}. Please re-upload or correct the timetable.`
      );
    }

    const duplicate = validated.some(
      (item) =>
        item.day === entry.day &&
        item.startTime === entry.startTime
    );

    if (duplicate) {
      throw new Error(
        `Duplicate class slot detected: ${entry.day} at ${entry.startTime}.`
      );
    }

    validated.push({
      day: entry.day,
      subject: entry.subject.trim(),
      subjectCode: entry.subjectCode || "",
      startTime: entry.startTime,
      endTime: entry.endTime,
      room: entry.room || "",
      faculty: entry.faculty || ""
    });
  }

  const dayOrder = DAYS.reduce((acc, day, index) => {
    acc[day] = index;
    return acc;
  }, {});

  return validated.sort((a, b) =>
    dayOrder[a.day] - dayOrder[b.day] ||
    a.startTime.localeCompare(b.startTime)
  );
};


export const extractTimetable = async (fileBuffer, mimeType) => {
    const supportedTypes = [
        "application/pdf",
        "image/jpeg",
        "image/png"
    ];

    if (!supportedTypes.includes(mimeType)) {
        throw new Error("Unsupported timetable file type");
    }

    const config = getAIConfig();

    let userContent;

    if (mimeType === "application/pdf" && config.pdfMode === "text") {
        // Providers without native PDF input: fall back to extracted text.
        const extracted = await extractPdfText(fileBuffer);
        const text = extracted.pages
            .map((page) => page.text)
            .join("\n\n")
            .trim();

        if (!text) {
            throw new Error(
                "Could not read text from this PDF. Please upload the timetable as a PNG or JPG image."
            );
        }

        userContent = [
            {
                type: "text",
                text: `${prompt}\n\nTIMETABLE TEXT (extracted from PDF):\n${text}`
            }
        ];
    } else {
        userContent = [
            buildFilePart(fileBuffer, mimeType),
            { type: "text", text: prompt }
        ];
    }

    const responseText = await generateText({
        model: config.visionModel,
        messages: [{ role: "user", content: userContent }],
        temperature: 0,
        jsonSchema: timetableSchema,
        schemaName: "timetable",
        timeoutMs: Math.max(config.timeoutMs, 90000)
    });

    if (!responseText) {
        throw new Error("The AI returned an empty response");
    }

    let parsedResponse;

    try {
        parsedResponse = JSON.parse(
            responseText
                .replace(/^\s*```(?:json)?\s*/i, "")
                .replace(/\s*```\s*$/, "")
                .trim()
        );
    } catch {
        throw new Error("Failed to parse the AI timetable response");
    }

    const entries = validateEntries(parsedResponse.entries);

    if (entries.length === 0) {
        throw new Error(
            "No valid timetable entries could be extracted. Please upload a clearer timetable."
        );
    }

    return {
        entries,
        totalExtracted: entries.length
    };
};
