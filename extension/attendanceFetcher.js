
(() => {
    if (location.pathname !== "/stu-attendance") return;

    const STORAGE_KEY = "campusOS_attendance_fetch";

    const SEMESTERS = ["Monsoon", "Winter", "Summer"];

    const ATTEMPTS_PER_SEMESTER = 3;
    const RETRY_DELAY_MS = 1500;

    const log = (...args) =>
        console.log("[CampusOS Fetcher]", ...args);

    const sleep = ms =>
        new Promise(resolve => setTimeout(resolve, ms));

    const waitFor = async (fn, timeout = 15000, interval = 250) => {
        const startedAt = Date.now();

        while (Date.now() - startedAt < timeout) {
            const value = fn();

            if (value) return value;

            await sleep(interval);
        }

        return null;
    };

    const norm = value =>
        String(value || "")
            .replace(/\s+/g, " ")
            .trim()
            .toLowerCase();

    const txt = element =>
        (element.textContent || "")
            .replace(/\s+/g, " ")
            .trim();

    const EMPTY_RE =
        /no registered courses?|no records found/i;

    const tableHasRows = table =>
        [...table.querySelectorAll("tbody tr")].some(row =>
            row.querySelectorAll("td").length > 3
        );

    function readState() {
        try {
            return JSON.parse(
                sessionStorage.getItem(STORAGE_KEY)
            );
        } catch {
            return null;
        }
    }

    function saveState(state) {
        sessionStorage.setItem(
            STORAGE_KEY,
            JSON.stringify(state)
        );
    }

    const findAttendanceForm = root =>
        [...root.forms].find(form =>
            form.action.includes("/stu-attendance") &&
            form.querySelector('[name="session_year"]') &&
            form.querySelector('[name="session"]')
        );

    function getCurrentAcademicYear(select) {
        const now = new Date();

        const startYear = now.getMonth() >= 6
            ? now.getFullYear()
            : now.getFullYear() - 1;

        const target =
            `${startYear}-${startYear + 1}`;

        const years = [...select.options]
            .map(option => option.value)
            .filter(value =>
                /^\d{4}-\d{4}$/.test(value)
            );

        return years.includes(target)
            ? target
            : years[0] || null;
    }

    // Normalize semester names, including labels such as
    // "Monsoon Semester" or "MONSOON".
    function canonicalSemester(value) {
        const valueNorm = norm(value);

        return SEMESTERS.find(semester =>
            valueNorm.includes(norm(semester))
        ) || null;
    }

    // Resolve the actual value ARK expects from its dropdown.
    function getSemesterOption(select, semester) {
        const options = [...select.options];

        const matchingOption = options.find(option =>
            canonicalSemester(option.textContent) === semester
        );

        if (matchingOption) {
            return matchingOption;
        }

        // Some ARK versions may use the semester name
        // directly as the option value.
        return options.find(option =>
            canonicalSemester(option.value) === semester
        ) || null;
    }

    function getAttendanceTableIn(root) {
        return [...root.querySelectorAll("table")].find(table => {
            const headers = [
                ...table.querySelectorAll("th")
            ].map(th => norm(txt(th)));

            return (
                headers.includes("course code") &&
                headers.includes("course name") &&
                headers.includes("total class")
            );
        });
    }

    function parseAttendanceFrom(table) {
        const headers = [
            ...table.querySelectorAll("th")
        ].map(th => norm(txt(th)));

        const idx = {
            courseCode: headers.indexOf("course code"),
            courseName: headers.indexOf("course name"),
            totalClasses: headers.indexOf("total class"),

            requiredFor75: headers.findIndex(header =>
                /^75\s*%\s*of total class/.test(header)
            ),

            totalAbsent: headers.indexOf("total absent"),
            totalPresent: headers.indexOf("total present"),
            percentage: headers.indexOf("percentage")
        };

        if (Object.values(idx).some(index => index < 0)) {
            throw new Error(
                "Unexpected attendance table structure"
            );
        }

        const number = value => {
            const n = Number(value);

            return Number.isFinite(n) ? n : null;
        };

        return [...table.querySelectorAll("tbody tr")]
            .map(row => {
                const cells = [
                    ...row.querySelectorAll("td")
                ].map(txt);

                return {
                    courseCode: cells[idx.courseCode],
                    courseName: cells[idx.courseName],
                    totalClasses: number(
                        cells[idx.totalClasses]
                    ),
                    requiredFor75: number(
                        cells[idx.requiredFor75]
                    ),
                    absent: number(
                        cells[idx.totalAbsent]
                    ),
                    present: number(
                        cells[idx.totalPresent]
                    ),
                    percentage: number(
                        (cells[idx.percentage] || "")
                            .replace("%", "")
                    )
                };
            })
            .filter(course =>
                course.courseCode &&
                course.courseName &&
                course.totalClasses !== null
            );
    }

    // Read the explicitly selected option from returned HTML.
    // Do not rely on select.value in a detached document.
    function getSelectedOption(root, name) {
        const option = root.querySelector(
            `select[name="${name}"] option[selected]`
        );

        if (!option) return null;

        return {
            value: option.value,
            text: txt(option)
        };
    }

    function getSelectedSemester(root) {
        const selected = getSelectedOption(root, "session");

        if (!selected) return null;

        return {
            ...selected,
            semester:
                canonicalSemester(selected.text) ||
                canonicalSemester(selected.value)
        };
    }

    // ---- Fetch one semester using a fresh ARK form ----
    async function attemptSemester(academicYear, semester) {

        // 1. Fresh GET to obtain the latest form and token.
        const pageRes = await fetch("/stu-attendance", {
            credentials: "same-origin",
            cache: "no-store"
        });

        if (!pageRes.ok) {
            throw new Error(
                `HTTP ${pageRes.status} loading form`
            );
        }

        const pageDoc = new DOMParser().parseFromString(
            await pageRes.text(),
            "text/html"
        );

        const form = findAttendanceForm(pageDoc);

        if (!form) {
            throw new Error(
                "Attendance form missing in fresh page"
            );
        }

        const yearSelect =
            form.querySelector('[name="session_year"]');

        const sessionSelect =
            form.querySelector('[name="session"]');

        // 2. Find the actual ARK semester option.
        const semesterOption = getSemesterOption(
            sessionSelect,
            semester
        );

        if (!semesterOption) {
            const available = [...sessionSelect.options]
                .map(option =>
                    `${txt(option)} (${option.value})`
                )
                .join(", ");

            throw new Error(
                `Could not find ${semester} in ARK dropdown. ` +
                `Available options: ${available}`
            );
        }

        // Verify the academic year exists.
        const yearOption = [...yearSelect.options].find(
            option => option.value === academicYear
        );

        if (!yearOption) {
            throw new Error(
                `Academic year ${academicYear} not found in ARK`
            );
        }

        // 3. Build a fresh form body.
        const body = new FormData(form);

        body.set("session_year", yearOption.value);

        // IMPORTANT: use the actual option value, not its label.
        body.set("session", semesterOption.value);

        log("Requesting semester:", {
            requested: semester,
            optionText: txt(semesterOption),
            optionValue: semesterOption.value,
            academicYear
        });

        const actionUrl = new URL(
            form.getAttribute("action") || "/stu-attendance",
            location.origin
        ).href;

        // 4. Submit the selected semester.
        const res = await fetch(actionUrl, {
            method: "POST",
            body,
            credentials: "same-origin",
            cache: "no-store"
        });

        if (!res.ok) {
            throw new Error(
                `HTTP ${res.status} for ${semester}`
            );
        }

        const responseHTML = await res.text();

        const doc = new DOMParser().parseFromString(
            responseHTML,
            "text/html"
        );

        // 5. Verify the server's selected semester.
        const echoed = getSelectedSemester(doc);

        if (
            echoed?.semester &&
            echoed.semester !== semester
        ) {
            throw new Error(
                `Requested ${semester}, but ARK returned ${echoed.text}`
            );
        }

        const echoedYear = getSelectedOption(
            doc,
            "session_year"
        );

        if (
            echoedYear?.value &&
            echoedYear.value !== academicYear
        ) {
            throw new Error(
                `Requested ${academicYear}, but ARK returned ${echoedYear.value}`
            );
        }

        // 6. Extract attendance.
        const table = getAttendanceTableIn(doc);

        let courses = [];

        if (table && tableHasRows(table)) {
            courses = parseAttendanceFrom(table);
        } else if (!EMPTY_RE.test(doc.body.textContent)) {
            throw new Error(
                `Unrecognized attendance response for ${semester}`
            );
        }

        const diag = {
            requested: semester,
            submittedValue: semesterOption.value,
            echoedSession: echoed?.text || null,
            echoedYear: echoedYear?.value || null,
            finalUrl: res.url,
            redirected: res.redirected,
            courses: courses.length,
            firstCourse: courses[0]?.courseCode || null,
            totalClasses: courses.reduce(
                (total, course) =>
                    total + (course.totalClasses || 0),
                0
            )
        };

        console.table([diag]);

        return {
            courses,
            diag
        };
    }

    // ---- Retry an individual semester ----
    async function fetchSemester(academicYear, semester) {
        let lastError;

        for (
            let attempt = 1;
            attempt <= ATTEMPTS_PER_SEMESTER;
            attempt++
        ) {
            try {
                const { courses, diag } =
                    await attemptSemester(
                        academicYear,
                        semester
                    );

                // Determine whether attendance has started.
                const hasData = courses.some(course =>
                    course.totalClasses > 0 ||
                    course.present > 0 ||
                    course.absent > 0
                );

                const status = courses.length === 0
                    ? "no_courses"
                    : hasData
                        ? "attendance_available"
                        : "registered_not_started";

                return {
                    academicYear,
                    semester,
                    status,
                    courses,
                    diagnostic: diag
                };

            } catch (error) {
                lastError = error;

                log(
                    `Attempt ${attempt} failed for ${semester}:`,
                    error.message
                );

                if (attempt < ATTEMPTS_PER_SEMESTER) {
                    await sleep(RETRY_DELAY_MS);
                }
            }
        }

        throw lastError;
    }

    // ---- Main sequential extraction ----
    async function start() {
        const form = await waitFor(() => {
            const currentForm =
                findAttendanceForm(document);

            const select = currentForm?.querySelector(
                '[name="session_year"]'
            );

            return select && [...select.options].some(option =>
                /^\d{4}-\d{4}$/.test(option.value)
            )
                ? currentForm
                : null;
        });

        const fail = message => {
            saveState({
                phase: "error",
                error: message,
                results: []
            });

            log(message);
        };

        if (!form) {
            return fail("Attendance form not found");
        }

        const academicYear = getCurrentAcademicYear(
            form.querySelector('[name="session_year"]')
        );

        if (!academicYear) {
            return fail("Could not identify academic year");
        }

        const sessionSelect =
            form.querySelector('[name="session"]');

        // Validate all semester options before starting.
        const semesterMappings = {};

        for (const semester of SEMESTERS) {
            const option = getSemesterOption(
                sessionSelect,
                semester
            );

            if (!option) {
                return fail(
                    `ARK dropdown does not contain ${semester}`
                );
            }

            semesterMappings[semester] = {
                label: txt(option),
                value: option.value
            };
        }

        log("Semester mappings detected:", semesterMappings);

        const state = {
            academicYear,
            phase: "running",
            completed: false,
            results: [],
            error: null
        };

        saveState(state);

        log("Starting attendance fetch for", academicYear);

        try {
            // Sequential requests prevent overlapping ARK sessions.
            for (const semester of SEMESTERS) {

                log("Starting semester:", semester);

                const entry = await fetchSemester(
                    academicYear,
                    semester
                );

                log(
                    "Processed:",
                    semester,
                    entry.courses.length,
                    entry.status
                );

                state.results.push(entry);

                saveState(state);
            }

        } catch (error) {
            state.phase = "error";
            state.error = error.message;
            state.completed = false;
            state.results = [];

            saveState(state);

            log("Attendance sync failed:", error.message);

            return;
        }

        state.phase = "completed";
        state.completed = true;
        state.completedAt = new Date().toISOString();

        saveState(state);

        window.campusOSAttendanceResults =
            state.results;

        log("All semesters processed:", {
            academicYear: state.academicYear,
            semesters: state.results.length,
            courses: state.results.reduce(
                (total, item) =>
                    total + item.courses.length,
                0
            ),
            results: state.results
        });

        // Return to ARK home after extraction.
        setTimeout(() => {
            location.replace(
                "https://ark.iitism.ac.in/home"
            );
        }, 500);
    }

    // Manual reset for development/testing.
    window.campusOSResetAttendance = () => {
        sessionStorage.removeItem(STORAGE_KEY);

        delete window.campusOSAttendanceResults;

        log(
            "State cleared. Reload the attendance page to start again."
        );
    };

    (async () => {
        // Clear interrupted or previous extraction state.
        if (readState()) {
            sessionStorage.removeItem(STORAGE_KEY);

            delete window.campusOSAttendanceResults;

            log("Cleared stale attendance state.");
        }

        await start();
    })();

})();
