
import api from "./api";

const EXTENSION_ID = import.meta.env.VITE_EXTENSION_ID;



// Retrieve previously saved attendance
export const getAttendance = async (academicYear) => {
    const { data } = await api.get("/attendance", {
        params: { academicYear }
    });

    return data;
};

// Save attendance to MongoDB

export const syncAttendance = async () => {
    // 1. Start automatic ARK fetching.
    await startArkAttendanceSync();

    // 2. Wait until all three semesters are processed.
    const results = await waitForAttendanceResults();

    // 3. Verify ARK identity.
    const identityResponse = await sendExtensionMessage({
        type: "GET_ARK_IDENTITY"
    });

    if (!identityResponse?.success) {
        throw new Error(
            identityResponse?.message || "Could not read ARK identity."
        );
    }

    await api.post("/ark/verify", {
        admissionNumber: identityResponse.admissionNumber
    });

    // Never overwrite saved data with an empty fetch.
    const hasAnyCourses = results.semesters.some(
        (semester) => semester.courses && semester.courses.length > 0
    );

    if (!hasAnyCourses) {
        throw new Error(
            "ARK returned no courses for any semester. Sync cancelled to protect your saved data."
        );
    }

    // 4. Save all semester results.
    const { data } = await api.post("/attendance/sync", {
        academicYear: results.academicYear,
        semesters: results.semesters
    });

    return data;
};


export const getAttendanceTargets = async (academicYear) => {
    const { data } = await api.get("/attendance/targets", {
        params: { academicYear }
    });

    return data;
};

export const updateAttendanceTarget = async ({
    academicYear,
    semester,
    courseCode,
    targetPercentage
}) => {
    const { data } = await api.put("/attendance/targets", {
        academicYear,
        semester,
        courseCode,
        targetPercentage
    });

    return data;
};


const delay = (ms) =>
    new Promise((resolve) => setTimeout(resolve, ms));

const sendExtensionMessage = (message) => {
    return new Promise((resolve, reject) => {
        const runtime = globalThis.chrome?.runtime;

        if (!runtime?.sendMessage || !EXTENSION_ID) {
            reject(new Error("CampusOS ARK extension is unavailable."));
            return;
        }

        runtime.sendMessage(EXTENSION_ID, message, (response) => {
            const error = runtime.lastError;

            if (error) {
                reject(new Error(error.message));
                return;
            }

            resolve(response);
        });
    });
};

export const startArkAttendanceSync = async () => {
    const response = await sendExtensionMessage({
        type: "AUTO_SYNC_ATTENDANCE"
    });

    if (!response?.success) {
        throw new Error(
            response?.message || "Unable to start ARK attendance sync."
        );
    }

    return response;
};


const waitForAttendanceResults = async () => {
    const maxAttempts = 80;

    await delay(1500);

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
        let response = null;

        try {
            response = await sendExtensionMessage({
                type: "GET_ATTENDANCE_RESULTS"
            });
        } catch (error) {
            // ARK may be navigating or reloading.
            // Retry until the timeout is reached.
        }

        // The fetcher reported a real failure: stop polling immediately.
        if (response?.phase === "error") {
            throw new Error(
                response.message || "ARK attendance fetch failed."
            );
        }

        if (
            response?.success &&
            response.academicYear &&
            Array.isArray(response.semesters) &&
            response.semesters.length === 3 &&
            response.semesters.every((semester) =>
                [
                    "attendance_available",
                    "registered_not_started",
                    "no_courses"
                ].includes(semester.status)
            )
        ) {
            return response;
        }

        await delay(1500);
    }

    throw new Error(
        "ARK attendance sync timed out. Please check that ARK is logged in and try again."
    );
};
