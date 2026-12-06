
import mongoose from "mongoose";

const documentChunkSchema = new mongoose.Schema(
    {
        studyFile: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "StudyFile",
            required: true,
            index: true
        },

        uploadedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true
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

        pageNumber: {
            type: Number,
            required: true,
            min: 1
        },

        chunkIndex: {
            type: Number,
            required: true,
            min: 0
        },

        text: {
            type: String,
            required: true
        },

        characterCount: {
            type: Number,
            required: true,
            min: 1
        },

        embedding: {
            type: [Number],
            default: []
        },

        embeddingModel: {
            type: String,
            default: null
        }
    },
    {
        timestamps: true
    }
);

// Prevent duplicate chunks for the same document page
documentChunkSchema.index(
    {
        studyFile: 1,
        pageNumber: 1,
        chunkIndex: 1
    },
    {
        unique: true
    }
);

// Useful for retrieving a user's document chunks
documentChunkSchema.index({
    uploadedBy: 1,
    studyFile: 1
});

const DocumentChunk = mongoose.model(
    "DocumentChunk",
    documentChunkSchema
);

export default DocumentChunk;
