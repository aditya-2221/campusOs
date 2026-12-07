
import StudyFile from "../../models/StudyFile.js";
import DocumentChunk from "../../models/DocumentChunk.js";

import {
    generateQueryEmbedding,
    EMBEDDING_MODEL_NAME
} from "./embedding.service.js";

const cosineSimilarity = (a, b) => {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) {
        return -1;
    }

    let dotProduct = 0;
    let magnitudeA = 0;
    let magnitudeB = 0;

    for (let i = 0; i < a.length; i++) {
        dotProduct += a[i] * b[i];
        magnitudeA += a[i] * a[i];
        magnitudeB += b[i] * b[i];
    }

    if (!magnitudeA || !magnitudeB) return -1;

    return dotProduct / (
        Math.sqrt(magnitudeA) * Math.sqrt(magnitudeB)
    );
};

export const retrieveRelevantChunks = async ({
    query,
    branch,
    year,
    limit = 5
}) => {

   

    if (!query?.trim()) {
        throw new Error("A search query is required");
    }

    if (!branch || !Number.isInteger(Number(year))) {
        throw new Error("Valid branch and academic year are required");
    }

    const parsedYear = Number(year);

    if (parsedYear < 1 || parsedYear > 4) {
        throw new Error("Invalid academic year");
    }

    const queryEmbedding = await generateQueryEmbedding(query);

    // Only retrieve documents available in this branch and year.
    const availableFiles = await StudyFile.find({
        branch,
        year: parsedYear,
        status: "active",
        aiProcessingStatus: "completed",
        mimeType: "application/pdf"
    }).select("_id name branch year status aiProcessingStatus mimeType");

    

    if (!availableFiles.length) {
        // Diagnostic: check whether files exist for this branch and year.
        const branchYearFiles = await StudyFile.find({
            branch,
            year: parsedYear,
        }).select("_id name branch year status aiProcessingStatus mimeType");

        
        return [];
    }

   

    const fileIds = availableFiles.map((file) => file._id);

    const chunks = await DocumentChunk.find({
        studyFile: { $in: fileIds },
        branch,
        year: parsedYear,
        // Vectors from different embedding models are not comparable.
        embeddingModel: EMBEDDING_MODEL_NAME(),
        embedding: { $exists: true, $ne: [] }
    })
        .populate("studyFile", "name")
        .lean();


  
    const rankedChunks = chunks
        .map((chunk) => ({
            text: chunk.text,
            pageNumber: chunk.pageNumber,
            chunkIndex: chunk.chunkIndex,
            fileName: chunk.studyFile?.name || "Unknown document",
            studyFileId: chunk.studyFile?._id,
            score: cosineSimilarity(
                queryEmbedding,
                chunk.embedding
            )
        }))
        .filter((chunk) => chunk.score >= 0)
        .sort((a, b) => b.score - a.score);

    return rankedChunks.slice(0, limit);
};
