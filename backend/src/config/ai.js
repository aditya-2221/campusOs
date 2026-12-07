/**
 * Provider-neutral AI client for CampusOS.
 *
 * Speaks the OpenAI-compatible REST protocol (chat/completions + embeddings),
 * which Mistral, Groq, OpenRouter, OpenAI, Together, etc. all implement.
 * Switching provider is therefore an environment-variable change, not a code change.
 *
 * Environment variables
 * ---------------------
 *   AI_API_KEY               required  (MISTRAL_API_KEY is accepted as an alias)
 *   AI_BASE_URL              default https://api.mistral.ai/v1
 *   AI_MODEL                 default mistral-small-latest       (chat, quiz)
 *   AI_VISION_MODEL          default = AI_MODEL                 (timetable images/PDFs)
 *   AI_EMBEDDING_MODEL       default mistral-embed
 *   AI_EMBEDDING_BASE_URL    default = AI_BASE_URL              (use if chat provider has no embeddings)
 *   AI_EMBEDDING_API_KEY     default = AI_API_KEY
 *   AI_PDF_MODE              "document_url" (Mistral native PDF input) | "text"
 *                            default: document_url for api.mistral.ai, otherwise text
 *   AI_JSON_MODE             "json_schema" | "json_object"; default json_schema
 *   AI_TIMEOUT_MS            default 60000
 *
 * Secrets are read from process.env only and are never logged or returned.
 */

const DEFAULT_BASE_URL = "https://api.mistral.ai/v1";

const trimSlash = (url) => String(url).replace(/\/+$/, "");
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export class AIProviderError extends Error {
    constructor(message, { status = null, code = null } = {}) {
        super(message);
        this.name = "AIProviderError";
        this.status = status;
        this.code = code;
    }
}

export const getAIConfig = () => {
    const apiKey = process.env.AI_API_KEY || process.env.MISTRAL_API_KEY;
    const baseUrl = trimSlash(process.env.AI_BASE_URL || DEFAULT_BASE_URL);
    const model = process.env.AI_MODEL || "mistral-small-latest";

    return {
        apiKey,
        baseUrl,
        model,
        visionModel: process.env.AI_VISION_MODEL || model,
        embeddingModel: process.env.AI_EMBEDDING_MODEL || "mistral-embed",
        embeddingBaseUrl: trimSlash(process.env.AI_EMBEDDING_BASE_URL || baseUrl),
        embeddingApiKey: process.env.AI_EMBEDDING_API_KEY || apiKey,
        pdfMode:
            process.env.AI_PDF_MODE ||
            (baseUrl.includes("api.mistral.ai") ? "document_url" : "text"),
        jsonMode: process.env.AI_JSON_MODE || "json_schema",
        timeoutMs: Number(process.env.AI_TIMEOUT_MS || 60000)
    };
};

export const getAIModel = () => getAIConfig().model;
export const getEmbeddingModelName = () => getAIConfig().embeddingModel;

const RETRYABLE = new Set([408, 429, 500, 502, 503, 504]);

const request = async ({ baseUrl, apiKey, path, body, timeoutMs, retries = 3 }) => {
    if (!apiKey) {
        throw new AIProviderError(
            "AI_API_KEY is missing from environment variables",
            { code: "missing_key" }
        );
    }

    let lastError;

    for (let attempt = 0; attempt <= retries; attempt++) {
        try {
            const response = await fetch(`${baseUrl}${path}`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${apiKey}`
                },
                body: JSON.stringify(body),
                signal: AbortSignal.timeout(timeoutMs)
            });

            if (response.ok) {
                return await response.json();
            }

            const raw = await response.text().catch(() => "");
            let providerMessage = raw.slice(0, 300);
            try {
                const parsed = JSON.parse(raw);
                providerMessage =
                    parsed?.error?.message ||
                    parsed?.message ||
                    (typeof parsed?.detail === "string" ? parsed.detail : providerMessage);
            } catch { /* keep raw snippet */ }

            lastError = new AIProviderError(
                `AI provider error ${response.status}: ${providerMessage}`,
                { status: response.status }
            );

            if (!RETRYABLE.has(response.status) || attempt === retries) {
                throw lastError;
            }

            const retryAfter = Number(response.headers.get("retry-after"));
            const delay = Number.isFinite(retryAfter) && retryAfter > 0
                ? Math.min(retryAfter * 1000, 15000)
                : 1000 * 2 ** attempt;

            console.warn(
                `[ai] HTTP ${response.status} from provider. Retry ${attempt + 1}/${retries} in ${Math.round(delay / 1000)}s`
            );
            await sleep(delay);
        } catch (error) {
            if (error instanceof AIProviderError) throw error;

            const timedOut = error?.name === "TimeoutError" || error?.name === "AbortError";
            lastError = new AIProviderError(
                timedOut
                    ? "AI provider request timed out"
                    : `AI provider network error: ${error.message}`,
                { code: timedOut ? "timeout" : "network" }
            );

            if (attempt === retries) throw lastError;
            await sleep(1000 * 2 ** attempt);
        }
    }

    throw lastError;
};

const extractText = (data) => {
    const content = data?.choices?.[0]?.message?.content;

    if (typeof content === "string") return content;

    // Some providers return an array of content parts.
    if (Array.isArray(content)) {
        return content
            .map((part) => (typeof part === "string" ? part : part?.text || ""))
            .join("");
    }

    return "";
};

/**
 * Chat completion. Returns the assistant text.
 *
 * @param {Object}   opts
 * @param {string}   [opts.system]       System prompt
 * @param {Array}    opts.messages       [{ role: "user"|"assistant", content: string | parts[] }]
 * @param {boolean}  [opts.json]         Ask for a JSON object
 * @param {Object}   [opts.jsonSchema]   Plain JSON schema (enables strict structured output)
 * @param {number}   [opts.temperature]
 * @param {string}   [opts.model]
 */
export const generateText = async ({
    system,
    messages,
    json = false,
    jsonSchema,
    schemaName = "response",
    temperature,
    model,
    timeoutMs
}) => {
    const config = getAIConfig();

    const body = {
        model: model || config.model,
        messages: [
            ...(system ? [{ role: "system", content: system }] : []),
            ...messages
        ]
    };

    if (typeof temperature === "number") body.temperature = temperature;

    const useSchema = jsonSchema && config.jsonMode === "json_schema";

    if (useSchema) {
        body.response_format = {
            type: "json_schema",
            json_schema: { name: schemaName, schema: jsonSchema, strict: true }
        };
    } else if (json || jsonSchema) {
        body.response_format = { type: "json_object" };
    }

    const send = (payload) =>
        request({
            baseUrl: config.baseUrl,
            apiKey: config.apiKey,
            path: "/chat/completions",
            body: payload,
            timeoutMs: timeoutMs || config.timeoutMs
        });

    let data;

    try {
        data = await send(body);
    } catch (error) {
        // Some models reject json_schema; degrade gracefully to json_object.
        if (useSchema && error.status === 400) {
            console.warn("[ai] json_schema rejected by provider, retrying with json_object");
            body.response_format = { type: "json_object" };
            data = await send(body);
        } else {
            throw error;
        }
    }

    return extractText(data);
};

/**
 * Embed one or many strings. Returns an array of L2-normalised vectors.
 * Batches automatically so large documents don't exceed provider limits.
 */
export const embedTexts = async (texts, { batchSize = 16 } = {}) => {
    const config = getAIConfig();
    const input = Array.isArray(texts) ? texts : [texts];

    if (!input.length || input.some((t) => typeof t !== "string" || !t.trim())) {
        throw new AIProviderError("Valid text is required for embedding", { code: "bad_input" });
    }

    const vectors = [];

    for (let i = 0; i < input.length; i += batchSize) {
        const batch = input.slice(i, i + batchSize);

        const data = await request({
            baseUrl: config.embeddingBaseUrl,
            apiKey: config.embeddingApiKey,
            path: "/embeddings",
            body: { model: config.embeddingModel, input: batch },
            timeoutMs: config.timeoutMs
        });

        const rows = (data?.data || [])
            .slice()
            .sort((a, b) => (a.index ?? 0) - (b.index ?? 0));

        if (rows.length !== batch.length) {
            throw new AIProviderError("Embedding provider returned an unexpected number of vectors");
        }

        for (const row of rows) {
            const vector = row.embedding;

            if (!Array.isArray(vector) || vector.length === 0) {
                throw new AIProviderError("Embedding provider returned an invalid vector");
            }

            const magnitude = Math.sqrt(vector.reduce((s, v) => s + v * v, 0));

            if (!magnitude) {
                throw new AIProviderError("Embedding provider returned a zero vector");
            }

            vectors.push(vector.map((v) => v / magnitude));
        }
    }

    return vectors;
};

/** Build an image/PDF content part for vision requests. */
export const buildFilePart = (buffer, mimeType) => {
    const dataUrl = `data:${mimeType};base64,${buffer.toString("base64")}`;

    if (mimeType === "application/pdf") {
        return { type: "document_url", document_url: dataUrl };
    }

    return { type: "image_url", image_url: { url: dataUrl } };
};
