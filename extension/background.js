
const CAMPUSOS_ORIGIN = "http://localhost:5173";
const ARK_URL_PATTERN = "https://ark.iitism.ac.in/*";

chrome.runtime.onMessageExternal.addListener((message, sender, sendResponse) => {
    // Validate the requesting origin.
    if (sender.origin !== CAMPUSOS_ORIGIN) {
        sendResponse({
            success: false,
            message: "Unauthorized origin."
        });
        return;
    }

    const allowedMessages = {
        GET_ARK_IDENTITY: {
            contentMessage: "READ_ARK_IDENTITY",
            page: "any"
        },

        GET_ATTENDANCE_RESULTS: {
            contentMessage: "GET_ATTENDANCE_RESULTS",
            page: "attendance"
        },

        AUTO_SYNC_ATTENDANCE: {
            contentMessage: "START_AUTO_ATTENDANCE_FETCH",
            page: "any"
        },

        GET_MARKS_RESULTS: {
            contentMessage: "GET_MARKS_RESULTS",
            page: "marks"
        },

        AUTO_SYNC_MARKS: {
            contentMessage: "START_AUTO_MARKS_FETCH",
            page: "marks"
        },

        AUTO_SYNC_GRADES: {
            contentMessage: "START_AUTO_GRADE_FETCH",
            page: "grades"
        },

        GET_GRADE_RESULTS: {
            contentMessage: "GET_GRADE_RESULTS",
            page: "grades"
        }
    };

    const config = allowedMessages[message?.type];

    if (!config) {
        sendResponse({
            success: false,
            message: "Unsupported message type."
        });
        return;
    }

    // Find the appropriate authenticated ARK tab.
    chrome.tabs.query({ url: ARK_URL_PATTERN }, async (tabs) => {
        const arkTab = tabs.find((tab) => {
            if (!tab.url) return false;

            const url = tab.url.toLowerCase();

            if (config.page === "attendance") {
                return url.includes("/stu-attendance");
            }

            if (config.page === "marks") {
                return url.includes("/stu-marks-view");
            }

            if (config.page === "grades") {
                return url.includes("/gradesheet");
            }

            // Identity and other general ARK requests.
            return (
                url.includes("/home") ||
                url.includes("/stu-attendance") ||
                url.includes("/stu-marks-view") ||
                url.includes("/gradesheet")
            );
        });

        if (!arkTab?.id) {
            let errorMessage = "Open ARK and log in first.";

            if (config.page === "attendance") {
                errorMessage = "Open the ARK attendance page first.";
            } else if (config.page === "marks") {
                errorMessage =
                    "Open ARK View Marks, select a session and submit first.";
            } else if (config.page === "grades") {
                errorMessage = "Open the ARK Grade Sheet page first.";
            }

            sendResponse({
                success: false,
                message: errorMessage
            });

            return;
        }

        try {
            const result = await chrome.tabs.sendMessage(
                arkTab.id,
                {
                    type: config.contentMessage
                }
            );

            sendResponse(result);

        } catch (error) {
            console.error(
                "[CampusOS] ARK messaging error:",
                error
            );

            sendResponse({
                success: false,
                message:
                    "Could not communicate with the ARK tab. Refresh the ARK page and try again."
            });
        }
    });

    return true;
});

chrome.runtime.onInstalled.addListener(() => {
    console.log("CampusOS ARK Sync installed.");
});
