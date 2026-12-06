import { useEffect, useRef, useState } from "react";
import {
    sendAIMessage,
    getAIConversations,
    getAIConversationMessages,
    deleteAIConversation
} from "../services/aiService";

import QuizGenerator from "./QuizGenerator";
import AcademicInsights from "./AcademicInsights";
const SUGGESTIONS = [
    "Analyse my attendance and identify risky subjects",
    "How can I improve my academic performance?",
    "Explain a difficult engineering concept",
    "Generate a quiz from my study material"
];
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";

export default function AIChat() {
    const [messages, setMessages] = useState([]);
    const [input, setInput] = useState("");
    const [conversationId, setConversationId] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [conversations, setConversations] = useState([]);
    const [historyOpen, setHistoryOpen] = useState(false);
    const [historyLoading, setHistoryLoading] = useState(false);
    const [activeMode, setActiveMode] = useState("chat");

    const bottomRef = useRef(null);
    const inputRef = useRef(null);

    useEffect(() => {
        bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [messages, loading]);

    const loadConversations = async () => {
        try {
            setHistoryLoading(true);
            const response = await getAIConversations();
            setConversations(response.data || []);
        } catch (err) {
            console.error("Failed to load conversations:", err);
        } finally {
            setHistoryLoading(false);
        }
    };

    useEffect(() => {
        loadConversations();
    }, []);

    const handleSend = async (text = input) => {
        const message = text.trim();
        if (!message || loading) return;

        setInput("");
        setError("");
        setMessages((prev) => [...prev, { role: "user", content: message }]);
        setLoading(true);

        try {
            const response = await sendAIMessage(message, conversationId);
            const result = response.data;

            setConversationId(result.conversationId);
            setMessages((prev) => [
                ...prev,
                {
                    role: "assistant",
                    content: result.assistantMessage.content,
                    sources: result.sources || []
                }
            ]);
            await loadConversations();
        } catch (err) {
            setError(
                err.response?.data?.message ||
                "Unable to get a response. Please try again."
            );
        } finally {
            setLoading(false);
            inputRef.current?.focus();
        }
    };

    const handleKeyDown = (event) => {
        if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            handleSend();
        }
    };

    const startNewChat = () => {
        setMessages([]);
        setConversationId(null);
        setError("");
        setInput("");
        setHistoryOpen(false);
    };

    const openConversation = async (id) => {
        try {
            setError("");
            const response = await getAIConversationMessages(id);
            const result = response.data;
            setConversationId(id);
            setMessages((result.messages || []).map((message) => ({
                role: message.role,
                content: message.content,
                sources: message.sources || []
            })));
            setHistoryOpen(false);
        } catch (err) {
            setError(
                err.response?.data?.message ||
                "Unable to load this conversation."
            );
        }
    };

    const removeConversation = async (id) => {
        try {
            await deleteAIConversation(id);
            setConversations((prev) =>
                prev.filter((conversation) => conversation._id !== id)
            );
            if (conversationId === id) startNewChat();
        } catch (err) {
            setError("Unable to delete this conversation.");
        }
    };


    return (
        <section className="campus-ai">
            <style>{`
            .campus-ai {
                position:relative; display:flex; flex-direction:column;
                min-height:680px; height:calc(100vh - 150px); max-height:900px;
                background:rgba(15,18,32,.72); border:1px solid rgba(255,255,255,.08);
                border-radius:18px; overflow:hidden; color:#f1f1f3;
                font-family:Inter,sans-serif;
            }
            .campus-ai-header { display:flex; align-items:center; justify-content:space-between; gap:10px; padding:19px 22px; border-bottom:1px solid rgba(255,255,255,.07); }
            .campus-ai-brand { display:flex; align-items:center; gap:12px; }
            .campus-ai-logo { display:grid; place-items:center; width:42px; height:42px; border-radius:13px; color:#c4b5fd; background:linear-gradient(135deg,rgba(139,92,246,.25),rgba(56,189,248,.15)); border:1px solid rgba(167,139,250,.25); font-size:20px; }
            .campus-ai-title { margin:0; font-size:16px; font-weight:700; }
            .campus-ai-subtitle { margin:4px 0 0; color:#85859a; font-size:11px; }
            .campus-ai-header-actions { display:flex; gap:8px; }
            .campus-ai-new { padding:9px 13px; border:1px solid rgba(255,255,255,.1); border-radius:9px; color:#d8b4fe; background:rgba(255,255,255,.04); cursor:pointer; white-space:nowrap; }
            .campus-ai-new:hover { background:rgba(167,139,250,.12); }
            .campus-ai-messages { flex:1; overflow-y:auto; padding:28px clamp(16px,5%,65px); }
            .campus-ai-welcome { max-width:650px; margin:55px auto 30px; text-align:center; }
            .campus-ai-orb { display:grid; place-items:center; width:68px; height:68px; margin:0 auto 22px; border-radius:22px; color:#ddd6fe; background:radial-gradient(circle at 30% 20%,rgba(167,139,250,.3),rgba(37,99,235,.15)); border:1px solid rgba(167,139,250,.3); font-size:29px; }
            .campus-ai-eyebrow { color:#a78bfa; font-size:10px; letter-spacing:.17em; font-weight:700; }
            .campus-ai-welcome h2 { margin:12px 0; font-size:clamp(23px,3vw,31px); letter-spacing:-.04em; }
            .campus-ai-welcome p { color:#9292a6; font-size:13px; line-height:1.7; }
            .campus-ai-suggestions { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:10px; margin-top:28px; text-align:left; }
            .campus-ai-suggestion { padding:14px; min-height:65px; border-radius:11px; border:1px solid rgba(255,255,255,.08); background:rgba(255,255,255,.025); color:#c4c4d2; text-align:left; font-size:12px; cursor:pointer; transition:.2s; }
            .campus-ai-suggestion:hover { border-color:rgba(167,139,250,.4); background:rgba(139,92,246,.08); }
            .campus-ai-message { display:flex; gap:12px; margin:0 auto 25px; max-width:850px; }
            .campus-ai-message.user { flex-direction:row-reverse; }
            .campus-ai-avatar { display:grid; place-items:center; flex-shrink:0; width:32px; height:32px; border-radius:10px; color:#c4b5fd; background:rgba(139,92,246,.15); font-size:14px; }
            .campus-ai-message.user .campus-ai-avatar { color:#bae6fd; background:rgba(56,189,248,.12); }
            .campus-ai-bubble { max-width:min(85%,680px); padding:13px 16px; border-radius:13px; background:rgba(255,255,255,.045); border:1px solid rgba(255,255,255,.07); color:#d8d8e3; font-size:13px; line-height:1.75; white-space:pre-wrap; overflow-wrap:anywhere; }
            .campus-ai-message.user .campus-ai-bubble { background:rgba(99,102,241,.13); border-color:rgba(129,140,248,.15); color:#e0e7ff; }
            .campus-ai-sources { margin-top:12px; padding-top:10px; border-top:1px solid rgba(255,255,255,.08); color:#a5b4fc; font-size:11px; }
            .campus-ai-sources div { margin-top:5px; color:#9292a6; }
            .campus-ai-typing { color:#a78bfa; font-size:12px; padding:10px 0; }
            .campus-ai-error { margin:0 22px 10px; color:#fca5a5; font-size:12px; }
            .campus-ai-composer { padding:15px 20px 18px; border-top:1px solid rgba(255,255,255,.07); background:rgba(10,12,23,.45); }
            .campus-ai-input-wrap { display:flex; align-items:flex-end; gap:10px; max-width:900px; margin:auto; padding:9px 10px 9px 15px; border-radius:13px; background:rgba(255,255,255,.045); border:1px solid rgba(255,255,255,.1); }
            .campus-ai-input-wrap:focus-within { border-color:rgba(167,139,250,.5); }
            .campus-ai-input { flex:1; min-width:0; max-height:130px; resize:vertical; border:0; outline:0; background:transparent; color:#f1f1f3; font:inherit; font-size:13px; line-height:1.6; }
            .campus-ai-input::placeholder { color:#77778b; }
            .campus-ai-send { width:37px; height:37px; flex-shrink:0; border:0; border-radius:10px; background:linear-gradient(135deg,#8b5cf6,#6366f1); color:white; font-size:17px; cursor:pointer; }
            .campus-ai-send:disabled { opacity:.4; cursor:not-allowed; }
            .campus-ai-disclaimer { margin:9px 0 0; color:#66667a; text-align:center; font-size:10px; }
            .campus-ai-history { position:absolute; z-index:10; top:76px; bottom:90px; left:0; width:270px; padding:15px; overflow-y:auto; background:#141727; border-right:1px solid rgba(255,255,255,.09); box-shadow:12px 0 35px rgba(0,0,0,.25); }
            .campus-ai-history-head { display:flex; align-items:center; justify-content:space-between; margin-bottom:16px; color:#e5e7eb; font-size:12px; }
            .campus-ai-history-head button,.campus-ai-history-delete { border:0; background:transparent; color:#85859a; cursor:pointer; font-size:18px; }
            .campus-ai-history-item { display:flex; align-items:center; gap:5px; margin-bottom:7px; padding:5px 7px; border-radius:8px; }
            .campus-ai-history-item:hover,.campus-ai-history-item.active { background:rgba(139,92,246,.12); }
            .campus-ai-history-title { flex:1; min-width:0; overflow:hidden; border:0; background:transparent; color:#c7c7d5; text-align:left; text-overflow:ellipsis; white-space:nowrap; font-size:11px; cursor:pointer; padding:7px 3px; }
            .campus-ai-history-delete:hover { color:#f87171; }
            .campus-ai-history-empty { color:#85859a; font-size:11px; }

            .campus-ai-mode-tabs {
                display:flex;
                gap:10px;
                padding:14px 22px;
                border-bottom:1px solid rgba(255,255,255,.07);
            }
            .campus-ai-mode-btn {
                padding:9px 15px;
                border:1px solid rgba(255,255,255,.1);
                border-radius:9px;
                color:#c4b5fd;
                background:rgba(255,255,255,.04);
                cursor:pointer;
                font-size:12px;
                transition:.2s;
            }
            .campus-ai-mode-btn.active {
                background:rgba(139,92,246,.2);
                border-color:#8b5cf6;
                color:#fff;
            }

            
            /* Academic Insights */

            .academic-insights {
                display: flex;
                flex-direction: column;
                gap: 24px;
                color: #f3f4f6;
            }

            .academic-insights-header h2 {
                font-size: 26px;
                font-weight: 700;
                color: #f9fafb;
            }

            .academic-insights-header p {
                font-size: 14px;
                color: #9ca3af;
                margin-top: 5px;
            }

            .academic-insights-grid {
                display: grid;
                grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
                gap: 16px;
            }

            .academic-insight-card {
                appearance: none;
                width: 100%;
                text-align: left;
                padding: 22px;
                border-radius: 14px;
                border: 1px solid rgba(255, 255, 255, 0.1);
                background: rgba(255, 255, 255, 0.03);
                color: #f9fafb;
                cursor: pointer;
                transition: all 0.2s ease;
            }

            .academic-insight-card:hover:not(:disabled) {
                background: rgba(139, 92, 246, 0.08);
                border-color: rgba(139, 92, 246, 0.5);
                transform: translateY(-2px);
            }

            .academic-insight-card.active {
                border-color: #8b5cf6;
                background: rgba(139, 92, 246, 0.12);
            }

            .academic-insight-card:disabled {
                cursor: not-allowed;
                opacity: 0.7;
            }

            .academic-insight-icon {
                font-size: 24px;
                margin-bottom: 16px;
            }

            .academic-insight-card h3 {
                font-size: 16px;
                font-weight: 600;
                margin-bottom: 8px;
            }

            .academic-insight-card p {
                color: #9ca3af;
                font-size: 13px;
                line-height: 1.6;
            }

            .academic-insight-action {
                display: inline-block;
                margin-top: 18px;
                color: #a78bfa;
                font-size: 13px;
                font-weight: 500;
            }

            /* Result Container */

            .academic-insight-result {
                padding: 24px;
                border: 1px solid rgba(255, 255, 255, 0.1);
                background: rgba(255, 255, 255, 0.025);
                border-radius: 14px;
                min-width: 0;
            }

            .academic-insight-result-header {
                display: flex;
                justify-content: space-between;
                align-items: center;
                gap: 16px;
                flex-wrap: wrap;
                padding-bottom: 18px;
                margin-bottom: 18px;
                border-bottom: 1px solid rgba(255, 255, 255, 0.08);
            }

            .academic-insight-result-label {
                color: #a78bfa;
                font-size: 10px;
                font-weight: 700;
                letter-spacing: 1.5px;
            }

            .academic-insight-result-header h3 {
                font-size: 19px;
                font-weight: 600;
                margin-top: 5px;
            }

            .academic-insight-ai-badge {
                font-size: 12px;
                color: #c4b5fd;
                background: rgba(139, 92, 246, 0.12);
                padding: 7px 12px;
                border-radius: 20px;
            }

            /* Markdown Response */

            .academic-insight-response {
                color: #d1d5db;
                font-size: 14px;
                line-height: 1.8;
                overflow-wrap: anywhere;
            }

            .academic-insight-response h1,
            .academic-insight-response h2,
            .academic-insight-response h3 {
                color: #f9fafb;
                font-weight: 600;
                margin: 20px 0 10px;
            }

            .academic-insight-response h1 {
                font-size: 21px;
            }

            .academic-insight-response h2 {
                font-size: 18px;
            }

            .academic-insight-response h3 {
                font-size: 16px;
            }

            .academic-insight-response p {
                margin: 10px 0;
            }

            .academic-insight-response strong {
                color: #fff;
                font-weight: 600;
            }

            .academic-insight-response ul,
            .academic-insight-response ol {
                padding-left: 24px;
                margin: 12px 0;
            }

            .academic-insight-response li {
                margin: 6px 0;
            }

            .academic-insight-response table {
                width: 100%;
                border-collapse: collapse;
                margin: 18px 0;
                font-size: 13px;
                display: block;
                overflow-x: auto;
            }

            .academic-insight-response th,
            .academic-insight-response td {
                border: 1px solid rgba(255, 255, 255, 0.12);
                padding: 10px 12px;
                text-align: left;
                white-space: nowrap;
            }

            .academic-insight-response th {
                background: rgba(255, 255, 255, 0.06);
                color: #fff;
                font-weight: 600;
            }

            .academic-insight-response tr:nth-child(even) {
                background: rgba(255, 255, 255, 0.025);
            }

            .academic-insight-response blockquote {
                border-left: 3px solid #8b5cf6;
                padding-left: 14px;
                color: #a1a1aa;
                margin: 14px 0;
            }

            .academic-insight-response code {
                background: rgba(255, 255, 255, 0.08);
                padding: 2px 5px;
                border-radius: 4px;
            }

            /* Loading */

            .academic-insight-loading {
                display: flex;
                align-items: center;
                gap: 16px;
            }

            .academic-insight-loading h3 {
                color: #f9fafb;
                font-size: 15px;
                font-weight: 600;
            }

            .academic-insight-loading p {
                color: #9ca3af;
                font-size: 13px;
                margin-top: 4px;
            }

            .academic-insight-spinner {
                width: 24px;
                height: 24px;
                border: 3px solid rgba(139, 92, 246, 0.2);
                border-top-color: #a78bfa;
                border-radius: 50%;
                animation: academic-spin 0.8s linear infinite;
                flex-shrink: 0;
            }

            @keyframes academic-spin {
                to {
                    transform: rotate(360deg);
                }
            }

            /* Error */

            .academic-insight-error {
                display: flex;
                gap: 12px;
                align-items: center;
                padding: 16px;
                border: 1px solid rgba(248, 113, 113, 0.25);
                background: rgba(248, 113, 113, 0.06);
                color: #fca5a5;
                border-radius: 12px;
                font-size: 13px;
            }

            @media (max-width: 640px) {
                .academic-insights-header h2 {
                    font-size: 22px;
                }

                .academic-insight-result {
                    padding: 16px;
                }
            }


            @media(max-width:650px) {
                .campus-ai { min-height:620px; height:calc(100vh - 125px); }
                .campus-ai-suggestions { grid-template-columns:1fr; }
                .campus-ai-welcome { margin-top:25px; }
                .campus-ai-header { padding:14px; }
                .campus-ai-new { padding:8px 9px; font-size:11px; }
                .campus-ai-history { width:min(270px,85%); }
                .campus-ai-mode-tabs { padding:12px 14px; }
            }



            /* =================================
            AI ASSISTANT SCROLL LAYOUT
            ================================= */

            /* Main AI panel */
            .campus-ai {
                display: flex;
                flex-direction: column;
                height: calc(100vh - 40px);
                min-height: 500px;
                overflow: hidden;
            }

            /* Keep header and tabs visible */
            .campus-ai-header,
            .campus-ai-mode-tabs {
                flex-shrink: 0;
            }

            /* Main scrollable content */
            .campus-ai-content-scroll {
                flex: 1;
                min-height: 0;
                overflow-y: auto;
                overflow-x: hidden;
                padding: 28px;
                overscroll-behavior: contain;
                scrollbar-width: thin;
                scrollbar-color: rgba(167, 139, 250, 0.4) transparent;
                scroll-behavior: smooth;
            }

            /* Webkit scrollbar */
            .campus-ai-content-scroll::-webkit-scrollbar {
                width: 7px;
            }

            .campus-ai-content-scroll::-webkit-scrollbar-track {
                background: transparent;
                margin: 12px 0;
            }

            .campus-ai-content-scroll::-webkit-scrollbar-thumb {
                background: rgba(167, 139, 250, 0.25);
                border-radius: 20px;
                border: 2px solid transparent;
                background-clip: padding-box;
            }

            .campus-ai-content-scroll::-webkit-scrollbar-thumb:hover {
                background: rgba(167, 139, 250, 0.65);
                background-clip: padding-box;
            }

            /* Academic insights should use available width */
            .academic-insights {
                width: 100%;
                max-width: 1200px;
                margin: 0 auto;
            }

            /* Keep long AI reports inside the main content flow */
            .academic-insight-result {
                width: 100%;
                min-width: 0;
                overflow: visible;
            }

            /* Chat messages scroll independently */
            .campus-ai-messages {
                flex: 1;
                min-height: 0;
                overflow-y: auto;
                overscroll-behavior: contain;
                scrollbar-width: thin;
                scrollbar-color: rgba(167, 139, 250, 0.4) transparent;
            }

            .campus-ai-messages::-webkit-scrollbar {
                width: 6px;
            }

            .campus-ai-messages::-webkit-scrollbar-thumb {
                background: rgba(167, 139, 250, 0.3);
                border-radius: 20px;
            }

            /* Responsive spacing */
            @media (max-width: 768px) {
                .campus-ai-content-scroll {
                    padding: 18px;
                }
            }

            @media (max-width: 480px) {
                .campus-ai-content-scroll {
                    padding: 14px;
                }
            }

            /* Academic Chat Markdown */

            .campus-ai-markdown {
                color: #d8d8e3;
                font-size: 13px;
                line-height: 1.85;
                overflow-wrap: anywhere;
            }

            .campus-ai-markdown p {
                margin: 8px 0 12px;
            }

            .campus-ai-markdown h1,
            .campus-ai-markdown h2,
            .campus-ai-markdown h3 {
                color: #f9fafb;
                font-weight: 700;
                line-height: 1.4;
                margin: 20px 0 10px;
            }

            .campus-ai-markdown h1 {
                font-size: 20px;
            }

            .campus-ai-markdown h2 {
                font-size: 17px;
            }

            .campus-ai-markdown h3 {
                font-size: 15px;
            }

            .campus-ai-markdown strong {
                color: #fff;
                font-weight: 700;
            }

            .campus-ai-markdown ul,
            .campus-ai-markdown ol {
                padding-left: 23px;
                margin: 10px 0 14px;
            }

            .campus-ai-markdown li {
                margin: 5px 0;
            }

            .campus-ai-markdown table {
                width: 100%;
                border-collapse: collapse;
                margin: 16px 0;
                font-size: 12px;
                display: block;
                overflow-x: auto;
            }

            .campus-ai-markdown th,
            .campus-ai-markdown td {
                padding: 10px 12px;
                border: 1px solid rgba(255,255,255,.12);
                text-align: left;
                white-space: nowrap;
            }

            .campus-ai-markdown th {
                background: rgba(139,92,246,.12);
                color: #ddd6fe;
            }

            .campus-ai-markdown tr:nth-child(even) {
                background: rgba(255,255,255,.025);
            }

            .campus-ai-markdown blockquote {
                border-left: 3px solid #8b5cf6;
                padding: 8px 14px;
                margin: 14px 0;
                color: #a5a5b8;
                background: rgba(139,92,246,.05);
                border-radius: 0 8px 8px 0;
            }

            .campus-ai-markdown code {
                background: rgba(139,92,246,.13);
                color: #c4b5fd;
                padding: 2px 5px;
                border-radius: 5px;
                font-size: 12px;
            }

            .campus-ai-markdown pre {
                background: #090c18;
                border: 1px solid rgba(255,255,255,.08);
                border-radius: 10px;
                padding: 14px;
                overflow-x: auto;
                margin: 14px 0;
            }

            .campus-ai-markdown pre code {
                background: transparent;
                padding: 0;
                color: #d1d5db;
            }

            .campus-ai-markdown a {
                color: #a78bfa;
                text-decoration: underline;
            }

            .campus-ai-markdown hr {
                border: 0;
                border-top: 1px solid rgba(255,255,255,.12);
                margin: 18px 0;
            }

            /* Assistant bubble should accommodate formatted content */

            .campus-ai-bubble.assistant-bubble {
                white-space: normal;
                min-width: 0;
            }

        `}</style>
            <header className="campus-ai-header">
                <div className="campus-ai-brand">
                    <div className="campus-ai-logo">✦</div>
                    <div>
                        <h3 className="campus-ai-title">CampusOS AI</h3>
                        <p className="campus-ai-subtitle">Your academic copilot</p>
                    </div>
                </div>

                {activeMode === "chat" && (
                    <div className="campus-ai-header-actions">
                        <button
                            className="campus-ai-new"
                            type="button"
                            onClick={() => setHistoryOpen((prev) => !prev)}
                        >
                            ☰ History
                        </button>

                        <button
                            className="campus-ai-new"
                            type="button"
                            onClick={startNewChat}
                        >
                            + New chat
                        </button>
                    </div>
                )}
            </header>

            <div className="campus-ai-mode-tabs">
                <button
                    type="button"
                    className={`campus-ai-mode-btn ${activeMode === "chat" ? "active" : ""}`}
                    onClick={() => setActiveMode("chat")}
                >
                    ✦ Academic Chat
                </button>

                <button
                    type="button"
                    className={`campus-ai-mode-btn ${activeMode === "quiz" ? "active" : ""}`}
                    onClick={() => {
                        setActiveMode("quiz");
                        setHistoryOpen(false);
                    }}
                >
                    📝 Quiz Generator
                </button>

                <button
                    type="button"
                    className={`campus-ai-mode-btn ${activeMode === "insights" ? "active" : ""}`}
                    onClick={() => {
                        setActiveMode("insights");
                        setHistoryOpen(false);
                    }}
                >
                    📊 Academic Insights
                </button>
            </div>

            {activeMode === "chat" ? (
                <>
                    {historyOpen && (
                        <aside className="campus-ai-history">
                            <div className="campus-ai-history-head">
                                <strong>Recent conversations</strong>
                                <button
                                    type="button"
                                    onClick={() => setHistoryOpen(false)}
                                >
                                    ×
                                </button>
                            </div>

                            {historyLoading ? (
                                <p className="campus-ai-history-empty">Loading...</p>
                            ) : conversations.length === 0 ? (
                                <p className="campus-ai-history-empty">
                                    No conversations yet.
                                </p>
                            ) : (
                                conversations.map((conversation) => (
                                    <div
                                        className={`campus-ai-history-item ${conversationId === conversation._id ? "active" : ""}`}
                                        key={conversation._id}
                                    >
                                        <button
                                            type="button"
                                            className="campus-ai-history-title"
                                            onClick={() => openConversation(conversation._id)}
                                        >
                                            {conversation.title || "New conversation"}
                                        </button>

                                        <button
                                            type="button"
                                            className="campus-ai-history-delete"
                                            title="Delete conversation"
                                            onClick={() => removeConversation(conversation._id)}
                                        >
                                            ×
                                        </button>
                                    </div>
                                ))
                            )}
                        </aside>
                    )}

                    <div className="campus-ai-messages">
                        {messages.length === 0 ? (
                            <div className="campus-ai-welcome">
                                <div className="campus-ai-orb">✦</div>
                                <div className="campus-ai-eyebrow">
                                    YOUR ACADEMIC COPILOT
                                </div>
                                <h2>What are we learning today?</h2>
                                <p>
                                    Ask about your attendance, marks, grades,
                                    study material, or any academic concept.
                                </p>

                                <div className="campus-ai-suggestions">
                                    {SUGGESTIONS.map((suggestion) => (
                                        <button
                                            key={suggestion}
                                            className="campus-ai-suggestion"
                                            type="button"
                                            onClick={() => handleSend(suggestion)}
                                            disabled={loading}
                                        >
                                            ↗ {suggestion}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        ) : (
                            messages.map((message, index) => (
                                <div
                                    className={`campus-ai-message ${message.role}`}
                                    key={index}
                                >
                                    <div className="campus-ai-avatar">
                                        {message.role === "assistant" ? "✦" : "U"}
                                    </div>

                                    <div className={`campus-ai-bubble ${message.role === "assistant" ? "assistant-bubble" : ""}`}>
                                        {message.role === "assistant" ? (
                                            <div className="campus-ai-markdown">
                                                <ReactMarkdown
                                                    remarkPlugins={[remarkGfm, remarkMath]}
                                                    rehypePlugins={[rehypeKatex]}
                                                >
                                                    {message.content || ""}
                                                </ReactMarkdown>
                                            </div>
                                        ) : (
                                            message.content
                                        )}

                                        {message.sources?.length > 0 && (
                                            <div className="campus-ai-sources">
                                                <strong>📚 Sources</strong>

                                                {message.sources.map((source, i) => (
                                                    <div key={i}>
                                                        {source.fileName || "Study Material"}
                                                        {source.pageNumber != null && (
                                                            <> · Page {source.pageNumber}</>
                                                        )}
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            ))
                        )}

                        {loading && (
                            <div className="campus-ai-typing">
                                ✦ CampusOS AI is thinking...
                            </div>
                        )}

                        <div ref={bottomRef} />
                    </div>

                    {error && (
                        <div className="campus-ai-error">{error}</div>
                    )}

                    <form
                        className="campus-ai-composer"
                        onSubmit={(event) => {
                            event.preventDefault();
                            handleSend();
                        }}
                    >
                        <div className="campus-ai-input-wrap">
                            <textarea
                                ref={inputRef}
                                className="campus-ai-input"
                                placeholder="Ask CampusOS anything..."
                                rows={3}
                                value={input}
                                onChange={(event) => setInput(event.target.value)}
                                onKeyDown={handleKeyDown}
                                disabled={loading}
                            />

                            <button
                                className="campus-ai-send"
                                type="submit"
                                disabled={!input.trim() || loading}
                                aria-label="Send message"
                            >
                                ↑
                            </button>
                        </div>

                        <p className="campus-ai-disclaimer">
                            CampusOS AI can make mistakes. Verify important academic information.
                        </p>
                    </form>
                </>
            ) : activeMode === "quiz" ? (
                <div className="campus-ai-content-scroll">
                    <QuizGenerator />
                </div>
            ) : (
                <div className="campus-ai-content-scroll">
                    <AcademicInsights />
                </div>
            )}




        </section>
    );

}