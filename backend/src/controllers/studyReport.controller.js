
import User from "../models/User.js";
import StudyFile from "../models/StudyFile.js";
import MaterialReport from "../models/MaterialReport.js";
import cloudinary from "../config/cloudinary.js";
import { getAcademicYear } from "../utils/getAcademicYear.js";

// REPORT MATERIAL
export const reportStudyFile = async (req, res) => {
    try {
        const { fileId } = req.params;
        const { reason } = req.body;

        if (!reason?.trim()) {
            return res.status(400).json({
                success: false,
                message: "Report reason is required"
            });
        }

        const file = await StudyFile.findOne({
            _id: fileId,
            status: "active"
        });

        if (!file) {
            return res.status(404).json({
                success: false,
                message: "Material not found or already removed"
            });
        }

        // Prevent self-reporting
        if (file.uploadedBy.toString() === req.user._id.toString()) {
            return res.status(403).json({
                success: false,
                message: "You cannot report your own upload"
            });
        }

        const reporterYear = getAcademicYear(req.user.currentSemester);

        // Only same branch and year can report
        if (
            req.user.branch !== file.branch ||
            reporterYear !== file.year
        ) {
            return res.status(403).json({
                success: false,
                message: "Only students from the same branch and year can report this material"
            });
        }

        // Calculate eligible students, excluding uploader
        const eligibleSemesters = [
            file.year * 2 - 1,
            file.year * 2
        ];

        const eligibleStudents = await User.countDocuments({
            branch: file.branch,
            currentSemester: { $in: eligibleSemesters },
            _id: { $ne: file.uploadedBy }
        });

        if (eligibleStudents === 0) {
            return res.status(400).json({
                success: false,
                message: "No eligible students found"
            });
        }

        // Create unique report
        try {
            await MaterialReport.create({
                material: file._id,
                reportedBy: req.user._id,
                reason: reason.trim()
            });
        } catch (error) {
            if (error.code === 11000) {
                return res.status(409).json({
                    success: false,
                    message: "You have already reported this material"
                });
            }

            throw error;
        }

        const reportCount = await MaterialReport.countDocuments({
            material: file._id
        });

        const reportPercentage =
            (reportCount / eligibleStudents) * 100;

        // Update report count
        await StudyFile.updateOne(
            { _id: file._id, status: "active" },
            { $set: { reportCount } }
        );

        // Remove only when reports exceed 50%
        if (reportPercentage > 50) {
            const removal = await StudyFile.updateOne(
                { _id: file._id, status: "active" },
                {
                    $set: {
                        status: "removed",
                        removedAt: new Date(),
                        reportCount,
                        cleanupStatus: "pending"
                    }
                }
            );

            if (removal.modifiedCount > 0) {
                try {
                    const result = await cloudinary.uploader.destroy(
                        file.publicId,
                        { resource_type: file.resourceType }
                    );

                    if (result.result === "ok" || result.result === "not found") {
                        await MaterialReport.deleteMany({
                            material: file._id
                        });

                        await StudyFile.deleteOne({
                            _id: file._id,
                            status: "removed"
                        });
                    }
                } catch (cleanupError) {
                    console.error(
                        "Cloudinary cleanup pending:",
                        cleanupError
                    );
                }

                return res.status(200).json({
                    success: true,
                    message: "Material removed after crossing the report threshold",
                    data: {
                        reportCount,
                        eligibleStudents,
                        reportPercentage: Number(
                            reportPercentage.toFixed(2)
                        ),
                        removed: true
                    }
                });
            }
        }

        return res.status(201).json({
            success: true,
            message: "Report submitted successfully",
            data: {
                reportCount,
                eligibleStudents,
                reportPercentage: Number(
                    reportPercentage.toFixed(2)
                ),
                removed: false
            }
        });

    } catch (error) {
        console.error("Report material error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to submit report"
        });
    }
};
