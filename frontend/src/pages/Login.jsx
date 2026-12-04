import { useState, useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate, Link } from "react-router-dom";

import { login } from "../features/auth/authActions";

const TypedText = ({ text, speed = 30, onDone, keepCursorAfterDone = false }) => {
    const [count, setCount] = useState(0);
    const done = count >= text.length;

    useEffect(() => {
        if (done) {
            if (onDone) onDone();
            return;
        }
        const timer = setTimeout(() => setCount((c) => c + 1), speed);
        return () => clearTimeout(timer);
    }, [count, done, text, speed]);

    return (
        <>
            {text.slice(0, count)}
            {(!done || keepCursorAfterDone) && <span className="type-cursor">▍</span>}
        </>
    );
};

const Login = () => {
    const dispatch = useDispatch();
    const navigate = useNavigate();

    const { loading, error } = useSelector(
        (state) => state.auth
    );

    const [formData, setFormData] = useState({
        email: "",
        password: ""
    });

    const [showPassword, setShowPassword] = useState(false);
    const [typePhase, setTypePhase] = useState("term");

    const handleChange = (e) => {
        setFormData({
            ...formData,
            [e.target.name]: e.target.value
        });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        try {
            await dispatch(login(formData));
            navigate("/dashboard");
        } catch (error) {
            console.error(error);
        }
    };

    return (
        <div className="auth-screen">
            {/* animated background */}
            <div className="auth-bg">
                <div className="blob blob-a" />
                <div className="blob blob-b" />
                <div className="blob blob-c" />
                <div className="grid-overlay" />
            </div>

            <div className="auth-card">
                {/* terminal-style chrome */}
                <div className="term-bar">
                    <span className="dot dot-red" />
                    <span className="dot dot-yellow" />
                    <span className="dot dot-green" />
                    <span className="term-title">
                        <TypedText
                            text="campusos@ark: ~/login"
                            speed={32}
                            onDone={() => setTypePhase("eyebrow")}
                        />
                    </span>
                </div>

                <div className="auth-body">
                    <p className="eyebrow">
                        {typePhase !== "term" && (
                            <TypedText
                                text="// welcome back"
                                speed={28}
                                onDone={() => setTypePhase("subtitle")}
                            />
                        )}
                    </p>
                    <h1 className="auth-title">
                        Sign in to <span className="grad-text">CampusOS</span>
                    </h1>
                    <p className="auth-subtitle">
                        {(typePhase === "subtitle" || typePhase === "done") && (
                            <TypedText
                                text="Your attendance, marks and results — all in one dashboard."
                                speed={14}
                                keepCursorAfterDone
                                onDone={() => setTypePhase("done")}
                            />
                        )}
                    </p>

                    <form onSubmit={handleSubmit} className="auth-form">
                        <div className="field">
                            <label htmlFor="email" className="field-label">
                                email
                            </label>
                            <input
                                id="email"
                                type="email"
                                name="email"
                                placeholder="you@iitism.ac.in"
                                value={formData.email}
                                onChange={handleChange}
                                required
                                className="field-input"
                                autoComplete="email"
                            />
                        </div>

                        <div className="field">
                            <label htmlFor="password" className="field-label">
                                password
                            </label>
                            <div className="password-wrap">
                                <input
                                    id="password"
                                    type={showPassword ? "text" : "password"}
                                    name="password"
                                    placeholder="••••••••"
                                    value={formData.password}
                                    onChange={handleChange}
                                    required
                                    className="field-input"
                                    autoComplete="current-password"
                                />
                                <button
                                    type="button"
                                    className="peek-btn"
                                    onClick={() => setShowPassword((s) => !s)}
                                    tabIndex={-1}
                                >
                                    {showPassword ? "hide" : "show"}
                                </button>
                            </div>
                        </div>

                        {error && (
                            <div className="error-banner">
                                <span>⚠</span> {error}
                            </div>
                        )}

                        <button type="submit" disabled={loading} className="submit-btn">
                            <span className="submit-btn-inner">
                                {loading ? (
                                    <>
                                        <span className="spinner" />
                                        Logging in...
                                    </>
                                ) : (
                                    <>$ login --continue</>
                                )}
                            </span>
                        </button>
                    </form>

                    <p className="switch-line">
                        Don't have an account?{" "}
                        <Link to="/register" className="switch-link">
                            Register
                        </Link>
                    </p>
                </div>
            </div>

            <style>{`
                .auth-screen {
                    position: relative;
                    min-height: 100vh;
                    width: 100%;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    background: #0b0d17;
                    overflow: hidden;
                    padding: 24px;
                    font-family: 'JetBrains Mono', 'Fira Code', ui-monospace, monospace;
                }

                .auth-bg {
                    position: absolute;
                    inset: 0;
                    overflow: hidden;
                    z-index: 0;
                }

                .grid-overlay {
                    position: absolute;
                    inset: 0;
                    background-image:
                        linear-gradient(rgba(255,255,255,0.035) 1px, transparent 1px),
                        linear-gradient(90deg, rgba(255,255,255,0.035) 1px, transparent 1px);
                    background-size: 42px 42px;
                    mask-image: radial-gradient(ellipse at center, black 0%, transparent 75%);
                }

                .blob {
                    position: absolute;
                    border-radius: 9999px;
                    filter: blur(90px);
                    opacity: 0.55;
                    animation: float 16s ease-in-out infinite;
                }

                .blob-a {
                    width: 420px;
                    height: 420px;
                    top: -120px;
                    left: -100px;
                    background: radial-gradient(circle at 30% 30%, #7c3aed, transparent 70%);
                    animation-delay: 0s;
                }

                .blob-b {
                    width: 380px;
                    height: 380px;
                    bottom: -140px;
                    right: -80px;
                    background: radial-gradient(circle at 70% 70%, #2563eb, transparent 70%);
                    animation-delay: -5s;
                }

                .blob-c {
                    width: 300px;
                    height: 300px;
                    top: 40%;
                    left: 55%;
                    background: radial-gradient(circle at 50% 50%, #06b6d4, transparent 70%);
                    animation-delay: -9s;
                    opacity: 0.35;
                }

                @keyframes float {
                    0%, 100% { transform: translate(0, 0) scale(1); }
                    33% { transform: translate(30px, -40px) scale(1.08); }
                    66% { transform: translate(-25px, 25px) scale(0.95); }
                }

                .auth-card {
                    position: relative;
                    z-index: 1;
                    width: 100%;
                    max-width: 440px;
                    border-radius: 16px;
                    overflow: hidden;
                    background: rgba(17, 20, 33, 0.72);
                    border: 1px solid rgba(255, 255, 255, 0.08);
                    box-shadow:
                        0 0 0 1px rgba(124, 58, 237, 0.08),
                        0 30px 60px -20px rgba(0, 0, 0, 0.6),
                        0 0 80px -20px rgba(124, 58, 237, 0.25);
                    backdrop-filter: blur(18px);
                    animation: card-in 0.6s cubic-bezier(0.16, 1, 0.3, 1);
                }

                @keyframes card-in {
                    from { opacity: 0; transform: translateY(24px) scale(0.98); }
                    to { opacity: 1; transform: translateY(0) scale(1); }
                }

                .term-bar {
                    display: flex;
                    align-items: center;
                    gap: 8px;
                    padding: 12px 16px;
                    background: rgba(255, 255, 255, 0.03);
                    border-bottom: 1px solid rgba(255, 255, 255, 0.06);
                }

                .dot {
                    width: 11px;
                    height: 11px;
                    border-radius: 9999px;
                    display: inline-block;
                }

                .dot-red { background: #ff5f56; }
                .dot-yellow { background: #ffbd2e; }
                .dot-green { background: #27c93f; }

                .term-title {
                    margin-left: 8px;
                    font-size: 12px;
                    color: rgba(255, 255, 255, 0.4);
                    white-space: nowrap;
                }

                .type-cursor {
                    display: inline-block;
                    margin-left: 1px;
                    color: #a78bfa;
                    animation: blink 0.9s step-end infinite;
                }

                @keyframes blink {
                    0%, 100% { opacity: 1; }
                    50% { opacity: 0; }
                }

                .auth-body {
                    padding: 36px 32px 32px;
                }

                .eyebrow {
                    font-size: 12.5px;
                    color: #7c3aed;
                    margin: 0 0 10px;
                    letter-spacing: 0.02em;
                    min-height: 16px;
                }

                .auth-title {
                    font-family: 'Inter', 'Helvetica Neue', sans-serif;
                    font-size: 26px;
                    font-weight: 700;
                    color: #f5f5f7;
                    margin: 0 0 8px;
                    letter-spacing: -0.01em;
                }

                .grad-text {
                    background: linear-gradient(90deg, #a78bfa, #60a5fa, #22d3ee);
                    background-size: 200% auto;
                    -webkit-background-clip: text;
                    background-clip: text;
                    color: transparent;
                    animation: shine 6s linear infinite;
                }

                @keyframes shine {
                    to { background-position: 200% center; }
                }

                .auth-subtitle {
                    font-family: 'Inter', 'Helvetica Neue', sans-serif;
                    font-size: 13.5px;
                    color: rgba(255, 255, 255, 0.45);
                    margin: 0 0 28px;
                    line-height: 1.5;
                    min-height: 20px;
                }

                .auth-form {
                    display: flex;
                    flex-direction: column;
                    gap: 18px;
                }

                .field {
                    display: flex;
                    flex-direction: column;
                    gap: 7px;
                }

                .field-label {
                    font-size: 11.5px;
                    color: #8b8fa3;
                    text-transform: lowercase;
                }

                .field-label::before {
                    content: "> ";
                    color: #7c3aed;
                }

                .field-input {
                    width: 100%;
                    box-sizing: border-box;
                    padding: 12px 14px;
                    border-radius: 10px;
                    background: rgba(255, 255, 255, 0.04);
                    border: 1px solid rgba(255, 255, 255, 0.09);
                    color: #f1f1f3;
                    font-size: 14px;
                    font-family: 'Inter', 'Helvetica Neue', sans-serif;
                    outline: none;
                    transition: border-color 0.2s ease, box-shadow 0.2s ease, background 0.2s ease;
                }

                .field-input::placeholder {
                    color: rgba(255, 255, 255, 0.28);
                }

                .field-input:focus {
                    border-color: #7c3aed;
                    background: rgba(124, 58, 237, 0.06);
                    box-shadow: 0 0 0 3px rgba(124, 58, 237, 0.18);
                }

                .password-wrap {
                    position: relative;
                    display: flex;
                    align-items: center;
                }

                .password-wrap .field-input {
                    padding-right: 54px;
                }

                .peek-btn {
                    position: absolute;
                    right: 10px;
                    background: none;
                    border: none;
                    color: #7c9cf0;
                    font-size: 11.5px;
                    cursor: pointer;
                    padding: 4px 6px;
                    font-family: inherit;
                }

                .peek-btn:hover {
                    color: #a78bfa;
                }

                .error-banner {
                    display: flex;
                    align-items: center;
                    gap: 8px;
                    font-size: 12.5px;
                    color: #fca5a5;
                    background: rgba(248, 113, 113, 0.08);
                    border: 1px solid rgba(248, 113, 113, 0.25);
                    border-radius: 8px;
                    padding: 9px 12px;
                    animation: shake 0.4s ease;
                }

                @keyframes shake {
                    0%, 100% { transform: translateX(0); }
                    25% { transform: translateX(-4px); }
                    75% { transform: translateX(4px); }
                }

                .submit-btn {
                    position: relative;
                    margin-top: 6px;
                    padding: 13px 20px;
                    border-radius: 10px;
                    border: none;
                    cursor: pointer;
                    background: linear-gradient(90deg, #7c3aed, #2563eb, #06b6d4);
                    background-size: 200% auto;
                    color: white;
                    font-family: inherit;
                    font-size: 13.5px;
                    font-weight: 600;
                    letter-spacing: 0.01em;
                    transition: background-position 0.5s ease, transform 0.15s ease, opacity 0.2s ease;
                    overflow: hidden;
                }

                .submit-btn:hover:not(:disabled) {
                    background-position: 100% center;
                    transform: translateY(-1px);
                }

                .submit-btn:active:not(:disabled) {
                    transform: translateY(0);
                }

                .submit-btn:disabled {
                    opacity: 0.7;
                    cursor: not-allowed;
                }

                .submit-btn-inner {
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    gap: 9px;
                }

                .spinner {
                    width: 14px;
                    height: 14px;
                    border-radius: 50%;
                    border: 2px solid rgba(255, 255, 255, 0.35);
                    border-top-color: white;
                    animation: spin 0.7s linear infinite;
                }

                @keyframes spin {
                    to { transform: rotate(360deg); }
                }

                .switch-line {
                    margin: 22px 0 0;
                    text-align: center;
                    font-family: 'Inter', 'Helvetica Neue', sans-serif;
                    font-size: 13px;
                    color: rgba(255, 255, 255, 0.4);
                }

                .switch-link {
                    color: #93c5fd;
                    text-decoration: none;
                    font-weight: 600;
                    transition: color 0.2s ease;
                }

                .switch-link:hover {
                    color: #a78bfa;
                    text-decoration: underline;
                }

                @media (max-width: 480px) {
                    .auth-body { padding: 28px 22px 26px; }
                    .auth-title { font-size: 22px; }
                }
            `}</style>
        </div>
    );
};

export default Login;
