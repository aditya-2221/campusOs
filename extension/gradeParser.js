(() => {
    const pdfjsLib = window.pdfjsLib;

    if (!pdfjsLib) {
        console.error("[CampusOS] PDF.js is not loaded.");
        return;
    }

    pdfjsLib.GlobalWorkerOptions.workerSrc =
        chrome.runtime.getURL("pdf.worker.min.js");

    const STORAGE_KEY = "campusOS_parsed_grades";

    const normalize = (value) => value.replace(/\s+/g, " ").trim();

    async function parseGradeSheet(pdfBase64) {
        try {
            const binary = atob(pdfBase64);
            const bytes = new Uint8Array(binary.length);

            for (let i = 0; i < binary.length; i++) {
                bytes[i] = binary.charCodeAt(i);
            }

            const pdf = await pdfjsLib.getDocument({ data: bytes }).promise;

            let fullText = "";

            for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
                const page = await pdf.getPage(pageNumber);
                const content = await page.getTextContent();

                fullText += content.items
                    .map(item => item.str)
                    .join(" ") + "\n";
            }

            const text = normalize(fullText);

            const courseRegex =
                /\b([A-Z]{4,5}\d{3})\s+(.+?)\s+(\d+(?:\.\d+)?)\s+(A[+-]?|B[+-]?|C[+-]?|D[+-]?|E[+-]?|F|O|P)(?=\s|$)/g;

            // Every semester block starts with "<year> <SEMESTER>",
            // e.g. "2025-2026 MONSOON". Find ALL of them so that
            // multiple academic years are parsed, not just the first.
            const headerRegex =
                /\b(20\d{2}-20\d{2})\s+(MONSOON|WINTER|SUMMER)\b/g;

            const headers = [];
            let headerMatch;

            while ((headerMatch = headerRegex.exec(text)) !== null) {
                headers.push({
                    academicYear: headerMatch[1],
                    semesterName: headerMatch[2],
                    contentStart: headerMatch.index + headerMatch[0].length,
                    headerStart: headerMatch.index
                });
            }

            const toTitleCase = (name) =>
                name.charAt(0) + name.slice(1).toLowerCase();

            // Keyed by year + semester so a header repeated on a page
            // break merges into one semester instead of duplicating it.
            const semesterMap = new Map();

            headers.forEach((header, index) => {
                const nextHeaderStart = headers[index + 1]
                    ? headers[index + 1].headerStart
                    : text.length;

                const ncuIndex = text.indexOf(
                    "NON-CREDIT UNITS",
                    header.contentStart
                );

                let end = nextHeaderStart;

                if (ncuIndex !== -1) {
                    end = Math.min(end, ncuIndex);
                }

                const section = text.slice(header.contentStart, end);

                const courses = [];
                let firstRow = null;
                let match;

                courseRegex.lastIndex = 0;

                while ((match = courseRegex.exec(section)) !== null) {
                    if (!firstRow) {
                        firstRow = {
                            endIndex: match.index + match[0].length
                        };
                    }

                    courses.push({
                        courseCode: match[1],
                        courseName: match[2].trim(),
                        credits: Number(match[3]),
                        grade: match[4]
                    });
                }

                // SGPA and CGPA are printed right after the first course row.
                let sgpa = null;
                let cgpa = null;

                if (firstRow) {
                    const values = section
                        .slice(firstRow.endIndex)
                        .match(/^\s*(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)/);

                    if (values) {
                        sgpa = Number(values[1]);
                        cgpa = Number(values[2]);
                    }
                }

                const key = `${header.academicYear}|${header.semesterName}`;
                const existing = semesterMap.get(key);

                if (!existing) {
                    semesterMap.set(key, {
                        semester: toTitleCase(header.semesterName),
                        academicYear: header.academicYear,
                        courses,
                        sgpa,
                        cgpa
                    });
                    return;
                }

                const knownCodes = new Set(
                    existing.courses.map(course => course.courseCode)
                );

                for (const course of courses) {
                    if (!knownCodes.has(course.courseCode)) {
                        existing.courses.push(course);
                        knownCodes.add(course.courseCode);
                    }
                }

                if (existing.sgpa === null) existing.sgpa = sgpa;
                if (existing.cgpa === null) existing.cgpa = cgpa;
            });

            const semesters = [...semesterMap.values()].filter(
                semester => semester.courses.length > 0
            );

            const academicYears = [
                ...new Set(semesters.map(semester => semester.academicYear))
            ];

            // Kept for backward compatibility: the first academic year.
            const academicYear = academicYears[0] || null;

            const allCourses = semesters.flatMap(
                semester => semester.courses
            );

            // PDF opened fine but contains no course rows.
            if (allCourses.length === 0) {
                const empty = {
                    success: false,
                    noRecords: true,
                    error: "No grade records found.",
                    parsedAt: new Date().toISOString()
                };

                sessionStorage.setItem(STORAGE_KEY, JSON.stringify(empty));
                return empty;
            }

            const result = {
                success: true,
                academicYear,
                academicYears,
                courses: allCourses,
                semesters,
                extractedText: text,
                parsedAt: new Date().toISOString()
            };

            sessionStorage.setItem(
                STORAGE_KEY,
                JSON.stringify(result)
            );

            return result;

        } catch (error) {
            console.error("[CampusOS] Grade parsing failed:", error);

            return {
                success: false,
                noRecords: false,
                error: error.message
            };
        }
    }

    window.campusOSParseGradeSheet = parseGradeSheet;
})();