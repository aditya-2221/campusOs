import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
    User, ArrowLeft, GraduationCap, Hash,
    Globe, ExternalLink,
    ShieldCheck, Copy, Check, Sparkles, AlertTriangle
} from "lucide-react";

import { getPublicProfile } from "../services/profileService";

const GithubGlyph = ({ size = 15 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M12 .5a11.5 11.5 0 00-3.64 22.41c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.52-1.33-1.28-1.69-1.28-1.69-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.19 1.76 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.7 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11 11 0 015.78 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.84 1.19 3.1 0 4.43-2.7 5.4-5.27 5.69.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0012 .5z" />
    </svg>
);

const LinkedinGlyph = ({ size = 15 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M4.98 3.5a2.5 2.5 0 11-.01 5 2.5 2.5 0 01.01-5zM3 9.75h4V21H3zM9.75 9.75h3.83v1.54h.05c.53-1 1.84-2.06 3.79-2.06 4.05 0 4.8 2.66 4.8 6.12V21h-4v-4.9c0-1.17-.02-2.67-1.63-2.67-1.63 0-1.88 1.27-1.88 2.58V21h-4z" />
    </svg>
);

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
            {!done && <span className="pp-cursor">▍</span>}
        </>
    );
};

// Animated number counter.
const CountUp = ({ value, duration = 1100 }) => {
    const [display, setDisplay] = useState(0);

    useEffect(() => {
        if (prefersReducedMotion()) {
            setDisplay(value);
            return undefined;
        }

        let frame;
        const start = performance.now();

        const tick = (now) => {
            const progress = Math.min(1, (now - start) / duration);
            const eased = 1 - Math.pow(1 - progress, 3);
            setDisplay(Math.round(value * eased));
            if (progress < 1) frame = requestAnimationFrame(tick);
        };

        frame = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(frame);
    }, [value, duration]);

    return <>{display}</>;
};

const Info = ({ icon: Icon, label, value, onCopy, mono = false, delay = 0 }) => (
    <div
        className={`pp-info ${onCopy ? "is-copyable" : ""}`}
        style={{ animationDelay: `${delay}ms` }}
        onClick={onCopy && value ? onCopy : undefined}
        role={onCopy ? "button" : undefined}
        tabIndex={onCopy ? 0 : undefined}
        onKeyDown={
            onCopy
                ? (e) => {
                    if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        if (value) onCopy();
                    }
                }
                : undefined
        }
        title={onCopy ? "Click to copy" : undefined}
    >
        <div className="pp-info-top">
            <span className="pp-info-icon">
                <Icon size={14} />
            </span>
            <span className="pp-info-label">{label}</span>
            {onCopy && <Copy size={12} className="pp-info-copy" />}
        </div>
        <p className={`pp-info-value ${mono ? "is-mono" : ""}`}>
            {value || "Not available"}
        </p>
    </div>
);

const PublicProfile = () => {
    const { publicProfileId } = useParams();
    const navigate = useNavigate();

    const [profile, setProfile] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    // UI-only state.
    const [toast, setToast] = useState("");
    const [imgError, setImgError] = useState(false);

    const rootRef = useRef(null);
    const heroRef = useRef(null);

    useEffect(() => {
        const fetchProfile = async () => {
            try {
                setLoading(true);
                setError("");

                const data = await getPublicProfile(publicProfileId);
                setProfile(data.profile);
            } catch (err) {
                setError(
                    err.response?.data?.message ||
                    "Unable to load this profile."
                );
            } finally {
                setLoading(false);
            }
        };

        fetchProfile();
    }, [publicProfileId]);

    // Auto-dismiss toast.
    useEffect(() => {
        if (!toast) return undefined;
        const timer = setTimeout(() => setToast(""), 2400);
        return () => clearTimeout(timer);
    }, [toast]);

    // Cursor torchlight + per-card spotlight.
    useEffect(() => {
        const root = rootRef.current;
        if (!root) return undefined;

        const handleMove = (event) => {
            root.style.setProperty("--tx", `${event.clientX}px`);
            root.style.setProperty("--ty", `${event.clientY}px`);

            const card = event.target.closest
                ? event.target.closest(".pp-spot")
                : null;

            if (card) {
                const rect = card.getBoundingClientRect();
                card.style.setProperty("--mx", `${event.clientX - rect.left}px`);
                card.style.setProperty("--my", `${event.clientY - rect.top}px`);
            }
        };

        window.addEventListener("mousemove", handleMove);
        return () => window.removeEventListener("mousemove", handleMove);
    });

    const copyText = async (text, successMessage) => {
        try {
            await navigator.clipboard.writeText(text);
            setToast(successMessage);
        } catch {
            setToast("Couldn't copy to clipboard");
        }
    };

    // Subtle 3D tilt on the hero card.
    const handleHeroMove = (event) => {
        const hero = heroRef.current;
        if (!hero || prefersReducedMotion()) return;

        const rect = hero.getBoundingClientRect();
        const px = (event.clientX - rect.left) / rect.width - 0.5;
        const py = (event.clientY - rect.top) / rect.height - 0.5;

        hero.style.setProperty("--rx", `${(-py * 3).toFixed(2)}deg`);
        hero.style.setProperty("--ry", `${(px * 3).toFixed(2)}deg`);
    };

    const handleHeroLeave = () => {
        const hero = heroRef.current;
        if (!hero) return;
        hero.style.setProperty("--rx", "0deg");
        hero.style.setProperty("--ry", "0deg");
    };

    const initials = (profile?.fullName || "U")
        .split(" ")
        .filter(Boolean)
        .slice(0, 2)
        .map(word => word[0].toUpperCase())
        .join("");

    const background = (
        <div className="pp-bg" aria-hidden="true">
            <div className="pp-blob pp-blob-a" />
            <div className="pp-blob pp-blob-b" />
            <div className="pp-blob pp-blob-c" />
            <div className="pp-grid" />
            <div className="pp-grid-lit" />
            <div className="pp-torch" />
        </div>
    );

    if (loading) {
        return (
            <main className="pp-root" ref={rootRef}>
                {background}
                <div className="pp-state" role="status">
                    <span className="pp-spinner" />
                    Loading profile...
                </div>
                <style>{styles}</style>
            </main>
        );
    }

    if (error || !profile) {
        return (
            <main className="pp-root" ref={rootRef}>
                {background}
                <div className="pp-state">
                    <div className="pp-state-card pp-spot">
                        <span className="pp-state-icon">
                            <AlertTriangle size={24} />
                        </span>
                        <h2>Profile unavailable</h2>
                        <p>{error || "This profile could not be found."}</p>
                        <button
                            type="button"
                            className="pp-btn pp-btn-primary"
                            onClick={() => navigate("/")}
                        >
                            Go to Dashboard
                        </button>
                    </div>
                </div>
                <style>{styles}</style>
            </main>
        );
    }

    const socialLinks = [
        {
            name: "GitHub",
            value: profile.socialLinks?.github,
            Icon: GithubGlyph,
            tone: "violet"
        },
        {
            name: "LinkedIn",
            value: profile.socialLinks?.linkedin,
            Icon: LinkedinGlyph,
            tone: "blue"
        },
        {
            name: "Portfolio",
            value: profile.socialLinks?.portfolio,
            Icon: Globe,
            tone: "cyan"
        }
    ];

    const linksAdded = socialLinks.filter(({ value }) => value).length;
    const semesterNumber = Number(profile.currentSemester);
    const showImage = profile.profilePicture && !imgError;

    return (
        <main className="pp-root" ref={rootRef}>
            {/* ambient background + cursor torchlight */}
            {background}

            {/* toast */}
            {toast && (
                <div className="pp-toast" role="status" key={toast}>
                    <Check size={15} /> {toast}
                </div>
            )}

            <div className="pp-shell">

                {/* ---------- top bar ---------- */}
                <nav className="pp-topbar">
                    <button
                        type="button"
                        className="pp-back"
                        onClick={() => navigate(-1)}
                    >
                        <ArrowLeft size={16} />
                        <span>Back</span>
                    </button>

                    <div className="pp-crumb">
                        <span className="pp-crumb-dim">campusos</span>
                        <span className="pp-crumb-sep">/</span>
                        <span>public profile</span>
                    </div>

                    <div className="pp-actions">
                        <span className="pp-tag">
                            <span className="pp-tag-dot" />
                            <Globe size={13} /> Public
                        </span>

                        <button
                            type="button"
                            className="pp-btn pp-btn-ghost"
                            onClick={() =>
                                copyText(window.location.href, "Profile link copied!")
                            }
                        >
                            <Copy size={15} />
                            <span>Share Profile</span>
                        </button>
                    </div>
                </nav>

                {/* ---------- heading ---------- */}
                <header className="pp-head">
                    <p className="pp-eyebrow">
                        <TypedText text="// student profile" />
                    </p>
                    <h1 className="pp-title">
                        Public <span className="pp-grad">Profile</span>
                    </h1>
                    <p className="pp-subtitle">
                        A CampusOS student identity
                    </p>
                </header>

                {/* ---------- hero card ---------- */}
                <section
                    className="pp-hero pp-spot"
                    ref={heroRef}
                    onMouseMove={handleHeroMove}
                    onMouseLeave={handleHeroLeave}
                >
                    <div className="pp-hero-banner" aria-hidden="true">
                        <div className="pp-banner-orb pp-banner-orb-a" />
                        <div className="pp-banner-orb pp-banner-orb-b" />
                        <div className="pp-banner-lines" />
                    </div>

                    <div className="pp-hero-body">
                        <div className="pp-avatar-wrap">
                            <div className="pp-avatar-ring" />

                            {showImage ? (
                                <img
                                    src={profile.profilePicture}
                                    alt={profile.fullName}
                                    className="pp-avatar"
                                    onError={() => setImgError(true)}
                                />
                            ) : (
                                <div className="pp-avatar pp-avatar-fallback">
                                    {initials}
                                </div>
                            )}

                            <div className="pp-avatar-badge">
                                <GraduationCap size={18} />
                            </div>
                        </div>

                        <div className="pp-hero-text">
                            <div className="pp-badges">
                                <span className="pp-badge pp-badge-violet">
                                    <Sparkles size={12} />
                                    Student
                                </span>

                                <span className="pp-badge pp-badge-green">
                                    <ShieldCheck size={12} />
                                    CampusOS Member
                                </span>
                            </div>

                            <h2 className="pp-name">
                                <span className="pp-grad">{profile.fullName}</span>
                            </h2>

                            <p className="pp-meta">
                                {profile.branch || "Branch not specified"}
                                <span className="pp-dot" />
                                Semester {profile.currentSemester || "N/A"}
                            </p>

                            <button
                                type="button"
                                className="pp-admission"
                                onClick={() =>
                                    profile.admissionNumber &&
                                    copyText(profile.admissionNumber, "Admission number copied!")
                                }
                                title="Click to copy"
                            >
                                <Hash size={13} />
                                {profile.admissionNumber || "N/A"}
                                <Copy size={12} className="pp-admission-copy" />
                            </button>
                        </div>

                        {/* quick stat tiles */}
                        <div className="pp-hero-stats">
                            <div className="pp-mini">
                                <span className="pp-mini-label">Links Added</span>
                                <span className="pp-mini-value pp-tone-cyan">
                                    <CountUp value={linksAdded} />
                                    <small> / 3</small>
                                </span>
                            </div>

                            <div className="pp-mini">
                                <span className="pp-mini-label">Semester</span>
                                <span className="pp-mini-value pp-tone-violet">
                                    {Number.isFinite(semesterNumber) && semesterNumber > 0 ? (
                                        <CountUp value={semesterNumber} />
                                    ) : (
                                        "N/A"
                                    )}
                                </span>
                            </div>

                            <div className="pp-mini">
                                <span className="pp-mini-label">Visibility</span>
                                <span className="pp-mini-value pp-tone-green">Public</span>
                            </div>
                        </div>
                    </div>
                </section>

                {/* ---------- main grid ---------- */}
                <div className="pp-grid-layout">

                    <section className="pp-panel pp-spot" style={{ animationDelay: "80ms" }}>
                        <div className="pp-panel-head">
                            <div className="pp-icon-box pp-icon-violet">
                                <User size={18} />
                            </div>
                            <div>
                                <h2 className="pp-panel-title">Personal Information</h2>
                                <p className="pp-panel-sub">Student identity</p>
                            </div>
                        </div>

                        <div className="pp-info-grid">
                            <Info
                                icon={User}
                                label="Full Name"
                                value={profile.fullName}
                                delay={120}
                            />
                            <Info
                                icon={Hash}
                                label="Admission Number"
                                value={profile.admissionNumber}
                                mono
                                onCopy={() =>
                                    copyText(profile.admissionNumber, "Admission number copied!")
                                }
                                delay={170}
                            />
                            <Info
                                icon={GraduationCap}
                                label="Branch"
                                value={profile.branch}
                                delay={220}
                            />
                            <Info
                                icon={Globe}
                                label="Current Semester"
                                value={profile.currentSemester ? String(profile.currentSemester) : ""}
                                delay={270}
                            />
                        </div>
                    </section>

                    <section className="pp-panel pp-spot" style={{ animationDelay: "160ms" }}>
                        <div className="pp-panel-head">
                            <div className="pp-icon-box pp-icon-blue">
                                <Globe size={18} />
                            </div>
                            <div>
                                <h2 className="pp-panel-title">Social Links</h2>
                                <p className="pp-panel-sub">Online presence</p>
                            </div>
                        </div>

                        <div className="pp-socials">
                            {socialLinks.map(({ name, value, Icon, tone }, index) => (
                                <div
                                    className="pp-social"
                                    key={name}
                                    style={{ animationDelay: `${index * 70}ms` }}
                                >
                                    <div className={`pp-social-label pp-tone-${tone}`}>
                                        <Icon size={15} />
                                        {name}
                                    </div>

                                    {value ? (
                                        <a
                                            href={value}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className={`pp-link pp-link-${tone}`}
                                        >
                                            <span className="pp-link-text">{value}</span>
                                            <ExternalLink size={14} className="pp-link-arrow" />
                                        </a>
                                    ) : (
                                        <div className="pp-empty">Not added</div>
                                    )}
                                </div>
                            ))}
                        </div>
                    </section>

                </div>
            </div>

            <style>{styles}</style>
        </main>
    );
};

/* =====================================================
   Styles (prefix pp-)
   ===================================================== */

const styles = `
.pp-root {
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
.pp-root *, .pp-root *::before, .pp-root *::after { box-sizing: border-box; }
.pp-root h1, .pp-root h2, .pp-root p { margin: 0; }

/* ---------- background ---------- */
.pp-bg { position: fixed; inset: 0; overflow: hidden; z-index: 0; pointer-events: none; }
.pp-grid {
    position: absolute; inset: 0;
    background-image:
        linear-gradient(rgba(255,255,255,0.035) 1px, transparent 1px),
        linear-gradient(90deg, rgba(255,255,255,0.035) 1px, transparent 1px);
    background-size: 42px 42px;
    mask-image: radial-gradient(ellipse at center, black 0%, transparent 80%);
    -webkit-mask-image: radial-gradient(ellipse at center, black 0%, transparent 80%);
}
.pp-grid-lit {
    position: absolute; inset: 0;
    background-image:
        linear-gradient(rgba(167,139,250,0.28) 1px, transparent 1px),
        linear-gradient(90deg, rgba(167,139,250,0.28) 1px, transparent 1px);
    background-size: 42px 42px;
    mask-image: radial-gradient(260px circle at var(--tx) var(--ty), black 0%, transparent 70%);
    -webkit-mask-image: radial-gradient(260px circle at var(--tx) var(--ty), black 0%, transparent 70%);
}
.pp-torch {
    position: absolute; inset: 0;
    background: radial-gradient(150px circle at var(--tx) var(--ty),
        rgba(124,58,237,0.16), rgba(37,99,235,0.07) 45%, transparent 70%);
}
.pp-blob { position: absolute; border-radius: 9999px; filter: blur(90px); opacity: 0.4; animation: pp-float 16s ease-in-out infinite; }
.pp-blob-a { width: 420px; height: 420px; top: -120px; left: -100px; background: radial-gradient(circle at 30% 30%, #7c3aed, transparent 70%); }
.pp-blob-b { width: 380px; height: 380px; bottom: -140px; right: -80px; background: radial-gradient(circle at 70% 70%, #2563eb, transparent 70%); animation-delay: -5s; }
.pp-blob-c { width: 300px; height: 300px; top: 40%; left: 55%; background: radial-gradient(circle at 50% 50%, #06b6d4, transparent 70%); animation-delay: -9s; opacity: 0.25; }
@keyframes pp-float {
    0%, 100% { transform: translate(0,0) scale(1); }
    33% { transform: translate(30px,-40px) scale(1.08); }
    66% { transform: translate(-25px,25px) scale(0.95); }
}

/* ---------- shell ---------- */
.pp-shell { position: relative; z-index: 1; max-width: 1180px; margin: 0 auto; padding: 22px 28px 70px; }

.pp-state {
    position: relative; z-index: 1; display: flex; align-items: center; justify-content: center; gap: 12px;
    min-height: 100vh; padding: 20px; font-size: 13.5px; color: rgba(255,255,255,0.55);
}
.pp-state-card {
    display: flex; flex-direction: column; align-items: center; gap: 12px; max-width: 420px; padding: 34px 30px; text-align: center;
}
.pp-state-card > * { position: relative; z-index: 1; }
.pp-state-card h2 { font-family: 'Inter', sans-serif; font-size: 20px; font-weight: 700; color: #f5f5f7; }
.pp-state-card p { font-family: 'Inter', sans-serif; font-size: 14px; line-height: 1.6; color: rgba(255,255,255,0.55); }
.pp-state-icon { display: grid; place-items: center; width: 56px; height: 56px; border-radius: 16px; color: #fda4af; background: rgba(251,113,133,0.1); border: 1px solid rgba(251,113,133,0.35); }

.pp-spinner { width: 14px; height: 14px; border-radius: 50%; display: inline-block; border: 2px solid rgba(255,255,255,0.35); border-top-color: white; animation: pp-spin 0.7s linear infinite; }
@keyframes pp-spin { to { transform: rotate(360deg); } }

/* ---------- top bar ---------- */
.pp-topbar {
    display: flex; align-items: center; gap: 14px; flex-wrap: wrap;
    padding: 10px 14px; margin-bottom: 30px; border-radius: 16px;
    background: linear-gradient(110deg, rgba(17,20,33,0.84), rgba(23,20,42,0.8) 52%, rgba(13,24,38,0.84));
    border: 1px solid rgba(167,139,250,0.16);
    box-shadow: 0 8px 28px -20px rgba(124,58,237,0.5);
    backdrop-filter: blur(18px); -webkit-backdrop-filter: blur(18px);
    animation: pp-drop 0.6s cubic-bezier(0.16,1,0.3,1) both;
}
@keyframes pp-drop { from { opacity: 0; transform: translateY(-14px); } to { opacity: 1; transform: translateY(0); } }

.pp-back {
    display: inline-flex; align-items: center; gap: 8px; padding: 9px 14px; border-radius: 11px;
    background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.09);
    color: rgba(255,255,255,0.75); cursor: pointer;
    font-family: 'Inter', 'Helvetica Neue', sans-serif; font-size: 13.5px; font-weight: 500; transition: all 0.2s ease;
}
.pp-back:hover { color: #f5f5f7; border-color: rgba(167,139,250,0.5); background: rgba(124,58,237,0.12); }
.pp-back svg { transition: transform 0.2s ease; }
.pp-back:hover svg { transform: translateX(-3px); }

.pp-crumb { flex: 1; font-size: 12.5px; color: #c4b5fd; letter-spacing: 0.02em; }
.pp-crumb-dim { color: rgba(255,255,255,0.4); }
.pp-crumb-sep { margin: 0 6px; color: #7c3aed; }

.pp-actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.pp-tag {
    display: inline-flex; align-items: center; gap: 7px; padding: 7px 12px; border-radius: 10px;
    font-family: 'Inter', sans-serif; font-size: 12px; font-weight: 500;
    color: #6ee7b7; background: rgba(52,211,153,0.1); border: 1px solid rgba(52,211,153,0.3);
}
.pp-tag-dot { width: 7px; height: 7px; border-radius: 50%; background: #34d399; box-shadow: 0 0 10px #34d399; animation: pp-pulse 2s ease-in-out infinite; }
@keyframes pp-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.45; } }

/* ---------- buttons ---------- */
.pp-btn {
    position: relative; display: inline-flex; align-items: center; justify-content: center; gap: 8px;
    padding: 10px 16px; border-radius: 11px; cursor: pointer; overflow: hidden;
    font-family: 'Inter', 'Helvetica Neue', sans-serif; font-size: 13.5px; font-weight: 600;
    border: 1px solid transparent; color: white;
    transition: transform 0.15s ease, box-shadow 0.25s ease, background-position 0.5s ease, border-color 0.2s ease, background 0.2s ease;
}
.pp-btn:hover { transform: translateY(-1px); }
.pp-btn-primary { background: linear-gradient(90deg, #7c3aed, #2563eb, #06b6d4); background-size: 200% auto; box-shadow: 0 10px 26px -12px rgba(124,58,237,0.8); }
.pp-btn-primary:hover { background-position: 100% center; box-shadow: 0 14px 30px -10px rgba(124,58,237,0.9); }
.pp-btn-ghost { background: rgba(124,58,237,0.1); border-color: rgba(124,58,237,0.4); color: #c4b5fd; }
.pp-btn-ghost:hover { background: rgba(124,58,237,0.2); border-color: rgba(167,139,250,0.7); color: #f5f3ff; }

/* ---------- heading ---------- */
.pp-head { margin-bottom: 22px; }
.pp-eyebrow { font-size: 12.5px; color: #7c3aed; margin: 0 0 10px; letter-spacing: 0.02em; min-height: 16px; }
.pp-title { font-family: 'Inter', 'Helvetica Neue', sans-serif; font-size: 32px; font-weight: 700; color: #f5f5f7; margin: 0 0 8px; letter-spacing: -0.02em; }
.pp-subtitle { font-family: 'Inter', 'Helvetica Neue', sans-serif; font-size: 14.5px; color: rgba(255,255,255,0.5); }

.pp-grad {
    background: linear-gradient(90deg, #a78bfa, #60a5fa, #22d3ee); background-size: 200% auto;
    -webkit-background-clip: text; background-clip: text; color: transparent;
    animation: pp-shine 6s linear infinite;
}
@keyframes pp-shine { to { background-position: 200% center; } }
.pp-cursor { display: inline-block; margin-left: 1px; color: #a78bfa; animation: pp-blink 0.9s step-end infinite; }
@keyframes pp-blink { 0%, 100% { opacity: 1; } 50% { opacity: 0; } }

/* ---------- spotlight cards ---------- */
.pp-spot {
    --mx: 50%; --my: 50%;
    position: relative; border-radius: 18px; overflow: hidden;
    background: rgba(17,20,33,0.72); border: 1px solid rgba(255,255,255,0.08);
    box-shadow: 0 0 0 1px rgba(124,58,237,0.06), 0 24px 50px -24px rgba(0,0,0,0.7);
    backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
    animation: pp-in 0.7s cubic-bezier(0.16,1,0.3,1) both;
}
.pp-spot::after {
    content: ""; position: absolute; inset: 0; border-radius: inherit; pointer-events: none;
    background: radial-gradient(320px circle at var(--mx) var(--my), rgba(167,139,250,0.13), transparent 60%);
    opacity: 0; transition: opacity 0.3s ease;
}
.pp-spot::before {
    content: ""; position: absolute; inset: 0; border-radius: inherit; padding: 1px; pointer-events: none; z-index: 2;
    background: radial-gradient(240px circle at var(--mx) var(--my), rgba(124,58,237,0.95), rgba(6,182,212,0.55) 40%, transparent 70%);
    -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
    -webkit-mask-composite: xor;
    mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0);
    opacity: 0; transition: opacity 0.3s ease;
}
.pp-spot:hover::before, .pp-spot:hover::after { opacity: 1; }
@keyframes pp-in { from { opacity: 0; transform: translateY(22px) scale(0.98); } to { opacity: 1; transform: translateY(0) scale(1); } }

/* ---------- hero ---------- */
.pp-hero {
    --rx: 0deg; --ry: 0deg;
    margin-bottom: 20px;
    transform: perspective(1200px) rotateX(var(--rx)) rotateY(var(--ry));
    transition: transform 0.25s ease-out; animation-delay: 40ms;
}
.pp-hero > * { position: relative; z-index: 1; }

.pp-hero-banner {
    position: relative; height: 150px; overflow: hidden;
    background: linear-gradient(120deg, rgba(124,58,237,0.5), rgba(37,99,235,0.38) 55%, rgba(6,182,212,0.3));
    border-bottom: 1px solid rgba(255,255,255,0.07);
}
.pp-banner-orb { position: absolute; border-radius: 50%; filter: blur(40px); animation: pp-float 12s ease-in-out infinite; }
.pp-banner-orb-a { width: 220px; height: 220px; top: -90px; left: 8%; background: rgba(167,139,250,0.55); }
.pp-banner-orb-b { width: 260px; height: 260px; bottom: -150px; right: 6%; background: rgba(34,211,238,0.4); animation-delay: -6s; }
.pp-banner-lines {
    position: absolute; inset: 0; opacity: 0.55;
    background-image:
        linear-gradient(rgba(255,255,255,0.08) 1px, transparent 1px),
        linear-gradient(90deg, rgba(255,255,255,0.08) 1px, transparent 1px);
    background-size: 28px 28px;
    mask-image: linear-gradient(to bottom, black, transparent);
    -webkit-mask-image: linear-gradient(to bottom, black, transparent);
}
.pp-banner-lines::after {
    content: ""; position: absolute; top: 0; bottom: 0; width: 120px; left: -140px;
    background: linear-gradient(90deg, transparent, rgba(255,255,255,0.2), transparent);
    animation: pp-sweep 5.5s ease-in-out infinite;
}
@keyframes pp-sweep { 0% { left: -140px; } 60%, 100% { left: 110%; } }

.pp-hero-body { display: grid; grid-template-columns: auto minmax(0,1fr) auto; align-items: end; gap: 26px; padding: 0 30px 28px; margin-top: -58px; }

.pp-avatar-wrap { position: relative; width: 136px; height: 136px; flex-shrink: 0; }
.pp-avatar-ring {
    position: absolute; inset: -5px; border-radius: 28px;
    background: conic-gradient(from 0deg, #7c3aed, #2563eb, #22d3ee, #a78bfa, #7c3aed);
    animation: pp-spin 6s linear infinite; filter: blur(0.5px); box-shadow: 0 0 34px -6px rgba(124,58,237,0.8);
}
.pp-avatar {
    position: relative; width: 100%; height: 100%; border-radius: 24px; object-fit: cover;
    border: 3px solid #0f1220; background: #0f1220; transition: transform 0.35s cubic-bezier(0.16,1,0.3,1);
}
.pp-avatar-wrap:hover .pp-avatar { transform: scale(1.04); }
.pp-avatar-fallback { display: flex; align-items: center; justify-content: center; font-family: 'Inter', sans-serif; font-size: 44px; font-weight: 700; color: white; background: linear-gradient(135deg, #7c3aed, #2563eb); }
.pp-avatar-badge {
    position: absolute; right: -8px; bottom: -8px; z-index: 2; display: grid; place-items: center; width: 38px; height: 38px; border-radius: 12px;
    color: #c4b5fd; background: #151830; border: 1px solid rgba(167,139,250,0.4); box-shadow: 0 0 18px -4px rgba(124,58,237,0.8);
    animation: pp-bob 3.2s ease-in-out infinite;
}
@keyframes pp-bob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-4px); } }

.pp-hero-text { min-width: 0; padding-bottom: 4px; }
.pp-badges { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; }
.pp-badge { display: inline-flex; align-items: center; gap: 6px; padding: 4px 11px; border-radius: 9999px; font-family: 'Inter', sans-serif; font-size: 11.5px; font-weight: 600; }
.pp-badge-violet { color: #c4b5fd; background: rgba(124,58,237,0.14); border: 1px solid rgba(124,58,237,0.38); }
.pp-badge-green { color: #6ee7b7; background: rgba(52,211,153,0.1); border: 1px solid rgba(52,211,153,0.3); }

.pp-name { margin-bottom: 8px; font-family: 'Inter', sans-serif; font-size: clamp(26px, 3.4vw, 36px); font-weight: 700; letter-spacing: -0.03em; overflow-wrap: anywhere; }
.pp-meta { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; margin-bottom: 14px; font-family: 'Inter', sans-serif; font-size: 14px; color: rgba(255,255,255,0.58); }
.pp-dot { width: 4px; height: 4px; border-radius: 50%; background: #7c3aed; }

.pp-admission {
    display: inline-flex; align-items: center; gap: 8px; padding: 7px 12px; border-radius: 10px; cursor: pointer;
    color: #60a5fa; background: rgba(37,99,235,0.1); border: 1px solid rgba(37,99,235,0.35);
    font-family: 'JetBrains Mono', monospace; font-size: 13px; transition: all 0.2s ease;
}
.pp-admission:hover { background: rgba(37,99,235,0.2); box-shadow: 0 0 22px -8px rgba(96,165,250,0.9); }
.pp-admission-copy { opacity: 0; margin-left: 2px; transition: opacity 0.2s ease; }
.pp-admission:hover .pp-admission-copy { opacity: 0.85; }

.pp-hero-stats { display: flex; gap: 10px; align-self: end; }
.pp-mini {
    display: flex; flex-direction: column; gap: 6px; min-width: 112px; padding: 13px 15px; border-radius: 13px;
    background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.08);
    transition: transform 0.2s ease, border-color 0.2s ease;
}
.pp-mini:hover { transform: translateY(-3px); border-color: rgba(167,139,250,0.35); }
.pp-mini-label { font-family: 'Inter', sans-serif; font-size: 11.5px; color: rgba(255,255,255,0.5); }
.pp-mini-value { font-family: 'Inter', sans-serif; font-size: 21px; font-weight: 700; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
.pp-mini-value small { font-size: 13px; font-weight: 500; color: rgba(255,255,255,0.4); }

.pp-tone-cyan { color: #22d3ee; }
.pp-tone-green { color: #34d399; }
.pp-tone-violet { color: #a78bfa; }
.pp-tone-blue { color: #60a5fa; }

/* ---------- layout ---------- */
.pp-grid-layout { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); gap: 20px; align-items: start; }

/* ---------- panels ---------- */
.pp-panel { padding: 22px 24px 24px; }
.pp-panel > * { position: relative; z-index: 1; }
.pp-panel-head { display: flex; align-items: center; gap: 13px; margin-bottom: 20px; }
.pp-panel-title { font-family: 'Inter', sans-serif; font-size: 16px; font-weight: 600; color: #f5f5f7; }
.pp-panel-sub { margin-top: 3px; font-family: 'Inter', sans-serif; font-size: 12px; color: rgba(255,255,255,0.42); }
.pp-icon-box { display: grid; place-items: center; width: 40px; height: 40px; border-radius: 12px; border: 1px solid; flex-shrink: 0; }
.pp-icon-violet { color: #a78bfa; background: rgba(124,58,237,0.14); border-color: rgba(124,58,237,0.32); }
.pp-icon-blue { color: #60a5fa; background: rgba(37,99,235,0.14); border-color: rgba(37,99,235,0.35); }

/* ---------- info cards ---------- */
.pp-info-grid { display: grid; grid-template-columns: repeat(2, minmax(0,1fr)); gap: 12px; }
.pp-info {
    padding: 14px 15px; border-radius: 13px; min-width: 0;
    background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.07);
    transition: transform 0.22s ease, border-color 0.22s ease, background 0.22s ease, box-shadow 0.22s ease;
    animation: pp-in 0.6s cubic-bezier(0.16,1,0.3,1) both;
}
.pp-info:hover { transform: translateY(-3px); border-color: rgba(167,139,250,0.32); background: rgba(124,58,237,0.06); box-shadow: 0 14px 30px -22px rgba(124,58,237,0.9); }
.pp-info.is-copyable { cursor: pointer; }
.pp-info.is-copyable:focus-visible { outline: 2px solid #7c3aed; outline-offset: 2px; }
.pp-info-top { display: flex; align-items: center; gap: 8px; margin-bottom: 9px; }
.pp-info-icon { display: grid; place-items: center; width: 24px; height: 24px; border-radius: 8px; color: #a78bfa; background: rgba(124,58,237,0.14); }
.pp-info-label { font-family: 'Inter', sans-serif; font-size: 11.5px; color: rgba(255,255,255,0.48); }
.pp-info-copy { margin-left: auto; color: #a78bfa; opacity: 0; transition: opacity 0.2s ease; }
.pp-info:hover .pp-info-copy { opacity: 0.9; }
.pp-info-value { font-family: 'Inter', sans-serif; font-size: 14px; font-weight: 500; color: #e5e7eb; overflow-wrap: anywhere; }
.pp-info-value.is-mono { font-family: 'JetBrains Mono', monospace; font-size: 13px; color: #93c5fd; }

/* ---------- socials ---------- */
.pp-socials { display: flex; flex-direction: column; gap: 16px; }
.pp-social { animation: pp-in 0.6s cubic-bezier(0.16,1,0.3,1) both; }
.pp-social-label { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; font-family: 'Inter', sans-serif; font-size: 12.5px; font-weight: 500; }
.pp-link {
    position: relative; display: flex; align-items: center; justify-content: space-between; gap: 10px;
    padding: 12px 14px; border-radius: 12px; text-decoration: none; overflow: hidden;
    font-family: 'Inter', sans-serif; font-size: 13px;
    background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.08);
    transition: transform 0.2s ease, border-color 0.2s ease, background 0.2s ease, box-shadow 0.25s ease;
}
.pp-link-violet { color: #c4b5fd; }
.pp-link-blue { color: #93c5fd; }
.pp-link-cyan { color: #67e8f9; }
.pp-link:hover { transform: translateX(4px); background: rgba(124,58,237,0.08); border-color: rgba(167,139,250,0.45); box-shadow: 0 12px 28px -18px rgba(124,58,237,0.9); }
.pp-link:focus-visible { outline: 2px solid #7c3aed; outline-offset: 2px; }
.pp-link-text { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pp-link-arrow { flex-shrink: 0; transition: transform 0.2s ease; }
.pp-link:hover .pp-link-arrow { transform: translate(2px, -2px); }
.pp-empty { padding: 12px 14px; border-radius: 12px; font-family: 'Inter', sans-serif; font-size: 13px; color: rgba(255,255,255,0.3); border: 1px dashed rgba(167,139,250,0.28); background: rgba(124,58,237,0.04); }

/* ---------- toast ---------- */
.pp-toast {
    position: fixed; top: 22px; left: 50%; z-index: 50; transform: translateX(-50%);
    display: inline-flex; align-items: center; gap: 8px; max-width: calc(100% - 32px);
    padding: 11px 18px; border-radius: 12px;
    font-family: 'Inter', sans-serif; font-size: 13px; font-weight: 500; color: #6ee7b7;
    background: rgba(12,28,26,0.92); border: 1px solid rgba(52,211,153,0.35);
    box-shadow: 0 18px 40px -16px rgba(0,0,0,0.8), 0 0 30px -12px rgba(52,211,153,0.6);
    backdrop-filter: blur(14px); animation: pp-toast 0.4s cubic-bezier(0.16,1,0.3,1) both;
}
@keyframes pp-toast { from { opacity: 0; top: 4px; } to { opacity: 1; top: 22px; } }

/* ---------- responsive ---------- */
@media (max-width: 1020px) {
    .pp-hero-body { grid-template-columns: auto minmax(0,1fr); }
    .pp-hero-stats { grid-column: 1 / -1; }
    .pp-mini { flex: 1; }
    .pp-grid-layout { grid-template-columns: 1fr; }
}

@media (max-width: 640px) {
    .pp-shell { padding: 14px 14px 50px; }
    .pp-topbar { padding: 10px; }
    .pp-crumb { display: none; }
    .pp-actions { margin-left: auto; }
    .pp-back span, .pp-actions .pp-btn span { display: none; }
    .pp-actions .pp-btn { padding: 10px 12px; }
    .pp-title { font-size: 26px; }
    .pp-hero-banner { height: 120px; }
    .pp-hero-body { grid-template-columns: 1fr; justify-items: center; text-align: center; padding: 0 18px 22px; gap: 18px; }
    .pp-badges, .pp-meta { justify-content: center; }
    .pp-hero-stats { width: 100%; flex-wrap: wrap; }
    .pp-mini { min-width: 0; flex: 1 1 100px; }
    .pp-info-grid { grid-template-columns: 1fr; }
    .pp-panel { padding: 18px; }
}

@media (prefers-reduced-motion: reduce) {
    .pp-blob, .pp-grad, .pp-cursor, .pp-avatar-ring, .pp-avatar-badge, .pp-banner-orb, .pp-banner-lines::after, .pp-tag-dot { animation: none; }
    .pp-spot, .pp-info, .pp-social, .pp-topbar, .pp-toast { animation: none; }
    .pp-hero { transform: none; }
}
`;

export default PublicProfile;