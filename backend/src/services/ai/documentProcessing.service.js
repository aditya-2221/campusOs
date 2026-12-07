
import DocumentChunk from "../../models/DocumentChunk.js";

import { extractPdfText } from "./pdfExtractor.service.js";
import { chunkPdfPages } from "./textChunker.service.js";
import { generateDocumentEmbedding } from "./embedding.service.js";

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

        const documents = [];

        // Generate embeddings sequentially to avoid excessive
        // simultaneous Gemini API requests.
        for (const chunk of chunks) {
            const embedding = await generateDocumentEmbedding(
                chunk.text
            );

            documents.push({
                studyFile: file._id,
                uploadedBy: file.uploadedBy,
                branch: file.branch,
                year: file.year,
                pageNumber: chunk.pageNumber,
                chunkIndex: chunk.chunkIndex,
                text: chunk.text,
                characterCount: chunk.characterCount,
                embedding,
                embeddingModel:
                    process.env.GEMINI_EMBEDDING_MODEL ||
                    "gemini-embedding-001"
            });
        }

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
