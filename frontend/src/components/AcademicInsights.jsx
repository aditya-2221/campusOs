import { useEffect, useRef, useState } from "react";
import { sendAIMessage } from "../services/aiService";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";
import {
    CalendarCheck,
    Target,
    Trophy,
    BookOpen,
    Copy,
    Check,
    RefreshCw,
    Sparkles,
    ArrowUpRight,
    AlertTriangle
} from "lucide-react";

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

/* ---------- presentation-only lookups ---------- */

const INSIGHT_META = {
    attendance: { Icon: CalendarCheck, tone: "violet", cmd: "$ run --attendance" },
    marks: { Icon: Target, tone: "blue", cmd: "$ run --marks" },
    grades: { Icon: Trophy, tone: "amber", cmd: "$ run --grades" },
    courses: { Icon: BookOpen, tone: "cyan", cmd: "$ run --courses" }
};

const LOADING_STEPS = [
    "fetching synced records",
    "crunching the numbers",
    "writing your report"
];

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
            {!done && <span className="in-cursor">▍</span>}
        </>
    );
};

export default function AcademicInsights() {
    const [activeInsight, setActiveInsight] = useState(null);
    const [loading, setLoading] = useState(false);
    const [response, setResponse] = useState("");
    const [error, setError] = useState("");

    // UI-only state.
    const [step, setStep] = useState(0);
    const [copied, setCopied] = useState(false);
    const [toast, setToast] = useState("");

    const rootRef = useRef(null);
    const resultRef = useRef(null);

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

    const activeItem = insightOptions.find((item) => item.id === activeInsight);

    // Cursor spotlight on cards.
    useEffect(() => {
        const root = rootRef.current;
        if (!root) return undefined;

        const handleMove = (event) => {
            const card = event.target.closest
                ? event.target.closest(".in-spot")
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

    // Cycle the loading checklist.
    useEffect(() => {
        if (!loading) {
            setStep(0);
            return undefined;
        }

        const timer = setInterval(
            () => setStep((s) => Math.min(s + 1, LOADING_STEPS.length - 1)),
            1600
        );

        return () => clearInterval(timer);
    }, [loading]);

    // Auto-dismiss toast.
    useEffect(() => {
        if (!toast) return undefined;
        const timer = setTimeout(() => setToast(""), 2400);
        return () => clearTimeout(timer);
    }, [toast]);

    // Bring the report into view once it is ready.
    useEffect(() => {
        if ((loading || response || error) && resultRef.current) {
            resultRef.current.scrollIntoView({
                behavior: prefersReducedMotion() ? "auto" : "smooth",
                block: "nearest"
            });
        }
    }, [loading, response, error]);

    const handleCopy = async () => {
        try {
            await navigator.clipboard.writeText(response);
            setCopied(true);
            setToast("Report copied to clipboard");
            setTimeout(() => setCopied(false), 1800);
        } catch {
            setToast("Couldn't copy — select the text manually");
        }
    };

    return (
        <div className="in-root" ref={rootRef}>
            {toast && (
                <div className="in-toast" role="status" key={toast}>
                    <Check size={15} />
                    <span>{toast}</span>
                </div>
            )}

            {/* Header */}
            <header className="in-head">
                <p className="in-eyebrow">
                    <TypedText text="// academic insights" />
                </p>
                <h2 className="in-title">
                    <span className="in-grad">Academic</span> Insights
                </h2>
                <p className="in-sub">
                    Understand your academic performance using your synced records.
                </p>
            </header>

            {/* Insight Cards */}
            <div className="in-grid">
                {insightOptions.map((item, index) => {
                    const meta = INSIGHT_META[item.id];
                    const Icon = meta.Icon;
                    const isActive = activeInsight === item.id;

                    return (
                        <button
                            key={item.id}
                            type="button"
                            onClick={() => loadInsight(item)}
                            disabled={loading}
                            style={{ animationDelay: `${index * 70}ms` }}
                            aria-pressed={isActive}
                            className={`in-card in-spot in-tone-${meta.tone} ${isActive ? "is-active" : ""}`}
                        >
                            <span className="in-card-top">
                                <span className="in-icon">
                                    <Icon size={22} />
                                </span>
                                {isActive && (
                                    <span className="in-live">
                                        <span className="in-live-dot" />
                                        {loading ? "running" : "loaded"}
                                    </span>
                                )}
                            </span>

                            <h3>{item.title}</h3>
                            <p>{item.description}</p>

                            <span className="in-action">
                                <span className="in-cmd">{meta.cmd}</span>
                                <ArrowUpRight size={15} />
                            </span>
                        </button>
                    );
                })}
            </div>

            <div ref={resultRef} className="in-result-anchor">
                {/* Loading */}
                {loading && (
                    <div className="in-result in-spot in-loading-card" role="status">
                        <div className="in-loading-head">
                            <div className="in-spinner" />
                            <div>
                                <h3>Analyzing your academic data</h3>
                                <p>CampusOS AI is reviewing your academic records...</p>
                            </div>
                        </div>

                        <ul className="in-steps">
                            {LOADING_STEPS.map((label, i) => (
                                <li
                                    key={label}
                                    className={
                                        i < step ? "is-done" : i === step ? "is-now" : ""
                                    }
                                >
                                    <span className="in-step-mark">
                                        {i < step ? <Check size={12} /> : ">"}
                                    </span>
                                    {label}
                                </li>
                            ))}
                        </ul>

                        <div className="in-skeleton" aria-hidden="true">
                            <span style={{ width: "92%" }} />
                            <span style={{ width: "78%" }} />
                            <span style={{ width: "86%" }} />
                            <span style={{ width: "54%" }} />
                        </div>
                    </div>
                )}

                {/* Error */}
                {error && (
                    <div className="in-error" role="alert">
                        <AlertTriangle size={18} />
                        <p>{error}</p>
                        {activeItem && (
                            <button
                                type="button"
                                className="in-btn in-btn-ghost"
                                onClick={() => loadInsight(activeItem)}
                                disabled={loading}
                            >
                                <RefreshCw size={14} />
                                Retry
                            </button>
                        )}
                    </div>
                )}

                {/* AI Response */}
                {!loading && response && (
                    <div className="in-result in-spot in-report" key={`${activeInsight}-${response.length}`}>
                        <div className="in-report-head">
                            <div>
                                <span className="in-label">// your academic report</span>
                                <h3>
                                    <span className="in-grad">{activeItem?.title}</span>
                                </h3>
                            </div>

                            <div className="in-report-actions">
                                <span className="in-badge">
                                    <Sparkles size={13} />
                                    AI Analysis
                                </span>

                                <button
                                    type="button"
                                    className="in-btn in-btn-ghost"
                                    onClick={handleCopy}
                                    aria-label="Copy report"
                                >
                                    {copied ? <Check size={14} /> : <Copy size={14} />}
                                    {copied ? "Copied" : "Copy"}
                                </button>

                                {activeItem && (
                                    <button
                                        type="button"
                                        className="in-btn in-btn-ghost"
                                        onClick={() => loadInsight(activeItem)}
                                        aria-label="Regenerate report"
                                    >
                                        <RefreshCw size={14} />
                                        Refresh
                                    </button>
                                )}
                            </div>
                        </div>

                        <div className="in-md">
                            <ReactMarkdown
                                remarkPlugins={[remarkGfm, remarkMath]}
                                rehypePlugins={[rehypeKatex]}
                            >
                                {response || ""}
                            </ReactMarkdown>
                        </div>
                    </div>
                )}
            </div>

            <style>{styles}</style>
        </div>
    );
}

const styles = `
.in-root {
    position: relative;
    display: flex; flex-direction: column; gap: 22px;
    width: 100%; max-width: 1200px; margin: 0 auto;
    color: #f1f1f3; font-family: 'Inter', 'Helvetica Neue', sans-serif;
}
.in-root *, .in-root *::before, .in-root *::after { box-sizing: border-box; }
.in-root h2, .in-root h3, .in-root p { margin: 0; }

/* ---------- heading ---------- */
.in-eyebrow { min-height: 16px; margin-bottom: 8px; font: 500 12.5px 'JetBrains Mono', ui-monospace, monospace; color: #7c3aed; letter-spacing: 0.02em; }
.in-cursor { display: inline-block; margin-left: 1px; color: #a78bfa; animation: in-blink 0.9s step-end infinite; }
@keyframes in-blink { 0%, 100% { opacity: 1; } 50% { opacity: 0; } }

.in-title { font-size: clamp(24px, 3vw, 30px); font-weight: 700; letter-spacing: -0.02em; color: #f5f5f7; }
.in-grad {
    background: linear-gradient(90deg, #a78bfa, #60a5fa, #22d3ee); background-size: 200% auto;
    -webkit-background-clip: text; background-clip: text; color: transparent;
    animation: in-shine 6s linear infinite;
}
@keyframes in-shine { to { background-position: 200% center; } }
.in-sub { margin-top: 8px; font-size: 14px; line-height: 1.6; color: rgba(255,255,255,0.55); }

/* ---------- spotlight glass card ---------- */
.in-spot {
    --mx: 50%; --my: 50%;
    position: relative; overflow: hidden; border-radius: 16px;
    background: rgba(17,20,33,0.72); border: 1px solid rgba(255,255,255,0.08);
    box-shadow: 0 0 0 1px rgba(124,58,237,0.06), 0 24px 50px -24px rgba(0,0,0,0.7);
    backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
    transition: transform 0.25s ease, box-shadow 0.25s ease, border-color 0.25s ease;
    animation: in-rise 0.6s cubic-bezier(0.16,1,0.3,1) both;
}
.in-spot::after {
    content: ""; position: absolute; inset: 0; border-radius: inherit; pointer-events: none;
    background: radial-gradient(300px circle at var(--mx) var(--my), rgba(167,139,250,0.13), transparent 60%);
    opacity: 0; transition: opacity 0.3s ease;
}
.in-spot::before {
    content: ""; position: absolute; inset: 0; border-radius: inherit; padding: 1px; pointer-events: none; z-index: 2;
    background: radial-gradient(240px circle at var(--mx) var(--my), rgba(124,58,237,0.95), rgba(6,182,212,0.55) 40%, transparent 70%);
    -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
    -webkit-mask-composite: xor;
    mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0);
    opacity: 0; transition: opacity 0.3s ease;
}
.in-spot:hover::before, .in-spot:hover::after { opacity: 1; }
@keyframes in-rise { from { opacity: 0; transform: translateY(22px) scale(0.98); } to { opacity: 1; transform: translateY(0) scale(1); } }

/* ---------- insight cards ---------- */
.in-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; }

.in-card {
    appearance: none; display: flex; flex-direction: column; gap: 8px; width: 100%;
    padding: 20px; text-align: left; color: inherit; font-family: inherit; cursor: pointer;
}
.in-card > * { position: relative; z-index: 1; }
.in-card:hover:not(:disabled) { transform: translateY(-3px); }
.in-card:disabled { cursor: progress; opacity: 0.75; }
.in-card:focus-visible { outline: 2px solid #7c3aed; outline-offset: 2px; }
.in-card h3 { margin-top: 10px; font-size: 16px; font-weight: 600; color: #f5f5f7; }
.in-card p { font-size: 13px; line-height: 1.6; color: rgba(255,255,255,0.55); }

.in-card-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.in-icon {
    display: grid; place-items: center; width: 46px; height: 46px; border-radius: 13px;
    border: 1px solid; transition: transform 0.25s ease, box-shadow 0.25s ease;
}
.in-card:hover:not(:disabled) .in-icon { transform: scale(1.08) rotate(-4deg); }
.in-tone-violet .in-icon { color: #a78bfa; background: rgba(124,58,237,0.14); border-color: rgba(124,58,237,0.32); }
.in-tone-blue .in-icon { color: #60a5fa; background: rgba(37,99,235,0.14); border-color: rgba(37,99,235,0.35); }
.in-tone-cyan .in-icon { color: #22d3ee; background: rgba(6,182,212,0.12); border-color: rgba(6,182,212,0.32); }
.in-tone-amber .in-icon { color: #fbbf24; background: rgba(251,191,36,0.1); border-color: rgba(251,191,36,0.32); }

.in-card.is-active {
    border-color: rgba(167,139,250,0.55);
    background: linear-gradient(145deg, rgba(124,58,237,0.16), transparent 70%), rgba(17,20,33,0.8);
    box-shadow: 0 0 0 1px rgba(124,58,237,0.3), 0 18px 40px -22px rgba(124,58,237,0.8);
}
.in-card.is-active .in-icon { box-shadow: 0 0 26px -6px currentColor; }

.in-live {
    display: inline-flex; align-items: center; gap: 6px; padding: 3px 9px; border-radius: 9999px;
    font: 500 10.5px 'JetBrains Mono', monospace; color: #6ee7b7;
    background: rgba(52,211,153,0.1); border: 1px solid rgba(52,211,153,0.3);
}
.in-live-dot { width: 6px; height: 6px; border-radius: 50%; background: #34d399; box-shadow: 0 0 8px #34d399; animation: in-pulse 1.6s ease-in-out infinite; }
@keyframes in-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.35; } }

.in-action {
    display: inline-flex; align-items: center; justify-content: space-between; gap: 8px;
    margin-top: auto; padding-top: 14px;
    font: 500 12px 'JetBrains Mono', ui-monospace, monospace; color: #a78bfa;
    transition: color 0.2s ease;
}
.in-action svg { transition: transform 0.2s ease; }
.in-card:hover:not(:disabled) .in-action { color: #22d3ee; }
.in-card:hover:not(:disabled) .in-action svg { transform: translate(3px, -3px); }

/* ---------- result panel ---------- */
.in-result-anchor { display: flex; flex-direction: column; gap: 14px; min-width: 0; scroll-margin-top: 90px; }
.in-result { padding: 24px; min-width: 0; }
.in-result > * { position: relative; z-index: 1; }

.in-report-head {
    display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; flex-wrap: wrap;
    padding-bottom: 18px; margin-bottom: 18px; border-bottom: 1px solid rgba(255,255,255,0.08);
}
.in-label { display: block; margin-bottom: 6px; font: 500 11.5px 'JetBrains Mono', monospace; color: #a78bfa; letter-spacing: 0.04em; }
.in-report-head h3 { font-size: 21px; font-weight: 700; letter-spacing: -0.02em; }
.in-report-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }

.in-badge {
    display: inline-flex; align-items: center; gap: 6px; padding: 7px 12px; border-radius: 9999px;
    font-size: 12px; color: #c4b5fd; background: rgba(139,92,246,0.12); border: 1px solid rgba(139,92,246,0.3);
}

.in-btn {
    display: inline-flex; align-items: center; gap: 7px; padding: 8px 12px; border-radius: 10px;
    font: 500 12.5px 'Inter', sans-serif; cursor: pointer; border: 1px solid; transition: all 0.2s ease;
}
.in-btn-ghost { color: #c4b5fd; background: rgba(124,58,237,0.1); border-color: rgba(124,58,237,0.4); }
.in-btn-ghost:hover:not(:disabled) { background: rgba(124,58,237,0.22); border-color: rgba(167,139,250,0.7); color: #f5f3ff; transform: translateY(-1px); }
.in-btn:disabled { opacity: 0.6; cursor: not-allowed; }

/* loading */
.in-loading-head { display: flex; align-items: center; gap: 16px; }
.in-loading-head h3 { font-size: 15px; font-weight: 600; color: #f5f5f7; }
.in-loading-head p { margin-top: 4px; font-size: 13px; color: rgba(255,255,255,0.55); }
.in-spinner { width: 26px; height: 26px; flex-shrink: 0; border-radius: 50%; border: 3px solid rgba(139,92,246,0.2); border-top-color: #a78bfa; animation: in-spin 0.8s linear infinite; }
@keyframes in-spin { to { transform: rotate(360deg); } }

.in-steps { display: flex; flex-direction: column; gap: 8px; margin: 20px 0 6px; padding: 0; list-style: none; font: 12.5px 'JetBrains Mono', monospace; color: rgba(255,255,255,0.35); }
.in-steps li { display: flex; align-items: center; gap: 10px; transition: color 0.3s ease; }
.in-steps li.is-now { color: #c4b5fd; }
.in-steps li.is-done { color: #6ee7b7; }
.in-step-mark { display: grid; place-items: center; width: 16px; color: #7c3aed; }
.in-steps li.is-done .in-step-mark { color: #34d399; }

.in-skeleton { display: flex; flex-direction: column; gap: 10px; margin-top: 18px; }
.in-skeleton span {
    display: block; height: 11px; border-radius: 6px;
    background: linear-gradient(90deg, rgba(255,255,255,0.05) 25%, rgba(167,139,250,0.18) 50%, rgba(255,255,255,0.05) 75%);
    background-size: 200% 100%; animation: in-shimmer 1.6s linear infinite;
}
@keyframes in-shimmer { to { background-position: -200% 0; } }

/* error */
.in-error {
    display: flex; align-items: center; gap: 12px; flex-wrap: wrap; padding: 14px 16px; border-radius: 12px;
    font-size: 13px; color: #fca5a5; background: rgba(248,113,113,0.07); border: 1px solid rgba(248,113,113,0.28);
    animation: in-shake 0.4s ease;
}
.in-error p { flex: 1; min-width: 180px; }
@keyframes in-shake { 0%, 100% { transform: translateX(0); } 25% { transform: translateX(-4px); } 75% { transform: translateX(4px); } }

/* ---------- markdown ---------- */
.in-md { color: #d1d5db; font-size: 14px; line-height: 1.8; overflow-wrap: anywhere; min-width: 0; }
.in-md > :first-child { margin-top: 0; }
.in-md h1, .in-md h2, .in-md h3, .in-md h4 { color: #f5f5f7; font-weight: 600; line-height: 1.35; margin: 22px 0 10px; }
.in-md h1 { font-size: 21px; }
.in-md h2 { font-size: 18px; }
.in-md h3 { font-size: 16px; }
.in-md h2::before, .in-md h3::before { content: "> "; color: #7c3aed; font-family: 'JetBrains Mono', monospace; font-weight: 500; }
.in-md p { margin: 10px 0; }
.in-md strong { color: #fff; font-weight: 600; }
.in-md ul, .in-md ol { padding-left: 24px; margin: 12px 0; }
.in-md li { margin: 6px 0; }
.in-md li::marker { color: #7c3aed; }
.in-md a { color: #a78bfa; text-decoration: underline; text-underline-offset: 3px; }
.in-md hr { border: 0; border-top: 1px solid rgba(255,255,255,0.1); margin: 20px 0; }
.in-md blockquote { margin: 14px 0; padding: 8px 14px; color: #a5a5b8; background: rgba(139,92,246,0.06); border-left: 3px solid #8b5cf6; border-radius: 0 8px 8px 0; }
.in-md code { padding: 2px 6px; border-radius: 5px; font: 12.5px 'JetBrains Mono', monospace; color: #c4b5fd; background: rgba(139,92,246,0.13); }
.in-md pre { margin: 14px 0; padding: 14px; overflow-x: auto; background: #090c18; border: 1px solid rgba(255,255,255,0.08); border-radius: 10px; }
.in-md pre code { padding: 0; color: #d1d5db; background: transparent; }
.in-md table {
    display: block; width: 100%; max-width: 100%; overflow-x: auto; margin: 18px 0;
    border-collapse: separate; border-spacing: 0; font-size: 13px;
    border: 1px solid rgba(255,255,255,0.1); border-radius: 12px;
}
.in-md th, .in-md td { padding: 10px 14px; text-align: left; white-space: nowrap; border-bottom: 1px solid rgba(255,255,255,0.07); }
.in-md th { color: #ddd6fe; font-weight: 600; background: rgba(139,92,246,0.12); }
.in-md tr:last-child td { border-bottom: none; }
.in-md tbody tr { transition: background 0.2s ease; }
.in-md tbody tr:hover { background: rgba(124,58,237,0.08); }

/* ---------- toast ---------- */
.in-toast {
    position: fixed; top: 22px; left: 50%; z-index: 60; transform: translateX(-50%);
    display: inline-flex; align-items: center; gap: 9px; max-width: calc(100% - 32px);
    padding: 11px 18px; border-radius: 12px; font-size: 13px; font-weight: 500;
    color: #6ee7b7; background: rgba(12,28,26,0.94); border: 1px solid rgba(52,211,153,0.35);
    backdrop-filter: blur(14px); box-shadow: 0 18px 40px -16px rgba(0,0,0,0.8);
    animation: in-toast 0.4s cubic-bezier(0.16,1,0.3,1) both;
}
@keyframes in-toast { from { opacity: 0; top: 4px; } to { opacity: 1; top: 22px; } }

/* ---------- responsive ---------- */
@media (max-width: 1100px) { .in-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 640px) {
    .in-grid { grid-template-columns: 1fr; gap: 10px; }
    .in-card { padding: 16px; }
    .in-result { padding: 16px; }
    .in-report-head { flex-direction: column; }
}

@media (prefers-reduced-motion: reduce) {
    .in-grad, .in-cursor, .in-live-dot, .in-skeleton span, .in-spinner { animation: none; }
    .in-spot, .in-error, .in-toast { animation: none; }
    .in-card:hover:not(:disabled), .in-btn:hover:not(:disabled) { transform: none; }
    .in-card:hover:not(:disabled) .in-icon, .in-card:hover:not(:disabled) .in-action svg { transform: none; }
}
`;