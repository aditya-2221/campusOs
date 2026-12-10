console.log("CampusOS ARK Extension Loaded");
console.log("Current ARK page:", window.location.href);

const CAMPUSOS_ATTENDANCE_KEY = "campusOS_attendance_fetch";
const CAMPUSOS_MARKS_KEY = "campusOS_marks_fetch";
const CAMPUSOS_GRADE_KEY = "campusOS_grade_fetch";
const CAMPUSOS_GRADE_STARTED_KEY = "campusOS_grade_started_at";

// If a grade sync has been "running" longer than this, treat it as failed
// (e.g. the page reloaded mid-run and the async job was lost).
const GRADE_STALE_AFTER_MS = 90000;

// Read the signed-in user's admission number from the ARK page.
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type !== "READ_ARK_IDENTITY") return;

    const userPanel = document.querySelector(".user-panel");

    if (!userPanel) {
        sendResponse({
            success: false,
            message: "ARK user panel not found."
        });
        return;
    }

    const text = userPanel.innerText
        .split("\n")
        .map(line => line.trim())
        .filter(Boolean);

    const admissionNumber = text.find(line =>
        /^[A-Z0-9/-]{6,20}$/i.test(line)
    );

    if (!admissionNumber) {
        sendResponse({
            success: false,
            message: "Admission number not found in ARK user panel."
        });
        return;
    }

    sendResponse({
        success: true,
        admissionNumber: admissionNumber.toUpperCase()
    });
});

// Return the completed attendance extraction.
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type !== "GET_ATTENDANCE_RESULTS") return;

    try {
        const state = JSON.parse(
            sessionStorage.getItem(CAMPUSOS_ATTENDANCE_KEY)
        );

        if (!state || state.phase !== "completed") {
            sendResponse({
                success: false,
                message:
                    state?.error ||
                    "Attendance fetching is not completed yet.",
                phase: state?.phase || "not_started"
            });
            return;
        }

        sendResponse({
            success: true,
            academicYear: state.academicYear,
            semesters: state.results
        });
    } catch (error) {
        console.error("[CampusOS] Could not read attendance results:", error);

        sendResponse({
            success: false,
            message: "Could not retrieve attendance results."
        });
    }
});

// Start or reload the attendance extraction page.
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type !== "START_AUTO_ATTENDANCE_FETCH") return;

    if (!document.querySelector(".user-panel")) {
        sendResponse({
            success: false,
            message: "ARK session not detected. Please log in to ARK."
        });
        return;
    }

    sessionStorage.removeItem(CAMPUSOS_ATTENDANCE_KEY);
    delete window.campusOSAttendanceResults;

    sendResponse({
        success: true,
        message: "Attendance sync started."
    });

    // Always do a fresh GET. reload() on a result page would re-POST the
    // previous form submission (old filters / token) and break the next sync.
    location.assign("https://ark.iitism.ac.in/stu-attendance");
});


// Start automatic marks extraction for all semesters of the current academic year.
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === "START_AUTO_MARKS_FETCH") {
        if (location.pathname !== "/stu-marks-view") {
            sendResponse({
                success: false,
                message: "Open the ARK View Marks page first."
            });
            return;
        }

        if (!document.querySelector(".user-panel")) {
            sendResponse({
                success: false,
                message: "ARK session not detected. Please log in to ARK."
            });
            return;
        }

        sessionStorage.removeItem(CAMPUSOS_MARKS_KEY);
        delete window.campusOSMarksResults;

        if (typeof window.campusOSStartMarksFetch === "function") {
            window.campusOSStartMarksFetch();

            sendResponse({
                success: true,
                message: "Automatic marks extraction started for the current academic year."
            });
        } else {
            sendResponse({
                success: true,
                message: "Reloading ARK View Marks to initialize marks extraction."
            });

            location.reload();
        }

        return;
    }

    if (message.type === "GET_MARKS_RESULTS") {
        try {
            const state = JSON.parse(
                sessionStorage.getItem(CAMPUSOS_MARKS_KEY)
            );

            const completedPhases = [
                "completed",
                "completed_with_errors"
            ];

            if (!state || !completedPhases.includes(state.phase)) {
                sendResponse({
                    success: false,
                    message: state?.phase === "error"
                        ? "Marks extraction encountered an error."
                        : "All-semester marks extraction is not completed yet.",
                    phase: state?.phase || "not_started",
                    errors: state?.errors || []
                });
                return;
            }

            sendResponse({
                success: true,
                academicYear: state.academicYear,
                semesters: state.semesters || [],
                errors: state.errors || [],
                phase: state.phase,
                completed: state.completed,
                startedAt: state.startedAt,
                completedAt: state.completedAt
            });

        } catch (error) {
            console.error(
                "[CampusOS] Could not read marks results:",
                error
            );

            sendResponse({
                success: false,
                message: "Could not retrieve marks results."
            });
        }
    }
});


// ---------------------------------------------------------------------------
// Grade Sheet
//
// Phases written to sessionStorage (CAMPUSOS_GRADE_KEY):
//   running     -> work in progress (non-terminal)
//   completed   -> PDF fetched (parsing may still be running)
//   no_records  -> nothing to show (terminal)
//   failed      -> real error (terminal)
//
// GET_GRADE_RESULTS always includes `terminal: true/false` so the frontend
// knows when to stop polling.
// ---------------------------------------------------------------------------

class NoRecordsError extends Error {
    constructor(message = "No grade records found.") {
        super(message);
        this.noRecords = true;
    }
}

const setGradeState = (state) =>
    sessionStorage.setItem(CAMPUSOS_GRADE_KEY, JSON.stringify(state));

const setGradeParsed = (value) =>
    sessionStorage.setItem("campusOS_grade_parsed", JSON.stringify(value));

const readJSON = (key) => {
    try {
        return JSON.parse(sessionStorage.getItem(key));
    } catch (_) {
        return null;
    }
};

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {

    // START GRADE SHEET EXTRACTION
    if (message.type === "START_AUTO_GRADE_FETCH") {

        if (location.pathname.toLowerCase() !== "/gradesheet") {
            sendResponse({
                success: false,
                terminal: true,
                message: "Open the ARK Grade Sheet page first."
            });
            return;
        }

        if (!document.querySelector(".user-panel")) {
            sendResponse({
                success: false,
                terminal: true,
                message: "ARK session not detected. Please log in to ARK."
            });
            return;
        }

        if (typeof window.campusOSFetchGradeSheet !== "function") {
            sendResponse({
                success: false,
                terminal: true,
                message: "Grade fetcher is not loaded. Reload the ARK page."
            });
            return;
        }

        // Clear previous results and mark this run as started.
        sessionStorage.removeItem("campusOS_grade_parsed");
        sessionStorage.removeItem("campusOS_parsed_grades");

        sessionStorage.setItem(
            CAMPUSOS_GRADE_STARTED_KEY,
            String(Date.now())
        );

        setGradeState({
            phase: "running",
            startedAt: new Date().toISOString()
        });

        sendResponse({
            success: true,
            message: "Grade Sheet extraction started."
        });

        (async () => {
            try {
                // 1. Find the B.tech button.
                const btechButton = [
                    ...document.querySelectorAll(
                        "button, a, input[type='button'], input[type='submit']"
                    )
                ].find(element => {
                    const text = (
                        element.innerText ||
                        element.value ||
                        ""
                    ).trim().toLowerCase();

                    return text === "b.tech";
                });

                if (!btechButton) {
                    throw new NoRecordsError("No B.Tech grade records found.");
                }

                // 2. Click B.tech.
                console.log("[CampusOS] Clicking B.tech...");
                btechButton.click();

                // 3. Wait for the PDF form to appear.
                let form = null;

                for (let attempt = 0; attempt < 40; attempt++) {
                    form = [...document.forms].find(f =>
                        f.action.includes("/view-grade-pdf")
                    );

                    if (form) break;

                    await new Promise(resolve => setTimeout(resolve, 500));
                }

                if (!form) {
                    throw new NoRecordsError("No grade records found.");
                }

                console.log("[CampusOS] Grade Sheet form detected.");

                // 4. Fetch the PDF.
                const fetchResult = await window.campusOSFetchGradeSheet();

                if (!fetchResult?.success) {
                    if (fetchResult?.noRecords) throw new NoRecordsError();

                    throw new Error(
                        fetchResult?.error || "PDF fetching failed."
                    );
                }

                const pdfState = readJSON(CAMPUSOS_GRADE_KEY);

                if (!pdfState?.pdfBase64) {
                    throw new Error("Fetched Grade Sheet PDF not found.");
                }

                // 5. Parse the PDF.
                if (typeof window.campusOSParseGradeSheet !== "function") {
                    throw new Error("Grade Sheet parser is not loaded.");
                }

                const parsed = await window.campusOSParseGradeSheet(
                    pdfState.pdfBase64
                );

                setGradeParsed(parsed);

                if (!parsed?.success) {
                    if (parsed?.noRecords) throw new NoRecordsError();

                    throw new Error(
                        parsed?.error || "Grade Sheet parsing failed."
                    );
                }

                console.log(
                    "[CampusOS] Grade Sheet parsed successfully:",
                    parsed
                );

            } catch (error) {
                const noRecords = error.noRecords === true;

                console.warn(
                    "[CampusOS] Grade extraction stopped:",
                    error.message
                );

                // Always write a TERMINAL state so the frontend stops polling.
                setGradeState({
                    success: false,
                    phase: noRecords ? "no_records" : "failed",
                    noRecords,
                    error: error.message
                });

                setGradeParsed({
                    success: false,
                    noRecords,
                    error: error.message
                });
            }
        })();

        return;
    }


    // GET GRADE SHEET RESULTS
    if (message.type === "GET_GRADE_RESULTS") {
        try {
            const state = readJSON(CAMPUSOS_GRADE_KEY);

            if (!state) {
                sendResponse({
                    success: false,
                    terminal: false,
                    message: "Grade Sheet extraction has not started.",
                    phase: "not_started"
                });
                return;
            }

            // Terminal: nothing found.
            if (state.phase === "no_records" || state.noRecords) {
                sendResponse({
                    success: false,
                    terminal: true,
                    noRecords: true,
                    phase: "no_records",
                    message: "No records found."
                });
                return;
            }

            // Terminal: real error.
            if (state.phase === "failed") {
                sendResponse({
                    success: false,
                    terminal: true,
                    noRecords: false,
                    phase: "failed",
                    message: state.error || "Grade Sheet extraction failed."
                });
                return;
            }

            const parsedState = readJSON("campusOS_grade_parsed");

            // Not finished yet. Guard against a run that silently died.
            if (state.phase !== "completed" || !parsedState) {
                const startedAt = Number(
                    sessionStorage.getItem(CAMPUSOS_GRADE_STARTED_KEY)
                );

                if (
                    startedAt &&
                    Date.now() - startedAt > GRADE_STALE_AFTER_MS
                ) {
                    const error =
                        "Grade Sheet extraction timed out. Please try again.";

                    setGradeState({
                        success: false,
                        phase: "failed",
                        noRecords: false,
                        error
                    });

                    sendResponse({
                        success: false,
                        terminal: true,
                        noRecords: false,
                        phase: "failed",
                        message: error
                    });
                    return;
                }

                sendResponse({
                    success: false,
                    terminal: false,
                    phase:
                        state.phase === "completed" ? "parsing" : state.phase,
                    message: "Grade Sheet extraction in progress."
                });
                return;
            }

            if (parsedState.noRecords) {
                sendResponse({
                    success: false,
                    terminal: true,
                    noRecords: true,
                    phase: "no_records",
                    message: "No records found."
                });
                return;
            }

            sendResponse({
                success: parsedState.success === true,
                terminal: true,
                noRecords: false,
                phase: state.phase,
                fileName: state.fileName,
                pdfBase64: state.pdfBase64,
                size: state.size,
                fetchedAt: state.fetchedAt,
                parsed: parsedState,
                parsingCompleted: parsedState.success === true,
                message: parsedState.success
                    ? "Grade Sheet fetched and parsed successfully."
                    : parsedState.error || "Grade Sheet parsing failed."
            });

        } catch (error) {
            console.error("[CampusOS] Could not read grade results:", error);

            sendResponse({
                success: false,
                terminal: true,
                message: "Could not retrieve Grade Sheet results."
            });
        }
    }
});