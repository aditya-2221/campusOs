/**
 * One-off migration: re-embed existing study-material chunks with the
 * currently configured embedding model (after leaving Gemini embeddings).
 *
 * Uses the chunk text already stored in MongoDB, so PDFs do not need to be
 * re-uploaded or re-parsed.
 *
 *   node src/scripts/reembedChunks.js
 */
import mongoose from "mongoose";
import dotenv from "dotenv";
import DocumentChunk from "../models/DocumentChunk.js";
import { embedTexts, getEmbeddingModelName } from "../config/ai.js";

dotenv.config();

const BATCH = 16;

const run = async () => {
    const targetModel = getEmbeddingModelName();

    try {
        await mongoose.connect(process.env.MONGO_URI);

        const filter = { embeddingModel: { $ne: targetModel } };
        const total = await DocumentChunk.countDocuments(filter);

        console.log(`Re-embedding ${total} chunk(s) with "${targetModel}"`);

        let done = 0;

        while (true) {
            const chunks = await DocumentChunk.find(filter)
                .select("_id text")
                .limit(BATCH)
                .lean();

            if (!chunks.length) break;

            const vectors = await embedTexts(chunks.map((c) => c.text));

            await DocumentChunk.bulkWrite(
                chunks.map((chunk, i) => ({
                    updateOne: {
                        filter: { _id: chunk._id },
                        update: {
                            $set: {
                                embedding: vectors[i],
                                embeddingModel: targetModel
                            }
                        }
                    }
                }))
            );

            done += chunks.length;
            console.log(`  ${done}/${total}`);
        }

        console.log("Done.");
    } catch (error) {
        console.error("Re-embedding failed:", error.message);
        process.exitCode = 1;
    } finally {
        await mongoose.disconnect();
    }
};

run();
