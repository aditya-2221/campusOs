
import mongoose from "mongoose";

const materialReportSchema = new mongoose.Schema(
    {
        material: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "StudyFile",
            required: true
        },

        reportedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        reason: {
            type: String,
            required: true,
            trim: true,
            maxlength: 500
        }
    },
    {
        timestamps: true
    }
);

// One report per student per material
materialReportSchema.index(
    { material: 1, reportedBy: 1 },
    { unique: true }
);

materialReportSchema.index({ material: 1 });

const MaterialReport = mongoose.model(
    "MaterialReport",
    materialReportSchema
);

export default MaterialReport;
