
console.log("CampusOS ARK Extension Loaded");
console.log("Current ARK page:", window.location.href);

chrome.runtime.onMessage.addListener(
    (message, sender, sendResponse) => {
        if (message.type !== "READ_ARK_IDENTITY") {
            return;
        }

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
    }
);
chrome.runtime.onMessage.addListener(
    (message, sender, sendResponse) => {
        if (message.type !== "GET_ATTENDANCE_RESULTS") {
            return;
        }

        try {
            const state = JSON.parse(
                sessionStorage.getItem("campusOS_attendance_fetch")
            );

            if (!state || state.phase !== "completed") {
                sendResponse({
                    success: false,
                    message: "Attendance fetching is not completed yet."
                });
                return;
            }

            sendResponse({
                success: true,
                academicYear: state.academicYear,
                semesters: state.results
            });
        } catch (error) {
            sendResponse({
                success: false,
                message: "Could not retrieve attendance results."
            });
        }
    }
);