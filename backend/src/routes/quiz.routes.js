
import express from "express";

import {
    createQuiz,
    submitQuiz
} from "../controllers/quiz.controller.js";

// Use the same protect import path as your ai.routes.js
import { protect } from "../middleware/auth.middleware.js";

const router = express.Router();

router.use(protect);

// Generate a new quiz
router.post("/generate", createQuiz);

// Submit answers and evaluate the quiz
router.post("/:quizId/submit", submitQuiz);

export default router;
