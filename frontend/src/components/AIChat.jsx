import { useEffect, useRef, useState } from "react";
import {
    sendAIMessage,
    getAIConversations,
    getAIConversationMessages,
    deleteAIConversation
} from "../services/aiService";

import QuizGenerator from "./QuizGenerator";
import AcademicInsights from "./AcademicInsights";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";
import {
    Sparkles,
    Plus,
    History,
    X,
    ArrowUp,
    MessageSquare,
    ClipboardList,
    BarChart3,
    Copy,
    Check,
    Trash2,
    BookOpen,
    ArrowUpRight,
    AlertTriangle,
    CornerDownLeft
} from "lucide-react";

const SUGGESTIONS = [
    "Analyse my attendance and identify risky subjects",
    "How can I improve my academic performance?",
    "Explain a difficult engineering concept",
    "Generate a quiz from my study material"
];

// Presentation-only: the three modes shown in the segmented switch.
const MODES = [
    { id: "chat", label: "Academic Chat", Icon: MessageSquare },
    { id: "quiz", label: "Quiz Generator", Icon: ClipboardList },
    { id: "insights", label: "Academic Insights", Icon: BarChart3 }
];

const MAX_CHARS = 2000;

const prefersReducedMotion = () =>
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const TypedText = ({ text, speed = 28 }) => {
    const [count, setCount] = useState(() =>
        prefersReducedMotion() ? text.length : 0
    );
    const done = count >= text.length;

    useEffect(() => {
        if (done) return undefined;
        const timer = setTimeout(() => setCount((c) => c + 1), speed);
        return () => clearTimeout(timer);
    }, [count, done, speed]);

    return (
        <>
            {text.slice(0, count)}
            {!done && <span className="cx-cursor">▍</span>}
        </>
    );
};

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

    // UI-only state.
    const [toast, setToast] = useState("");
    const [copiedIndex, setCopiedIndex] = useState(null);

    const bottomRef = useRef(null);
    const inputRef = useRef(null);
    const rootRef = useRef(null);

    useEffect(() => {
        bottomRef.current?.scrollIntoView({
            behavior: prefersReducedMotion() ? "auto" : "smooth"
        });
    }, [messages, loading]);

    // Cursor spotlight on cards.
    useEffect(() => {
        const root = rootRef.current;
        if (!root) return undefined;

        const handleMove = (event) => {
            const card = event.target.closest
                ? event.target.closest(".cx-spot")
                : null;

            if (card) {
                const rect = card.getBoundingClientRect();
                card.style.setProperty("--mx", `${event.clientX - rect.left}px`);
                card.style.setProperty("--my", `${event.clientY - rect.top}px`);
            }
        };

        root.addEventListener("mousemove", handleMove);
        return () => root.removeEventListener("mousemove", handleMove);
    }, []);

    // Auto-dismiss toast.
    useEffect(() => {
        if (!toast) return undefined;
        const timer = setTimeout(() => setToast(""), 2400);
        return () => clearTimeout(timer);
    }, [toast]);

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
            setToast("Conversation deleted");
        } catch (err) {
            setError("Unable to delete this conversation.");
        }
    };

    // Copy-on-click for assistant replies.
    const copyMessage = async (content, index) => {
        try {
            await navigator.clipboard.writeText(content || "");
            setCopiedIndex(index);
            setToast("Reply copied to clipboard");
            setTimeout(() => setCopiedIndex(null), 1800);
        } catch {
            setToast("Couldn't copy — select the text manually");
        }
    };

    const activeIndex = Math.max(
        0,
        MODES.findIndex((mode) => mode.id === activeMode)
    );

    return (
        <section className="cx-root campus-ai" ref={rootRef}>
            {toast && (
                <div className="cx-toast" role="status" key={toast}>
                    <Check size={15} />
                    <span>{toast}</span>
                </div>
            )}

            <header className="cx-header">
                <div className="cx-brand">
                    <div className="cx-logo">
                        <Sparkles size={20} />
                    </div>
                    <div>
                        <p className="cx-eyebrow-sm">
                            <TypedText text="// ai-copilot" />
                        </p>
                        <h3 className="cx-title">
                            Campus<span className="cx-grad">OS AI</span>
                        </h3>
                        <p className="cx-subtitle">
                            <span className="cx-online" />
                            Your academic copilot
                        </p>
                    </div>
                </div>

                {activeMode === "chat" && (
                    <div className="cx-header-actions">
                        <button
                            className="cx-btn cx-btn-ghost"
                            type="button"
                            onClick={() => setHistoryOpen((prev) => !prev)}
                            aria-expanded={historyOpen}
                        >
                            <History size={15} />
                            <span>History</span>
                        </button>

                        <button
                            className="cx-btn cx-btn-primary"
                            type="button"
                            onClick={startNewChat}
                        >
                            <Plus size={15} />
                            <span>New chat</span>
                        </button>
                    </div>
                )}
            </header>

            <div
                className="cx-tabs"
                role="tablist"
                style={{ "--cx-i": activeIndex }}
            >
                <span className="cx-tab-glider" aria-hidden="true" />

                {MODES.map(({ id, label, Icon }) => (
                    <button
                        key={id}
                        type="button"
                        role="tab"
                        aria-selected={activeMode === id}
                        className={`cx-tab ${activeMode === id ? "is-active" : ""}`}
                        onClick={() => {
                            setActiveMode(id);
                            if (id !== "chat") setHistoryOpen(false);
                        }}
                    >
                        <Icon size={15} />
                        <span>{label}</span>
                    </button>
                ))}
            </div>

            {activeMode === "chat" ? (
                <>
                    {historyOpen && (
                        <>
                            <div
                                className="cx-backdrop"
                                onClick={() => setHistoryOpen(false)}
                                aria-hidden="true"
                            />
                            <aside className="cx-history">
                                <div className="cx-history-head">
                                    <strong>
                                        <span className="cx-prompt">&gt;</span> Recent conversations
                                    </strong>
                                    <button
                                        type="button"
                                        className="cx-icon-btn"
                                        onClick={() => setHistoryOpen(false)}
                                        aria-label="Close history"
                                    >
                                        <X size={16} />
                                    </button>
                                </div>

                                {historyLoading ? (
                                    <p className="cx-history-empty">Loading...</p>
                                ) : conversations.length === 0 ? (
                                    <p className="cx-history-empty">
                                        No conversations yet.
                                    </p>
                                ) : (
                                    conversations.map((conversation) => (
                                        <div
                                            className={`cx-history-item ${conversationId === conversation._id ? "is-active" : ""}`}
                                            key={conversation._id}
                                        >
                                            <button
                                                type="button"
                                                className="cx-history-title"
                                                onClick={() => openConversation(conversation._id)}
                                            >
                                                {conversation.title || "New conversation"}
                                            </button>

                                            <button
                                                type="button"
                                                className="cx-history-delete"
                                                title="Delete conversation"
                                                aria-label="Delete conversation"
                                                onClick={() => removeConversation(conversation._id)}
                                            >
                                                <Trash2 size={14} />
                                            </button>
                                        </div>
                                    ))
                                )}
                            </aside>
                        </>
                    )}

                    <div className="cx-messages">
                        {messages.length === 0 ? (
                            <div className="cx-welcome">
                                <div className="cx-orb">
                                    <Sparkles size={30} />
                                </div>
                                <p className="cx-eyebrow">// your academic copilot</p>
                                <h2>
                                    What are we <span className="cx-grad">learning</span> today?
                                </h2>
                                <p className="cx-welcome-text">
                                    Ask about your attendance, marks, grades,
                                    study material, or any academic concept.
                                </p>

                                <div className="cx-suggestions">
                                    {SUGGESTIONS.map((suggestion, index) => (
                                        <button
                                            key={suggestion}
                                            className="cx-suggestion cx-spot"
                                            type="button"
                                            style={{ animationDelay: `${index * 70}ms` }}
                                            onClick={() => handleSend(suggestion)}
                                            disabled={loading}
                                        >
                                            <span className="cx-suggestion-text">{suggestion}</span>
                                            <ArrowUpRight size={16} />
                                        </button>
                                    ))}
                                </div>
                            </div>
                        ) : (
                            messages.map((message, index) => (
                                <div
                                    className={`cx-message ${message.role}`}
                                    key={index}
                                >
                                    <div className="cx-avatar">
                                        {message.role === "assistant" ? (
                                            <Sparkles size={15} />
                                        ) : (
                                            "U"
                                        )}
                                    </div>

                                    <div className={`cx-bubble ${message.role === "assistant" ? "assistant-bubble" : ""}`}>
                                        {message.role === "assistant" ? (
                                            <div className="cx-md">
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
                                            <div className="cx-sources">
                                                <strong>
                                                    <BookOpen size={13} /> Sources
                                                </strong>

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

                                        {message.role === "assistant" && (
                                            <button
                                                type="button"
                                                className="cx-copy"
                                                onClick={() => copyMessage(message.content, index)}
                                                aria-label="Copy reply"
                                            >
                                                {copiedIndex === index ? (
                                                    <Check size={13} />
                                                ) : (
                                                    <Copy size={13} />
                                                )}
                                                {copiedIndex === index ? "Copied" : "Copy"}
                                            </button>
                                        )}
                                    </div>
                                </div>
                            ))
                        )}

                        {loading && (
                            <div className="cx-message assistant">
                                <div className="cx-avatar">
                                    <Sparkles size={15} />
                                </div>
                                <div className="cx-typing" role="status">
                                    <span className="cx-dot" />
                                    <span className="cx-dot" />
                                    <span className="cx-dot" />
                                    <span className="cx-typing-text">CampusOS AI is thinking...</span>
                                </div>
                            </div>
                        )}

                        <div ref={bottomRef} />
                    </div>

                    {error && (
                        <div className="cx-error" role="alert">
                            <AlertTriangle size={15} />
                            <span>{error}</span>
                        </div>
                    )}

                    <form
                        className="cx-composer"
                        onSubmit={(event) => {
                            event.preventDefault();
                            handleSend();
                        }}
                    >
                        <div className="cx-input-wrap">
                            <textarea
                                ref={inputRef}
                                className="cx-input"
                                placeholder="Ask CampusOS anything..."
                                rows={3}
                                value={input}
                                maxLength={MAX_CHARS}
                                onChange={(event) => setInput(event.target.value)}
                                onKeyDown={handleKeyDown}
                                disabled={loading}
                            />

                            <button
                                className="cx-send"
                                type="submit"
                                disabled={!input.trim() || loading}
                                aria-label="Send message"
                            >
                                <ArrowUp size={18} />
                            </button>
                        </div>

                        <div className="cx-composer-foot">
                            <span className="cx-hint">
                                <CornerDownLeft size={12} /> send · shift+enter for new line
                            </span>
                            <span className={`cx-count ${input.length > MAX_CHARS * 0.9 ? "is-near" : ""}`}>
                                {input.length}/{MAX_CHARS}
                            </span>
                        </div>

                        <p className="cx-disclaimer">
                            CampusOS AI can make mistakes. Verify important academic information.
                        </p>
                    </form>
                </>
            ) : activeMode === "quiz" ? (
                <div className="cx-content-scroll campus-ai-content-scroll">
                    <QuizGenerator />
                </div>
            ) : (
                <div className="cx-content-scroll campus-ai-content-scroll">
                    <AcademicInsights />
                </div>
            )}

            <style>{styles}</style>
        </section>
    );
}

const styles = `
.cx-root {
    position: relative; display: flex; flex-direction: column;
    height: calc(100vh - 40px); min-height: 540px; overflow: hidden;
    color: #f1f1f3; font-family: 'Inter', 'Helvetica Neue', sans-serif;
    background: rgba(15,18,32,0.72); border: 1px solid rgba(255,255,255,0.08); border-radius: 20px;
    box-shadow: 0 0 0 1px rgba(124,58,237,0.06), 0 28px 60px -28px rgba(0,0,0,0.75);
    backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
    animation: cx-rise 0.6s cubic-bezier(0.16,1,0.3,1) both;
}
.cx-root *, .cx-root *::before, .cx-root *::after { box-sizing: border-box; }
.cx-root h2, .cx-root h3, .cx-root p { margin: 0; }
@keyframes cx-rise { from { opacity: 0; transform: translateY(22px) scale(0.99); } to { opacity: 1; transform: translateY(0) scale(1); } }

.cx-grad {
    background: linear-gradient(90deg, #a78bfa, #60a5fa, #22d3ee); background-size: 200% auto;
    -webkit-background-clip: text; background-clip: text; color: transparent;
    animation: cx-shine 6s linear infinite;
}
@keyframes cx-shine { to { background-position: 200% center; } }
.cx-cursor { display: inline-block; margin-left: 1px; color: #a78bfa; animation: cx-blink 0.9s step-end infinite; }
@keyframes cx-blink { 0%, 100% { opacity: 1; } 50% { opacity: 0; } }

/* ---------- header ---------- */
.cx-header {
    flex-shrink: 0; display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
    padding: 16px 22px; border-bottom: 1px solid rgba(255,255,255,0.07);
    background: linear-gradient(110deg, rgba(17,20,33,0.6), rgba(23,20,42,0.5) 52%, rgba(13,24,38,0.6));
}
.cx-brand { display: flex; align-items: center; gap: 14px; }
.cx-logo {
    display: grid; place-items: center; width: 46px; height: 46px; border-radius: 14px; color: #c4b5fd;
    background: linear-gradient(135deg, rgba(139,92,246,0.28), rgba(56,189,248,0.16));
    border: 1px solid rgba(167,139,250,0.32); box-shadow: 0 0 28px -8px rgba(139,92,246,0.8);
}
.cx-eyebrow-sm { min-height: 14px; margin-bottom: 2px; font: 500 11px 'JetBrains Mono', ui-monospace, monospace; color: #7c3aed; letter-spacing: 0.03em; }
.cx-title { font-size: 18px; font-weight: 700; letter-spacing: -0.02em; color: #f5f5f7; }
.cx-subtitle { display: flex; align-items: center; gap: 7px; margin-top: 3px; font-size: 11.5px; color: #85859a; }
.cx-online { width: 7px; height: 7px; border-radius: 50%; background: #34d399; box-shadow: 0 0 10px #34d399; animation: cx-pulse 2s ease-in-out infinite; }
@keyframes cx-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.4; } }

.cx-header-actions { display: flex; gap: 8px; }
.cx-btn {
    display: inline-flex; align-items: center; gap: 7px; padding: 9px 14px; border-radius: 10px;
    font: 500 12.5px 'Inter', sans-serif; white-space: nowrap; cursor: pointer; border: 1px solid transparent;
    transition: transform 0.15s ease, box-shadow 0.25s ease, background 0.2s ease, border-color 0.2s ease;
}
.cx-btn:hover { transform: translateY(-1px); }
.cx-btn-ghost { color: #c4b5fd; background: rgba(124,58,237,0.1); border-color: rgba(124,58,237,0.4); }
.cx-btn-ghost:hover { background: rgba(124,58,237,0.22); border-color: rgba(167,139,250,0.7); color: #f5f3ff; }
.cx-btn-primary { color: #fff; background: linear-gradient(90deg, #7c3aed, #2563eb, #06b6d4); background-size: 200% auto; box-shadow: 0 10px 26px -12px rgba(124,58,237,0.8); transition: background-position 0.5s ease, transform 0.15s ease, box-shadow 0.25s ease; }
.cx-btn-primary:hover { background-position: 100% center; box-shadow: 0 14px 30px -10px rgba(124,58,237,0.9); }

/* ---------- segmented tabs ---------- */
.cx-tabs {
    --cx-i: 0;
    position: relative; flex-shrink: 0; display: grid; grid-template-columns: repeat(3, 1fr);
    margin: 14px 22px 0; padding: 4px; border-radius: 12px;
    background: rgba(255,255,255,0.035); border: 1px solid rgba(255,255,255,0.08);
}
.cx-tab-glider {
    position: absolute; top: 4px; bottom: 4px; left: 4px; width: calc((100% - 8px) / 3); border-radius: 9px;
    background: linear-gradient(90deg, rgba(124,58,237,0.36), rgba(37,99,235,0.2));
    border: 1px solid rgba(124,58,237,0.45); box-shadow: 0 0 22px -8px rgba(124,58,237,0.7);
    transform: translateX(calc(var(--cx-i) * 100%)); transition: transform 0.35s cubic-bezier(0.16,1,0.3,1);
}
.cx-tab {
    position: relative; z-index: 1; display: flex; align-items: center; justify-content: center; gap: 8px;
    padding: 10px 8px; border: 0; border-radius: 9px; background: transparent; cursor: pointer;
    font: 500 12.5px 'Inter', sans-serif; color: rgba(255,255,255,0.55); transition: color 0.2s ease;
}
.cx-tab:hover { color: #f5f5f7; }
.cx-tab.is-active { color: #fff; }
.cx-tab.is-active svg { color: #c4b5fd; }

/* ---------- messages ---------- */
.cx-messages {
    flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain;
    padding: 26px clamp(16px, 5%, 65px);
    scrollbar-width: thin; scrollbar-color: rgba(167,139,250,0.4) transparent;
}
.cx-messages::-webkit-scrollbar, .cx-content-scroll::-webkit-scrollbar { width: 7px; }
.cx-messages::-webkit-scrollbar-thumb, .cx-content-scroll::-webkit-scrollbar-thumb { background: rgba(167,139,250,0.28); border-radius: 20px; }
.cx-messages::-webkit-scrollbar-thumb:hover, .cx-content-scroll::-webkit-scrollbar-thumb:hover { background: rgba(167,139,250,0.65); }

.cx-welcome { max-width: 680px; margin: 34px auto 20px; text-align: center; }
.cx-orb {
    display: grid; place-items: center; width: 72px; height: 72px; margin: 0 auto 22px; border-radius: 22px; color: #ddd6fe;
    background: radial-gradient(circle at 30% 20%, rgba(167,139,250,0.32), rgba(37,99,235,0.14));
    border: 1px solid rgba(167,139,250,0.35); box-shadow: 0 0 46px -14px rgba(139,92,246,0.9);
    animation: cx-float 5s ease-in-out infinite;
}
@keyframes cx-float { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-6px); } }
.cx-eyebrow { font: 500 12px 'JetBrains Mono', ui-monospace, monospace; color: #7c3aed; letter-spacing: 0.04em; }
.cx-welcome h2 { margin: 12px 0; font-size: clamp(24px, 3vw, 32px); font-weight: 700; letter-spacing: -0.03em; color: #f5f5f7; }
.cx-welcome-text { font-size: 13.5px; line-height: 1.7; color: rgba(255,255,255,0.55); }

.cx-suggestions { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin-top: 28px; text-align: left; }
.cx-spot {
    --mx: 50%; --my: 50%;
    position: relative; overflow: hidden; border-radius: 14px;
    background: rgba(17,20,33,0.72); border: 1px solid rgba(255,255,255,0.08);
    transition: transform 0.25s ease, box-shadow 0.25s ease, background 0.2s ease;
    animation: cx-rise 0.6s cubic-bezier(0.16,1,0.3,1) both;
}
.cx-spot::after {
    content: ""; position: absolute; inset: 0; border-radius: inherit; pointer-events: none;
    background: radial-gradient(260px circle at var(--mx) var(--my), rgba(167,139,250,0.14), transparent 60%);
    opacity: 0; transition: opacity 0.3s ease;
}
.cx-spot::before {
    content: ""; position: absolute; inset: 0; border-radius: inherit; padding: 1px; pointer-events: none; z-index: 2;
    background: radial-gradient(220px circle at var(--mx) var(--my), rgba(124,58,237,0.95), rgba(6,182,212,0.55) 40%, transparent 70%);
    -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
    -webkit-mask-composite: xor;
    mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0);
    opacity: 0; transition: opacity 0.3s ease;
}
.cx-spot:hover:not(:disabled) { transform: translateY(-2px); }
.cx-spot:hover:not(:disabled)::before, .cx-spot:hover:not(:disabled)::after { opacity: 1; }

.cx-suggestion {
    display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 68px; padding: 14px 16px;
    color: #c8c8d6; text-align: left; font: 500 13px/1.5 'Inter', sans-serif; cursor: pointer;
}
.cx-suggestion > * { position: relative; z-index: 1; }
.cx-suggestion svg { flex-shrink: 0; color: #a78bfa; transition: transform 0.2s ease, color 0.2s ease; }
.cx-suggestion:hover:not(:disabled) svg { transform: translate(3px, -3px); color: #22d3ee; }
.cx-suggestion:disabled { opacity: 0.6; cursor: not-allowed; }

.cx-message { display: flex; gap: 12px; max-width: 860px; margin: 0 auto 22px; animation: cx-msg 0.4s cubic-bezier(0.16,1,0.3,1) both; }
.cx-message.user { flex-direction: row-reverse; }
@keyframes cx-msg { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: translateY(0); } }

.cx-avatar {
    display: grid; place-items: center; flex-shrink: 0; width: 34px; height: 34px; border-radius: 11px;
    font-size: 13px; font-weight: 700; color: #c4b5fd; background: rgba(139,92,246,0.15); border: 1px solid rgba(139,92,246,0.3);
}
.cx-message.user .cx-avatar { color: #fff; background: linear-gradient(135deg, #7c3aed, #2563eb); border-color: transparent; box-shadow: 0 0 18px -4px rgba(124,58,237,0.8); }

.cx-bubble {
    position: relative; max-width: min(86%, 700px); padding: 13px 16px; border-radius: 14px;
    background: rgba(255,255,255,0.045); border: 1px solid rgba(255,255,255,0.08);
    color: #d8d8e3; font-size: 13.5px; line-height: 1.75; white-space: pre-wrap; overflow-wrap: anywhere;
}
.cx-message.user .cx-bubble { color: #e0e7ff; background: linear-gradient(135deg, rgba(124,58,237,0.2), rgba(37,99,235,0.14)); border-color: rgba(129,140,248,0.25); border-top-right-radius: 4px; }
.cx-message.assistant .cx-bubble { border-top-left-radius: 4px; }
.cx-bubble.assistant-bubble { white-space: normal; min-width: 0; }

.cx-copy {
    display: inline-flex; align-items: center; gap: 6px; margin-top: 10px; padding: 4px 9px; border-radius: 8px;
    font: 500 11px 'Inter', sans-serif; color: rgba(255,255,255,0.45); background: transparent;
    border: 1px solid rgba(255,255,255,0.08); cursor: pointer; opacity: 0; transition: all 0.2s ease;
}
.cx-bubble:hover .cx-copy, .cx-copy:focus-visible { opacity: 1; }
.cx-copy:hover { color: #c4b5fd; border-color: rgba(167,139,250,0.5); background: rgba(124,58,237,0.12); }
@media (hover: none) { .cx-copy { opacity: 1; } }

.cx-sources { margin-top: 12px; padding-top: 10px; border-top: 1px solid rgba(255,255,255,0.08); font-size: 11.5px; color: #a5b4fc; }
.cx-sources strong { display: inline-flex; align-items: center; gap: 6px; font-weight: 600; }
.cx-sources div { margin-top: 5px; color: #9292a6; font-family: 'JetBrains Mono', monospace; font-size: 11px; }

.cx-typing {
    display: inline-flex; align-items: center; gap: 6px; padding: 13px 16px; border-radius: 14px; border-top-left-radius: 4px;
    background: rgba(255,255,255,0.045); border: 1px solid rgba(255,255,255,0.08);
}
.cx-dot { width: 6px; height: 6px; border-radius: 50%; background: #a78bfa; animation: cx-bounce 1.2s ease-in-out infinite; }
.cx-dot:nth-child(2) { animation-delay: 0.15s; background: #60a5fa; }
.cx-dot:nth-child(3) { animation-delay: 0.3s; background: #22d3ee; }
@keyframes cx-bounce { 0%, 80%, 100% { transform: translateY(0); opacity: 0.5; } 40% { transform: translateY(-5px); opacity: 1; } }
.cx-typing-text { margin-left: 8px; font: 11.5px 'JetBrains Mono', monospace; color: #a78bfa; }

.cx-error {
    flex-shrink: 0; display: flex; align-items: center; gap: 9px; margin: 0 22px 10px; padding: 10px 13px; border-radius: 10px;
    font-size: 12.5px; color: #fca5a5; background: rgba(248,113,113,0.08); border: 1px solid rgba(248,113,113,0.25);
    animation: cx-shake 0.4s ease;
}
@keyframes cx-shake { 0%, 100% { transform: translateX(0); } 25% { transform: translateX(-4px); } 75% { transform: translateX(4px); } }

/* ---------- composer ---------- */
.cx-composer { flex-shrink: 0; padding: 14px 20px 16px; border-top: 1px solid rgba(255,255,255,0.07); background: rgba(10,12,23,0.5); }
.cx-input-wrap {
    display: flex; align-items: flex-end; gap: 10px; max-width: 900px; margin: 0 auto; padding: 9px 10px 9px 15px; border-radius: 14px;
    background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.1);
    transition: border-color 0.2s ease, box-shadow 0.2s ease, background 0.2s ease;
}
.cx-input-wrap:focus-within { border-color: #7c3aed; background: rgba(124,58,237,0.06); box-shadow: 0 0 0 3px rgba(124,58,237,0.18); }
.cx-input { flex: 1; min-width: 0; max-height: 130px; resize: vertical; border: 0; outline: 0; background: transparent; color: #f1f1f3; font: 13.5px/1.6 'Inter', sans-serif; }
.cx-input::placeholder { color: rgba(255,255,255,0.3); }
.cx-send {
    display: grid; place-items: center; width: 38px; height: 38px; flex-shrink: 0; border: 0; border-radius: 11px; color: #fff; cursor: pointer;
    background: linear-gradient(90deg, #7c3aed, #2563eb, #06b6d4); background-size: 200% auto;
    box-shadow: 0 10px 24px -12px rgba(124,58,237,0.9);
    transition: background-position 0.5s ease, transform 0.15s ease, opacity 0.2s ease;
}
.cx-send:hover:not(:disabled) { background-position: 100% center; transform: translateY(-2px); }
.cx-send:disabled { opacity: 0.4; cursor: not-allowed; box-shadow: none; }

.cx-composer-foot { display: flex; align-items: center; justify-content: space-between; max-width: 900px; margin: 8px auto 0; padding: 0 4px; }
.cx-hint { display: inline-flex; align-items: center; gap: 6px; font: 11px 'JetBrains Mono', monospace; color: rgba(255,255,255,0.3); }
.cx-count { font: 11px 'JetBrains Mono', monospace; color: rgba(255,255,255,0.3); transition: color 0.2s ease; }
.cx-count.is-near { color: #fbbf24; }
.cx-disclaimer { margin-top: 8px; text-align: center; font-size: 10.5px; color: #66667a; }

/* ---------- history drawer ---------- */
.cx-backdrop { position: absolute; inset: 0; z-index: 9; background: rgba(6,8,16,0.5); backdrop-filter: blur(2px); animation: cx-fade 0.2s ease both; }
@keyframes cx-fade { from { opacity: 0; } to { opacity: 1; } }
.cx-history {
    position: absolute; z-index: 10; top: 0; bottom: 0; left: 0; width: 290px; padding: 16px; overflow-y: auto;
    background: rgba(17,20,33,0.97); border-right: 1px solid rgba(167,139,250,0.2);
    box-shadow: 12px 0 40px rgba(0,0,0,0.4), 0 0 50px -20px rgba(124,58,237,0.5);
    animation: cx-slide 0.3s cubic-bezier(0.16,1,0.3,1) both;
}
@keyframes cx-slide { from { transform: translateX(-100%); } to { transform: translateX(0); } }
.cx-history-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 16px; font-size: 12.5px; color: #e5e7eb; }
.cx-prompt { color: #7c3aed; font-family: 'JetBrains Mono', monospace; }
.cx-icon-btn, .cx-history-delete { display: grid; place-items: center; width: 28px; height: 28px; border: 0; border-radius: 8px; background: transparent; color: #85859a; cursor: pointer; transition: all 0.2s ease; }
.cx-icon-btn:hover { color: #f5f5f7; background: rgba(255,255,255,0.07); }
.cx-history-item { display: flex; align-items: center; gap: 4px; margin-bottom: 6px; padding: 3px 5px 3px 8px; border-radius: 10px; border: 1px solid transparent; transition: all 0.2s ease; }
.cx-history-item:hover { background: rgba(139,92,246,0.1); }
.cx-history-item.is-active { background: linear-gradient(90deg, rgba(124,58,237,0.28), rgba(37,99,235,0.12)); border-color: rgba(124,58,237,0.4); }
.cx-history-title { flex: 1; min-width: 0; padding: 8px 2px; overflow: hidden; border: 0; background: transparent; color: #c7c7d5; text-align: left; text-overflow: ellipsis; white-space: nowrap; font: 12px 'Inter', sans-serif; cursor: pointer; }
.cx-history-delete { width: 26px; height: 26px; opacity: 0.6; }
.cx-history-item:hover .cx-history-delete { opacity: 1; }
.cx-history-delete:hover { color: #fb7185; background: rgba(251,113,133,0.12); }
.cx-history-empty { font-size: 12px; color: #85859a; }

/* ---------- embedded tabs (quiz / insights) ---------- */
.cx-content-scroll {
    flex: 1; min-height: 0; overflow-x: hidden; overflow-y: auto; padding: 24px 28px 32px; overscroll-behavior: contain;
    scrollbar-width: thin; scrollbar-color: rgba(167,139,250,0.4) transparent;
}
.cx-content-scroll { scroll-behavior: smooth; }

/* ---------- markdown ---------- */
.cx-md { color: #d8d8e3; font-size: 13.5px; line-height: 1.85; overflow-wrap: anywhere; }
.cx-md > :first-child { margin-top: 0; }
.cx-md > :last-child { margin-bottom: 0; }
.cx-md p { margin: 8px 0 12px; }
.cx-md h1, .cx-md h2, .cx-md h3 { margin: 20px 0 10px; color: #f5f5f7; font-weight: 700; line-height: 1.4; }
.cx-md h1 { font-size: 20px; }
.cx-md h2 { font-size: 17px; }
.cx-md h3 { font-size: 15px; }
.cx-md h2::before, .cx-md h3::before { content: "> "; color: #7c3aed; font-family: 'JetBrains Mono', monospace; font-weight: 500; }
.cx-md strong { color: #fff; font-weight: 700; }
.cx-md ul, .cx-md ol { padding-left: 23px; margin: 10px 0 14px; }
.cx-md li { margin: 5px 0; }
.cx-md li::marker { color: #7c3aed; }
.cx-md a { color: #a78bfa; text-decoration: underline; text-underline-offset: 3px; }
.cx-md hr { border: 0; border-top: 1px solid rgba(255,255,255,0.12); margin: 18px 0; }
.cx-md blockquote { margin: 14px 0; padding: 8px 14px; color: #a5a5b8; background: rgba(139,92,246,0.06); border-left: 3px solid #8b5cf6; border-radius: 0 8px 8px 0; }
.cx-md code { padding: 2px 6px; border-radius: 5px; font: 12px 'JetBrains Mono', monospace; color: #c4b5fd; background: rgba(139,92,246,0.13); }
.cx-md pre { margin: 14px 0; padding: 14px; overflow-x: auto; background: #090c18; border: 1px solid rgba(255,255,255,0.08); border-radius: 10px; }
.cx-md pre code { padding: 0; color: #d1d5db; background: transparent; }
.cx-md table { display: block; width: 100%; overflow-x: auto; margin: 16px 0; border-collapse: separate; border-spacing: 0; font-size: 12.5px; border: 1px solid rgba(255,255,255,0.1); border-radius: 10px; }
.cx-md th, .cx-md td { padding: 10px 12px; text-align: left; white-space: nowrap; border-bottom: 1px solid rgba(255,255,255,0.07); }
.cx-md th { color: #ddd6fe; background: rgba(139,92,246,0.12); }
.cx-md tr:last-child td { border-bottom: none; }

/* ---------- toast ---------- */
.cx-toast {
    position: fixed; top: 22px; left: 50%; z-index: 60; transform: translateX(-50%);
    display: inline-flex; align-items: center; gap: 9px; max-width: calc(100% - 32px); padding: 11px 18px; border-radius: 12px;
    font-size: 13px; font-weight: 500; color: #6ee7b7; background: rgba(12,28,26,0.94); border: 1px solid rgba(52,211,153,0.35);
    backdrop-filter: blur(14px); box-shadow: 0 18px 40px -16px rgba(0,0,0,0.8);
    animation: cx-toast 0.4s cubic-bezier(0.16,1,0.3,1) both;
}
@keyframes cx-toast { from { opacity: 0; top: 4px; } to { opacity: 1; top: 22px; } }

/* ---------- responsive ---------- */
@media (max-width: 860px) {
    .cx-root { height: calc(100vh - 90px); min-height: 560px; border-radius: 16px; }
    .cx-content-scroll { padding: 18px; }
}
@media (max-width: 650px) {
    .cx-header { padding: 14px; }
    .cx-btn span { display: none; }
    .cx-btn { padding: 9px 11px; }
    .cx-tabs { margin: 12px 14px 0; }
    .cx-tab { flex-direction: column; gap: 4px; padding: 8px 4px; font-size: 11px; }
    .cx-tab span { text-align: center; line-height: 1.2; }
    .cx-suggestions { grid-template-columns: 1fr; }
    .cx-welcome { margin-top: 18px; }
    .cx-messages { padding: 20px 14px; }
    .cx-bubble { max-width: 90%; }
    .cx-composer { padding: 12px 12px 14px; }
    .cx-hint { display: none; }
    .cx-history { width: min(290px, 86%); }
    .cx-error { margin: 0 14px 10px; }
}
@media (max-width: 480px) { .cx-content-scroll { padding: 14px; } }

@media (prefers-reduced-motion: reduce) {
    .cx-root, .cx-spot, .cx-message, .cx-error, .cx-toast, .cx-history, .cx-backdrop { animation: none; }
    .cx-grad, .cx-cursor, .cx-online, .cx-orb, .cx-dot { animation: none; }
    .cx-tab-glider { transition: none; }
    .cx-spot:hover:not(:disabled), .cx-btn:hover, .cx-send:hover:not(:disabled) { transform: none; }
    .cx-content-scroll { scroll-behavior: auto; }
}
`;