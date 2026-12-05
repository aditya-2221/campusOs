
import api from "./api";

const EXTENSION_ID = import.meta.env.VITE_EXTENSION_ID;

const delay = (ms) =>
    new Promise((resolve) => setTimeout(resolve, ms));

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

const unwrap = (response) =>
    response?.data?.data ?? response?.data ?? response;

// Fetch all saved grade sheets across academic years.
export const getGradeSheets = async () => {
    const response = await api.get("/marks/gradesheet");
    const payload = unwrap(response);

    if (Array.isArray(payload)) return payload;
    if (Array.isArray(payload?.gradeSheets)) return payload.gradeSheets;
    if (Array.isArray(payload?.records)) return payload.records;
    if (payload && Array.isArray(payload.semesters)) return [payload];

    return [];
};

// Fetch registered courses for the selected semester.
export const getRegisteredCourses = async (academicYear, semester) => {
    const response = await api.get("/marks/courses", {
        params: { academicYear, semester }
    });

    const payload = unwrap(response);

    if (Array.isArray(payload)) return payload;
    if (Array.isArray(payload?.courses)) return payload.courses;

    return [];
};

// Extract grades from ARK and sync them to CampusOS.
export const syncGradeSheet = async (onProgress = () => {}) => {
    onProgress("Starting grade-sheet extraction from ARK...");

    const startResponse = await sendExtensionMessage({
        type: "AUTO_SYNC_GRADES"
    });

    if (!startResponse?.success) {
        throw new Error(
            startResponse?.message ||
            "Unable to start ARK grade-sheet extraction."
        );
    }

    let parsed = null;

    for (let attempt = 0; attempt < 90; attempt += 1) {
        const response = await sendExtensionMessage({
            type: "GET_GRADE_RESULTS"
        });

        if (response?.parsingError) {
            throw new Error(response.parsingError);
        }

        if (
            response?.parsingCompleted &&
            response?.parsed?.success
        ) {
            parsed = response.parsed;
            break;
        }

        onProgress("Extracting and parsing the ARK grade sheet...");
        await delay(1000);
    }

    if (!parsed) {
        throw new Error(
            "Grade-sheet extraction timed out. Check the ARK grade sheet page and try again."
        );
    }

    onProgress("Verifying your ARK identity...");

    const identity = await sendExtensionMessage({
        type: "GET_ARK_IDENTITY"
    });

    if (!identity?.success || !identity.admissionNumber) {
        throw new Error(
            identity?.message || "Could not read ARK identity."
        );
    }

    await api.post("/ark/verify", {
        admissionNumber: identity.admissionNumber
    });

    onProgress("Saving grades to CampusOS...");

    const { data } = await api.post("/marks/gradesheet/sync", {
        academicYear: parsed.academicYear,
        semesters: parsed.semesters
    });

    return data;
};
