
import { embedTexts, getEmbeddingModelName } from "../../config/ai.js";

export const EMBEDDING_MODEL_NAME = () => getEmbeddingModelName();

// Generate an embedding for one document chunk.
export const generateDocumentEmbedding = async (text) => {
    if (typeof text !== "string" || !text.trim()) {
        throw new Error("Valid text is required for embedding");
    }

    const [embedding] = await embedTexts([text]);
    return embedding;
};

// Generate embeddings for many chunks with automatic batching.
export const generateDocumentEmbeddings = async (texts) => embedTexts(texts);

export const generateQueryEmbedding = async (text) => {
    if (typeof text !== "string" || !text.trim()) {
        throw new Error("Valid query text is required");
    }

    const [embedding] = await embedTexts([text]);
    return embedding;
};
