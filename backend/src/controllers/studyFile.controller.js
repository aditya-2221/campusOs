
import { Readable } from "stream";

import cloudinary from "../config/cloudinary.js";
import StudyFolder from "../models/StudyFolder.js";
import StudyFile from "../models/StudyFile.js";
import MaterialReport from "../models/MaterialReport.js";
import { getAcademicYear } from "../utils/getAcademicYear.js";

import DocumentChunk from "../models/DocumentChunk.js";
import { processStudyPdf } from "../services/ai/documentProcessing.service.js";

// Upload buffer directly to Cloudinary
const uploadToCloudinary = (buffer, options) => {
    return new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
            options,
            (error, result) => {
                if (error) return reject(error);
                resolve(result);
            }
        );

        Readable.from(buffer).pipe(stream);
    });
};


// UPLOAD FILE

export const uploadStudyFile = async (req, res) => {
    let cloudinaryResult;

    try {
        const { folderId } = req.body;

        if (!req.file) {
            return res.status(400).json({
                success: false,
                message: "Please select a file"
            });
        }

        // Always derive the upload location from the logged-in user.
        const branch = req.user.branch;
        const year = getAcademicYear(req.user.currentSemester);

        if (!branch || !year) {
            return res.status(400).json({
                success: false,
                message: "Complete your academic profile before uploading"
            });
        }

        let folder = null;

        // If a folder ID is supplied, validate it.
        // If not supplied, the file belongs to the branch/year root.
        if (folderId) {
            folder = await StudyFolder.findById(folderId);

            if (!folder) {
                return res.status(404).json({
                    success: false,
                    message: "Folder not found"
                });
            }

            if (folder.branch !== branch || folder.year !== year) {
                return res.status(403).json({
                    success: false,
                    message: "You can only upload within your own branch and year"
                });
            }
        }

        cloudinaryResult = await uploadToCloudinary(req.file.buffer, {
            folder: `campusos/study-drive/${branch}/year-${year}`,
            resource_type: "auto",
            use_filename: true,
            unique_filename: true
        });

        const isPdf = req.file.mimetype === "application/pdf";

        const studyFile = await StudyFile.create({
            name: req.file.originalname,
            folder: folder ? folder._id : null,
            branch,
            year,
            uploadedBy: req.user._id,
            fileUrl: cloudinaryResult.secure_url,
            publicId: cloudinaryResult.public_id,
            resourceType: cloudinaryResult.resource_type,
            fileSize: req.file.size,
            mimeType: req.file.mimetype,
            aiProcessingStatus: isPdf ? "pending" : "not_applicable"
        });

        let aiProcessingResult = null;

        if (isPdf) {
            try {
                aiProcessingResult = await processStudyPdf(
                    studyFile,
                    req.file.buffer
                );
            } catch (processingError) {
                console.error(
                    "Study PDF processing failed:",
                    processingError
                );
            }
        }

        return res.status(201).json({
            success: true,
            message: "File uploaded successfully",
            data: studyFile,
            aiProcessing: isPdf
                ? {
                    status: studyFile.aiProcessingStatus,
                    result: aiProcessingResult
                }
                : {
                    status: "not_applicable"
                }
        });

    } catch (error) {
        console.error("Study file upload error:", error);

        if (cloudinaryResult?.public_id) {
            try {
                await cloudinary.uploader.destroy(
                    cloudinaryResult.public_id,
                    {
                        resource_type: cloudinaryResult.resource_type
                    }
                );
            } catch (cleanupError) {
                console.error("Cloudinary cleanup error:", cleanupError);
            }
        }

        return res.status(500).json({
            success: false,
            message: "Failed to upload file"
        });
    }
};



// GET FILES INSIDE A FOLDER

export const getStudyFiles = async (req, res) => {
    try {
        const { folderId, branch, year } = req.query;

        if (!branch || !year) {
            return res.status(400).json({
                success: false,
                message: "Branch and year are required"
            });
        }

        const parsedYear = Number(year);

        if (!Number.isInteger(parsedYear) || parsedYear < 1 || parsedYear > 4) {
            return res.status(400).json({
                success: false,
                message: "Invalid academic year"
            });
        }

        // If a folder is selected, make sure it belongs to this location.
        if (folderId) {
            const folder = await StudyFolder.findById(folderId);

            if (
                !folder ||
                folder.branch !== branch ||
                folder.year !== parsedYear
            ) {
                return res.status(404).json({
                    success: false,
                    message: "Folder not found"
                });
            }
        }

        // folderId absent means branch/year root (folder: null).
        const files = await StudyFile.find({
            branch,
            year: parsedYear,
            folder: folderId || null,
            status: "active"
        })
            .populate("uploadedBy", "fullName branch")
            .sort({ createdAt: -1 });

        return res.status(200).json({
            success: true,
            count: files.length,
            data: files
        });

    } catch (error) {
        console.error("Get study files error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch files"
        });
    }
};



// DELETE OWN UPLOAD
export const deleteStudyFile = async (req, res) => {
    try {
        const { fileId } = req.params;

        const file = await StudyFile.findById(fileId);

        if (!file) {
            return res.status(404).json({
                success: false,
                message: "File not found"
            });
        }

        // Only the uploader can delete the file
        if (file.uploadedBy.toString() !== req.user._id.toString()) {
            return res.status(403).json({
                success: false,
                message: "You can only delete your own uploads"
            });
        }

        // Delete the Cloudinary asset first
        await cloudinary.uploader.destroy(file.publicId, {
            resource_type: file.resourceType
        });

        // Remove associated reports and MongoDB metadata
        await MaterialReport.deleteMany({ material: file._id });
        await DocumentChunk.deleteMany({
            studyFile: file._id
        });
        await file.deleteOne();

        return res.status(200).json({
            success: true,
            message: "File deleted successfully"
        });

    } catch (error) {
        console.error("Delete study file error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to delete file"
        });
    }
};


export const downloadStudyFile = async (req, res) => {
    try {
        const { fileId } = req.params;

        const file = await StudyFile.findOne({
            _id: fileId,
            status: "active"
        });

        if (!file) {
            return res.status(404).json({
                success: false,
                message: "File not found"
            });
        }

        const downloadUrl = cloudinary.url(file.publicId, {
            resource_type: file.resourceType,
            flags: "attachment",
            secure: true
        });

        return res.redirect(downloadUrl);

    } catch (error) {
        console.error("Download study file error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to download file"
        });
    }
};