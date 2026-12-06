
import { useState } from "react";
import { sendAIMessage } from "../services/aiService";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";

const insightOptions = [
    {
        id: "attendance",
        icon: "📊",
        title: "Attendance Overview",
        description: "Check attendance, shortages and classes required.",
        prompt: "Give me an overview of my current semester attendance. Include subject-wise percentages and highlight attendance risks."
    },
    {
        id: "marks",
        icon: "🎯",
        title: "Marks & Targets",
        description: "Review marks and your progress towards targets.",
        prompt: "Analyze my current semester marks and explain my progress towards my marks targets."
    },
    {
        id: "grades",
        icon: "🏆",
        title: "Grade History",
        description: "Review your SGPA, CGPA and academic performance.",
        prompt: "Show my grade history, SGPA and CGPA, and summarize my academic performance."
    },
    {
        id: "courses",
        icon: "📚",
        title: "Registered Courses",
        description: "View your registered academic courses.",
        prompt: "Show my registered courses for the current semester."
    }
];

export default function AcademicInsights() {
    const [activeInsight, setActiveInsight] = useState(null);
    const [loading, setLoading] = useState(false);
    const [response, setResponse] = useState("");
    const [error, setError] = useState("");

    const loadInsight = async (item) => {
        setActiveInsight(item.id);
        setLoading(true);
        setResponse("");
        setError("");

        try {
            const result = await sendAIMessage(item.prompt);

            setResponse(
                result?.data?.assistantMessage?.content ||
                "No insights available."
            );
        } catch (err) {
            setError(
                err.response?.data?.message ||
                "Unable to load academic insights. Please try again."
            );
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="academic-insights">

            {/* Header */}
            <div className="academic-insights-header">
                <div>
                    <h2>Academic Insights</h2>
                    <p>
                        Understand your academic performance using your synced records.
                    </p>
                </div>
            </div>

            {/* Insight Cards */}
            <div className="academic-insights-grid">
                {insightOptions.map((item) => (
                    <button
                        key={item.id}
                        type="button"
                        onClick={() => loadInsight(item)}
                        disabled={loading}
                        className={`academic-insight-card ${activeInsight === item.id ? "active" : ""
                            }`}
                    >
                        <div className="academic-insight-icon">
                            {item.icon}
                        </div>

                        <h3>{item.title}</h3>

                        <p>{item.description}</p>

                        <span className="academic-insight-action">
                            View insights →
                        </span>
                    </button>
                ))}
            </div>

            {/* Loading */}
            {loading && (
                <div className="academic-insight-result">
                    <div className="academic-insight-loading">
                        <div className="academic-insight-spinner" />
                        <div>
                            <h3>Analyzing your academic data</h3>
                            <p>
                                CampusOS AI is reviewing your academic records...
                            </p>
                        </div>
                    </div>
                </div>
            )}

            {/* Error */}
            {error && (
                <div className="academic-insight-error">
                    <span>⚠️</span>
                    <p>{error}</p>
                </div>
            )}

            {/* AI Response */}
            {!loading && response && (
                <div className="academic-insight-result">
                    <div className="academic-insight-result-header">
                        <div>
                            <span className="academic-insight-result-label">
                                YOUR ACADEMIC REPORT
                            </span>

                            <h3>
                                {insightOptions.find(
                                    (item) => item.id === activeInsight
                                )?.title}
                            </h3>
                        </div>

                        <span className="academic-insight-ai-badge">
                            ✦ AI Analysis
                        </span>
                    </div>

                    <div className="academic-insight-response">
                        <ReactMarkdown
                            remarkPlugins={[remarkGfm, remarkMath]}
                            rehypePlugins={[rehypeKatex]}
                        >
                            {message.content || ""}
                        </ReactMarkdown>
                    </div>
                </div>
            )}
        </div>
    );
}
