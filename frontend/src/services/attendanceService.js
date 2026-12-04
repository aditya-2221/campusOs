
import api from "./api";

const EXTENSION_ID = import.meta.env.VITE_EXTENSION_ID;

// Retrieve attendance from the Brave extension
export const getAttendanceResultsFromExtension = () => {
    return new Promise((resolve, reject) => {
        const runtime = globalThis.chrome?.runtime;

        if (!runtime?.sendMessage || !EXTENSION_ID) {
            reject(new Error("CampusOS ARK extension is unavailable."));
            return;
        }

        runtime.sendMessage(
            EXTENSION_ID,
            { type: "GET_ATTENDANCE_RESULTS" },
            (response) => {
                const runtimeError = runtime.lastError;

                if (runtimeError) {
                    reject(new Error(runtimeError.message));
                    return;
                }

                if (!response?.success) {
                    reject(new Error(
                        response?.message || "Could not retrieve attendance."
                    ));
                    return;
                }

                resolve(response);
            }
        );
    });
};

// Retrieve previously saved attendance
export const getAttendance = async (academicYear) => {
    const { data } = await api.get("/attendance", {
        params: { academicYear }
    });

    return data;
};

// Save attendance to MongoDB
export const syncAttendance = async () => {
    const results = await getAttendanceResultsFromExtension();

    // Prototype identity consistency check.
    // This is not strong authentication of the ARK session.
    const identityResponse = await new Promise((resolve, reject) => {
        globalThis.chrome.runtime.sendMessage(
            EXTENSION_ID,
            { type: "GET_ARK_IDENTITY" },
            (response) => {
                const error = globalThis.chrome.runtime.lastError;

                if (error) {
                    reject(new Error(error.message));
                    return;
                }

                if (!response?.success) {
                    reject(new Error(
                        response?.message || "Could not read ARK identity."
                    ));
                    return;
                }

                resolve(response);
            }
        );
    });

    await api.post("/ark/verify", {
        admissionNumber: identityResponse.admissionNumber
    });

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
