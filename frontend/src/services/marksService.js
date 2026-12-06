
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
    // 1. Start extraction through the Chrome extension.
    const startResponse = await sendExtensionMessage({
        type: "AUTO_SYNC_MARKS"
    });

    if (!startResponse?.success) {
        throw new Error(
            startResponse?.message || "Unable to start ARK marks extraction."
        );
    }

    // 2. Wait for extraction to finish.
    let results = null;
    const maxAttempts = 120;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
        await delay(1500);

        const response = await sendExtensionMessage({
            type: "GET_MARKS_RESULTS"
        });

        if (
            response?.success &&
            ["completed", "completed_with_errors"].includes(response.phase)
        ) {
            results = response;
            break;
        }
    }

    if (!results) {
        throw new Error(
            "ARK marks extraction timed out. Check the ARK page and try again."
        );
    }

    if (!results.academicYear || !Array.isArray(results.semesters)) {
        throw new Error("Invalid marks extraction response.");
    }

    // 3. Stop if extraction contains errors.
    if (
        results.phase === "completed_with_errors" ||
        results.errors?.length > 0
    ) {
        throw new Error(
            `Marks extraction completed with errors: ${JSON.stringify(results.errors)}`
        );
    }

    // 4. Validate semester data before sending anything to the backend.
    const semestersToSync = results.semesters.filter(
        (semester) =>
            semester.status === "completed" &&
            Array.isArray(semester.courses) &&
            semester.courses.length > 0
    );

    const skippedSemesters = results.semesters
        .filter((semester) => semester.status === "skipped")
        .map((semester) => ({
            semester: semester.semester,
            reason: semester.reason || "No registered courses."
        }));

    if (semestersToSync.length === 0) {
        throw new Error("No completed semester contains courses to sync.");
    }

    for (const semester of semestersToSync) {
        if (semester.courses.some((course) => course.error)) {
            throw new Error(
                `Some courses could not be extracted for ${semester.semester}. Sync cancelled to prevent incomplete data.`
            );
        }
    }

    // 5. Verify ARK identity before syncing.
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

    // 6. Sync each completed semester separately.
    const syncResults = [];

    for (const semester of semestersToSync) {
        const { data } = await api.post("/marks/sync", {
            academicYear: results.academicYear,
            semester: semester.semester,
            courses: semester.courses
        });

        syncResults.push({
            semester: semester.semester,
            status: "synced",
            coursesCount: semester.courses.length,
            data
        });
    }

    // 7. Return a complete sync summary.
    return {
        success: true,
        academicYear: results.academicYear,
        phase: results.phase,
        syncedSemesters: syncResults,
        skippedSemesters,
        totalCoursesSynced: syncResults.reduce(
            (total, item) => total + item.coursesCount,
            0
        ),
        extractionErrors: results.errors || []
    };
};
