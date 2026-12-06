
import mongoose from "mongoose";

const studyFileSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true,
            maxlength: 255
        },

        folder: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "StudyFolder",
            default: null
        },

        branch: {
            type: String,
            required: true,
            trim: true
        },

        year: {
            type: Number,
            required: true,
            min: 1,
            max: 4
        },

        uploadedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        fileUrl: {
            type: String,
            required: true
        },

        publicId: {
            type: String,
            required: true
        },

        cleanupStatus: {
            type: String,
            enum: ["not_required", "pending"],
            default: "not_required",
        },

        resourceType: {
            type: String,
            required: true,
            enum: ["image", "raw", "video"]
        },

        fileSize: {
            type: Number,
            required: true,
            min: 0
        },

        mimeType: {
            type: String,
            required: true
        },

        status: {
            type: String,
            enum: ["active", "removed"],
            default: "active"
        },

        reportCount: {
            type: Number,
            default: 0,
            min: 0
        },
        aiProcessingStatus: {
            type: String,
            enum: [
                "not_applicable",
                "pending",
                "processing",
                "completed",
                "failed"
            ],
            default: "not_applicable"
        },

        aiProcessingError: {
            type: String,
            default: null
        },

        aiProcessedAt: {
            type: Date,
            default: null
        },

        removedAt: {
            type: Date,
            default: null
        }
    },
    {
        timestamps: true
    }
);

studyFileSchema.index({ folder: 1, status: 1, createdAt: -1 });
studyFileSchema.index({ branch: 1, year: 1, status: 1 });
studyFileSchema.index({ uploadedBy: 1 });

const StudyFile = mongoose.model("StudyFile", studyFileSchema);

export default StudyFile;
