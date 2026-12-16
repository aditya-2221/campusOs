import api from "./api";

const EXTENSION_ID = import.meta.env.VITE_EXTENSION_ID;

const POLL_INTERVAL_MS = 1500;
const MAX_POLL_ATTEMPTS = 60; // ~90 seconds, then stop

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

            if (!response) {
                reject(
                    new Error("No response from the CampusOS extension.")
                );
                return;
            }

            resolve(response);
        });
    });

const unwrap = (response) =>
    response?.data?.data ?? response?.data ?? response;

// Error that GradesTab recognises and shows as "No records found."
const noRecordsError = (message = "No records found.") => {
    const error = new Error(message);
    error.noRecords = true;
    return error;
};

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

// Poll the extension until the grade sync reaches a final state.
const waitForGradeResults = async (onProgress) => {
    for (let attempt = 0; attempt < MAX_POLL_ATTEMPTS; attempt += 1) {
        const response = await sendExtensionMessage({
            type: "GET_GRADE_RESULTS"
        });

        // Nothing on ARK to import: stop immediately.
        if (response.noRecords || response.phase === "no_records") {
            throw noRecordsError(response.message);
        }

        // Final failure (also catches older extension builds without `terminal`).
        if (
            (response.terminal || response.phase === "failed") &&
            !response.success
        ) {
            throw new Error(
                response.message || "Grade-sheet sync failed."
            );
        }

        // Finished and parsed.
        if (
            response.success &&
            response.parsingCompleted &&
            response.parsed?.success
        ) {
            return response.parsed;
        }

        onProgress(
            response.phase === "parsing"
                ? "Reading the ARK grade sheet..."
                : "Extracting the ARK grade sheet..."
        );

        await delay(POLL_INTERVAL_MS);
    }

    throw new Error(
        "Grade-sheet extraction timed out. Check the ARK grade sheet page and try again."
    );
};

// Extract grades from ARK and sync them to CampusOS.
export const syncGradeSheet = async (onProgress = () => {}) => {
    onProgress("Starting grade-sheet extraction from ARK...");

    const startResponse = await sendExtensionMessage({
        type: "AUTO_SYNC_GRADES"
    });

    if (startResponse?.noRecords) {
        throw noRecordsError(startResponse.message);
    }

    if (!startResponse?.success) {
        throw new Error(
            startResponse?.message ||
            "Unable to start ARK grade-sheet extraction."
        );
    }

    const parsed = await waitForGradeResults(onProgress);

    // Safety net: parser succeeded but produced nothing usable.
    const hasCourses = (parsed.semesters || []).some(
        (semester) => (semester.courses || []).length > 0
    );

    if (!hasCourses) {
        throw noRecordsError();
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

    // The backend stores one grade sheet per academic year, so group the
    // semesters by year and save each year separately.
    const semestersByYear = new Map();

    for (const semester of parsed.semesters || []) {
        const year = semester.academicYear || parsed.academicYear;

        if (!year || !(semester.courses || []).length) continue;

        if (!semestersByYear.has(year)) {
            semestersByYear.set(year, []);
        }

        // academicYear is only used for grouping; the backend takes it
        // at the top level of the request.
        const { academicYear: _year, ...semesterData } = semester;
        semestersByYear.get(year).push(semesterData);
    }

    let lastResponse = null;

    for (const [academicYear, semesters] of semestersByYear) {
        const { data } = await api.post("/marks/gradesheet/sync", {
            academicYear,
            semesters
        });

        lastResponse = data;
    }

    return lastResponse;
};