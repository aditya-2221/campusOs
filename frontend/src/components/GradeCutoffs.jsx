import { useEffect, useRef, useState } from "react";
import {
    Search,
    Share2,
    Copy,
    Check,
    X,
    Loader2,
    ShieldCheck,
    Users,
    TrendingDown,
    Sparkles,
    AlertTriangle
} from "lucide-react";
import api from "../services/api";

/* =====================================================
   Presentation-only helpers (prefix gc-)
   ===================================================== */

const SHARE_SUCCESS = "Shared anonymously. Thank you!";

const GRADE_TONE = {
    "A+": "violet", A: "violet",
    "B+": "blue", B: "blue",
    "C+": "cyan", C: "cyan",
    D: "amber", F: "rose"
};

const toneOf = (grade) => GRADE_TONE[grade] || "blue";

const num = (value) => (Number.isFinite(Number(value)) && value !== null && value !== "" ? Number(value) : null);

const pct = (value) => Math.min(100, Math.max(0, num(value) ?? 0));

const prefersReducedMotion = () =>
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Count-up, same behaviour as Dashboard.jsx.
const useCountUp = (target, duration = 900) => {
    const safeTarget = Number(target) || 0;
    const [value, setValue] = useState(0);

    useEffect(() => {
        if (prefersReducedMotion()) {
            setValue(safeTarget);
            return undefined;
        }
        let frame;
        const start = performance.now();
        const tick = (now) => {
            const progress = Math.min(1, (now - start) / duration);
            const eased = 1 - Math.pow(1 - progress, 3);
            setValue(progress >= 1 ? safeTarget : safeTarget * eased);
            if (progress < 1) frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(frame);
    }, [safeTarget, duration]);

    return Math.round(value);
};

const CountUp = ({ value }) => {
    const shown = useCountUp(value);
    return num(value) === null ? "—" : shown;
};

const TypedText = ({ text, speed = 32 }) => {
    const [count, setCount] = useState(prefersReducedMotion() ? text.length : 0);
    const done = count >= text.length;

    useEffect(() => {
        if (done) return undefined;
        const timer = setTimeout(() => setCount((c) => c + 1), speed);
        return () => clearTimeout(timer);
    }, [count, done, speed]);

    return (
        <>
            {text.slice(0, count)}
            <span className="gc-cursor">▍</span>
        </>
    );
};

// Small ring for the marks meter.
const Ring = ({ value }) => {
    const r = 30;
    const c = 2 * Math.PI * r;
    return (
        <svg className="gc-ring" viewBox="0 0 72 72" aria-hidden="true">
            <defs>
                <linearGradient id="gcRingGrad" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#a78bfa" />
                    <stop offset="55%" stopColor="#60a5fa" />
                    <stop offset="100%" stopColor="#22d3ee" />
                </linearGradient>
            </defs>
            <circle className="gc-ring-track" cx="36" cy="36" r={r} />
            <circle
                className="gc-ring-val"
                cx="36"
                cy="36"
                r={r}
                strokeDasharray={c}
                strokeDashoffset={c * (1 - pct(value) / 100)}
            />
        </svg>
    );
};

// Grade ladder: where each grade's safe score sits on 0-100.
const Ladder = ({ grades }) => (
    <div className="gc-ladder" aria-hidden="true">
        <div className="gc-ladder-track">
            {[0, 25, 50, 75, 100].map((tick) => (
                <span key={tick} className="gc-ladder-tick" style={{ left: `${tick}%` }}>
                    <i>{tick}</i>
                </span>
            ))}
            {grades.map((g, i) =>
                num(g.safe) === null ? null : (
                    <span
                        key={g.grade}
                        className={`gc-ladder-pin gc-t-${toneOf(g.grade)} ${i % 2 ? "is-low" : ""}`}
                        style={{ left: `${pct(g.safe)}%`, animationDelay: `${200 + i * 80}ms` }}
                    >
                        <b>{g.grade}</b>
                    </span>
                )
            )}
        </div>
    </div>
);

const GradeRow = ({ g, index }) => {
    const tone = toneOf(g.grade);
    const hasLowest = num(g.lowest) !== null;

    return (
        <div className="gc-row" style={{ animationDelay: `${index * 60}ms` }}>
            <span className={`gc-badge gc-t-${tone}`}>{g.grade}</span>

            <div className="gc-row-bar">
                <div
                    className="gc-bar"
                    role="img"
                    aria-label={`Safe score ${g.safe ?? "unknown"}, lowest seen ${g.lowest ?? "unknown"}`}
                >
                    <span className={`gc-bar-fill gc-f-${tone}`} style={{ width: `${pct(g.safe)}%` }} />
                    {hasLowest && <span className="gc-bar-low" style={{ left: `${pct(g.lowest)}%` }} />}
                </div>
            </div>

            <span className="gc-row-safe">
                <small>safe</small>
                <strong className={`gc-c-${tone}`}><CountUp value={g.safe} /></strong>
            </span>
            <span className="gc-row-low">
                <small>lowest</small>
                <span>{g.lowest ?? "—"}</span>
            </span>
            <span className="gc-row-n">
                <Users size={13} aria-hidden="true" />
                {g.students}
            </span>
        </div>
    );
};

export default function GradeCutoffs({ currentCourses = [] }) {
    const [mine, setMine] = useState([]);
    const [pick, setPick] = useState("");
    const [marks, setMarks] = useState("");
    const [code, setCode] = useState("");
    const [terms, setTerms] = useState(null);
    const [message, setMessage] = useState("");

    // UI-only state.
    const [searching, setSearching] = useState(false);
    const [sharing, setSharing] = useState(false);
    const [searchedCode, setSearchedCode] = useState("");
    const [autoRun, setAutoRun] = useState(false);
    const [copied, setCopied] = useState("");
    const inputRef = useRef(null);

    useEffect(() => {
        api.get("/marks/cutoffs/mine")
            .then((res) => setMine(res.data.data))
            .catch((error) => setMessage(`Could not load your courses (error ${error.response?.status ?? "network"}).`));
    }, []);

    const course = pick === "" ? null : mine[Number(pick)];

    const share = async () => {
        try {
            await api.post("/marks/cutoffs", { ...course, marks: marks === "" ? null : Number(marks) });
            setMessage("Shared anonymously. Thank you!");
        } catch (error) {
            setMessage(error.response?.data?.message || "Could not share. Try again.");
        }
    };

    const search = async () => {
        try {
            const res = await api.get("/marks/cutoffs", { params: { courseCode: code } });
            setTerms(res.data.data);
        } catch {
            setMessage("Could not search. Try again.");
        }
    };

    /* ---------- UI wrappers (call the original handlers unchanged) ---------- */

    const runSearch = async () => {
        if (searching) return;
        setSearching(true);
        setSearchedCode(code.trim());
        await search();
        setSearching(false);
    };

    const runShare = async () => {
        if (sharing) return;
        setSharing(true);
        await share();
        setSharing(false);
    };

    // Quick-pick chips fill the code, then search on the next render.
    useEffect(() => {
        if (!autoRun) return;
        setAutoRun(false);
        runSearch();
    }, [autoRun]);

    const isSuccess = message === SHARE_SUCCESS;

    // Success toasts dismiss themselves; errors stay until closed.
    useEffect(() => {
        if (!isSuccess) return undefined;
        const timer = setTimeout(() => setMessage(""), 4000);
        return () => clearTimeout(timer);
    }, [message, isSuccess]);

    useEffect(() => {
        if (!copied) return undefined;
        const timer = setTimeout(() => setCopied(""), 1800);
        return () => clearTimeout(timer);
    }, [copied]);

    const copyTerm = async (t) => {
        const lines = [
            `${searchedCode || "Course"} · ${t.term} (${plural(t.count, "report")})`,
            ...t.grades.map((g) => `${g.grade}: safe ${g.safe ?? "—"}, lowest ${g.lowest ?? "—"} (${g.students} students)`)
        ];
        try {
            await navigator.clipboard.writeText(lines.join("\n"));
            setCopied(t.term);
        } catch {
            // Clipboard blocked: nothing to do.
        }
    };

    // Quick picks: this semester's courses (from Dashboard), else your graded ones.
    const usingCurrent = currentCourses.length > 0;
    const uniqueCodes = [...new Set((usingCurrent ? currentCourses : mine).map((c) => c.courseCode).filter(Boolean))].slice(0, 8);
    const plural = (n, word) => `${n} ${word}${Number(n) === 1 ? "" : "s"}`;
    const totalReports = (terms || []).reduce((sum, t) => sum + (Number(t.count) || 0), 0);
    const previewMarks = course ? (course.syncedTotal === null ? num(marks) : num(course.syncedTotal)) : null;
    const canShare = Boolean(course) && !(course.syncedTotal === null && marks === "");

    return (
        <section className="gc-root">
            {/* ---------- toast ---------- */}
            {message && (
                <div className={`gc-toast ${isSuccess ? "is-ok" : "is-err"}`} role="status" key={message}>
                    {isSuccess ? <Check size={15} /> : <AlertTriangle size={15} />}
                    <span>{message}</span>
                    {!isSuccess && (
                        <button type="button" className="gc-toast-x" onClick={() => setMessage("")} aria-label="Dismiss">
                            <X size={14} />
                        </button>
                    )}
                </div>
            )}

            {/* ---------- hero: search ---------- */}
            <div className="gc-hero spot gc-card" style={{ animationDelay: "0ms" }}>
                <p className="gc-kicker"><TypedText text="$ cutoffs --lookup" /></p>
                <h2 className="gc-title"><span className="gc-grad">Safe score guide</span></h2>
                <p className="gc-lede">
                    Past marks and grades shared by students. Rough idea only; cutoffs change every term.
                </p>

                <div className="gc-search">
                    <span className="gc-search-prompt">&gt;</span>
                    <input
                        ref={inputRef}
                        className="gc-search-input"
                        placeholder="Course code"
                        aria-label="Course code"
                        value={code}
                        onChange={(e) => setCode(e.target.value)}
                        onKeyDown={(e) => { if (e.key === "Enter") runSearch(); }}
                    />
                    <button type="button" className="gc-btn" onClick={runSearch} disabled={searching}>
                        {searching ? <Loader2 size={16} className="gc-spin" /> : <Search size={16} />}
                        <span>Search</span>
                    </button>
                </div>

                {uniqueCodes.length > 0 && (
                    <div className="gc-quick">
                        <span className="gc-quick-label">{usingCurrent ? "This semester:" : "Your past courses:"}</span>
                        {uniqueCodes.map((c) => (
                            <button
                                key={c}
                                type="button"
                                className={`gc-chip ${searchedCode === c ? "is-on" : ""}`}
                                onClick={() => { setCode(c); setAutoRun(true); }}
                            >
                                {c}
                            </button>
                        ))}
                    </div>
                )}
            </div>

            <div className="gc-grid">
                {/* ---------- results ---------- */}
                <div className="gc-main">
                    {terms === null && !searching && (
                        <div className="gc-empty spot gc-card" style={{ animationDelay: "80ms" }}>
                            <Sparkles size={22} className="gc-empty-ic" />
                            <p className="gc-empty-title">Search a course code to see its safe scores</p>
                            <p className="gc-empty-text">
                                Each term shows the score that was safe for every grade, the lowest score seen
                                for it, and how many students reported it.
                            </p>
                        </div>
                    )}

                    {terms?.length === 0 && (
                        <div className="gc-empty spot gc-card">
                            <ShieldCheck size={22} className="gc-empty-ic" />
                            <p className="gc-empty-title">Not enough reports yet (at least 3 per term are needed).</p>
                            <p className="gc-empty-text">Took this course? Share your result to help unlock it.</p>
                        </div>
                    )}

                    {terms?.length > 0 && (
                        <p className="gc-sub">
                            {searchedCode || "Results"}: {plural(terms.length, "term")}, {plural(totalReports, "report")}
                        </p>
                    )}

                    {terms?.map((t, ti) => (
                        <article key={t.term} className="gc-term spot gc-card" style={{ animationDelay: `${ti * 90}ms` }}>
                            <header className="gc-term-head">
                                <div>
                                    <h3 className="gc-term-name">{t.term}</h3>
                                    <span className="gc-term-meta">
                                        <Users size={13} /> {plural(t.count, "report")}
                                    </span>
                                </div>
                                <button
                                    type="button"
                                    className={`gc-ghost ${copied === t.term ? "is-done" : ""}`}
                                    onClick={() => copyTerm(t)}
                                >
                                    {copied === t.term ? <Check size={14} /> : <Copy size={14} />}
                                    {copied === t.term ? "Copied" : "Copy"}
                                </button>
                            </header>

                            <Ladder grades={t.grades} />

                            <div className="gc-rows">
                                {t.grades.map((g, i) => <GradeRow key={g.grade} g={g} index={i} />)}
                            </div>

                            <div className="gc-legend">
                                <span><i className="gc-key-fill" /> safe score</span>
                                <span><i className="gc-key-low" /> lowest seen</span>
                            </div>
                        </article>
                    ))}
                </div>

                {/* ---------- share panel ---------- */}
                <aside className="gc-side">
                    <div className="gc-share spot gc-card" style={{ animationDelay: "140ms" }}>
                        <h3 className="gc-share-title"><Share2 size={17} /> Share your result</h3>
                        <p className="gc-share-text">Add a graded course to help others plan. Shared anonymously.</p>

                        <label className="gc-label" htmlFor="gc-course">pick a graded course</label>
                        <select
                            id="gc-course"
                            className="gc-field"
                            value={pick}
                            onChange={(e) => { setPick(e.target.value); setMarks(""); setMessage(""); }}
                        >
                            <option value="">Pick a graded course</option>
                            {mine.map((c, i) => (
                                <option key={i} value={i}>{c.courseCode} {c.courseName}, {c.semester} {c.academicYear}: {c.grade}</option>
                            ))}
                        </select>

                        {course && course.syncedTotal === null && (
                            <>
                                <label className="gc-label" htmlFor="gc-marks">total out of 100</label>
                                <div className="gc-marks">
                                    <input
                                        id="gc-marks"
                                        className="gc-field gc-marks-num"
                                        type="number"
                                        min="0"
                                        max="100"
                                        placeholder="Total out of 100"
                                        value={marks}
                                        onChange={(e) => setMarks(e.target.value)}
                                    />
                                    <input
                                        className="gc-range"
                                        type="range"
                                        min="0"
                                        max="100"
                                        aria-label="Total out of 100"
                                        value={marks === "" ? 0 : marks}
                                        onChange={(e) => setMarks(e.target.value)}
                                        style={{ "--gc-r": `${pct(marks)}%` }}
                                    />
                                </div>
                            </>
                        )}

                        {course && (
                            <div className="gc-preview" key={pick}>
                                <div className="gc-preview-ring">
                                    <Ring value={previewMarks} />
                                    <span>{previewMarks ?? "—"}</span>
                                </div>
                                <div className="gc-preview-text">
                                    <span className="gc-preview-label">Preview</span>
                                    <strong>{course.courseCode} · {course.semester} {course.academicYear}</strong>
                                    <span>
                                        Grade <b className={`gc-c-${toneOf(course.grade)}`}>{course.grade}</b>
                                        {course.syncedTotal !== null
                                            ? <> · Synced total: {course.syncedTotal}/100</>
                                            : <> · {marks === "" ? "enter your total" : `${marks}/100`}</>}
                                    </span>
                                </div>
                            </div>
                        )}

                        <button type="button" className="gc-btn gc-btn-wide" disabled={!canShare || sharing} onClick={runShare}>
                            {sharing ? <Loader2 size={16} className="gc-spin" /> : <Share2 size={16} />}
                            <span>{sharing ? "Sharing..." : "$ share --anonymous"}</span>
                        </button>

                        {mine.length === 0 && (
                            <p className="gc-note"><TrendingDown size={13} /> No graded courses found yet.</p>
                        )}
                    </div>
                </aside>
            </div>

            <style>{`
                .gc-root { display: flex; flex-direction: column; gap: 18px; font-family: 'Inter', 'Helvetica Neue', sans-serif; color: #f1f1f3; }
                .gc-root *, .gc-root *::before, .gc-root *::after { box-sizing: border-box; }

                /* cards build on Dashboard's .spot (glass + cursor spotlight border) */
                .gc-card { padding: 22px 24px; }
                .gc-card > * { position: relative; z-index: 1; }

                /* ---------- hero ---------- */
                .gc-hero {
                    padding: 28px 28px 24px;
                    background: radial-gradient(circle at 0% 0%, rgba(124,58,237,0.22), transparent 55%),
                                radial-gradient(circle at 100% 100%, rgba(6,182,212,0.12), transparent 55%),
                                rgba(17,20,33,0.8);
                    border-color: rgba(167,139,250,0.22);
                }
                .gc-kicker { margin: 0 0 10px; min-height: 16px; font: 500 12.5px 'JetBrains Mono', ui-monospace, monospace; color: #7c3aed; }
                .gc-cursor { margin-left: 1px; color: #a78bfa; animation: gc-blink 0.9s step-end infinite; }
                @keyframes gc-blink { 50% { opacity: 0; } }
                .gc-title { margin: 0 0 6px; font-size: clamp(24px, 3vw, 32px); font-weight: 700; letter-spacing: -0.02em; }
                .gc-grad {
                    background: linear-gradient(90deg, #a78bfa, #60a5fa, #22d3ee); background-size: 200% auto;
                    -webkit-background-clip: text; background-clip: text; color: transparent;
                    animation: gc-shine 6s linear infinite;
                }
                @keyframes gc-shine { to { background-position: 200% center; } }
                .gc-lede { margin: 0 0 20px; max-width: 60ch; font-size: 14px; line-height: 1.6; color: rgba(255,255,255,0.55); }

                .gc-search {
                    display: flex; align-items: center; gap: 10px; max-width: 620px; padding: 6px 6px 6px 16px;
                    border-radius: 14px; background: rgba(11,13,23,0.7); border: 1px solid rgba(255,255,255,0.1);
                    transition: border-color 0.2s ease, box-shadow 0.2s ease;
                }
                .gc-search:focus-within { border-color: #7c3aed; box-shadow: 0 0 0 3px rgba(124,58,237,0.2), 0 0 40px -12px rgba(124,58,237,0.6); }
                .gc-search-prompt { font: 600 15px 'JetBrains Mono', monospace; color: #7c3aed; }
                .gc-search-input {
                    flex: 1; min-width: 0; padding: 10px 0; background: transparent; border: none; outline: none;
                    color: #f5f5f7; font: 500 16px 'JetBrains Mono', ui-monospace, monospace; letter-spacing: 0.04em;
                }
                .gc-search-input::placeholder { color: rgba(255,255,255,0.28); letter-spacing: 0; }

                .gc-quick { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 14px; }
                .gc-quick-label { font-size: 12px; color: rgba(255,255,255,0.45); }
                .gc-chip {
                    padding: 5px 11px; border-radius: 9px; cursor: pointer;
                    font: 500 12px 'JetBrains Mono', monospace; color: #c4b5fd;
                    background: rgba(124,58,237,0.1); border: 1px solid rgba(124,58,237,0.3);
                    transition: transform 0.15s ease, background 0.2s ease, border-color 0.2s ease;
                }
                .gc-chip:hover { transform: translateY(-1px); background: rgba(124,58,237,0.2); border-color: rgba(167,139,250,0.6); }
                .gc-chip.is-on { color: #f5f5f7; background: linear-gradient(90deg, rgba(124,58,237,0.4), rgba(37,99,235,0.25)); }

                /* ---------- buttons ---------- */
                .gc-btn {
                    display: inline-flex; align-items: center; justify-content: center; gap: 8px;
                    padding: 11px 18px; border: none; border-radius: 10px; cursor: pointer; color: #fff;
                    font: 600 13px 'JetBrains Mono', ui-monospace, monospace;
                    background: linear-gradient(90deg, #7c3aed, #2563eb, #06b6d4); background-size: 200% auto;
                    transition: background-position 0.5s ease, transform 0.15s ease, opacity 0.2s ease;
                }
                .gc-btn:hover:not(:disabled) { background-position: 100% center; transform: translateY(-1px); }
                .gc-btn:disabled { opacity: 0.45; cursor: not-allowed; }
                .gc-btn:focus-visible, .gc-chip:focus-visible, .gc-ghost:focus-visible { outline: 2px solid #a78bfa; outline-offset: 2px; }
                .gc-btn-wide { width: 100%; margin-top: 16px; padding: 13px 18px; }
                .gc-spin { animation: gc-spin 0.8s linear infinite; }
                @keyframes gc-spin { to { transform: rotate(360deg); } }

                .gc-ghost {
                    display: inline-flex; align-items: center; gap: 6px; padding: 7px 11px; border-radius: 9px; cursor: pointer;
                    font: 500 12px 'Inter', sans-serif; color: #c4b5fd;
                    background: rgba(124,58,237,0.1); border: 1px solid rgba(124,58,237,0.3); transition: all 0.2s ease;
                }
                .gc-ghost:hover { background: rgba(124,58,237,0.22); }
                .gc-ghost.is-done { color: #6ee7b7; background: rgba(52,211,153,0.1); border-color: rgba(52,211,153,0.35); }

                /* ---------- layout ---------- */
                .gc-grid { display: grid; grid-template-columns: minmax(0, 1.65fr) minmax(290px, 1fr); gap: 18px; align-items: start; }
                .gc-main { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
                .gc-side { position: sticky; top: 88px; min-width: 0; }
                .gc-sub { margin: 2px 0 0; font: 500 12.5px 'JetBrains Mono', monospace; color: #8b8fa3; }
                .gc-sub::before { content: "> "; color: #7c3aed; }

                /* ---------- empty ---------- */
                .gc-empty { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 6px; padding: 38px 24px; border-style: dashed; border-color: rgba(167,139,250,0.3); }
                .gc-empty-ic { color: #a78bfa; margin-bottom: 6px; }
                .gc-empty-title { margin: 0; font-size: 15px; font-weight: 600; }
                .gc-empty-text { margin: 0; max-width: 46ch; font-size: 13px; line-height: 1.55; color: rgba(255,255,255,0.5); }

                /* ---------- term card ---------- */
                .gc-term-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; margin-bottom: 18px; }
                .gc-term-name { margin: 0 0 4px; font-size: 18px; font-weight: 700; letter-spacing: -0.01em; }
                .gc-term-meta { display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; color: rgba(255,255,255,0.5); }

                .gc-ladder { padding: 26px 4px 28px; margin-bottom: 8px; }
                .gc-ladder-track { position: relative; height: 4px; border-radius: 99px; background: linear-gradient(90deg, rgba(251,113,133,0.35), rgba(251,191,36,0.35), rgba(34,211,238,0.35), rgba(167,139,250,0.5)); }
                .gc-ladder-tick { position: absolute; top: 8px; transform: translateX(-50%); }
                .gc-ladder-tick i { font: normal 10px 'JetBrains Mono', monospace; color: rgba(255,255,255,0.3); }
                .gc-ladder-pin { position: absolute; top: 50%; width: 12px; height: 12px; margin: -6px 0 0 -6px; border-radius: 50%; background: currentColor; box-shadow: 0 0 0 3px #111421, 0 0 12px currentColor; animation: gc-pin 0.6s cubic-bezier(0.16,1,0.3,1) both; }
                .gc-ladder-pin b { position: absolute; bottom: 16px; left: 50%; transform: translateX(-50%); font: 700 11px 'JetBrains Mono', monospace; white-space: nowrap; }
                .gc-ladder-pin.is-low b { bottom: auto; top: 16px; }
                @keyframes gc-pin { from { opacity: 0; transform: scale(0); } }

                .gc-rows { display: flex; flex-direction: column; }
                .gc-row {
                    display: grid; grid-template-columns: 44px minmax(0, 1fr) 62px 62px 56px; gap: 14px; align-items: center;
                    padding: 11px 6px; border-radius: 10px; border-bottom: 1px solid rgba(255,255,255,0.05);
                    animation: gc-in 0.5s cubic-bezier(0.16,1,0.3,1) both; transition: background 0.2s ease;
                }
                .gc-row:last-child { border-bottom: none; }
                .gc-row:hover { background: rgba(255,255,255,0.03); }
                @keyframes gc-in { from { opacity: 0; transform: translateY(8px); } }

                .gc-badge { display: grid; place-items: center; height: 30px; border-radius: 8px; font: 700 13px 'JetBrains Mono', monospace; color: currentColor; background: color-mix(in srgb, currentColor 14%, transparent); border: 1px solid color-mix(in srgb, currentColor 35%, transparent); }
                .gc-bar { position: relative; height: 8px; border-radius: 99px; background: rgba(255,255,255,0.07); }
                .gc-bar-fill { display: block; height: 100%; border-radius: inherit; transform-origin: left; animation: gc-grow 1s cubic-bezier(0.16,1,0.3,1) both; }
                @keyframes gc-grow { from { transform: scaleX(0); } }
                .gc-bar-low { position: absolute; top: -4px; bottom: -4px; width: 2px; margin-left: -1px; border-radius: 2px; background: #f1f1f3; box-shadow: 0 0 8px rgba(255,255,255,0.7); }

                .gc-row-safe, .gc-row-low { display: flex; flex-direction: column; line-height: 1.15; }
                .gc-row-safe small, .gc-row-low small { font: 10.5px 'JetBrains Mono', monospace; color: rgba(255,255,255,0.38); }
                .gc-row-safe strong { font-size: 20px; font-weight: 700; font-variant-numeric: tabular-nums; }
                .gc-row-low span { font-size: 14px; color: rgba(255,255,255,0.7); font-variant-numeric: tabular-nums; }
                .gc-row-n { display: inline-flex; align-items: center; gap: 5px; justify-self: end; font-size: 12.5px; color: rgba(255,255,255,0.5); }

                .gc-legend { display: flex; gap: 16px; margin-top: 12px; font-size: 11px; color: rgba(255,255,255,0.4); }
                .gc-legend span { display: inline-flex; align-items: center; gap: 6px; }
                .gc-key-fill { width: 14px; height: 6px; border-radius: 3px; background: linear-gradient(90deg, #7c3aed, #22d3ee); }
                .gc-key-low { width: 2px; height: 10px; background: #f1f1f3; box-shadow: 0 0 6px rgba(255,255,255,0.7); }

                /* grade tones */
                .gc-t-violet, .gc-c-violet { color: #a78bfa; }
                .gc-t-blue, .gc-c-blue { color: #60a5fa; }
                .gc-t-cyan, .gc-c-cyan { color: #22d3ee; }
                .gc-t-amber, .gc-c-amber { color: #fbbf24; }
                .gc-t-rose, .gc-c-rose { color: #fb7185; }
                .gc-f-violet { background: linear-gradient(90deg, #7c3aed, #a78bfa); box-shadow: 0 0 14px -2px rgba(167,139,250,0.6); }
                .gc-f-blue { background: linear-gradient(90deg, #2563eb, #60a5fa); box-shadow: 0 0 14px -2px rgba(96,165,250,0.55); }
                .gc-f-cyan { background: linear-gradient(90deg, #0891b2, #22d3ee); box-shadow: 0 0 14px -2px rgba(34,211,238,0.55); }
                .gc-f-amber { background: linear-gradient(90deg, #d97706, #fbbf24); box-shadow: 0 0 14px -2px rgba(251,191,36,0.5); }
                .gc-f-rose { background: linear-gradient(90deg, #e11d48, #fb7185); box-shadow: 0 0 14px -2px rgba(251,113,133,0.5); }

                /* ---------- share panel ---------- */
                .gc-share-title { display: flex; align-items: center; gap: 10px; margin: 0 0 6px; font-size: 16px; font-weight: 600; }
                .gc-share-title svg { color: #a78bfa; }
                .gc-share-text { margin: 0 0 16px; font-size: 13px; line-height: 1.55; color: rgba(255,255,255,0.5); }
                .gc-label { display: block; margin: 12px 0 7px; font: 11.5px 'JetBrains Mono', monospace; color: #8b8fa3; }
                .gc-label::before { content: "> "; color: #7c3aed; }
                .gc-field {
                    width: 100%; max-width: 100%; padding: 11px 13px; border-radius: 10px; outline: none;
                    background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.09);
                    color: #f1f1f3; font: 14px 'Inter', sans-serif;
                    transition: border-color 0.2s ease, box-shadow 0.2s ease, background 0.2s ease;
                }
                .gc-field:focus { border-color: #7c3aed; background: rgba(124,58,237,0.06); box-shadow: 0 0 0 3px rgba(124,58,237,0.18); }
                .gc-field option { background: #111421; color: #f1f1f3; }

                .gc-marks { display: flex; align-items: center; gap: 12px; }
                .gc-marks-num { width: 96px; flex-shrink: 0; -moz-appearance: textfield; appearance: textfield; }
                .gc-marks-num::-webkit-inner-spin-button, .gc-marks-num::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }
                .gc-range { flex: 1; min-width: 0; height: 6px; border-radius: 99px; appearance: none; -webkit-appearance: none; cursor: pointer;
                    background: linear-gradient(90deg, #7c3aed, #22d3ee) 0 / var(--gc-r) 100% no-repeat, rgba(255,255,255,0.08); }
                .gc-range::-webkit-slider-thumb { -webkit-appearance: none; width: 18px; height: 18px; border-radius: 50%; background: #f5f5f7; box-shadow: 0 0 0 4px rgba(124,58,237,0.35), 0 0 14px rgba(124,58,237,0.8); transition: transform 0.15s ease; }
                .gc-range::-moz-range-thumb { width: 18px; height: 18px; border: none; border-radius: 50%; background: #f5f5f7; box-shadow: 0 0 0 4px rgba(124,58,237,0.35); }
                .gc-range:active::-webkit-slider-thumb { transform: scale(1.15); }
                .gc-range:focus-visible { outline: 2px solid #a78bfa; outline-offset: 4px; }

                .gc-preview {
                    display: flex; align-items: center; gap: 14px; margin-top: 16px; padding: 14px; border-radius: 12px;
                    background: rgba(124,58,237,0.07); border: 1px solid rgba(124,58,237,0.25);
                    animation: gc-in 0.45s cubic-bezier(0.16,1,0.3,1) both;
                }
                .gc-preview-ring { position: relative; width: 64px; height: 64px; flex-shrink: 0; display: grid; place-items: center; }
                .gc-preview-ring span { position: relative; font-size: 16px; font-weight: 700; font-variant-numeric: tabular-nums; }
                .gc-ring { position: absolute; inset: 0; transform: rotate(-90deg); }
                .gc-ring-track { fill: none; stroke: rgba(255,255,255,0.08); stroke-width: 6; }
                .gc-ring-val { fill: none; stroke: url(#gcRingGrad); stroke-width: 6; stroke-linecap: round; transition: stroke-dashoffset 0.6s cubic-bezier(0.16,1,0.3,1); filter: drop-shadow(0 0 5px rgba(96,165,250,0.55)); }
                .gc-preview-text { display: flex; flex-direction: column; gap: 3px; min-width: 0; font-size: 12.5px; color: rgba(255,255,255,0.6); }
                .gc-preview-text strong { font: 600 13px 'JetBrains Mono', monospace; color: #f5f5f7; overflow-wrap: anywhere; }
                .gc-preview-label { font: 10.5px 'JetBrains Mono', monospace; color: #a78bfa; }
                .gc-note { display: flex; align-items: center; gap: 6px; margin: 12px 0 0; font-size: 12px; color: rgba(255,255,255,0.45); }

                /* ---------- toast ---------- */
                .gc-toast {
                    position: fixed; top: 22px; left: 50%; z-index: 60; transform: translateX(-50%);
                    display: inline-flex; align-items: center; gap: 9px; max-width: calc(100% - 32px);
                    padding: 11px 16px; border-radius: 12px; font-size: 13px; font-weight: 500;
                    backdrop-filter: blur(14px); box-shadow: 0 18px 40px -16px rgba(0,0,0,0.8);
                    animation: gc-toast 0.4s cubic-bezier(0.16,1,0.3,1) both;
                }
                .gc-toast.is-ok { color: #6ee7b7; background: rgba(12,28,26,0.94); border: 1px solid rgba(52,211,153,0.35); }
                .gc-toast.is-err { color: #fda4af; background: rgba(34,14,20,0.94); border: 1px solid rgba(251,113,133,0.4); }
                .gc-toast-x { display: grid; place-items: center; margin-left: 4px; padding: 3px; border: none; border-radius: 6px; background: transparent; color: inherit; cursor: pointer; }
                .gc-toast-x:hover { background: rgba(255,255,255,0.08); }
                @keyframes gc-toast { from { opacity: 0; top: 4px; } to { opacity: 1; top: 22px; } }

                /* ---------- responsive ---------- */
                @media (max-width: 1100px) {
                    .gc-grid { grid-template-columns: 1fr; }
                    .gc-side { position: static; order: 2; }
                }
                @media (max-width: 640px) {
                    .gc-card { padding: 18px 16px; }
                    .gc-hero { padding: 22px 16px 18px; }
                    .gc-search { flex-wrap: wrap; padding: 6px 6px 6px 14px; }
                    .gc-search .gc-btn { flex: 1 0 100%; }
                    .gc-row { grid-template-columns: 40px minmax(0, 1fr) auto; row-gap: 8px; }
                    .gc-row-bar { grid-column: 1 / -1; order: 5; }
                    .gc-row-low { display: none; }
                    .gc-row-safe { flex-direction: row; align-items: baseline; gap: 6px; }
                }

                @media (prefers-reduced-motion: reduce) {
                    .gc-cursor, .gc-grad, .gc-spin, .gc-row, .gc-bar-fill, .gc-ladder-pin, .gc-preview, .gc-toast { animation: none; }
                    .gc-ring-val, .gc-chip, .gc-btn { transition: none; }
                }
            `}</style>
        </section>
    );
}