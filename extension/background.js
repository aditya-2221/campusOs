
const CAMPUSOS_ORIGIN = "http://localhost:5173";

chrome.runtime.onMessageExternal.addListener(
    (message, sender, sendResponse) => {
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
                requireAttendancePage: false
            },
            GET_ATTENDANCE_RESULTS: {
                contentMessage: "GET_ATTENDANCE_RESULTS",
                requireAttendancePage: true
            }
        };

        const config = allowedMessages[message.type];

        if (!config) {
            sendResponse({
                success: false,
                message: "Unsupported message type."
            });
            return;
        }

        chrome.tabs.query(
            { url: "https://ark.iitism.ac.in/*" },
            async (tabs) => {
                const arkTab = tabs.find((tab) => {
                    if (!tab.url) return false;

                    if (config.requireAttendancePage) {
                        return tab.url.includes("/stu-attendance");
                    }

                    return (
                        tab.url.includes("/home") ||
                        tab.url.includes("/stu-attendance")
                    );
                });

                if (!arkTab?.id) {
                    sendResponse({
                        success: false,
                        message: config.requireAttendancePage
                            ? "Open the ARK attendance page first."
                            : "Open ARK and log in first."
                    });
                    return;
                }

                try {
                    const result = await chrome.tabs.sendMessage(
                        arkTab.id,
                        { type: config.contentMessage }
                    );

                    sendResponse(result);
                } catch (error) {
                    console.error(
                        "[CampusOS] ARK messaging error:",
                        error
                    );

                    sendResponse({
                        success: false,
                        message: error.message
                    });
                }
            }
        );

        return true;
    }
);

chrome.runtime.onInstalled.addListener(() => {
    console.log("CampusOS ARK Sync installed.");
});
