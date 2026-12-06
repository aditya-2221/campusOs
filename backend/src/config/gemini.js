import { GoogleGenAI } from "@google/genai";

let geminiClient = null;

export const getGeminiClient = () => {
    if (geminiClient) return geminiClient;

    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
        throw new Error("GEMINI_API_KEY is missing");
    }

    geminiClient = new GoogleGenAI({ apiKey });

    return geminiClient;
};

export const getGeminiModel = () =>
    process.env.GEMINI_MODEL || "gemini-2.5-flash";