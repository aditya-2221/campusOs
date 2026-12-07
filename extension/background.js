
const ALLOWED_ORIGINS = [
    "http://localhost:5173",
    "https://campus-os-lilac.vercel.app"
];
const ARK_URL_PATTERN = "https://ark.iitism.ac.in/*";
const ARK_MARKS_URL = "https://ark.iitism.ac.in/stu-marks-view";

const waitForTabLoad = (tabId, targetUrl) =>
    new Promise((resolve, reject) => {
        let timeout;

        const cleanup = () => {
            chrome.tabs.onUpdated.removeListener(listener);
            clearTimeout(timeout);
        };

        const listener = (updatedTabId, changeInfo, tab) => {
            if (
                updatedTabId === tabId &&
                changeInfo.status === "complete" &&
                tab.url?.startsWith(targetUrl)
            ) {
                cleanup();
                resolve(tab);
            }
        };

        chrome.tabs.onUpdated.addListener(listener);

        timeout = setTimeout(() => {
            cleanup();
            reject(new Error("ARK page loading timed out."));
        }, 30000);

        chrome.tabs.update(tabId, { url: targetUrl }, () => {
            if (chrome.runtime.lastError) {
                cleanup();
                reject(new Error(chrome.runtime.lastError.message));
            }
        });
    });

const sendToTab = async (tabId, message) => {
    return chrome.tabs.sendMessage(tabId, message);
};

chrome.runtime.onMessageExternal.addListener(
    (message, sender, sendResponse) => {
        if (!ALLOWED_ORIGINS.includes(sender.origin)) {
            sendResponse({
                success: false,
                message: "Unauthorized origin."
            });
            return;
        }

        // Check whether CampusOS extension is installed and responding.
        if (message?.type === "CHECK_EXTENSION") {

            const manifest = chrome.runtime.getManifest();

            sendResponse({
                success: true,
                installed: true,
                name: manifest.name,
                version: manifest.version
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
                // Results live in sessionStorage, so any ARK page can return
                // them (the fetcher now redirects to /home when finished).
                page: "any"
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

        chrome.tabs.query({ url: ARK_URL_PATTERN }, async (tabs) => {
            try {
                let arkTab;

                // Marks sync can start from the ARK dashboard or another
                // authenticated ARK page.
                if (message.type === "AUTO_SYNC_MARKS") {
                    arkTab = tabs.find((tab) => {
                        if (!tab.url) return false;

                        const url = tab.url.toLowerCase();

                        return (
                            url.includes("/home") ||
                            url.includes("/dashboard") ||
                            url.includes("/stu-attendance") ||
                            url.includes("/stu-marks-view") ||
                            url.includes("/gradesheet")
                        );
                    });

                    if (!arkTab?.id) {
                        sendResponse({
                            success: false,
                            message: "Open ARK and log in first."
                        });
                        return;
                    }

                    // Navigate to View Marks if the user is elsewhere.
                    if (!arkTab.url.includes("/stu-marks-view")) {
                        console.log(
                            "[CampusOS] Navigating ARK to View Marks..."
                        );

                        await waitForTabLoad(
                            arkTab.id,
                            ARK_MARKS_URL
                        );
                    }

                    // Start extraction after the marks page has loaded.
                    const result = await sendToTab(arkTab.id, {
                        type: "START_AUTO_MARKS_FETCH"
                    });

                    sendResponse(result);
                    return;
                }


                // Automatically navigate to ARK Grade Sheet and start extraction.
                if (message.type === "AUTO_SYNC_GRADES") {
                    const arkTab = tabs.find((tab) => {
                        if (!tab.url) return false;

                        const url = tab.url.toLowerCase();

                        return (
                            url.includes("/home") ||
                            url.includes("/dashboard") ||
                            url.includes("/stu-attendance") ||
                            url.includes("/stu-marks-view") ||
                            url.includes("/gradesheet")
                        );
                    });

                    if (!arkTab?.id) {
                        sendResponse({
                            success: false,
                            message: "Open ARK and log in first."
                        });
                        return;
                    }

                    try {
                        const targetUrl = "https://ark.iitism.ac.in/gradeSheet";

                        if (!arkTab.url.toLowerCase().includes("/gradesheet")) {
                            await waitForTabLoad(arkTab.id, targetUrl);
                        }

                        const result = await chrome.tabs.sendMessage(
                            arkTab.id,
                            { type: "START_AUTO_GRADE_FETCH" }
                        );

                        sendResponse(result);

                    } catch (error) {
                        console.error("[CampusOS] Grade Sheet navigation error:", error);

                        sendResponse({
                            success: false,
                            message: error.message || "Could not open ARK Grade Sheet."
                        });
                    }

                    return;
                }


                // Existing routing for attendance, grades and identity.
                arkTab = tabs.find((tab) => {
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

                    return (
                        url.includes("/home") ||
                        url.includes("/dashboard") ||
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
                        errorMessage = "Open ARK View Marks first.";
                    } else if (config.page === "grades") {
                        errorMessage = "Open the ARK Grade Sheet page first.";
                    }

                    sendResponse({
                        success: false,
                        message: errorMessage
                    });
                    return;
                }

                const result = await sendToTab(
                    arkTab.id,
                    { type: config.contentMessage }
                );

                sendResponse(result);

            } catch (error) {
                console.error("[CampusOS] ARK messaging error:", error);

                sendResponse({
                    success: false,
                    message:
                        error.message ||
                        "Could not communicate with the ARK tab. Refresh ARK and try again."
                });
            }
        });

        return true;
    }
);

chrome.runtime.onInstalled.addListener(() => {
    console.log("CampusOS ARK Sync installed.");
});
