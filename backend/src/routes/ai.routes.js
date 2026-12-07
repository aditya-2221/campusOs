
import express from "express";

import { protect } from "../middleware/auth.middleware.js";

import {
    testGemini,
    chatWithAI,
    getConversations,
    getConversationMessages,
    deleteConversation
} from "../controllers/ai.controller.js";

const router = express.Router();

router.use(protect);

router.post("/test", testGemini);

router.post("/chat", chatWithAI);

router.get("/conversations", getConversations);

router.get(
    "/conversations/:conversationId",
    getConversationMessages
);

router.delete(
    "/conversations/:conversationId",
    deleteConversation
);

export default router;
