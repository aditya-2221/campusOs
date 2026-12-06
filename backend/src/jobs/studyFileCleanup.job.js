import cron from "node-cron";
import StudyFile from "../models/StudyFile.js";
import MaterialReport from "../models/MaterialReport.js";
import cloudinary from "../config/cloudinary.js";

let isCleanupRunning = false;

const cleanupRemovedStudyFiles = async () => {
    if (isCleanupRunning) return;

    isCleanupRunning = true;

    try {
        const pendingFiles = await StudyFile.find({
            status: "removed",
            cleanupStatus: "pending",
        }).limit(50);

        if (pendingFiles.length === 0) return;

        console.log(
            `[StudyFile Cleanup] Found ${pendingFiles.length} pending files`
        );

        for (const file of pendingFiles) {
            try {
                const result = await cloudinary.uploader.destroy(
                    file.publicId,
                    {
                        resource_type: file.resourceType,
                    }
                );

                // "not found" means the Cloudinary asset is already gone.
                if (
                    result.result === "ok" ||
                    result.result === "not found"
                ) {
                    await MaterialReport.deleteMany({
                        material: file._id,
                    });

                    await StudyFile.deleteOne({
                        _id: file._id,
                        status: "removed",
                        cleanupStatus: "pending",
                    });

                    console.log(
                        `[StudyFile Cleanup] Successfully cleaned: ${file.publicId}`
                    );
                } else {
                    console.error(
                        `[StudyFile Cleanup] Cloudinary did not confirm deletion: ${file.publicId}`,
                        result
                    );
                }
            } catch (error) {
                // Keep the record pending so the next scheduled run retries it.
                console.error(
                    `[StudyFile Cleanup] Failed for ${file.publicId}:`,
                    error.message
                );
            }
        }
    } catch (error) {
        console.error(
            "[StudyFile Cleanup] Job failed:",
            error.message
        );
    } finally {
        isCleanupRunning = false;
    }
};

export const startStudyFileCleanupJob = () => {
    // Runs every 15 minutes.
    cron.schedule("*/15 * * * *", cleanupRemovedStudyFiles);

    console.log("[StudyFile Cleanup] Scheduled every 15 minutes");
};