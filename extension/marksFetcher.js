
(() => {
    if (location.pathname !== "/stu-marks-view") return;

    const STORAGE_KEY = "campusOS_marks_fetch";
    const SEMESTERS = ["Monsoon", "Winter", "Summer"];

    const log = (...args) =>
        console.log("[CampusOS Marks Fetcher]", ...args);

    const delay = ms =>
        new Promise(resolve => setTimeout(resolve, ms));

    const cleanText = value =>
        (value ?? "").replace(/\s+/g, " ").trim();

    const readState = () => {
        try {
            return JSON.parse(sessionStorage.getItem(STORAGE_KEY));
        } catch {
            return null;
        }
    };

    const saveState = state => {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    };

    const parseNumber = value => {
        const text = cleanText(value);

        if (!text || /^(--|—|n\/a|na|pending)$/i.test(text)) {
            return null;
        }

        const match = text.replace(/,/g, "").match(/-?\d+(?:\.\d+)?/);
        return match ? Number(match[0]) : null;
    };

    const calculateCredits = ltp => {
        const match = cleanText(ltp).match(
            /^(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)$/
        );

        if (!match) return null;

        const [, L, T, P] = match.map(Number);
        return Number((L + T + P * 0.5).toFixed(2));
    };

    // --------------------------------------------------
    // Academic year and form helpers
    // --------------------------------------------------

    const getMarksForm = () => {
        return [...document.querySelectorAll("form")].find(form => {
            try {
                return new URL(form.action, location.origin).pathname ===
                    "/stu-marks-view";
            } catch {
                return false;
            }
        });
    };

    const getCurrentAcademicYear = select => {
        const now = new Date();
        const year = now.getFullYear();

        // IIT academic year assumption: new academic year begins around June.
        const startYear = now.getMonth() >= 5 ? year : year - 1;
        const expected = `${startYear}-${startYear + 1}`;

        const option = [...select.options].find(
            option => option.value === expected
        );

        if (!option) {
            throw new Error(
                `Current academic year ${expected} was not found in ARK.`
            );
        }

        return expected;
    };

    const setSelectValue = (select, value) => {
        if (![...select.options].some(option => option.value === value)) {
            throw new Error(`ARK option not found: ${value}`);
        }

        select.value = value;
        select.dispatchEvent(new Event("input", { bubbles: true }));
        select.dispatchEvent(new Event("change", { bubbles: true }));
    };

    // --------------------------------------------------
    // Course table parsing
    // --------------------------------------------------

    const getCoursesTable = () => {
        return [...document.querySelectorAll("table")].find(table => {
            const headers = [...table.querySelectorAll("thead th")]
                .map(th => cleanText(th.textContent).toLowerCase());

            return headers.includes("course code") &&
                headers.includes("course name");
        });
    };

    const parseCourses = table => {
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
                        ? cleanText(cells[index.courseType]?.textContent)
                        : "",
                    category: index.category >= 0
                        ? cleanText(cells[index.category]?.textContent)
                        : "",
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

    // --------------------------------------------------
    // ARK response parsing
    // --------------------------------------------------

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
            throw new Error(`ARK returned an invalid ${kind} response.`);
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

    // --------------------------------------------------
    // Authenticated ARK requests
    // --------------------------------------------------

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

        return parseDetailTable(await response.text(), kind);
    };

    // --------------------------------------------------
    // Semester navigation
    // --------------------------------------------------

    const finish = state => {
        state.phase = state.errors.length === 0
            ? "completed"
            : "completed_with_errors";

        state.completed = true;
        state.completedAt = new Date().toISOString();

        saveState(state);

        window.campusOSMarksResults = state;

        log("All semester extraction finished.", {
            academicYear: state.academicYear,
            semesters: state.semesters.length,
            errors: state.errors.length,
            phase: state.phase
        });
    };

    const submitCurrentSemester = state => {
        if (state.semesterIndex >= SEMESTERS.length) {
            finish(state);
            return;
        }

        const semester = SEMESTERS[state.semesterIndex];
        const form = getMarksForm();

        if (!form) {
            state.errors.push({
                semester,
                message: "ARK marks form not found."
            });
            state.semesterIndex++;
            saveState(state);
            submitCurrentSemester(state);
            return;
        }

        const yearSelect = form.querySelector(
            'select[name="session_year"]'
        );

        const semesterSelect = form.querySelector(
            'select[name="session"]'
        );

        if (!yearSelect || !semesterSelect) {
            state.errors.push({
                semester,
                message: "ARK session dropdowns not found."
            });
            state.semesterIndex++;
            saveState(state);
            submitCurrentSemester(state);
            return;
        }

        try {
            setSelectValue(yearSelect, state.academicYear);
            setSelectValue(semesterSelect, semester);

            state.pendingSemester = semester;
            state.phase = "awaiting_result";
            state.updatedAt = new Date().toISOString();

            saveState(state);

            log(`Submitting ${semester} ${state.academicYear}`);

            const submitButton = form.querySelector(
                'button[type="submit"], input[type="submit"]'
            );

            if (submitButton) {
                form.requestSubmit(submitButton);
            } else {
                form.requestSubmit();
            }
        } catch (error) {
            state.errors.push({
                semester,
                message: error.message
            });

            state.semesterIndex++;
            saveState(state);
            submitCurrentSemester(state);
        }
    };

    // --------------------------------------------------
    // Process the semester currently displayed by ARK
    // --------------------------------------------------

    const processLoadedSemester = async state => {
        if (
            state.phase !== "awaiting_result" &&
            state.phase !== "extracting"
        ) {
            return;
        }

        const semester = state.pendingSemester;
        const academicYear = state.academicYear;

        if (!semester) {
            state.errors.push({
                message: "Pending semester information is missing."
            });
            state.semesterIndex++;
            submitCurrentSemester(state);
            return;
        }

        const table = getCoursesTable();

        if (!table) {
            const semester = SEMESTERS[state.semesterIndex];

            state.semesters.push({
                academicYear: state.academicYear,
                semester,
                courses: [],
                status: "skipped",
                reason: "No registered courses for this semester."
            });

            log(`Skipping ${semester}: no registered courses.`);

            state.semesterIndex++;
            state.courseIndex = 0;
            state.currentSemesterResult = null;

            saveState(state);

            if (state.semesterIndex < SEMESTERS.length) {
                submitCurrentSemester(state);
            } else {
                finish(state);
            }

            return;
        }

        let courses;

        try {
            courses = parseCourses(table);
        } catch (error) {
            state.errors.push({
                semester,
                message: error.message
            });

            state.semesters.push({
                academicYear,
                semester,
                courses: [],
                status: "error",
                errors: [error.message]
            });

            state.semesterIndex++;
            state.phase = "ready";
            saveState(state);

            submitCurrentSemester(state);
            return;
        }

        // A valid table with no registered courses is not an extraction error.
        if (courses.length === 0) {
            log(`No registered courses for ${semester}. Skipping.`);

            state.semesters.push({
                academicYear,
                semester,
                courses: [],
                status: "no_courses",
                errors: []
            });

            state.semesterIndex++;
            state.phase = "ready";
            saveState(state);

            submitCurrentSemester(state);
            return;
        }

        // Resume an interrupted semester without discarding completed courses.
        if (
            state.phase !== "extracting" ||
            !state.currentSemesterResult ||
            state.currentSemesterResult.semester !== semester
        ) {
            state.currentSemesterResult = {
                academicYear,
                semester,
                courses: [],
                errors: []
            };

            state.courseIndex = 0;
        }

        state.phase = "extracting";
        saveState(state);

        const semesterResult = state.currentSemesterResult;

        log(
            `Extracting ${semester} ${academicYear}:`,
            courses.length,
            "courses"
        );

        for (
            let i = state.courseIndex || 0;
            i < courses.length;
            i++
        ) {
            const course = courses[i];

            // Avoid duplicate results when resuming.
            if (
                semesterResult.courses.some(
                    item => item.courseCode === course.courseCode
                )
            ) {
                state.courseIndex = i + 1;
                saveState(state);
                continue;
            }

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

                semesterResult.errors.push({
                    courseCode: course.courseCode,
                    message: error.message
                });

                state.errors.push({
                    semester,
                    courseCode: course.courseCode,
                    message: error.message
                });

                log(
                    `Could not extract ${course.courseCode}:`,
                    error.message
                );
            }

            semesterResult.courses.push(result);

            state.courseIndex = i + 1;
            state.currentSemesterResult = semesterResult;
            saveState(state);

            await delay(300);
        }

        semesterResult.status = semesterResult.errors.length === 0
            ? "completed"
            : "completed_with_errors";

        state.semesters.push(semesterResult);

        state.currentSemesterResult = null;
        state.courseIndex = 0;
        state.semesterIndex++;
        state.phase = "ready";

        saveState(state);

        log(`${semester} extraction completed.`);

        // Submit the next semester. The page reload resumes this state.
        submitCurrentSemester(state);
    };

    // --------------------------------------------------
    // Public entry point
    // --------------------------------------------------

    window.campusOSStartMarksFetch = () => {
        const existing = readState();

        if (
            existing?.mode === "auto" &&
            ["awaiting_result", "extracting"].includes(existing.phase)
        ) {
            log("Marks automation is already running.");
            return;
        }

        const form = getMarksForm();
        const yearSelect = form?.querySelector(
            'select[name="session_year"]'
        );

        if (!form || !yearSelect) {
            log("ARK marks form or academic year dropdown not found.");
            return;
        }

        let academicYear;

        try {
            academicYear = getCurrentAcademicYear(yearSelect);
        } catch (error) {
            log(error.message);
            return;
        }

        const state = {
            mode: "auto",
            academicYear,
            semesters: [],
            errors: [],
            semesterIndex: 0,
            courseIndex: 0,
            pendingSemester: null,
            currentSemesterResult: null,
            phase: "ready",
            completed: false,
            startedAt: new Date().toISOString()
        };

        saveState(state);

        log(`Starting all-semester marks extraction for ${academicYear}`);

        submitCurrentSemester(state);
    };

    // --------------------------------------------------
    // Resume after ARK form submission / page reload
    // --------------------------------------------------

    const saved = readState();

    if (saved?.mode === "auto") {
        if (
            saved.phase === "awaiting_result" ||
            saved.phase === "extracting"
        ) {
            processLoadedSemester(saved).catch(error => {
                log("Semester processing failed:", error);

                const latest = readState() || saved;

                latest.errors ||= [];
                latest.errors.push({
                    semester: latest.pendingSemester,
                    message: error.message
                });

                latest.phase = "error";
                latest.completed = false;

                saveState(latest);
            });

        } else if (
            saved.phase === "completed" ||
            saved.phase === "completed_with_errors"
        ) {
            window.campusOSMarksResults = saved;
            log("Previous all-semester extraction restored.");
        }
    }
})();
