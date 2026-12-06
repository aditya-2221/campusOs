
import mongoose from "mongoose";

const studyFolderSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true,
            maxlength: 100
        },

        parentFolder: {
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

        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        }
    },
    {
        timestamps: true
    }
);

studyFolderSchema.index({
    branch: 1,
    year: 1,
    parentFolder: 1
});

studyFolderSchema.index({ createdBy: 1 });

const StudyFolder = mongoose.model("StudyFolder", studyFolderSchema);

export default StudyFolder;
