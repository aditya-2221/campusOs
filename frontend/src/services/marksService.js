
import api from "./api";

const EXTENSION_ID = import.meta.env.VITE_EXTENSION_ID;

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const sendExtensionMessage = (message) =>
    new Promise((resolve, reject) => {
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

export const getMarks = async (academicYear) => {
    const { data } = await api.get("/marks", {
        params: { academicYear }
    });

    return data;
};

export const getMarksTargets = async (academicYear) => {
    const { data } = await api.get("/marks/targets", {
        params: { academicYear }
    });

    return data;
};

export const updateMarksTarget = async ({
    academicYear,
    semester,
    courseCode,
    targetMarks
}) => {
    const { data } = await api.put("/marks/targets", {
        academicYear,
        semester,
        courseCode,
        targetMarks
    });

    return data;
};

export const syncMarks = async () => {
    // Start extraction on the ARK marks page.
    const startResponse = await sendExtensionMessage({
        type: "AUTO_SYNC_MARKS"
    });

    if (!startResponse?.success) {
        throw new Error(
            startResponse?.message || "Unable to start ARK marks sync."
        );
    }

    // Wait for the extension to finish extracting marks.
    let results = null;
    const maxAttempts = 80;

    await delay(1500);

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
        const response = await sendExtensionMessage({
            type: "GET_MARKS_RESULTS"
        });

        if (
            response?.success &&
            response.academicYear &&
            response.semester &&
            Array.isArray(response.courses) &&
            response.phase === "completed"
        ) {
            results = response;
            break;
        }

        await delay(1500);
    }

    if (!results) {
        throw new Error(
            "ARK marks sync timed out. Check the ARK marks page and try again."
        );
    }

    // Verify the ARK identity using the same flow as attendance.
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

    // Save the extracted semester to MongoDB.
    const { data } = await api.post("/marks/sync", {
        academicYear: results.academicYear,
        semester: results.semester,
        courses: results.courses
    });

    return {
        ...data,
        extractionErrors: results.errors || []
    };
};
