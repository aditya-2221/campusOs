import { useCallback, useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import {
    AlertTriangle,
    Check,
    Copy,
    Download,
    ExternalLink,
    GraduationCap,
    Laptop,
    Loader2,
    Monitor,
    Puzzle,
    RefreshCw,
    ShieldCheck,
    X
} from "lucide-react";

import { checkExtension } from "../services/extensionService";
import { restoreSession } from "../features/auth/authActions";

/* =====================================================
   Static content
   ===================================================== */

const PHASE = {
    check: {
        eyebrow: "// scanning for extension",
        title: "Checking CampusOS extension...",
        subtitle: "Looking for the CampusOS ARK extension in this browser.",
        chip: "scanning",
        tone: "blue"
    },
    missing: {
        eyebrow: "// extension not found",
        title: "Welcome to CampusOS",
        subtitle:
            "Install the CampusOS ARK extension first, then log in to the ARK portal in another tab. The extension connects your dashboard with ARK and syncs your attendance, grades and marks.",
        chip: "not detected",
        tone: "amber"
    },
    restore: {
        eyebrow: "// extension connected",
        title: "Restoring your session...",
        subtitle:
            "Extension found. Signing you back in. To sync attendance, grades and marks, keep a tab with ARK logged in open.",
        chip: "connected",
        tone: "green"
    }
};

const LOGS = {
    check: [
        { kind: "cmd", text: "$ campusos --find-extension" },
        { kind: "run", text: "> pinging extension" }
    ],
    missing: [
        { kind: "cmd", text: "$ campusos --find-extension" },
        { kind: "bad", text: "> no response from extension" },
        { kind: "dim", text: "> install it, log in to ark, then check again" }
    ],
    restore: [
        { kind: "cmd", text: "$ campusos --find-extension" },
        { kind: "ok", text: "> extension found" },
        { kind: "cmd", text: "$ campusos --restore-session" },
        { kind: "run", text: "> signing you in" }
    ]
};

const STEPS = [
    { id: "find", label: "find extension" },
    { id: "restore", label: "restore session" },
    { id: "open", label: "open dashboard" }
];

// How far the progress line is filled, by completed stages.
const RAIL_FILL = { check: 0, missing: 0, restore: 50 };

const stepState = (phase, index) => {
    if (phase === "check") return index === 0 ? "active" : "idle";
    if (phase === "missing") return index === 0 ? "blocked" : "idle";
    if (index === 0) return "done";
    return index === 1 ? "active" : "idle";
};

const EXTENSIONS_PAGE = "chrome://extensions";

const prefersReducedMotion = () =>
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* =====================================================
   Small pieces
   ===================================================== */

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
            {!done && <span className="eg-cursor">▍</span>}
        </>
    );
};

const StepIcon = ({ state }) => {
    if (state === "done") return <Check size={16} />;
    if (state === "active") return <Loader2 size={16} className="eg-spin" />;
    if (state === "blocked") return <AlertTriangle size={16} />;
    return <span className="eg-step-pip" />;
};

/* =====================================================
   Component
   ===================================================== */

const ExtensionGuard = ({ children }) => {
    const dispatch = useDispatch();

    const initialized = useSelector(
        (state) => state.auth.initialized
    );

    const [extensionStatus, setExtensionStatus] = useState("checking");

    const verifyExtension = async () => {
        setExtensionStatus("checking");

        const result = await checkExtension();

        setExtensionStatus(
            result.installed ? "installed" : "missing"
        );
    };

    useEffect(() => {
        verifyExtension();
    }, []);

    useEffect(() => {
        if (extensionStatus === "installed") {
            dispatch(restoreSession());
        }
    }, [extensionStatus, dispatch]);

    /* ---------- presentation-only state ---------- */

    const rootRef = useRef(null);
    const manualCheckRef = useRef(false);

    const [toast, setToast] = useState(null);
    const [copied, setCopied] = useState(false);

    const showToast = useCallback((text, tone) => {
        setToast({ text, tone, id: Date.now() });
    }, []);

    // Same branching as the original early returns.
    let phase = "ready";
    if (extensionStatus === "checking") phase = "check";
    else if (extensionStatus === "missing") phase = "missing";
    else if (!initialized) phase = "restore";

    const handleRecheck = () => {
        manualCheckRef.current = true;
        verifyExtension();
    };

    const handleCopy = async () => {
        try {
            await navigator.clipboard.writeText(EXTENSIONS_PAGE);
            setCopied(true);
            showToast(`Copied ${EXTENSIONS_PAGE}`, "success");
        } catch {
            showToast(
                `Couldn't copy. Type ${EXTENSIONS_PAGE} in a new tab.`,
                "error"
            );
        }
    };

    // Toast after a manual re-check only (not after the automatic first check).
    useEffect(() => {
        if (!manualCheckRef.current) return;

        if (extensionStatus === "missing") {
            manualCheckRef.current = false;
            showToast(
                "Still no response from the extension. Make sure it's enabled.",
                "error"
            );
        } else if (extensionStatus === "installed") {
            manualCheckRef.current = false;
            showToast("Extension detected.", "success");
        }
    }, [extensionStatus, showToast]);

    // Auto-dismiss toast.
    useEffect(() => {
        if (!toast) return undefined;
        const timer = setTimeout(() => setToast(null), 4200);
        return () => clearTimeout(timer);
    }, [toast]);

    useEffect(() => {
        if (!copied) return undefined;
        const timer = setTimeout(() => setCopied(false), 1800);
        return () => clearTimeout(timer);
    }, [copied]);

    // Cursor torchlight + per-card spotlight.
    useEffect(() => {
        const root = rootRef.current;
        if (!root) return undefined;

        const handleMove = (event) => {
            root.style.setProperty("--tx", `${event.clientX}px`);
            root.style.setProperty("--ty", `${event.clientY}px`);

            const card =
                event.target && event.target.closest
                    ? event.target.closest(".eg-spot")
                    : null;

            if (card) {
                const rect = card.getBoundingClientRect();
                card.style.setProperty("--mx", `${event.clientX - rect.left}px`);
                card.style.setProperty("--my", `${event.clientY - rect.top}px`);
            }
        };

        window.addEventListener("mousemove", handleMove);
        return () => window.removeEventListener("mousemove", handleMove);
    }, [phase]);

    /* ---------- render ---------- */

    if (phase === "ready") {
        return children;
    }

    const copy = PHASE[phase];
    const logs = LOGS[phase];

    const appNode = "is-app";
    const extNode =
        phase === "check" ? "is-search" : phase === "missing" ? "is-missing" : "is-live";
    const wireState =
        phase === "check" ? "search" : phase === "missing" ? "missing" : "live";

    return (
        <main className="eg-root" ref={rootRef}>
            {/* ambient background + cursor torchlight */}
            <div className="eg-bg" aria-hidden="true">
                <div className="eg-blob eg-blob-a" />
                <div className="eg-blob eg-blob-b" />
                <div className="eg-blob eg-blob-c" />
                <div className="eg-grid" />
                <div className="eg-grid-lit" />
                <div className="eg-torch" />
            </div>

            {/* toast */}
            {toast && (
                <div
                    className={`eg-toast ${toast.tone === "error" ? "is-error" : "is-success"}`}
                    role="status"
                    key={toast.id}
                >
                    {toast.tone === "error" ? <AlertTriangle size={15} /> : <Check size={15} />}
                    <span>{toast.text}</span>
                </div>
            )}

            <div className="eg-shell">

                {/* ---------- top bar ---------- */}
                <div className="eg-topbar">
                    <img
                        className="eg-logo"
                        src="/campusos-logo.png"
                        alt="CampusOS"
                        onError={(event) => {
                            event.currentTarget.style.display = "none";
                        }}
                    />

                    <div className="eg-crumb">
                        <span className="eg-crumb-dim">campusos</span>
                        <span className="eg-crumb-sep">/</span>
                        <span>extension-check</span>
                    </div>

                    <span className={`eg-chip eg-chip-${copy.tone}`}>
                        <span className="eg-chip-dot" />
                        {copy.chip}
                    </span>
                </div>

                <div className="eg-stage">

                    {/* ---------- hero ---------- */}
                    <div className="eg-hero">

                        <header className="eg-intro" aria-live="polite">
                            <p className="eg-eyebrow">
                                <TypedText key={phase} text={copy.eyebrow} />
                            </p>
                            <h1 className="eg-title">
                                <span className="eg-grad">{copy.title}</span>
                            </h1>
                            <p className="eg-subtitle">{copy.subtitle}</p>

                            {phase === "missing" && (
                                <>
                                    <div className="eg-actions">
                                        <a
                                            href="https://chromewebstore.google.com/detail/dfpoapejeogbgekgkigfhblappndpccg"
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="eg-btn eg-btn-primary"
                                        >
                                            <Download size={16} />
                                            <span>Install Extension</span>
                                            <ExternalLink size={14} className="eg-btn-ext" />
                                        </a>

                                        <button
                                            type="button"
                                            onClick={handleRecheck}
                                            className="eg-btn eg-btn-ghost"
                                        >
                                            <RefreshCw size={15} />
                                            <span>Already installed? Check again</span>
                                        </button>
                                    </div>

                                    <ul className="eg-notes">
                                        <li className="eg-note">
                                            <Laptop size={15} />
                                            <span>
                                                Use Chrome on a laptop or desktop. Mobile
                                                browsers can't run extensions.
                                            </span>
                                        </li>
                                        <li className="eg-note">
                                            <ShieldCheck size={15} />
                                            <span>
                                                The extension only runs on ark.iitism.ac.in.
                                            </span>
                                        </li>
                                        <li className="eg-note">
                                            <GraduationCap size={15} />
                                            <span>
                                                Attendance, grades and marks sync only while a
                                                tab with ARK logged in is open. Log in to ARK
                                                after installing the extension.
                                            </span>
                                        </li>
                                    </ul>
                                </>
                            )}
                        </header>

                        {/* ---------- handshake card ---------- */}
                        <section
                            className="eg-card eg-spot eg-term"
                            style={{ animationDelay: "120ms" }}
                            aria-label="Connection status"
                        >
                            <div className="eg-term-bar">
                                <span className="eg-dots" aria-hidden="true">
                                    <span /><span /><span />
                                </span>
                                <span className="eg-term-name">handshake.log</span>
                            </div>

                            <div className="eg-term-body">

                                {/* diagram */}
                                <div className="eg-diagram" aria-hidden="true">
                                    <div className="eg-node-col">
                                        <div className={`eg-node ${appNode}`}>
                                            <Monitor size={24} />
                                        </div>
                                        <span className="eg-node-label">campusos</span>
                                    </div>

                                    <div className="eg-wire" data-state={wireState}>
                                        {wireState === "search" && (
                                            <span className="eg-packet eg-packet-search" />
                                        )}
                                        {wireState === "live" && (
                                            <>
                                                <span className="eg-packet" />
                                                <span className="eg-packet" style={{ animationDelay: "-0.57s" }} />
                                                <span className="eg-packet" style={{ animationDelay: "-1.14s" }} />
                                            </>
                                        )}
                                        {wireState === "missing" && (
                                            <span className="eg-wire-x">
                                                <X size={12} />
                                            </span>
                                        )}
                                    </div>

                                    <div className="eg-node-col">
                                        <div className={`eg-node ${extNode}`}>
                                            <Puzzle size={24} />
                                        </div>
                                        <span className="eg-node-label">extension</span>
                                    </div>

                                    <div className="eg-wire" data-state="idle">
                                        <span className="eg-wire-cap">on sync</span>
                                    </div>

                                    <div className="eg-node-col">
                                        <div className="eg-node is-ark">
                                            <GraduationCap size={24} />
                                        </div>
                                        <span className="eg-node-label">ark portal</span>
                                    </div>
                                </div>

                                {/* log */}
                                <div className="eg-log" key={phase}>
                                    {logs.map((line, index) => (
                                        <div
                                            key={`${line.kind}-${index}`}
                                            className={`eg-log-line is-${line.kind}`}
                                            style={{ animationDelay: `${index * 320}ms` }}
                                        >
                                            {line.text}
                                            {line.kind === "run" && (
                                                <span className="eg-cursor">▍</span>
                                            )}
                                        </div>
                                    ))}
                                </div>

                                {/* progress rail */}
                                <div
                                    className="eg-rail"
                                    style={{ "--eg-fill": `${RAIL_FILL[phase]}%` }}
                                >
                                    <div className={`eg-rail-track ${phase === "check" ? "is-scan" : ""}`}>
                                        <div className="eg-rail-fill" />
                                    </div>

                                    {STEPS.map((step, index) => {
                                        const state = stepState(phase, index);

                                        return (
                                            <div className="eg-step" key={step.id}>
                                                <span className={`eg-step-dot is-${state}`}>
                                                    <StepIcon state={state} />
                                                </span>
                                                <span className={`eg-step-label is-${state}`}>
                                                    {step.label}
                                                </span>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        </section>
                    </div>

                    {/* ---------- setup steps (only when the extension is missing) ---------- */}
                    {phase === "missing" && (
                        <section className="eg-setup" aria-labelledby="eg-setup-title">
                            <h2 className="eg-setup-title" id="eg-setup-title">
                                How to connect
                            </h2>

                            <div className="eg-setup-grid">
                                <div className="eg-card eg-spot eg-setup-card" style={{ animationDelay: "220ms" }}>
                                    <span className="eg-num is-violet">1</span>
                                    <h3>Install the extension</h3>
                                    <p>Add CampusOS ARK Sync from the Chrome Web Store.</p>
                                </div>

                                <div className="eg-card eg-spot eg-setup-card" style={{ animationDelay: "300ms" }}>
                                    <span className="eg-num is-blue">2</span>
                                    <h3>Make sure it's on</h3>
                                    <p>
                                        Open the extensions page and check that CampusOS ARK
                                        Sync is enabled. Browsers block links to that page, so
                                        copy it into a new tab.
                                    </p>
                                    <button
                                        type="button"
                                        className={`eg-copy ${copied ? "is-copied" : ""}`}
                                        onClick={handleCopy}
                                        aria-label={`Copy ${EXTENSIONS_PAGE}`}
                                    >
                                        <span className="eg-copy-prompt">$</span>
                                        <span className="eg-copy-text">{EXTENSIONS_PAGE}</span>
                                        {copied ? <Check size={14} /> : <Copy size={14} />}
                                    </button>
                                </div>

                                <div className="eg-card eg-spot eg-setup-card" style={{ animationDelay: "380ms" }}>
                                    <span className="eg-num is-cyan">3</span>
                                    <h3>Check again, then log in to ARK</h3>
                                    <p>
                                        Come back to this tab and run the check. Then log in
                                        to ARK in another tab and keep it open, since your
                                        attendance, grades and marks sync only while an
                                        ARK-logged-in tab is open.
                                    </p>
                                </div>
                            </div>
                        </section>
                    )}
                </div>
            </div>

            <style>{styles}</style>
        </main>
    );
};

export default ExtensionGuard;

/* =====================================================
   Styles
   ===================================================== */

const styles = `
.eg-root {
    --tx: -600px;
    --ty: -600px;
    position: relative;
    min-height: 100vh;
    width: 100%;
    background: #0b0d17;
    color: #f1f1f3;
    font-family: 'JetBrains Mono', 'Fira Code', ui-monospace, monospace;
    overflow-x: hidden;
}
.eg-root *, .eg-root *::before, .eg-root *::after { box-sizing: border-box; }
.eg-root :focus-visible { outline: 2px solid #a78bfa; outline-offset: 3px; }
.eg-spin { animation: eg-spin 0.8s linear infinite; }
@keyframes eg-spin { to { transform: rotate(360deg); } }

/* ---------- background ---------- */
.eg-bg { position: fixed; inset: 0; overflow: hidden; z-index: 0; pointer-events: none; }
.eg-grid {
    position: absolute; inset: 0;
    background-image:
        linear-gradient(rgba(255,255,255,0.035) 1px, transparent 1px),
        linear-gradient(90deg, rgba(255,255,255,0.035) 1px, transparent 1px);
    background-size: 42px 42px;
    mask-image: radial-gradient(ellipse at center, black 0%, transparent 80%);
    -webkit-mask-image: radial-gradient(ellipse at center, black 0%, transparent 80%);
}
.eg-grid-lit {
    position: absolute; inset: 0;
    background-image:
        linear-gradient(rgba(167,139,250,0.28) 1px, transparent 1px),
        linear-gradient(90deg, rgba(167,139,250,0.28) 1px, transparent 1px);
    background-size: 42px 42px;
    mask-image: radial-gradient(260px circle at var(--tx) var(--ty), black 0%, transparent 70%);
    -webkit-mask-image: radial-gradient(260px circle at var(--tx) var(--ty), black 0%, transparent 70%);
}
.eg-torch {
    position: absolute; inset: 0;
    background: radial-gradient(150px circle at var(--tx) var(--ty),
        rgba(124,58,237,0.16), rgba(37,99,235,0.07) 45%, transparent 70%);
}
.eg-blob { position: absolute; border-radius: 9999px; filter: blur(90px); opacity: 0.4; animation: eg-float 16s ease-in-out infinite; }
.eg-blob-a { width: 420px; height: 420px; top: -120px; left: -100px; background: radial-gradient(circle at 30% 30%, #7c3aed, transparent 70%); }
.eg-blob-b { width: 380px; height: 380px; bottom: -140px; right: -80px; background: radial-gradient(circle at 70% 70%, #2563eb, transparent 70%); animation-delay: -5s; }
.eg-blob-c { width: 300px; height: 300px; top: 40%; left: 55%; background: radial-gradient(circle at 50% 50%, #06b6d4, transparent 70%); animation-delay: -9s; opacity: 0.25; }
@keyframes eg-float {
    0%, 100% { transform: translate(0,0) scale(1); }
    33% { transform: translate(30px,-40px) scale(1.08); }
    66% { transform: translate(-25px,25px) scale(0.95); }
}

/* ---------- shell ---------- */
.eg-shell {
    position: relative; z-index: 1; min-height: 100vh; max-width: 1120px; margin: 0 auto;
    padding: 22px 28px 56px; display: flex; flex-direction: column;
}
.eg-stage { flex: 1; display: flex; flex-direction: column; justify-content: center; gap: 40px; padding: 28px 0 8px; }

/* ---------- top bar ---------- */
.eg-topbar {
    display: flex; align-items: center; gap: 14px; flex-wrap: wrap;
    padding: 10px 14px; border-radius: 16px;
    background: linear-gradient(110deg, rgba(17,20,33,0.84), rgba(23,20,42,0.8) 52%, rgba(13,24,38,0.84));
    border: 1px solid rgba(167,139,250,0.16);
    box-shadow: 0 8px 28px -20px rgba(124,58,237,0.5);
    backdrop-filter: blur(18px); -webkit-backdrop-filter: blur(18px);
    animation: eg-drop 0.6s cubic-bezier(0.16,1,0.3,1) both;
}
@keyframes eg-drop { from { opacity: 0; transform: translateY(-14px); } to { opacity: 1; transform: translateY(0); } }
.eg-logo { display: block; height: 26px; width: auto; border-radius: 6px; }
.eg-crumb { flex: 1; font-size: 12.5px; color: #c4b5fd; letter-spacing: 0.02em; }
.eg-crumb-dim { color: rgba(255,255,255,0.4); }
.eg-crumb-sep { margin: 0 6px; color: #7c3aed; }

.eg-chip {
    display: inline-flex; align-items: center; gap: 8px; padding: 7px 12px; border-radius: 10px;
    font-size: 12px; border: 1px solid; transition: color 0.3s ease, background 0.3s ease, border-color 0.3s ease;
}
.eg-chip-dot { width: 7px; height: 7px; border-radius: 50%; background: currentColor; box-shadow: 0 0 10px currentColor; animation: eg-pulse 2s ease-in-out infinite; }
.eg-chip-blue { color: #93c5fd; background: rgba(37,99,235,0.1); border-color: rgba(37,99,235,0.32); }
.eg-chip-amber { color: #fcd34d; background: rgba(251,191,36,0.08); border-color: rgba(251,191,36,0.32); }
.eg-chip-green { color: #6ee7b7; background: rgba(16,185,129,0.1); border-color: rgba(52,211,153,0.35); }
@keyframes eg-pulse { 0%,100% { opacity: 1; } 50% { opacity: 0.5; } }

/* ---------- hero ---------- */
.eg-hero { display: grid; grid-template-columns: minmax(0, 1.02fr) minmax(0, 0.98fr); gap: 44px; align-items: center; }
.eg-intro { min-width: 0; }
.eg-eyebrow { font-size: 12.5px; color: #7c3aed; margin: 0 0 12px; letter-spacing: 0.02em; min-height: 16px; }
.eg-title {
    font-family: 'Inter', sans-serif; font-size: 40px; font-weight: 700; line-height: 1.12;
    margin: 0 0 14px; letter-spacing: -0.025em;
}
.eg-subtitle {
    font-family: 'Inter', sans-serif; font-size: 15.5px; line-height: 1.65; margin: 0;
    max-width: 46ch; color: rgba(255,255,255,0.55);
}
.eg-grad {
    background: linear-gradient(90deg, #a78bfa, #60a5fa, #22d3ee); background-size: 200% auto;
    -webkit-background-clip: text; background-clip: text; color: transparent;
    animation: eg-shine 6s linear infinite;
}
@keyframes eg-shine { to { background-position: 200% center; } }
.eg-cursor { display: inline-block; margin-left: 1px; color: #a78bfa; animation: eg-blink 0.9s step-end infinite; }
@keyframes eg-blink { 0%,100% { opacity: 1; } 50% { opacity: 0; } }

.eg-actions { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 28px; animation: eg-in 0.7s 0.15s cubic-bezier(0.16,1,0.3,1) both; }
.eg-btn {
    display: inline-flex; align-items: center; justify-content: center; gap: 9px;
    padding: 13px 20px; border-radius: 12px; border: 1px solid transparent; cursor: pointer; text-decoration: none;
    font-family: 'Inter', sans-serif; font-size: 14px; font-weight: 600;
    transition: transform 0.2s ease, box-shadow 0.2s ease, background 0.2s ease, border-color 0.2s ease, color 0.2s ease;
}
.eg-btn svg { flex-shrink: 0; transition: transform 0.25s ease; }
.eg-btn-primary {
    color: #fff; background: linear-gradient(90deg, #7c3aed, #2563eb 60%, #06b6d4);
    box-shadow: 0 12px 30px -12px rgba(124,58,237,0.85);
}
.eg-btn-primary:hover { transform: translateY(-2px); box-shadow: 0 18px 38px -12px rgba(37,99,235,0.9); }
.eg-btn-primary:hover .eg-btn-ext { transform: translate(2px, -2px); }
.eg-btn-primary:active { transform: translateY(0); }
.eg-btn-ext { opacity: 0.75; }
.eg-btn-ghost { color: rgba(255,255,255,0.75); background: rgba(255,255,255,0.04); border-color: rgba(255,255,255,0.1); }
.eg-btn-ghost:hover { color: #f5f5f7; background: rgba(124,58,237,0.12); border-color: rgba(167,139,250,0.5); }
.eg-btn-ghost:hover svg { transform: rotate(120deg); }

.eg-notes { list-style: none; margin: 26px 0 0; padding: 0; display: flex; flex-direction: column; gap: 10px; animation: eg-in 0.7s 0.25s cubic-bezier(0.16,1,0.3,1) both; }
.eg-note { display: flex; align-items: flex-start; gap: 10px; max-width: 50ch; font-family: 'Inter', sans-serif; font-size: 12.5px; line-height: 1.55; color: rgba(255,255,255,0.5); }
.eg-note svg { flex-shrink: 0; margin-top: 2px; color: #60a5fa; }

/* ---------- spotlight cards ---------- */
.eg-root .eg-spot {
    --mx: 50%; --my: 50%;
    position: relative; border-radius: 18px;
    background: rgba(17,20,33,0.72); border: 1px solid rgba(255,255,255,0.08);
    box-shadow: 0 0 0 1px rgba(124,58,237,0.06), 0 24px 50px -24px rgba(0,0,0,0.7);
    backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
    overflow: hidden; animation: eg-in 0.7s cubic-bezier(0.16,1,0.3,1) both;
}
.eg-root .eg-spot::after {
    content: ""; position: absolute; inset: 0; border-radius: inherit;
    background: radial-gradient(320px circle at var(--mx) var(--my), rgba(167,139,250,0.12), transparent 60%);
    opacity: 0; transition: opacity 0.3s ease; pointer-events: none;
}
.eg-root .eg-spot::before {
    content: ""; position: absolute; inset: 0; border-radius: inherit; padding: 1px;
    background: radial-gradient(240px circle at var(--mx) var(--my), rgba(124,58,237,0.95), rgba(6,182,212,0.55) 40%, transparent 70%);
    -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
    -webkit-mask-composite: xor;
    mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0);
    opacity: 0; transition: opacity 0.3s ease; pointer-events: none; z-index: 2;
}
.eg-root .eg-spot:hover::before, .eg-root .eg-spot:hover::after { opacity: 1; }
@keyframes eg-in { from { opacity: 0; transform: translateY(22px) scale(0.98); } to { opacity: 1; transform: translateY(0) scale(1); } }

.eg-card > * { position: relative; z-index: 1; }

/* ---------- handshake card ---------- */
.eg-term-bar { display: flex; align-items: center; gap: 10px; padding: 12px 16px; border-bottom: 1px solid rgba(255,255,255,0.07); }
.eg-dots { display: inline-flex; gap: 6px; }
.eg-dots span { width: 9px; height: 9px; border-radius: 50%; background: rgba(255,255,255,0.14); }
.eg-dots span:nth-child(1) { background: rgba(251,113,133,0.55); }
.eg-dots span:nth-child(2) { background: rgba(251,191,36,0.55); }
.eg-dots span:nth-child(3) { background: rgba(52,211,153,0.55); }
.eg-term-name { font-size: 12px; color: rgba(255,255,255,0.45); }
.eg-term-body { display: flex; flex-direction: column; gap: 24px; padding: 24px 22px 22px; }

.eg-diagram { display: flex; align-items: flex-start; }
.eg-node-col { display: flex; flex-direction: column; align-items: center; gap: 9px; flex-shrink: 0; }
.eg-node-label { font-size: 11px; color: rgba(255,255,255,0.45); white-space: nowrap; }
.eg-node {
    position: relative; display: grid; place-items: center; width: 62px; height: 62px; border-radius: 18px;
    border: 1px solid; transition: color 0.4s ease, background 0.4s ease, border-color 0.4s ease, box-shadow 0.4s ease;
}
.eg-node.is-app { color: #a78bfa; background: rgba(124,58,237,0.14); border-color: rgba(124,58,237,0.38); }
.eg-node.is-ark { color: #22d3ee; background: rgba(6,182,212,0.08); border-color: rgba(6,182,212,0.25); opacity: 0.7; }
.eg-node.is-search { color: #93c5fd; background: rgba(37,99,235,0.14); border-color: rgba(37,99,235,0.45); }
.eg-node.is-search::after {
    content: ""; position: absolute; inset: -1px; border-radius: inherit; border: 1px solid rgba(96,165,250,0.7);
    animation: eg-ring 1.8s ease-out infinite;
}
.eg-node.is-missing { color: #fbbf24; background: rgba(251,191,36,0.07); border-color: rgba(251,191,36,0.4); border-style: dashed; }
.eg-node.is-live { color: #34d399; background: rgba(16,185,129,0.12); border-color: rgba(52,211,153,0.45); box-shadow: 0 0 28px -8px rgba(52,211,153,0.85); }
@keyframes eg-ring { from { opacity: 0.9; transform: scale(1); } to { opacity: 0; transform: scale(1.38); } }

.eg-wire { position: relative; flex: 1; min-width: 26px; height: 2px; margin-top: 30px; border-radius: 2px; transition: background 0.4s ease; }
.eg-wire[data-state="idle"] { background: repeating-linear-gradient(90deg, rgba(255,255,255,0.16) 0 3px, transparent 3px 9px); }
.eg-wire[data-state="search"] { background: repeating-linear-gradient(90deg, rgba(167,139,250,0.6) 0 6px, transparent 6px 12px); }
.eg-wire[data-state="missing"] { background: repeating-linear-gradient(90deg, rgba(251,191,36,0.45) 0 4px, transparent 4px 10px); }
.eg-wire[data-state="live"] { background: linear-gradient(90deg, #7c3aed, #2563eb, #06b6d4); box-shadow: 0 0 14px -2px rgba(37,99,235,0.7); }
.eg-wire-cap { position: absolute; top: 11px; left: 50%; transform: translateX(-50%); font-size: 10.5px; color: rgba(255,255,255,0.35); white-space: nowrap; }
.eg-wire-x {
    position: absolute; top: 50%; left: 50%; display: grid; place-items: center; width: 22px; height: 22px;
    margin: -11px 0 0 -11px; border-radius: 50%; color: #fbbf24; background: #11141f; border: 1px solid rgba(251,191,36,0.5);
}
.eg-packet {
    position: absolute; top: 50%; left: 0; width: 8px; height: 8px; margin-top: -4px; border-radius: 50%;
    background: #fff; box-shadow: 0 0 10px #22d3ee; animation: eg-travel 1.7s linear infinite;
}
.eg-packet-search { background: #c4b5fd; box-shadow: 0 0 10px #7c3aed; animation-duration: 2.2s; }
@keyframes eg-travel { from { left: 0; opacity: 0; } 12% { opacity: 1; } 88% { opacity: 1; } to { left: calc(100% - 8px); opacity: 0; } }

.eg-log {
    display: flex; flex-direction: column; gap: 7px; min-height: 118px; padding: 14px 16px;
    border-radius: 12px; background: rgba(7,9,16,0.6); border: 1px solid rgba(255,255,255,0.06);
    font-size: 12.5px; line-height: 1.5;
}
.eg-log-line { animation: eg-line 0.45s ease both; overflow-wrap: anywhere; }
.eg-log-line.is-cmd { color: #c4b5fd; }
.eg-log-line.is-run { color: #93c5fd; }
.eg-log-line.is-ok { color: #6ee7b7; }
.eg-log-line.is-bad { color: #fcd34d; }
.eg-log-line.is-dim { color: rgba(255,255,255,0.42); }
@keyframes eg-line { from { opacity: 0; transform: translateX(-8px); } to { opacity: 1; transform: translateX(0); } }

/* ---------- progress rail ---------- */
.eg-rail { position: relative; display: grid; grid-template-columns: repeat(3, 1fr); }
.eg-rail-track { position: absolute; top: 18px; left: 16.666%; right: 16.666%; height: 2px; border-radius: 2px; overflow: hidden; background: rgba(255,255,255,0.1); }
.eg-rail-fill { height: 100%; width: var(--eg-fill); background: linear-gradient(90deg, #7c3aed, #2563eb, #06b6d4); transition: width 0.9s cubic-bezier(0.16,1,0.3,1); }
.eg-rail-track.is-scan::after {
    content: ""; position: absolute; top: 0; bottom: 0; left: 0; width: 40%;
    background: linear-gradient(90deg, transparent, rgba(167,139,250,0.9), transparent);
    animation: eg-scan 1.6s ease-in-out infinite;
}
@keyframes eg-scan { from { transform: translateX(-100%); } to { transform: translateX(250%); } }

.eg-step { position: relative; display: flex; flex-direction: column; align-items: center; gap: 10px; text-align: center; }
.eg-step-dot {
    position: relative; z-index: 1; display: grid; place-items: center; width: 38px; height: 38px; border-radius: 12px;
    background: #11141f; border: 1px solid rgba(255,255,255,0.12); color: rgba(255,255,255,0.35);
    transition: color 0.4s ease, border-color 0.4s ease, box-shadow 0.4s ease;
}
.eg-step-dot.is-active { color: #a78bfa; border-color: rgba(124,58,237,0.6); box-shadow: 0 0 20px -6px rgba(124,58,237,0.9); }
.eg-step-dot.is-done { color: #34d399; border-color: rgba(52,211,153,0.5); }
.eg-step-dot.is-blocked { color: #fbbf24; border-color: rgba(251,191,36,0.5); }
.eg-step-pip { width: 6px; height: 6px; border-radius: 50%; background: currentColor; }
.eg-step-label { font-size: 11px; color: rgba(255,255,255,0.4); transition: color 0.3s ease; }
.eg-step-label.is-active, .eg-step-label.is-done { color: rgba(255,255,255,0.8); }
.eg-step-label.is-blocked { color: #fcd34d; }

/* ---------- setup steps ---------- */
.eg-setup-title { margin: 0 0 14px; font-family: 'Inter', sans-serif; font-size: 17px; font-weight: 600; color: #f5f5f7; }
.eg-setup-title::before { content: "> "; font-family: 'JetBrains Mono', monospace; color: #7c3aed; }
.eg-setup-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; }
.eg-setup-card { padding: 22px; transition: transform 0.25s ease; }
.eg-setup-card:hover { transform: translateY(-3px); }
.eg-setup-card h3 { margin: 14px 0 6px; font-family: 'Inter', sans-serif; font-size: 15px; font-weight: 600; color: #f5f5f7; }
.eg-setup-card p { margin: 0; font-family: 'Inter', sans-serif; font-size: 13px; line-height: 1.6; color: rgba(255,255,255,0.5); }

.eg-num { display: grid; place-items: center; width: 32px; height: 32px; border-radius: 10px; border: 1px solid; font-size: 13px; font-weight: 600; }
.eg-num.is-violet { color: #a78bfa; background: rgba(124,58,237,0.14); border-color: rgba(124,58,237,0.32); }
.eg-num.is-blue { color: #60a5fa; background: rgba(37,99,235,0.14); border-color: rgba(37,99,235,0.35); }
.eg-num.is-cyan { color: #22d3ee; background: rgba(6,182,212,0.12); border-color: rgba(6,182,212,0.32); }

.eg-copy {
    display: inline-flex; align-items: center; gap: 9px; max-width: 100%; margin-top: 14px; padding: 9px 12px;
    border-radius: 10px; cursor: pointer; color: #93c5fd; background: rgba(7,9,16,0.6); border: 1px solid rgba(255,255,255,0.1);
    font-family: 'JetBrains Mono', monospace; font-size: 12.5px;
    transition: border-color 0.2s ease, background 0.2s ease, color 0.2s ease, transform 0.2s ease;
}
.eg-copy:hover { border-color: rgba(167,139,250,0.55); background: rgba(124,58,237,0.12); }
.eg-copy:active { transform: scale(0.97); }
.eg-copy-prompt { color: #7c3aed; }
.eg-copy-text { overflow-wrap: anywhere; text-align: left; }
.eg-copy svg { flex-shrink: 0; color: rgba(255,255,255,0.5); }
.eg-copy.is-copied { color: #6ee7b7; border-color: rgba(52,211,153,0.45); }
.eg-copy.is-copied svg { color: #34d399; }

/* ---------- toast ---------- */
.eg-toast {
    position: fixed; top: 22px; left: 50%; z-index: 60; transform: translateX(-50%);
    display: inline-flex; align-items: center; gap: 9px; max-width: calc(100% - 32px);
    padding: 11px 18px; border-radius: 12px; font-family: 'Inter', sans-serif; font-size: 13px; font-weight: 500;
    backdrop-filter: blur(14px); box-shadow: 0 18px 40px -16px rgba(0,0,0,0.8);
    animation: eg-toast 0.4s cubic-bezier(0.16,1,0.3,1) both;
}
.eg-toast.is-success { color: #6ee7b7; background: rgba(12,28,26,0.94); border: 1px solid rgba(52,211,153,0.35); }
.eg-toast.is-error { color: #fda4af; background: rgba(34,14,20,0.94); border: 1px solid rgba(251,113,133,0.4); }
@keyframes eg-toast { from { opacity: 0; top: 4px; } to { opacity: 1; top: 22px; } }

/* ---------- responsive ---------- */
@media (max-width: 900px) {
    .eg-hero { grid-template-columns: 1fr; gap: 30px; }
    .eg-stage { justify-content: flex-start; }
    .eg-setup-grid { grid-template-columns: 1fr; }
    .eg-title { font-size: 34px; }
}

@media (max-width: 640px) {
    .eg-shell { padding: 14px 14px 44px; }
    .eg-crumb-dim, .eg-crumb-sep { display: none; }
    .eg-chip { margin-left: auto; }
    .eg-title { font-size: 28px; }
    .eg-subtitle { font-size: 14.5px; }
    .eg-actions { flex-direction: column; }
    .eg-btn { width: 100%; }
    .eg-term-body { padding: 20px 14px 18px; gap: 20px; }
    .eg-node { width: 54px; height: 54px; border-radius: 16px; }
    .eg-wire { margin-top: 26px; min-width: 18px; }
    .eg-wire-cap { display: none; }
    .eg-node-label { font-size: 10.5px; }
    .eg-step { min-width: 0; }
    .eg-step-label { font-size: 10.5px; max-width: 10ch; line-height: 1.35; }
}

@media (prefers-reduced-motion: reduce) {
    .eg-blob, .eg-grad, .eg-cursor, .eg-chip-dot, .eg-spin { animation: none; }
    .eg-topbar, .eg-actions, .eg-notes, .eg-log-line, .eg-toast { animation: none; }
    .eg-root .eg-spot { animation: none; }
    .eg-node.is-search::after { animation: none; opacity: 0; }
    .eg-packet { display: none; }
    .eg-rail-track.is-scan::after { animation: none; display: none; }
    .eg-rail-fill, .eg-node, .eg-wire, .eg-step-dot, .eg-setup-card, .eg-btn, .eg-btn svg { transition: none; }
}
`;