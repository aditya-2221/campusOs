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

            const academicYear =
                text.match(/\b20\d{2}-20\d{2}\b/)?.[0] || null;

            const semesterNames = ["MONSOON", "WINTER", "SUMMER"];

            const courseRegex =
                /\b([A-Z]{4,5}\d{3})\s+(.+?)\s+(\d+(?:\.\d+)?)\s+(A[+-]?|B[+-]?|C[+-]?|D[+-]?|E[+-]?|F|O|P)(?=\s|$)/g;

            const semesters = [];

            for (const semesterName of semesterNames) {
                const start = text.indexOf(semesterName);

                if (start === -1) continue;

                const nextStarts = semesterNames
                    .map(name => text.indexOf(name, start + semesterName.length))
                    .filter(index => index !== -1);

                const ncuIndex = text.indexOf("NON-CREDIT UNITS", start);

                let end = nextStarts.length
                    ? Math.min(...nextStarts)
                    : text.length;

                if (ncuIndex !== -1) {
                    end = Math.min(end, ncuIndex);
                }

                const section = text.slice(start + semesterName.length, end);

                const courses = [];
                let match;

                courseRegex.lastIndex = 0;

                while ((match = courseRegex.exec(section)) !== null) {
                    courses.push({
                        courseCode: match[1],
                        courseName: match[2].trim(),
                        credits: Number(match[3]),
                        grade: match[4]
                    });
                }

                let sgpa = null;
                let cgpa = null;

                if (courses.length > 0) {
                    const firstMatch = section.match(courseRegex);

                    if (firstMatch?.length) {
                        const row = firstMatch[0];
                        const rowIndex = section.indexOf(row);
                        const afterRow = section.slice(rowIndex + row.length);

                        const values = afterRow.match(
                            /^\s*(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)/
                        );

                        if (values) {
                            sgpa = Number(values[1]);
                            cgpa = Number(values[2]);
                        }
                    }
                }

                semesters.push({
                    semester:
                        semesterName.charAt(0) +
                        semesterName.slice(1).toLowerCase(),
                    academicYear,
                    courses,
                    sgpa,
                    cgpa
                });
            }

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