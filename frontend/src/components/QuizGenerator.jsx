
import { useState } from "react";
import { generateAIQuiz, submitAIQuiz } from "../services/aiService";

const QuizGenerator = () => {
    const [topic, setTopic] = useState("");
    const [difficulty, setDifficulty] = useState("medium");
    const [questionCount, setQuestionCount] = useState(5);
    const [useStudyMaterial, setUseStudyMaterial] = useState(false);

    const [quiz, setQuiz] = useState(null);
    const [answers, setAnswers] = useState({});
    const [result, setResult] = useState(null);

    const [loading, setLoading] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState("");

    const handleGenerate = async (e) => {
        e.preventDefault();

        if (!topic.trim()) {
            setError("Please enter a topic.");
            return;
        }

        try {
            setLoading(true);
            setError("");
            setQuiz(null);
            setResult(null);
            setAnswers({});

            const response = await generateAIQuiz({
                topic: topic.trim(),
                difficulty,
                questionCount: Number(questionCount),
                useStudyMaterial,
            });

            setQuiz(response.data);
        } catch (err) {
            setError(
                err.response?.data?.message ||
                "Unable to generate quiz. Please try again."
            );
        } finally {
            setLoading(false);
        }
    };

    const handleAnswer = (questionIndex, optionId) => {
        if (result) return;

        setAnswers((prev) => ({
            ...prev,
            [questionIndex]: optionId,
        }));
    };

    const handleSubmit = async () => {
        if (!quiz) return;

        if (quiz.questions.some((_, index) => !answers[index])) {
            setError("Please answer all questions before submitting.");
            return;
        }

        try {
            setSubmitting(true);
            setError("");

            const formattedAnswers = quiz.questions.map((_, index) => ({
                selectedAnswer: answers[index],
            }));

            const response = await submitAIQuiz(
                quiz.quizId,
                formattedAnswers
            );

            setResult(response.data);
        } catch (err) {
            setError(
                err.response?.data?.message ||
                "Unable to submit quiz. Please try again."
            );
        } finally {
            setSubmitting(false);
        }
    };

    const handleNewQuiz = () => {
        setQuiz(null);
        setAnswers({});
        setResult(null);
        setError("");
    };

    const cardStyle = {
        background: "#151923",
        border: "1px solid #252b38",
        borderRadius: "12px",
        padding: "20px",
    };

    const inputStyle = {
        width: "100%",
        background: "#0e121b",
        border: "1px solid #303746",
        borderRadius: "8px",
        padding: "11px 12px",
        color: "#e5e7eb",
        outline: "none",
    };

    const labelStyle = {
        display: "block",
        color: "#aab2c0",
        fontSize: "13px",
        marginBottom: "8px",
    };

    const primaryButton = {
        background: "#6366f1",
        color: "white",
        border: "none",
        borderRadius: "8px",
        padding: "11px 18px",
        fontWeight: "600",
        cursor: "pointer",
    };

    return (
        <div style={{ color: "#e5e7eb", width: "100%", maxWidth: "900px", margin: "0 auto" }}>
            {!quiz && (
                <div style={cardStyle}>
                    <div style={{ marginBottom: "22px" }}>
                        <h2 style={{ fontSize: "22px", fontWeight: "700", marginBottom: "6px" }}>
                            Quiz Generator
                        </h2>
                        <p style={{ color: "#8d96a7", fontSize: "14px" }}>
                            Test your understanding with AI-generated quizzes.
                        </p>
                    </div>

                    <form onSubmit={handleGenerate}>
                        <div style={{ marginBottom: "18px" }}>
                            <label style={labelStyle}>Topic</label>
                            <input
                                style={inputStyle}
                                value={topic}
                                onChange={(e) => setTopic(e.target.value)}
                                placeholder="e.g. Data Structures, DBMS, Operating Systems"
                            />
                        </div>

                        <div style={{
                            display: "grid",
                            gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                            gap: "16px",
                            marginBottom: "18px",
                        }}>
                            <div>
                                <label style={labelStyle}>Difficulty</label>
                                <select
                                    style={inputStyle}
                                    value={difficulty}
                                    onChange={(e) => setDifficulty(e.target.value)}
                                >
                                    <option value="easy">Easy</option>
                                    <option value="medium">Medium</option>
                                    <option value="hard">Hard</option>
                                </select>
                            </div>

                            <div>
                                <label style={labelStyle}>Number of Questions</label>
                                <select
                                    style={inputStyle}
                                    value={questionCount}
                                    onChange={(e) => setQuestionCount(Number(e.target.value))}
                                >
                                    <option value={5}>5 Questions</option>
                                    <option value={10}>10 Questions</option>
                                    <option value={15}>15 Questions</option>
                                    <option value={20}>20 Questions</option>
                                </select>
                            </div>
                        </div>

                        <label style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "10px",
                            color: "#c5cad4",
                            fontSize: "14px",
                            marginBottom: "20px",
                            cursor: "pointer",
                        }}>
                            <input
                                type="checkbox"
                                checked={useStudyMaterial}
                                onChange={(e) => setUseStudyMaterial(e.target.checked)}
                            />
                            Generate questions using my Study Hub materials
                        </label>

                        {error && (
                            <p style={{ color: "#f87171", fontSize: "13px", marginBottom: "14px" }}>
                                {error}
                            </p>
                        )}

                        <button
                            type="submit"
                            disabled={loading}
                            style={{ ...primaryButton, opacity: loading ? 0.6 : 1 }}
                        >
                            {loading ? "Generating Quiz..." : "Generate Quiz"}
                        </button>
                    </form>
                </div>
            )}

            {quiz && (
                <div>
                    <div style={{ ...cardStyle, marginBottom: "18px" }}>
                        <h2 style={{ fontSize: "21px", fontWeight: "700" }}>
                            {quiz.title || topic}
                        </h2>
                        <p style={{ color: "#8d96a7", fontSize: "13px", marginTop: "7px" }}>
                            {quiz.questions.length} Questions · {difficulty} difficulty
                        </p>
                    </div>

                    {quiz.questions.map((question, index) => (
                        <div key={question._id || index} style={{ ...cardStyle, marginBottom: "14px" }}>
                            <p style={{ fontWeight: "600", marginBottom: "16px" }}>
                                {index + 1}. {question.question}
                            </p>

                            <div style={{ display: "grid", gap: "10px" }}>
                                {question.options.map((option, optionIndex) => {
                                    const selected = answers[index] === option.id;

                                    return (
                                        <button
                                            key={option.id}
                                            type="button"
                                            onClick={() => handleAnswer(index, option.id)}
                                            disabled={!!result}
                                            style={{
                                                textAlign: "left",
                                                padding: "12px",
                                                borderRadius: "8px",
                                                border: selected
                                                    ? "1px solid #818cf8"
                                                    : "1px solid #303746",
                                                background: selected ? "#25264a" : "#10151f",
                                                color: "#e5e7eb",
                                                cursor: result ? "default" : "pointer",
                                            }}
                                        >
                                            <span style={{ color: "#929bad", marginRight: "10px" }}>
                                                {option.id}.
                                            </span>
                                            {option.text}
                                        </button>
                                    );
                                })}
                            </div>

                            {result && (() => {
                                const questionResult = result.results[index];

                                const correctOption = question.options.find(
                                    (option) => option.id === questionResult.correctAnswer
                                );

                                const selectedOption = question.options.find(
                                    (option) => option.id === questionResult.selectedAnswer
                                );

                                return (
                                    <div
                                        style={{
                                            marginTop: "16px",
                                            padding: "12px",
                                            background: questionResult.isCorrect
                                                ? "#101c1a"
                                                : "#211316",
                                            border: questionResult.isCorrect
                                                ? "1px solid #166534"
                                                : "1px solid #7f1d1d",
                                            borderRadius: "8px",
                                            color: questionResult.isCorrect
                                                ? "#a7f3d0"
                                                : "#fca5a5",
                                            fontSize: "13px",
                                        }}
                                    >
                                        <p style={{ fontWeight: "600" }}>
                                            {questionResult.isCorrect ? "✓ Correct!" : "✕ Incorrect"}
                                        </p>

                                        <p style={{ marginTop: "6px" }}>
                                            Your answer: {selectedOption?.text || "Not answered"}
                                        </p>

                                        <p style={{ marginTop: "6px" }}>
                                            Correct answer: {correctOption?.id}. {correctOption?.text}
                                        </p>

                                        <p style={{ marginTop: "6px", color: "#c0c9c5" }}>
                                            {questionResult.explanation}
                                        </p>
                                    </div>
                                );
                            })()}
                        </div>
                    ))}

                    {error && (
                        <p style={{ color: "#f87171", marginBottom: "14px", fontSize: "13px" }}>
                            {error}
                        </p>
                    )}

                    {!result ? (
                        <button
                            onClick={handleSubmit}
                            disabled={submitting}
                            style={{ ...primaryButton, opacity: submitting ? 0.6 : 1 }}
                        >
                            {submitting ? "Submitting..." : "Submit Quiz"}
                        </button>
                    ) : (
                        <div style={{ ...cardStyle, marginTop: "18px" }}>
                            <h3 style={{ fontSize: "20px", fontWeight: "700" }}>
                                Quiz Completed!
                            </h3>
                            <p style={{ color: "#a5b4fc", fontSize: "28px", fontWeight: "700", marginTop: "10px" }}>
                                {result.score} / {result.totalQuestions}
                            </p>
                            <p style={{ color: "#9ca3af", fontSize: "13px", marginTop: "5px" }}>
                                {result.percentage}% accuracy
                            </p>

                            <button
                                onClick={handleNewQuiz}
                                style={{ ...primaryButton, marginTop: "18px" }}
                            >
                                Generate Another Quiz
                            </button>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};

export default QuizGenerator;
