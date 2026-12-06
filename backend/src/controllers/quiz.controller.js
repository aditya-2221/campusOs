
import AIQuiz from "../models/AIQuiz.js";
import mongoose from "mongoose";
import { generateQuiz } from "../services/ai/quizGenerator.service.js";
import { retrieveRelevantChunks } from "../services/ai/documentRetrieval.service.js";
import { getAcademicYear } from "../utils/getAcademicYear.js";

export const createQuiz = async (req, res) => {
    try {
        const {
            topic,
            difficulty = "medium",
            questionCount = 5,
            useStudyMaterial = false
        } = req.body;

        if (typeof useStudyMaterial !== "boolean") {
            return res.status(400).json({
                success: false,
                message: "useStudyMaterial must be a boolean"
            });
        }

        if (typeof topic !== "string" || !topic.trim()) {
            return res.status(400).json({
                success: false,
                message: "Quiz topic is required"
            });
        }

        if (!["easy", "medium", "hard"].includes(difficulty)) {
            return res.status(400).json({
                success: false,
                message: "Difficulty must be easy, medium, or hard"
            });
        }

        if (
            !Number.isInteger(questionCount) ||
            questionCount < 1 ||
            questionCount > 20
        ) {
            return res.status(400).json({
                success: false,
                message: "Question count must be between 1 and 20"
            });
        }

        let sourceChunks = [];

        if (useStudyMaterial) {
            const branch = req.user.branch;
            const year = getAcademicYear(req.user.currentSemester);

            if (!branch || !year) {
                return res.status(400).json({
                    success: false,
                    message: "Your academic branch or year is unavailable"
                });
            }

            console.log("QUIZ RAG DEBUG:", {
                userBranch: req.user.branch,
                currentSemester: req.user.currentSemester,
                calculatedYear: year,
            });

            console.log("ABOUT TO CALL RETRIEVAL SERVICE");

            sourceChunks = await retrieveRelevantChunks({
                query: topic.trim(),
                branch,
                year,
                limit: 8
            });

            console.log("RETRIEVAL SERVICE RETURNED:", sourceChunks.length);


            if (!sourceChunks.length) {
                return res.status(404).json({
                    success: false,
                    message: "No relevant Study Hub material was found for this topic"
                });
            }
        }

        const generatedQuiz = await generateQuiz({
            topic: topic.trim(),
            difficulty,
            questionCount,
            sourceChunks
        });

        const sources = [
            ...new Map(
                sourceChunks.map((chunk) => [
                    `${chunk.fileName}:${chunk.pageNumber}`,
                    {
                        fileName: chunk.fileName,
                        pageNumber: chunk.pageNumber
                    }
                ])
            ).values()
        ];

        const quiz = await AIQuiz.create({
            user: req.user._id,
            title: generatedQuiz.title,
            topic: topic.trim(),
            difficulty,
            questions: generatedQuiz.questions,
            sources
        });

        // Never expose the answer key before submission.
        const questionsForStudent = quiz.questions.map((question) => ({
            question: question.question,
            options: question.options
        }));

        return res.status(201).json({
            success: true,
            message: "Quiz generated successfully",
            data: {
                quizId: quiz._id,
                title: quiz.title,
                topic: quiz.topic,
                difficulty: quiz.difficulty,
                questionCount: questionsForStudent.length,
                questions: questionsForStudent,
                sources: quiz.sources
            }
        });
    } catch (error) {
        console.error("Create quiz error:", error);

        return res.status(500).json({
            success: false,
            message: error.message || "Failed to generate quiz"
        });
    }
};

export const submitQuiz = async (req, res) => {
    try {
        const { quizId } = req.params;
        const { answers } = req.body;

        if (!Array.isArray(answers)) {
            return res.status(400).json({
                success: false,
                message: "Answers must be an array"
            });
        }

        if (!mongoose.isValidObjectId(quizId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid quiz ID"
            });
        }

        const quiz = await AIQuiz.findOne({
            _id: quizId,
            user: req.user._id
        });

        if (!quiz) {
            return res.status(404).json({
                success: false,
                message: "Quiz not found"
            });
        }

        if (answers.length !== quiz.questions.length) {
            return res.status(400).json({
                success: false,
                message: "Please submit an answer for every question"
            });
        }

        if (
            answers.some(
                (answer) =>
                    !answer ||
                    typeof answer.selectedAnswer !== "string" ||
                    !["A", "B", "C", "D"].includes(answer.selectedAnswer)
            )
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid answer format"
            });
        }

        let score = 0;

        const results = quiz.questions.map((question, index) => {
            const selectedAnswer = answers[index]?.selectedAnswer;

            const validOption = question.options.some(
                (option) => option.id === selectedAnswer
            );

            if (!validOption) {
                return {
                    questionNumber: index + 1,
                    selectedAnswer: null,
                    correctAnswer: question.correctAnswer,
                    isCorrect: false,
                    explanation: question.explanation
                };
            }

            const isCorrect = selectedAnswer === question.correctAnswer;

            if (isCorrect) score++;

            return {
                questionNumber: index + 1,
                selectedAnswer,
                correctAnswer: question.correctAnswer,
                isCorrect,
                explanation: question.explanation
            };
        });

        return res.status(200).json({
            success: true,
            message: "Quiz evaluated successfully",
            data: {
                quizId: quiz._id,
                totalQuestions: quiz.questions.length,
                correctAnswers: score,
                incorrectAnswers: quiz.questions.length - score,
                score,
                percentage: Number(
                    ((score / quiz.questions.length) * 100).toFixed(2)
                ),
                results
            }
        });
    } catch (error) {
        console.error("Submit quiz error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to evaluate quiz"
        });
    }
};
