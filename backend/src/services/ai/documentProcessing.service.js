
import DocumentChunk from "../../models/DocumentChunk.js";

import { extractPdfText } from "./pdfExtractor.service.js";
import { chunkPdfPages } from "./textChunker.service.js";
import {
    generateDocumentEmbeddings,
    EMBEDDING_MODEL_NAME
} from "./embedding.service.js";

export const processStudyPdf = async (file, buffer) => {
    if (!file?._id || !file?.uploadedBy) {
        throw new Error("Valid study file is required");
    }

    if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
        throw new Error("Valid PDF buffer is required");
    }

    try {
        file.aiProcessingStatus = "processing";
        file.aiProcessingError = null;
        await file.save();

        // Remove old chunks if this document is being reprocessed.
        await DocumentChunk.deleteMany({
            studyFile: file._id
        });

        // Extract text from the PDF.
        const extracted = await extractPdfText(buffer);

        // Split extracted pages into smaller chunks.
        const chunks = chunkPdfPages(extracted.pages);

        if (!chunks.length) {
            throw new Error("No text chunks could be generated");
        }

        // Embed in batches (far fewer API calls than one per chunk).
        const embeddings = await generateDocumentEmbeddings(
            chunks.map((chunk) => chunk.text)
        );

        const embeddingModel = EMBEDDING_MODEL_NAME();

        const documents = chunks.map((chunk, index) => ({
            studyFile: file._id,
            uploadedBy: file.uploadedBy,
            branch: file.branch,
            year: file.year,
            pageNumber: chunk.pageNumber,
            chunkIndex: chunk.chunkIndex,
            text: chunk.text,
            characterCount: chunk.characterCount,
            embedding: embeddings[index],
            embeddingModel
        }));

        // Store all chunks after embeddings are generated.
        await DocumentChunk.insertMany(documents);

        

        file.aiProcessingStatus = "completed";
        file.aiProcessingError = null;
        file.aiProcessedAt = new Date();

        await file.save();

        return {
            success: true,
            totalPages: extracted.totalPages,
            totalChunks: documents.length
        };

    } catch (error) {
        file.aiProcessingStatus = "failed";
        file.aiProcessingError = error.message;
        await file.save();

        throw error;
    }
};
