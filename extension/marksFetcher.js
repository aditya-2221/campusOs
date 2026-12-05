
(() => {
    if (location.pathname !== "/stu-marks-view") return;

    const STORAGE_KEY = "campusOS_marks_fetch";
    const log = (...args) =>
        console.log("[CampusOS Marks Fetcher]", ...args);

    const delay = (ms) =>
        new Promise(resolve => setTimeout(resolve, ms));

    const cleanText = (value) =>
        (value ?? "").replace(/\s+/g, " ").trim();

    const readState = () => {
        try {
            return JSON.parse(sessionStorage.getItem(STORAGE_KEY));
        } catch {
            return null;
        }
    };

    const saveState = (state) => {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    };

    const parseNumber = (value) => {
        const text = cleanText(value);

        if (!text || /^(--|—|n\/a|na|pending)$/i.test(text)) {
            return null;
        }

        const match = text.replace(/,/g, "").match(/-?\d+(?:\.\d+)?/);

        return match ? Number(match[0]) : null;
    };
    const calculateCredits = (ltp) => {
        const match = cleanText(ltp).match(
            /^(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)$/
        );

        if (!match) return null;

        const [, L, T, P] = match.map(Number);

        return Number((L + T + P * 0.5).toFixed(2));
    };

    // Find the registered courses table.
    const getCoursesTable = () => {
        return [...document.querySelectorAll("table")].find(table => {
            const headers = [...table.querySelectorAll("thead th")]
                .map(th => cleanText(th.textContent).toLowerCase());

            return headers.includes("course code") &&
                headers.includes("course name");
        });
    };

    // Extract course details and ARK subject identifiers.
    const parseCourses = (table) => {
        const headers = [...table.querySelectorAll("thead th")]
            .map(th => cleanText(th.textContent).toLowerCase());

        const index = {
            courseCode: headers.indexOf("course code"),
            courseName: headers.indexOf("course name"),
            courseType: headers.indexOf("course type"),
            category: headers.indexOf("course category"),
            ltp: headers.indexOf("l-t-p")
        };

        if (index.courseCode < 0 || index.courseName < 0) {
            throw new Error("Unexpected registered courses table structure.");
        }

        return [...table.querySelectorAll("tbody tr")]
            .map(row => {
                const cells = [...row.querySelectorAll("td")];

                const weightageButton = row.querySelector("button.showAtt");
                const marksButton = row.querySelector("button.showMarks");

                if (!weightageButton || !marksButton) return null;
                const ltp = index.ltp >= 0
                    ? cleanText(cells[index.ltp]?.textContent)
                    : "";

                return {
                    courseCode: cleanText(cells[index.courseCode]?.textContent),
                    courseName: cleanText(cells[index.courseName]?.textContent),
                    courseType: index.courseType >= 0
                        ? cleanText(cells[index.courseType]?.textContent) : "",
                    category: index.category >= 0
                        ? cleanText(cells[index.category]?.textContent) : "",
                    ltp,
                    credits: calculateCredits(ltp),
                    subId: marksButton.getAttribute("sub_id")
                };
            })
            .filter(course =>
                course &&
                course.courseCode &&
                course.subId
            );
    };

    // Parse the HTML returned by ARK.
    const parseDetailTable = (html, kind) => {
        const parsed = new DOMParser().parseFromString(html, "text/html");

        const table = [...parsed.querySelectorAll("table")].find(candidate => {
            const headers = [...candidate.querySelectorAll("th")]
                .map(th => cleanText(th.textContent).toLowerCase());

            return (
                headers.includes("component") &&
                headers.includes("full marks") &&
                (
                    kind === "weightage" ||
                    headers.includes("obtained marks")
                )
            );
        });

        if (!table) {
            throw new Error(
                `ARK returned an invalid ${kind} response.`
            );
        }

        const headers = [...table.querySelectorAll("th")]
            .map(th => cleanText(th.textContent).toLowerCase());

        const componentIndex = headers.indexOf("component");
        const fullIndex = headers.indexOf("full marks");
        const obtainedIndex = headers.indexOf("obtained marks");

        return [...table.querySelectorAll("tbody tr")]
            .map(row => {
                const cells = [...row.querySelectorAll("td")]
                    .map(td => cleanText(td.textContent));

                return {
                    name: cells[componentIndex] || "",
                    fullMarks: parseNumber(cells[fullIndex]),
                    ...(kind === "marks" && {
                        obtainedMarks: obtainedIndex >= 0
                            ? parseNumber(cells[obtainedIndex])
                            : null
                    })
                };
            })
            .filter(item => item.name);
    };

    // Request ARK directly from the authenticated ARK page.


    const fetchCourseDetails = async (
        course,
        semester,
        academicYear,
        kind
    ) => {
        const endpoint = kind === "weightage"
            ? "/show-weightage-distribution-details"
            : "/show-stu-marks";

        const formData = new FormData();

        formData.append("sub_code", course.courseCode);
        formData.append("sub_id", course.subId);
        formData.append("session", semester);
        formData.append("session_year", academicYear);

        // Read Laravel's XSRF cookie.
        const xsrfCookie = document.cookie
            .split("; ")
            .find(cookie => cookie.startsWith("XSRF-TOKEN="));

        if (!xsrfCookie) {
            throw new Error("ARK XSRF cookie not found.");
        }

        const xsrfToken = decodeURIComponent(
            xsrfCookie.substring("XSRF-TOKEN=".length)
        );

        const response = await fetch(endpoint, {
            method: "POST",
            body: formData,
            credentials: "same-origin",
            headers: {
                "Accept": "text/html, */*",
                "X-Requested-With": "XMLHttpRequest",
                "X-XSRF-TOKEN": xsrfToken
            }
        });

        if (!response.ok) {
            const responseText = await response.text();

            console.error(
                `[CampusOS] ${kind} request failed:`,
                response.status,
                responseText.slice(0, 300)
            );

            throw new Error(
                `${kind} request failed: HTTP ${response.status}`
            );
        }

        const html = await response.text();

        return parseDetailTable(html, kind);
    };



    const start = async () => {
        const existing = readState();

        if (existing?.phase === "running") {
            log("Extraction already running.");
            return;
        }

        const academicYear = cleanText(
            document.querySelector("#session_year_val")?.value
        );

        const semester = cleanText(
            document.querySelector("#session_val")?.value
        );

        const table = getCoursesTable();

        if (!academicYear || !semester || !table) {
            log("Submit the academic year and semester in ARK first.");
            return;
        }

        let courses;

        try {
            courses = parseCourses(table);
        } catch (error) {
            log(error.message);
            return;
        }

        const state = {
            academicYear,
            semester,
            phase: "running",
            completed: false,
            startedAt: new Date().toISOString(),
            courses: [],
            errors: []
        };

        saveState(state);

        log(
            `Starting extraction for ${semester} ${academicYear}`,
            courses.length,
            "courses"
        );

        for (const course of courses) {
            const result = {
                courseCode: course.courseCode,
                courseName: course.courseName,
                courseType: course.courseType,
                category: course.category,
                ltp: course.ltp,
                credits: course.credits,
                subId: course.subId,
                components: []
            };

            try {
                log("Fetching weightage:", course.courseCode);

                const weightage = await fetchCourseDetails(
                    course,
                    semester,
                    academicYear,
                    "weightage"
                );

                await delay(200);

                log("Fetching obtained marks:", course.courseCode);

                const marks = await fetchCourseDetails(
                    course,
                    semester,
                    academicYear,
                    "marks"
                );

                const marksByName = new Map(
                    marks.map(item => [
                        item.name.trim().toLowerCase(),
                        item
                    ])
                );

                result.components = weightage.map(component => {
                    const published = marksByName.get(
                        component.name.trim().toLowerCase()
                    );

                    return {
                        name: component.name,
                        fullMarks: component.fullMarks,
                        obtainedMarks: published
                            ? published.obtainedMarks
                            : null,
                        status:
                            published && published.obtainedMarks !== null
                                ? "published"
                                : "pending"
                    };
                });

                log("Successfully extracted:", course.courseCode);

            } catch (error) {
                result.error = error.message;

                state.errors.push({
                    courseCode: course.courseCode,
                    message: error.message
                });

                log(
                    `Could not extract ${course.courseCode}:`,
                    error.message
                );
            }

            state.courses.push(result);
            saveState(state);

            await delay(300);
        }

        state.phase = state.errors.length === 0
            ? "completed"
            : state.courses.every(course => course.error)
                ? "error"
                : "completed_with_errors";

        state.completed = state.phase !== "error";
        state.completedAt = new Date().toISOString();

        saveState(state);

        window.campusOSMarksResults = state;

        log("Extraction finished", {
            phase: state.phase,
            courses: state.courses.length,
            errors: state.errors.length
        });
    };

    // Public entry point for the extension content script.
    window.campusOSStartMarksFetch = () => {
        if (readState()?.phase === "running") {
            log("Extraction already running.");
            return;
        }

        sessionStorage.removeItem(STORAGE_KEY);
        start();
    };

    const saved = readState();

    if (!saved || saved.phase === "error") {
        start();
    } else if (saved.phase === "completed" ||
        saved.phase === "completed_with_errors") {
        window.campusOSMarksResults = saved;
        log("Previous extraction restored.");
    }
})();
