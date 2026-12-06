
import mongoose from "mongoose";

const quizQuestionSchema = new mongoose.Schema(
    {
        question: {
            type: String,
            required: true,
            trim: true
        },
        options: [
            {
                id: {
                    type: String,
                    enum: ["A", "B", "C", "D"],
                    required: true
                },
                text: {
                    type: String,
                    required: true,
                    trim: true
                }
            }
        ],
        correctAnswer: {
            type: String,
            enum: ["A", "B", "C", "D"],
            required: true
        },
        explanation: {
            type: String,
            required: true,
            trim: true
        }
    },
    { _id: false }
);

const aiQuizSchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true
        },
        title: {
            type: String,
            required: true,
            trim: true
        },
        topic: {
            type: String,
            required: true,
            trim: true
        },
        difficulty: {
            type: String,
            enum: ["easy", "medium", "hard"],
            default: "medium"
        },
        questions: {
            type: [quizQuestionSchema],
            required: true
        },
        sources: [
            {
                fileName: String,
                pageNumber: Number
            }
        ],
        expiresAt: {
            type: Date,
            default: () => new Date(Date.now() + 24 * 60 * 60 * 1000),
            expires: 0
        }
    },
    { timestamps: true }
);

aiQuizSchema.index({ user: 1, createdAt: -1 });

const AIQuiz = mongoose.model("AIQuiz", aiQuizSchema);

export default AIQuiz;
