console.log("CampusOS ARK Extension Loaded");
console.log("Current ARK page:", window.location.href);

const CAMPUSOS_ATTENDANCE_KEY = "campusOS_attendance_fetch";
const CAMPUSOS_MARKS_KEY = "campusOS_marks_fetch";
const CAMPUSOS_GRADE_KEY = "campusOS_grade_fetch";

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



// Start Grade Sheet PDF extraction and return its result.

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {

    // START GRADE SHEET EXTRACTION
    if (message.type === "START_AUTO_GRADE_FETCH") {

        if (location.pathname.toLowerCase() !== "/gradesheet") {
            sendResponse({
                success: false,
                message: "Open the ARK Grade Sheet page first."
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

        // Clear previous results.
        sessionStorage.removeItem(CAMPUSOS_GRADE_KEY);
        sessionStorage.removeItem("campusOS_grade_parsed");
        sessionStorage.removeItem("campusOS_parsed_grades");

        // Confirm fetcher availability.
        if (typeof window.campusOSFetchGradeSheet !== "function") {
            sendResponse({
                success: false,
                message: "Grade fetcher is not loaded. Reload the ARK page."
            });
            return;
        }

        // Acknowledge the request immediately.
        sendResponse({
            success: true,
            message: "Grade Sheet extraction started."
        });

        // Run the remaining workflow asynchronously.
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
                    throw new Error("B.tech button not found.");
                }

                // 2. Click B.tech.
                console.log("[CampusOS] Clicking B.tech...");
                btechButton.click();

                // 3. Wait for the PDF form to appear.
                let form = null;

                for (let attempt = 0; attempt < 40; attempt++) {
                    form = [...document.forms].find(form =>
                        form.action.includes("/view-grade-pdf")
                    );

                    if (form) break;

                    await new Promise(resolve =>
                        setTimeout(resolve, 500)
                    );
                }

                if (!form) {
                    throw new Error(
                        "Grade Sheet form did not appear after clicking B.tech."
                    );
                }

                console.log("[CampusOS] Grade Sheet form detected.");

                // 4. Fetch the PDF.
                const fetchResult =
                    await window.campusOSFetchGradeSheet();

                if (!fetchResult?.success) {
                    throw new Error(
                        fetchResult?.error || "PDF fetching failed."
                    );
                }

                const pdfState = JSON.parse(
                    sessionStorage.getItem(CAMPUSOS_GRADE_KEY)
                );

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

                sessionStorage.setItem(
                    "campusOS_grade_parsed",
                    JSON.stringify(parsed)
                );

                if (!parsed?.success) {
                    throw new Error(
                        parsed?.error || "Grade Sheet parsing failed."
                    );
                }

                console.log(
                    "[CampusOS] Grade Sheet parsed successfully:",
                    parsed
                );

            } catch (error) {
                console.error(
                    "[CampusOS] Grade extraction failed:",
                    error
                );

                sessionStorage.setItem(
                    "campusOS_grade_parsed",
                    JSON.stringify({
                        success: false,
                        error: error.message
                    })
                );
            }
        })();

        return;
    }


    // GET GRADE SHEET RESULTS
    if (message.type === "GET_GRADE_RESULTS") {
        try {
            const state = JSON.parse(
                sessionStorage.getItem(CAMPUSOS_GRADE_KEY)
            );

            if (!state) {
                sendResponse({
                    success: false,
                    message: "Grade Sheet extraction has not started.",
                    phase: "not_started"
                });
                return;
            }

            if (state.phase !== "completed") {
                sendResponse({
                    success: false,
                    message:
                        state.error ||
                        "Grade Sheet extraction is not completed.",
                    phase: state.phase
                });
                return;
            }

            const parsedState = JSON.parse(
                sessionStorage.getItem("campusOS_grade_parsed")
            );

            sendResponse({
                success: parsedState?.success === true,
                phase: state.phase,
                fileName: state.fileName,
                pdfBase64: state.pdfBase64,
                size: state.size,
                fetchedAt: state.fetchedAt,
                parsed: parsedState || null,
                parsingCompleted: parsedState?.success === true,
                message: parsedState?.success
                    ? "Grade Sheet fetched and parsed successfully."
                    : parsedState?.error || "Grade Sheet parsing is not completed."
            });

        } catch (error) {
            console.error(
                "[CampusOS] Could not read grade results:",
                error
            );

            sendResponse({
                success: false,
                message: "Could not retrieve Grade Sheet results."
            });
        }
    }
});

