const ALLOWED_ORIGINS = [
    "http://localhost:5173",
    "https://campus-os-lilac.vercel.app"
];
const ARK_URL_PATTERN = "https://ark.iitism.ac.in/*";
const ARK_MARKS_URL = "https://ark.iitism.ac.in/stu-marks-view";
const ARK_GRADES_URL = "https://ark.iitism.ac.in/gradeSheet";

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const isArkUrl = (url = "") =>
    url.toLowerCase().startsWith("https://ark.iitism.ac.in/");

// Resolves once the tab finishes loading. ARK may redirect (for example away
// from the grade sheet when a student has none), so landing on any ARK page
// after the navigation started also counts. Callers check the final URL.
const waitForTabLoad = (tabId, targetUrl) =>
    new Promise((resolve, reject) => {
        let timeout;
        let navigationStarted = false;

        const cleanup = () => {
            chrome.tabs.onUpdated.removeListener(listener);
            clearTimeout(timeout);
        };

        const listener = (updatedTabId, changeInfo, tab) => {
            if (updatedTabId !== tabId) return;

            if (changeInfo.status === "loading") {
                navigationStarted = true;
            }

            if (changeInfo.status !== "complete") return;

            const reachedTarget = tab.url
                ?.toLowerCase()
                .startsWith(targetUrl.toLowerCase());

            if (reachedTarget || (navigationStarted && isArkUrl(tab.url))) {
                console.log("[CampusOS] ARK tab loaded:", tab.url);
                cleanup();
                resolve(tab);
            }
        };

        chrome.tabs.onUpdated.addListener(listener);

        timeout = setTimeout(() => {
            cleanup();
            reject(new Error("ARK took too long to load. Please try again."));
        }, 30000);

        chrome.tabs.update(tabId, { url: targetUrl }, () => {
            if (chrome.runtime.lastError) {
                cleanup();
                reject(new Error(chrome.runtime.lastError.message));
            }
        });
    });

// Content scripts may not be ready the instant a tab reports "complete",
// so retry a few times before giving up.
const sendToTab = async (tabId, message, retries = 5) => {
    let lastError;

    for (let attempt = 0; attempt < retries; attempt++) {
        try {
            return await chrome.tabs.sendMessage(tabId, message);
        } catch (error) {
            lastError = error;
            await delay(500);
        }
    }

    throw lastError;
};

// Every failure from here is final, so the frontend can stop polling.
const fail = (sendResponse, message) =>
    sendResponse({ success: false, terminal: true, message });

const isArkPageUrl = (url) =>
    url.includes("/home") ||
    url.includes("/dashboard") ||
    url.includes("/stu-attendance") ||
    url.includes("/stu-marks-view") ||
    url.includes("/gradesheet");

chrome.runtime.onMessageExternal.addListener(
    (message, sender, sendResponse) => {
        if (!ALLOWED_ORIGINS.includes(sender.origin)) {
            fail(sendResponse, "Unauthorized origin.");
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
            fail(sendResponse, "Unsupported message type.");
            return;
        }

        chrome.tabs.query({ url: ARK_URL_PATTERN }, async (tabs) => {
            try {
                let arkTab;

                // Marks sync can start from the ARK dashboard or another
                // authenticated ARK page.
                if (message.type === "AUTO_SYNC_MARKS") {
                    arkTab = tabs.find((tab) =>
                        tab.url && isArkPageUrl(tab.url.toLowerCase())
                    );

                    if (!arkTab?.id) {
                        fail(sendResponse, "Open ARK and log in first.");
                        return;
                    }

                    // Navigate to View Marks if the user is elsewhere.
                    if (!arkTab.url.includes("/stu-marks-view")) {
                        console.log(
                            "[CampusOS] Navigating ARK to View Marks..."
                        );

                        await waitForTabLoad(arkTab.id, ARK_MARKS_URL);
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
                    arkTab = tabs.find((tab) =>
                        tab.url && isArkPageUrl(tab.url.toLowerCase())
                    );

                    if (!arkTab?.id) {
                        fail(sendResponse, "Open ARK and log in first.");
                        return;
                    }

                    try {
                        let loadedUrl = arkTab.url.toLowerCase();

                        if (!loadedUrl.includes("/gradesheet")) {
                            const loadedTab = await waitForTabLoad(
                                arkTab.id,
                                ARK_GRADES_URL
                            );

                            loadedUrl = (loadedTab.url || "").toLowerCase();
                        }

                        // ARK sent us somewhere else: no grade sheet for this
                        // student (or the session expired).
                        if (!loadedUrl.includes("/gradesheet")) {
                            if (loadedUrl.includes("login")) {
                                fail(
                                    sendResponse,
                                    "ARK session expired. Please log in again."
                                );
                            } else {
                                sendResponse({
                                    success: false,
                                    terminal: true,
                                    noRecords: true,
                                    message: "No records found."
                                });
                            }

                            return;
                        }

                        const result = await sendToTab(arkTab.id, {
                            type: "START_AUTO_GRADE_FETCH"
                        });

                        sendResponse(result);

                    } catch (error) {
                        console.error(
                            "[CampusOS] Grade Sheet navigation error:",
                            error
                        );

                        fail(
                            sendResponse,
                            error.message || "Could not open ARK Grade Sheet."
                        );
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

                    return isArkPageUrl(url);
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

                    fail(sendResponse, errorMessage);
                    return;
                }

                const result = await sendToTab(
                    arkTab.id,
                    { type: config.contentMessage }
                );

                sendResponse(result);

            } catch (error) {
                console.error("[CampusOS] ARK messaging error:", error);

                fail(
                    sendResponse,
                    error.message ||
                        "Could not communicate with the ARK tab. Refresh ARK and try again."
                );
            }
        });

        return true;
    }
);

chrome.runtime.onInstalled.addListener(() => {
    console.log("CampusOS ARK Sync installed.");
});