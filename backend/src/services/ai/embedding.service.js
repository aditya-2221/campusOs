
import { getGeminiClient } from "../../config/gemini.js";

const EMBEDDING_MODEL =
    process.env.GEMINI_EMBEDDING_MODEL || "gemini-embedding-001";

const EMBEDDING_DIMENSIONS = Number(
    process.env.GEMINI_EMBEDDING_DIMENSIONS || 768
);

// Generate an embedding for one document chunk.
export const generateDocumentEmbedding = async (text) => {
    if (typeof text !== "string" || !text.trim()) {
        throw new Error("Valid text is required for embedding");
    }

    const ai = getGeminiClient();

    const response = await ai.models.embedContent({
        model: EMBEDDING_MODEL,
        contents: text,
        config: {
            taskType: "RETRIEVAL_DOCUMENT",
            outputDimensionality: EMBEDDING_DIMENSIONS
        }
    });

    const embedding = response.embeddings?.[0]?.values;

    if (
        !Array.isArray(embedding) ||
        embedding.length !== EMBEDDING_DIMENSIONS
    ) {
        throw new Error("Invalid embedding returned by Gemini");
    }

    // gemini-embedding-001 requires normalization when using
    // a reduced dimensionality such as 768.
    const magnitude = Math.sqrt(
        embedding.reduce((sum, value) => sum + value * value, 0)
    );

    if (!magnitude) {
        throw new Error("Gemini returned a zero embedding");
    }

    return embedding.map((value) => value / magnitude);
};



export const generateQueryEmbedding = async (text) => {
    if (typeof text !== "string" || !text.trim()) {
        throw new Error("Valid query text is required");
    }

    const ai = getGeminiClient();

    const response = await ai.models.embedContent({
        model: EMBEDDING_MODEL,
        contents: text,
        config: {
            taskType: "RETRIEVAL_QUERY",
            outputDimensionality: EMBEDDING_DIMENSIONS
        }
    });

    const embedding = response.embeddings?.[0]?.values;

    if (
        !Array.isArray(embedding) ||
        embedding.length !== EMBEDDING_DIMENSIONS
    ) {
        throw new Error("Invalid query embedding returned by Gemini");
    }

    const magnitude = Math.sqrt(
        embedding.reduce((sum, value) => sum + value * value, 0)
    );

    if (!magnitude) {
        throw new Error("Gemini returned a zero query embedding");
    }

    return embedding.map((value) => value / magnitude);
};
