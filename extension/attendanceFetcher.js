
(() => {
    if (location.pathname !== "/stu-attendance") return;

    const STORAGE_KEY = "campusOS_attendance_fetch";
    const SEMESTERS = ["Monsoon", "Winter", "Summer"];


    const log = (...args) =>
        console.log("[CampusOS Fetcher]", ...args);

    function readState() {
        try {
            return JSON.parse(sessionStorage.getItem(STORAGE_KEY));
        } catch {
            return null;
        }
    }

    function saveState(state) {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    }

    function getAttendanceForm() {
        return [...document.forms].find(form =>
            form.action.includes("/stu-attendance") &&
            form.querySelector('[name="session_year"]') &&
            form.querySelector('[name="session"]')
        );
    }

    function getCurrentAcademicYear(select) {
        const currentYear = new Date().getFullYear();

        const years = [...select.options]
            .map(option => option.value)
            .filter(value => /^\d{4}-\d{4}$/.test(value));

        return years.find(value => {
            const [start, end] = value.split("-").map(Number);
            return currentYear >= start && currentYear <= end;
        }) || years[0] || null;
    }

    function getAttendanceTable() {
        return [...document.querySelectorAll("table")].find(table => {
            const headers = [...table.querySelectorAll("th")]
                .map(th => th.innerText.trim().toLowerCase());

            return (
                headers.includes("course code") &&
                headers.includes("course name") &&
                headers.includes("total class")
            );
        });
    }

    function parseAttendance(table) {
        const headers = [...table.querySelectorAll("th")]
            .map(th => th.innerText.trim().toLowerCase());

        const indexes = {
            courseCode: headers.indexOf("course code"),
            courseName: headers.indexOf("course name"),
            totalClasses: headers.indexOf("total class"),
            requiredFor75: headers.indexOf("75 % of total class"),
            totalAbsent: headers.indexOf("total absent"),
            totalPresent: headers.indexOf("total present"),
            percentage: headers.indexOf("percentage")
        };

        if (Object.values(indexes).some(index => index < 0)) {
            throw new Error("Unexpected attendance table structure");
        }

        const number = value => {
            const parsed = Number(value);
            return Number.isFinite(parsed) ? parsed : null;
        };

        return [...table.querySelectorAll("tbody tr")]
            .map(row => {
                const cells = [...row.querySelectorAll("td")]
                    .map(cell => cell.innerText.trim());

                return {
                    courseCode: cells[indexes.courseCode],
                    courseName: cells[indexes.courseName],
                    totalClasses: number(cells[indexes.totalClasses]),
                    requiredFor75: number(cells[indexes.requiredFor75]),
                    absent: number(cells[indexes.totalAbsent]),
                    present: number(cells[indexes.totalPresent]),
                    percentage: number(
                        cells[indexes.percentage].replace("%", "")
                    )
                };
            })
            .filter(course =>
                course.courseCode &&
                course.courseName &&
                course.totalClasses !== null
            );
    }

    function finish(state) {
        state.phase = "completed";
        state.completed = true;
        state.waitingForPage = false;
        saveState(state);

        window.campusOSAttendanceResults = state.results;

        log("All semesters processed", {
            academicYear: state.academicYear,
            semesters: state.results.length,
            courses: state.results.reduce(
                (total, item) => total + item.courses.length,
                0
            ),
            results: state.results
        });
    }

    function submitSemester(state) {
        const form = getAttendanceForm();

        if (!form) {
            state.error = "Attendance form not found";
            state.phase = "error";
            saveState(state);
            log(state.error);
            return;
        }

        const yearSelect = form.querySelector(
            '[name="session_year"]'
        );

        const sessionSelect = form.querySelector(
            '[name="session"]'
        );

        const semester = SEMESTERS[state.index];

        if (
            ![...yearSelect.options].some(o => o.value === state.academicYear) ||
            ![...sessionSelect.options].some(o => o.value === semester)
        ) {
            state.error = `Filter option unavailable: ${semester}`;
            state.phase = "error";
            saveState(state);
            log(state.error);
            return;
        }

        // Use Select2's jQuery event flow.
        function setSelectValue(select, value) {
            select.value = value;

            select.dispatchEvent(
                new Event("change", { bubbles: true })
            );

            select.dispatchEvent(
                new Event("input", { bubbles: true })
            );
        }

        setSelectValue(yearSelect, state.academicYear);
        setSelectValue(sessionSelect, semester);

        if (
            yearSelect.value !== state.academicYear ||
            sessionSelect.value !== semester
        ) {
            state.error = "Could not select ARK filters";
            state.phase = "error";
            saveState(state);
            log(state.error);
            return;
        }

        state.pending = {
            academicYear: state.academicYear,
            semester
        };

        state.phase = "awaiting_result";
        state.waitingForPage = true;
        state.error = null;
        saveState(state);

        log("Submitting:", state.pending);

        const submitButton = form.querySelector(
            'button[type="submit"], input[type="submit"], button:not([type])'
        );

        if (submitButton) {
            form.requestSubmit(submitButton);
        } else {
            form.requestSubmit();
        }
    }


    function processLoadedResult(state) {
        const table = getAttendanceTable();

        if (table) {
            const courses = parseAttendance(table);

            const hasAttendanceData = courses.some(course =>
                course.totalClasses > 0 ||
                course.present > 0 ||
                course.absent > 0
            );

            const status = courses.length === 0
                ? "no_courses"
                : hasAttendanceData
                    ? "attendance_available"
                    : "registered_not_started";

            state.results.push({
                academicYear: state.pending.academicYear,
                semester: state.pending.semester,
                status,
                courses
            });

            log("Processed:", state.pending.semester, courses.length, status);

            state.index++;
            state.pending = null;
            state.phase = "ready";
            state.waitingForPage = false;
            saveState(state);

            if (state.index >= SEMESTERS.length) {
                finish(state);
            } else {
                submitSemester(state);
            }

            return;
        }

        const pageText = document.body.innerText.toLowerCase();

        if (
            pageText.includes("no registered courses") ||
            pageText.includes("no registered course found") ||
            pageText.includes("no records found")
        ) {
            state.results.push({
                academicYear: state.pending.academicYear,
                semester: state.pending.semester,
                status: "no_courses",
                courses: []
            });

            log("No registered courses:", state.pending.semester);

            state.index++;
            state.pending = null;
            state.phase = "ready";
            state.waitingForPage = false;
            saveState(state);

            if (state.index >= SEMESTERS.length) {
                finish(state);
            } else {
                submitSemester(state);
            }

            return;
        }

        // Do not advance if ARK returned an unexpected page.
        state.phase = "error";
        state.waitingForPage = false;
        state.error =
            `No recognizable attendance result for ${state.pending.semester}`;

        saveState(state);
        log(state.error, {
            page: location.href,
            text: document.body.innerText.slice(-1000)
        });
    }

    function start() {
        const form = getAttendanceForm();

        if (!form) {
            log("Attendance form not found. Open the attendance page first.");
            return;
        }

        const yearSelect = form.querySelector('[name="session_year"]');
        const academicYear = getCurrentAcademicYear(yearSelect);

        if (!academicYear) {
            log("Could not identify academic year");
            return;
        }

        const state = {
            academicYear,
            index: 0,
            pending: null,
            phase: "ready",
            waitingForPage: false,
            completed: false,
            results: [],
            error: null
        };

        saveState(state);
        log("Starting fetch for", academicYear);
        submitSemester(state);
    }

    const state = readState();

    if (!state) {
        start();
    } else if (state.phase === "awaiting_result" && state.pending) {
        processLoadedResult(state);
    } else if (state.phase === "completed") {
        window.campusOSAttendanceResults = state.results;
        log("Previous results restored", state.results);
    } else {
        log("Fetcher paused.", state.error || state.phase);
        log("To restart, run: campusOSResetAttendance()");
    }

    // Expose a safe manual reset for development/testing.
    window.campusOSResetAttendance = () => {
        sessionStorage.removeItem(STORAGE_KEY);
        delete window.campusOSAttendanceResults;
        log("State cleared. Reload this page to start again.");
    };
})();
