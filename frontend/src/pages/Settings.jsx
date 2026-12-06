import { useEffect, useMemo, useRef, useState } from "react";
import { useDispatch } from "react-redux";
import { useNavigate } from "react-router-dom";
import {
    Shield,
    Globe,
    Lock,
    User,
    KeyRound,
    LogOut,
    Trash2,
    Loader2,
    Save,
    ArrowLeft,
    Eye,
    EyeOff,
    Check,
    AlertTriangle,
    Mail,
    Hash,
    BookOpen,
    GraduationCap,
    Link as LinkIcon
} from "lucide-react";

import {
    getMyProfile,
    updateMyProfile,
    updateProfileVisibility
} from "../services/profileService";

import api from "../services/api";
import { clearAuth } from "../features/auth/authSlice.js";

// Change these paths if your backend uses different routes.
const API_ROUTES = {
    changePassword: "/auth/change-password",
    logout: "/auth/logout",
    deleteAccount: "/auth/delete-account"
};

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

const TypedText = ({ text, speed = 28 }) => {
    const [count, setCount] = useState(0);
    const done = count >= text.length;

    useEffect(() => {
        if (done) return undefined;
        const timer = setTimeout(() => setCount((c) => c + 1), speed);
        return () => clearTimeout(timer);
    }, [count, done, speed]);

    return (
        <>
            {text.slice(0, count)}
            {!done && <span className="st-cursor">▍</span>}
        </>
    );
};

const NAV = [
    { id: "visibility", label: "Visibility", icon: Shield },
    { id: "links", label: "Social Links", icon: LinkIcon },
    { id: "account", label: "Account Info", icon: User },
    { id: "security", label: "Security", icon: KeyRound },
    { id: "danger", label: "Danger Zone", icon: Trash2 }
];

const SOCIAL = [
    { name: "github", label: "GitHub", icon: GithubGlyph, placeholder: "https://github.com/username" },
    { name: "linkedin", label: "LinkedIn", icon: LinkedinGlyph, placeholder: "https://linkedin.com/in/username" },
    { name: "portfolio", label: "Portfolio", icon: Globe, placeholder: "https://yourportfolio.com" }
];

const getPasswordStrength = (value) => {
    if (!value) return { score: 0, label: "", tone: "" };

    let score = 0;
    if (value.length >= 8) score += 1;
    if (value.length >= 12) score += 1;
    if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score += 1;
    if (/\d/.test(value)) score += 1;
    if (/[^A-Za-z0-9]/.test(value)) score += 1;

    const capped = Math.min(4, score);
    const map = [
        { label: "Very weak", tone: "bad" },
        { label: "Weak", tone: "bad" },
        { label: "Fair", tone: "warn" },
        { label: "Good", tone: "good" },
        { label: "Strong", tone: "great" }
    ];

    return { score: capped, ...map[capped] };
};

export default function Settings() {
    const dispatch = useDispatch();
    const navigate = useNavigate();

    const [profile, setProfile] = useState(null);
    const [loading, setLoading] = useState(true);
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");

    const [savingVisibility, setSavingVisibility] = useState(false);
    const [savingLinks, setSavingLinks] = useState(false);
    const [changingPassword, setChangingPassword] = useState(false);
    const [loggingOut, setLoggingOut] = useState(false);
    const [deletingAccount, setDeletingAccount] = useState(false);

    const [isPublic, setIsPublic] = useState(true);

    const [socialLinks, setSocialLinks] = useState({
        github: "",
        linkedin: "",
        portfolio: ""
    });

    const [passwords, setPasswords] = useState({
        currentPassword: "",
        newPassword: "",
        confirmPassword: ""
    });

    const [showPasswords, setShowPasswords] = useState(false);
    const [activeSection, setActiveSection] = useState("visibility");

    const rootRef = useRef(null);

    const showMessage = (text) => {
        setError("");
        setMessage(text);
    };

    const showError = (text) => {
        setMessage("");
        setError(text);
    };

    // Auto-dismiss toast.
    useEffect(() => {
        if (!message && !error) return undefined;
        const timer = setTimeout(() => {
            setMessage("");
            setError("");
        }, 4200);
        return () => clearTimeout(timer);
    }, [message, error]);

    // Cursor torchlight + per-card spotlight.
    useEffect(() => {
        const root = rootRef.current;
        if (!root) return undefined;

        const handleMove = (event) => {
            root.style.setProperty("--tx", `${event.clientX}px`);
            root.style.setProperty("--ty", `${event.clientY}px`);

            const card = event.target.closest
                ? event.target.closest(".spot")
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

    useEffect(() => {
        const fetchSettings = async () => {
            try {
                const data = await getMyProfile();
                const user = data.profile;

                setProfile(user);
                setIsPublic(user.isProfilePublic);

                setSocialLinks({
                    github: user.socialLinks?.github || "",
                    linkedin: user.socialLinks?.linkedin || "",
                    portfolio: user.socialLinks?.portfolio || ""
                });
            } catch (err) {
                console.error("Settings fetch error:", err);
                showError(
                    err.response?.data?.message ||
                    "Failed to load settings."
                );
            } finally {
                setLoading(false);
            }
        };

        fetchSettings();
    }, []);

    // Highlight the section currently in view.
    useEffect(() => {
        if (loading || !profile) return undefined;

        const observer = new IntersectionObserver(
            (entries) => {
                const visible = entries
                    .filter((entry) => entry.isIntersecting)
                    .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];

                if (visible) setActiveSection(visible.target.id);
            },
            { rootMargin: "-25% 0px -55% 0px", threshold: [0, 0.2, 0.5] }
        );

        NAV.forEach(({ id }) => {
            const el = document.getElementById(id);
            if (el) observer.observe(el);
        });

        return () => observer.disconnect();
    }, [loading, profile]);

    const scrollToSection = (id) => {
        const el = document.getElementById(id);
        if (el) {
            el.scrollIntoView({ behavior: "smooth", block: "start" });
            setActiveSection(id);
        }
    };

    const handleVisibilityChange = async () => {
        const newValue = !isPublic;

        try {
            setSavingVisibility(true);
            setMessage("");
            setError("");

            await updateProfileVisibility(newValue);

            setIsPublic(newValue);

            setProfile((prev) => ({
                ...prev,
                isProfilePublic: newValue
            }));

            showMessage(
                newValue
                    ? "Your profile is now public."
                    : "Your profile is now private."
            );
        } catch (err) {
            showError(
                err.response?.data?.message ||
                "Failed to update profile visibility."
            );
        } finally {
            setSavingVisibility(false);
        }
    };

    const handleLinkChange = (e) => {
        const { name, value } = e.target;

        setSocialLinks((prev) => ({
            ...prev,
            [name]: value
        }));
    };

    const handleSaveLinks = async (e) => {
        e.preventDefault();

        try {
            setSavingLinks(true);
            setMessage("");
            setError("");

            const data = await updateMyProfile({
                socialLinks
            });

            setProfile(data.profile || {
                ...profile,
                socialLinks
            });

            showMessage("Social links updated successfully.");
        } catch (err) {
            showError(
                err.response?.data?.message ||
                "Failed to update social links."
            );
        } finally {
            setSavingLinks(false);
        }
    };


    const handlePasswordChange = async (e) => {
        e.preventDefault();

        if (
            !passwords.currentPassword ||
            !passwords.newPassword ||
            !passwords.confirmPassword
        ) {
            return showError("Please fill in all password fields.");
        }

        if (passwords.newPassword.length < 8) {
            return showError("New password must be at least 8 characters.");
        }

        if (passwords.newPassword !== passwords.confirmPassword) {
            return showError("New passwords do not match.");
        }

        try {
            setChangingPassword(true);
            setMessage("");
            setError("");

            const response = await api.patch(API_ROUTES.changePassword, {
                currentPassword: passwords.currentPassword,
                newPassword: passwords.newPassword
            });

            if (response.data.success) {
                dispatch(clearAuth());
                navigate("/login", { replace: true });
            }

        } catch (err) {
            showError(
                err.response?.data?.message ||
                "Failed to change password."
            );
        } finally {
            setChangingPassword(false);
        }
    };


    const handleLogout = async () => {
        try {
            setLoggingOut(true);

            await api.post(API_ROUTES.logout);

            dispatch(clearAuth());
            navigate("/login", { replace: true });
        } catch (err) {
            showError(
                err.response?.data?.message ||
                "Logout failed. Please try again."
            );
        } finally {
            setLoggingOut(false);
        }
    };

    const handleDeleteAccount = async () => {
        const confirmed = window.confirm(
            "Are you sure you want to permanently delete your account? This action cannot be undone."
        );

        if (!confirmed) return;

        try {
            setDeletingAccount(true);
            setMessage("");
            setError("");

            await api.delete(API_ROUTES.deleteAccount);

            dispatch(clearAuth());
            navigate("/login", { replace: true });
        } catch (err) {
            showError(
                err.response?.data?.message ||
                "Failed to delete account."
            );
        } finally {
            setDeletingAccount(false);
        }
    };

    const linksDirty = useMemo(() => {
        if (!profile) return false;
        return SOCIAL.some(
            ({ name }) =>
                (socialLinks[name] || "") !== (profile.socialLinks?.[name] || "")
        );
    }, [socialLinks, profile]);

    const strength = getPasswordStrength(passwords.newPassword);
    const passwordsMatch =
        passwords.confirmPassword &&
        passwords.newPassword === passwords.confirmPassword;
    const passwordsMismatch =
        passwords.confirmPassword &&
        passwords.newPassword !== passwords.confirmPassword;

    if (loading) {
        return (
            <main className="st-root" ref={rootRef}>
                <div className="st-loading">
                    <Loader2 className="st-spin" size={20} />
                    Loading settings...
                </div>
                <style>{styles}</style>
            </main>
        );
    }

    if (!profile) {
        return (
            <main className="st-root" ref={rootRef}>
                <div className="st-loading st-loading-col">
                    <AlertTriangle size={26} className="st-tone-rose" />
                    <h2>Unable to load settings</h2>
                    <p>{error || "Please try again later."}</p>
                </div>
                <style>{styles}</style>
            </main>
        );
    }

    const accountFields = [
        { label: "Full Name", value: profile.fullName, icon: User },
        { label: "Email Address", value: profile.email, icon: Mail },
        { label: "Admission Number", value: profile.admissionNumber, icon: Hash, mono: true },
        { label: "Branch", value: profile.branch, icon: BookOpen },
        { label: "Current Semester", value: profile.currentSemester ?? "", icon: GraduationCap }
    ];

    const passwordFields = [
        { key: "currentPassword", label: "Current Password", placeholder: "Enter current password", auto: "current-password" },
        { key: "newPassword", label: "New Password", placeholder: "At least 8 characters", auto: "new-password" },
        { key: "confirmPassword", label: "Confirm New Password", placeholder: "Re-enter new password", auto: "new-password" }
    ];

    return (
        <main className="st-root" ref={rootRef}>
            {/* ambient background + cursor torchlight */}
            <div className="st-bg" aria-hidden="true">
                <div className="st-blob st-blob-a" />
                <div className="st-blob st-blob-b" />
                <div className="st-blob st-blob-c" />
                <div className="st-grid" />
                <div className="st-grid-lit" />
                <div className="st-torch" />
            </div>

            {/* toast */}
            {(message || error) && (
                <div
                    className={`st-toast ${error ? "is-error" : "is-success"}`}
                    role="status"
                    key={error || message}
                >
                    {error ? <AlertTriangle size={15} /> : <Check size={15} />}
                    <span>{error || message}</span>
                </div>
            )}

            <div className="st-shell">

                {/* ---------- top bar ---------- */}
                <div className="st-topbar">
                    <button
                        type="button"
                        className="st-back"
                        onClick={() => navigate("/")}
                    >
                        <ArrowLeft size={16} />
                        <span>Dashboard</span>
                    </button>

                    <div className="st-crumb">
                        <span className="st-crumb-dim">campusos</span>
                        <span className="st-crumb-sep">/</span>
                        <span>settings</span>
                    </div>

                    <span className="st-user-chip">
                        <span className="st-user-dot" />
                        {profile.admissionNumber}
                    </span>
                </div>

                {/* ---------- heading ---------- */}
                <header className="st-head">
                    <p className="st-eyebrow">
                        <TypedText text="// account configuration" />
                    </p>
                    <h1 className="st-title">
                        <span className="st-grad">Settings</span>
                    </h1>
                    <p className="st-subtitle">
                        Manage your profile and account preferences.
                    </p>
                </header>

                <div className="st-layout">

                    {/* ---------- side nav ---------- */}
                    <aside className="st-nav-wrap">
                        <nav className="st-nav" aria-label="Settings sections">
                            {NAV.map(({ id, label, icon: Icon }) => (
                                <button
                                    key={id}
                                    type="button"
                                    className={`st-nav-item ${activeSection === id ? "is-active" : ""} ${id === "danger" ? "is-danger" : ""}`}
                                    onClick={() => scrollToSection(id)}
                                    aria-current={activeSection === id ? "true" : undefined}
                                >
                                    <Icon size={16} />
                                    <span>{label}</span>
                                </button>
                            ))}
                        </nav>
                    </aside>

                    {/* ---------- content ---------- */}
                    <div className="st-content">

                        {/* VISIBILITY */}
                        <section id="visibility" className="st-section">
                            <SectionHeading
                                icon={Shield}
                                tone="violet"
                                title="Profile Settings"
                                subtitle="Manage your public profile and visibility."
                            />

                            <div className="st-card spot" style={{ animationDelay: "60ms" }}>
                                <div className="st-vis-top">
                                    <div className="st-vis-info">
                                        <div className={`st-vis-icon ${isPublic ? "is-public" : "is-private"}`}>
                                            <span className="st-vis-icon-swap" key={String(isPublic)}>
                                                {isPublic ? <Globe size={22} /> : <Lock size={22} />}
                                            </span>
                                        </div>

                                        <div>
                                            <h3>{isPublic ? "Public Profile" : "Private Profile"}</h3>
                                            <p>
                                                {isPublic
                                                    ? "Other students can discover and view your public profile."
                                                    : "Your profile is hidden from Student Discovery and public profile links."}
                                            </p>
                                        </div>
                                    </div>

                                    <button
                                        type="button"
                                        className={`st-toggle ${isPublic ? "is-on" : ""}`}
                                        onClick={handleVisibilityChange}
                                        disabled={savingVisibility}
                                        aria-label="Toggle profile visibility"
                                        aria-pressed={isPublic}
                                    >
                                        <span className="st-toggle-knob">
                                            {savingVisibility && <Loader2 size={12} className="st-spin" />}
                                        </span>
                                    </button>
                                </div>

                                <div className="st-status">
                                    <span className={`st-status-dot ${isPublic ? "public" : "private"}`} />
                                    Your profile is currently{" "}
                                    <b className={isPublic ? "st-tone-green" : "st-tone-amber"}>
                                        {isPublic ? "public" : "private"}
                                    </b>
                                    .
                                </div>
                            </div>
                        </section>

                        {/* SOCIAL LINKS */}
                        <section id="links" className="st-section">
                            <SectionHeading
                                icon={LinkIcon}
                                tone="blue"
                                title="Social Links"
                                subtitle="Manage the links displayed on your public profile."
                            />

                            <form
                                className="st-card spot"
                                style={{ animationDelay: "120ms" }}
                                onSubmit={handleSaveLinks}
                            >
                                <div className="st-fields">
                                    {SOCIAL.map(({ name, label, icon: Icon, placeholder }) => (
                                        <div className="st-field" key={name}>
                                            <label htmlFor={`settings-${name}`}>{label}</label>
                                            <div className="st-input-wrap">
                                                <span className="st-input-icon">
                                                    <Icon size={15} />
                                                </span>
                                                <input
                                                    id={`settings-${name}`}
                                                    name={name}
                                                    value={socialLinks[name]}
                                                    onChange={handleLinkChange}
                                                    placeholder={placeholder}
                                                    className="st-input has-icon"
                                                />
                                            </div>
                                        </div>
                                    ))}
                                </div>

                                <div className="st-form-foot">
                                    <span className={`st-dirty ${linksDirty ? "is-visible" : ""}`}>
                                        <span className="st-dirty-dot" />
                                        Unsaved changes
                                    </span>

                                    <button
                                        type="submit"
                                        className="st-btn st-btn-primary"
                                        disabled={savingLinks}
                                    >
                                        {savingLinks ? (
                                            <Loader2 size={16} className="st-spin" />
                                        ) : (
                                            <Save size={16} />
                                        )}
                                        Save Links
                                    </button>
                                </div>
                            </form>
                        </section>

                        {/* ACCOUNT INFO */}
                        <section id="account" className="st-section">
                            <SectionHeading
                                icon={User}
                                tone="cyan"
                                title="Account Information"
                                subtitle="Your registered account details."
                            />

                            <div className="st-card spot" style={{ animationDelay: "180ms" }}>
                                <div className="st-readonly-grid">
                                    {accountFields.map(({ label, value, icon: Icon, mono }, index) => (
                                        <div
                                            className="st-readonly"
                                            key={label}
                                            style={{ animationDelay: `${index * 60}ms` }}
                                        >
                                            <div className="st-readonly-top">
                                                <span className="st-readonly-icon">
                                                    <Icon size={13} />
                                                </span>
                                                <span>{label}</span>
                                                <Lock size={11} className="st-readonly-lock" />
                                            </div>
                                            <p className={mono ? "is-mono" : ""}>
                                                {value === "" || value === undefined || value === null
                                                    ? "Not available"
                                                    : value}
                                            </p>
                                        </div>
                                    ))}
                                </div>

                                <p className="st-note">
                                    Account information is managed through your registered
                                    student account and cannot be edited here.
                                </p>
                            </div>
                        </section>

                        {/* SECURITY */}
                        <section id="security" className="st-section">
                            <SectionHeading
                                icon={KeyRound}
                                tone="violet"
                                title="Account & Security"
                                subtitle="Keep your account secure by updating your password."
                            />

                            <form
                                className="st-card spot"
                                style={{ animationDelay: "240ms" }}
                                onSubmit={handlePasswordChange}
                            >
                                <div className="st-card-title">
                                    <div>
                                        <h3>Change Password</h3>
                                        <p>Choose a strong password you haven&apos;t used before.</p>
                                    </div>

                                    <button
                                        type="button"
                                        className="st-eye"
                                        onClick={() => setShowPasswords((v) => !v)}
                                        aria-pressed={showPasswords}
                                    >
                                        {showPasswords ? <EyeOff size={15} /> : <Eye size={15} />}
                                        {showPasswords ? "Hide" : "Show"}
                                    </button>
                                </div>

                                <div className="st-fields">
                                    {passwordFields.map(({ key, label, placeholder, auto }) => (
                                        <div className="st-field" key={key}>
                                            <label htmlFor={key}>{label}</label>
                                            <div className="st-input-wrap">
                                                <span className="st-input-icon">
                                                    <KeyRound size={15} />
                                                </span>
                                                <input
                                                    id={key}
                                                    type={showPasswords ? "text" : "password"}
                                                    autoComplete={auto}
                                                    value={passwords[key]}
                                                    onChange={(e) =>
                                                        setPasswords((prev) => ({
                                                            ...prev,
                                                            [key]: e.target.value
                                                        }))
                                                    }
                                                    placeholder={placeholder}
                                                    className={`st-input has-icon ${key === "confirmPassword" && passwordsMismatch
                                                        ? "is-invalid"
                                                        : ""
                                                        } ${key === "confirmPassword" && passwordsMatch
                                                            ? "is-valid"
                                                            : ""
                                                        }`}
                                                />
                                            </div>

                                            {key === "newPassword" && passwords.newPassword && (
                                                <div className="st-strength">
                                                    <div className="st-strength-bars">
                                                        {[0, 1, 2, 3].map((i) => (
                                                            <span
                                                                key={i}
                                                                className={`st-strength-bar ${i < strength.score || (strength.score === 0 && i === 0)
                                                                    ? `on tone-${strength.tone}`
                                                                    : ""
                                                                    }`}
                                                            />
                                                        ))}
                                                    </div>
                                                    <span className={`st-strength-label tone-${strength.tone}`}>
                                                        {strength.label}
                                                    </span>
                                                </div>
                                            )}

                                            {key === "confirmPassword" && passwordsMatch && (
                                                <p className="st-hint st-hint-ok">
                                                    <Check size={12} /> Passwords match
                                                </p>
                                            )}
                                            {key === "confirmPassword" && passwordsMismatch && (
                                                <p className="st-hint st-hint-bad">
                                                    Passwords do not match yet
                                                </p>
                                            )}
                                        </div>
                                    ))}
                                </div>

                                <div className="st-form-foot">
                                    <span />
                                    <button
                                        type="submit"
                                        className="st-btn st-btn-primary"
                                        disabled={changingPassword}
                                    >
                                        {changingPassword ? (
                                            <Loader2 size={16} className="st-spin" />
                                        ) : (
                                            <KeyRound size={16} />
                                        )}
                                        Update Password
                                    </button>
                                </div>
                            </form>
                        </section>

                        {/* DANGER ZONE */}
                        <section id="danger" className="st-section">
                            <SectionHeading
                                icon={Trash2}
                                tone="rose"
                                title="Danger Zone"
                                subtitle="Manage your session or permanently remove your account."
                            />

                            <div className="st-card st-danger spot" style={{ animationDelay: "300ms" }}>
                                <div className="st-danger-row">
                                    <div>
                                        <h3>Log Out</h3>
                                        <p>Sign out of your CampusOS account on this device.</p>
                                    </div>

                                    <button
                                        type="button"
                                        className="st-btn st-btn-ghost"
                                        onClick={handleLogout}
                                        disabled={loggingOut}
                                    >
                                        {loggingOut ? (
                                            <Loader2 size={16} className="st-spin" />
                                        ) : (
                                            <LogOut size={16} />
                                        )}
                                        Log Out
                                    </button>
                                </div>

                                <div className="st-danger-divider" />

                               
                            </div>
                        </section>
                    </div>
                </div>
            </div>

            <style>{styles}</style>
        </main>
    );
}

const SectionHeading = ({ icon: Icon, tone, title, subtitle }) => (
    <div className="st-section-head">
        <div className={`st-icon-box st-icon-${tone}`}>
            <Icon size={18} />
        </div>
        <div>
            <h2>{title}</h2>
            <p>{subtitle}</p>
        </div>
    </div>
);

/* =====================================================
   Styles
   ===================================================== */

const styles = `
.st-root {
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
.st-root *, .st-root *::before, .st-root *::after { box-sizing: border-box; }
.st-spin { animation: st-spin 0.8s linear infinite; }
@keyframes st-spin { to { transform: rotate(360deg); } }

/* ---------- background ---------- */
.st-bg { position: fixed; inset: 0; overflow: hidden; z-index: 0; pointer-events: none; }
.st-grid {
    position: absolute; inset: 0;
    background-image:
        linear-gradient(rgba(255,255,255,0.035) 1px, transparent 1px),
        linear-gradient(90deg, rgba(255,255,255,0.035) 1px, transparent 1px);
    background-size: 42px 42px;
    mask-image: radial-gradient(ellipse at center, black 0%, transparent 80%);
    -webkit-mask-image: radial-gradient(ellipse at center, black 0%, transparent 80%);
}
.st-grid-lit {
    position: absolute; inset: 0;
    background-image:
        linear-gradient(rgba(167,139,250,0.28) 1px, transparent 1px),
        linear-gradient(90deg, rgba(167,139,250,0.28) 1px, transparent 1px);
    background-size: 42px 42px;
    mask-image: radial-gradient(260px circle at var(--tx) var(--ty), black 0%, transparent 70%);
    -webkit-mask-image: radial-gradient(260px circle at var(--tx) var(--ty), black 0%, transparent 70%);
}
.st-torch {
    position: absolute; inset: 0;
    background: radial-gradient(150px circle at var(--tx) var(--ty),
        rgba(124,58,237,0.16), rgba(37,99,235,0.07) 45%, transparent 70%);
}
.st-blob { position: absolute; border-radius: 9999px; filter: blur(90px); opacity: 0.4; animation: st-float 16s ease-in-out infinite; }
.st-blob-a { width: 420px; height: 420px; top: -120px; left: -100px; background: radial-gradient(circle at 30% 30%, #7c3aed, transparent 70%); }
.st-blob-b { width: 380px; height: 380px; bottom: -140px; right: -80px; background: radial-gradient(circle at 70% 70%, #2563eb, transparent 70%); animation-delay: -5s; }
.st-blob-c { width: 300px; height: 300px; top: 40%; left: 55%; background: radial-gradient(circle at 50% 50%, #06b6d4, transparent 70%); animation-delay: -9s; opacity: 0.25; }
@keyframes st-float {
    0%, 100% { transform: translate(0,0) scale(1); }
    33% { transform: translate(30px,-40px) scale(1.08); }
    66% { transform: translate(-25px,25px) scale(0.95); }
}

/* ---------- shell ---------- */
.st-shell { position: relative; z-index: 1; max-width: 1120px; margin: 0 auto; padding: 22px 28px 80px; }

.st-loading {
    position: relative; z-index: 1; min-height: 100vh;
    display: flex; align-items: center; justify-content: center; gap: 12px;
    font-size: 13.5px; color: rgba(255,255,255,0.55);
}
.st-loading-col { flex-direction: column; text-align: center; }
.st-loading-col h2 { margin: 6px 0 0; font-family: 'Inter', sans-serif; font-size: 18px; color: #f5f5f7; }
.st-loading-col p { margin: 0; font-family: 'Inter', sans-serif; color: rgba(255,255,255,0.5); }

/* ---------- top bar ---------- */
.st-topbar {
    display: flex; align-items: center; gap: 14px; flex-wrap: wrap;
    padding: 10px 14px; margin-bottom: 30px; border-radius: 16px;
    background: linear-gradient(110deg, rgba(17,20,33,0.84), rgba(23,20,42,0.8) 52%, rgba(13,24,38,0.84));
    border: 1px solid rgba(167,139,250,0.16);
    box-shadow: 0 8px 28px -20px rgba(124,58,237,0.5);
    backdrop-filter: blur(18px); -webkit-backdrop-filter: blur(18px);
    animation: st-drop 0.6s cubic-bezier(0.16,1,0.3,1) both;
}
@keyframes st-drop { from { opacity: 0; transform: translateY(-14px); } to { opacity: 1; transform: translateY(0); } }

.st-back {
    display: inline-flex; align-items: center; gap: 8px; padding: 9px 14px; border-radius: 11px;
    background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.09);
    color: rgba(255,255,255,0.75); cursor: pointer;
    font-family: 'Inter', sans-serif; font-size: 13.5px; font-weight: 500; transition: all 0.2s ease;
}
.st-back:hover { color: #f5f5f7; border-color: rgba(167,139,250,0.5); background: rgba(124,58,237,0.12); }
.st-back svg { transition: transform 0.2s ease; }
.st-back:hover svg { transform: translateX(-3px); }

.st-crumb { flex: 1; font-size: 12.5px; color: #c4b5fd; letter-spacing: 0.02em; }
.st-crumb-dim { color: rgba(255,255,255,0.4); }
.st-crumb-sep { margin: 0 6px; color: #7c3aed; }

.st-user-chip {
    display: inline-flex; align-items: center; gap: 8px; padding: 7px 12px; border-radius: 10px;
    font-size: 12px; color: #93c5fd; background: rgba(37,99,235,0.1); border: 1px solid rgba(37,99,235,0.32);
}
.st-user-dot { width: 7px; height: 7px; border-radius: 50%; background: #34d399; box-shadow: 0 0 10px #34d399; animation: st-pulse 2s ease-in-out infinite; }
@keyframes st-pulse { 0%,100% { opacity: 1; } 50% { opacity: 0.5; } }

/* ---------- heading ---------- */
.st-head { margin-bottom: 26px; }
.st-eyebrow { font-size: 12.5px; color: #7c3aed; margin: 0 0 10px; letter-spacing: 0.02em; min-height: 16px; }
.st-title { font-family: 'Inter', sans-serif; font-size: 34px; font-weight: 700; margin: 0 0 8px; letter-spacing: -0.02em; }
.st-subtitle { font-family: 'Inter', sans-serif; font-size: 14.5px; color: rgba(255,255,255,0.5); margin: 0; }
.st-grad {
    background: linear-gradient(90deg, #a78bfa, #60a5fa, #22d3ee); background-size: 200% auto;
    -webkit-background-clip: text; background-clip: text; color: transparent;
    animation: st-shine 6s linear infinite;
}
@keyframes st-shine { to { background-position: 200% center; } }
.st-cursor { display: inline-block; margin-left: 1px; color: #a78bfa; animation: st-blink 0.9s step-end infinite; }
@keyframes st-blink { 0%,100% { opacity: 1; } 50% { opacity: 0; } }

/* ---------- layout ---------- */
.st-layout { display: grid; grid-template-columns: 210px minmax(0, 1fr); gap: 28px; align-items: start; }
.st-nav-wrap { position: sticky; top: 24px; }
.st-nav {
    display: flex; flex-direction: column; gap: 4px; padding: 8px; border-radius: 16px;
    background: rgba(17,20,33,0.72); border: 1px solid rgba(255,255,255,0.08);
    backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
    animation: st-in 0.6s cubic-bezier(0.16,1,0.3,1) both;
}
.st-nav-item {
    position: relative; display: flex; align-items: center; gap: 11px; width: 100%;
    padding: 11px 13px; border-radius: 10px; border: 1px solid transparent; background: transparent;
    color: rgba(255,255,255,0.58); cursor: pointer; text-align: left;
    font-family: 'Inter', sans-serif; font-size: 13.5px; font-weight: 500;
    transition: background 0.2s ease, color 0.2s ease, border-color 0.2s ease, transform 0.2s ease;
}
.st-nav-item:hover { background: rgba(255,255,255,0.05); color: #f5f5f7; transform: translateX(3px); }
.st-nav-item.is-active {
    color: #f5f5f7;
    background: linear-gradient(90deg, rgba(124,58,237,0.34), rgba(37,99,235,0.16));
    border-color: rgba(124,58,237,0.4); box-shadow: 0 0 22px -8px rgba(124,58,237,0.7);
}
.st-nav-item.is-active svg { color: #c4b5fd; }
.st-nav-item.is-danger:hover, .st-nav-item.is-danger.is-active {
    color: #fda4af; background: rgba(251,113,133,0.1); border-color: rgba(251,113,133,0.35); box-shadow: none;
}
.st-nav-item.is-danger.is-active svg { color: #fb7185; }

.st-content { display: flex; flex-direction: column; gap: 34px; min-width: 0; }
.st-section { scroll-margin-top: 24px; }

.st-section-head { display: flex; align-items: center; gap: 13px; margin-bottom: 14px; }
.st-section-head h2 { margin: 0; font-family: 'Inter', sans-serif; font-size: 17px; font-weight: 600; color: #f5f5f7; }
.st-section-head p { margin: 3px 0 0; font-family: 'Inter', sans-serif; font-size: 12.5px; color: rgba(255,255,255,0.45); }

.st-icon-box { display: grid; place-items: center; width: 40px; height: 40px; border-radius: 12px; border: 1px solid; flex-shrink: 0; }
.st-icon-violet { color: #a78bfa; background: rgba(124,58,237,0.14); border-color: rgba(124,58,237,0.32); }
.st-icon-blue { color: #60a5fa; background: rgba(37,99,235,0.14); border-color: rgba(37,99,235,0.35); }
.st-icon-cyan { color: #22d3ee; background: rgba(6,182,212,0.12); border-color: rgba(6,182,212,0.32); }
.st-icon-rose { color: #fb7185; background: rgba(251,113,133,0.12); border-color: rgba(251,113,133,0.32); }

/* ---------- spotlight cards ---------- */
.st-root .spot {
    --mx: 50%; --my: 50%;
    position: relative; border-radius: 18px;
    background: rgba(17,20,33,0.72); border: 1px solid rgba(255,255,255,0.08);
    box-shadow: 0 0 0 1px rgba(124,58,237,0.06), 0 24px 50px -24px rgba(0,0,0,0.7);
    backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
    overflow: hidden; animation: st-in 0.7s cubic-bezier(0.16,1,0.3,1) both;
}
.st-root .spot::after {
    content: ""; position: absolute; inset: 0; border-radius: inherit;
    background: radial-gradient(320px circle at var(--mx) var(--my), rgba(167,139,250,0.12), transparent 60%);
    opacity: 0; transition: opacity 0.3s ease; pointer-events: none;
}
.st-root .spot::before {
    content: ""; position: absolute; inset: 0; border-radius: inherit; padding: 1px;
    background: radial-gradient(240px circle at var(--mx) var(--my), rgba(124,58,237,0.95), rgba(6,182,212,0.55) 40%, transparent 70%);
    -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
    -webkit-mask-composite: xor;
    mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0);
    opacity: 0; transition: opacity 0.3s ease; pointer-events: none; z-index: 2;
}
.st-root .spot:hover::before, .st-root .spot:hover::after { opacity: 1; }
@keyframes st-in { from { opacity: 0; transform: translateY(22px) scale(0.98); } to { opacity: 1; transform: translateY(0) scale(1); } }

.st-card { padding: 24px; }
.st-card > * { position: relative; z-index: 1; }
.st-card h3 { margin: 0 0 5px; font-family: 'Inter', sans-serif; font-size: 15px; font-weight: 600; color: #f5f5f7; }
.st-card p { margin: 0; font-family: 'Inter', sans-serif; font-size: 13px; line-height: 1.6; color: rgba(255,255,255,0.5); }

.st-tone-green { color: #34d399; }
.st-tone-amber { color: #fbbf24; }
.st-tone-rose { color: #fb7185; }

/* ---------- visibility ---------- */
.st-vis-top { display: flex; align-items: center; justify-content: space-between; gap: 20px; }
.st-vis-info { display: flex; align-items: center; gap: 16px; min-width: 0; }
.st-vis-icon {
    display: grid; place-items: center; width: 52px; height: 52px; border-radius: 16px; flex-shrink: 0;
    border: 1px solid; transition: all 0.4s ease;
}
.st-vis-icon.is-public { color: #34d399; background: rgba(16,185,129,0.12); border-color: rgba(16,185,129,0.35); box-shadow: 0 0 28px -10px rgba(52,211,153,0.9); }
.st-vis-icon.is-private { color: #fbbf24; background: rgba(251,191,36,0.1); border-color: rgba(251,191,36,0.32); box-shadow: 0 0 28px -10px rgba(251,191,36,0.8); }
.st-vis-icon-swap { display: grid; animation: st-pop 0.45s cubic-bezier(0.34,1.56,0.64,1) both; }
@keyframes st-pop { from { opacity: 0; transform: scale(0.4) rotate(-40deg); } to { opacity: 1; transform: scale(1) rotate(0); } }

.st-toggle {
    position: relative; flex-shrink: 0; width: 58px; height: 32px; border-radius: 9999px; cursor: pointer;
    background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.14);
    transition: background 0.35s ease, border-color 0.35s ease, box-shadow 0.35s ease;
}
.st-toggle.is-on { background: linear-gradient(90deg, #7c3aed, #2563eb, #06b6d4); border-color: transparent; box-shadow: 0 0 24px -6px rgba(124,58,237,0.9); }
.st-toggle:disabled { cursor: not-allowed; opacity: 0.85; }
.st-toggle-knob {
    position: absolute; top: 3px; left: 3px; width: 24px; height: 24px; border-radius: 50%;
    display: grid; place-items: center; color: #7c3aed; background: #fff;
    box-shadow: 0 3px 10px rgba(0,0,0,0.4);
    transition: transform 0.35s cubic-bezier(0.34,1.56,0.64,1);
}
.st-toggle.is-on .st-toggle-knob { transform: translateX(26px); }
.st-toggle:hover:not(:disabled) .st-toggle-knob { box-shadow: 0 3px 14px rgba(167,139,250,0.7); }

.st-status {
    display: flex; align-items: center; gap: 9px; margin-top: 20px; padding-top: 16px;
    border-top: 1px solid rgba(255,255,255,0.07); font-family: 'Inter', sans-serif; font-size: 12.5px; color: rgba(255,255,255,0.55);
}
.st-status-dot { width: 8px; height: 8px; border-radius: 50%; animation: st-pulse 1.8s ease-in-out infinite; }
.st-status-dot.public { background: #22c55e; box-shadow: 0 0 10px #22c55e; }
.st-status-dot.private { background: #f59e0b; box-shadow: 0 0 10px #f59e0b; }

/* ---------- forms ---------- */
.st-fields { display: flex; flex-direction: column; gap: 18px; }
.st-field label { display: block; margin-bottom: 8px; font-size: 11.5px; color: #8b8fa3; text-transform: lowercase; }
.st-field label::before { content: "> "; color: #7c3aed; }

.st-input-wrap { position: relative; }
.st-input-icon {
    position: absolute; left: 14px; top: 50%; transform: translateY(-50%); display: grid; color: rgba(255,255,255,0.35);
    pointer-events: none; transition: color 0.2s ease;
}
.st-input-wrap:focus-within .st-input-icon { color: #a78bfa; }

.st-input {
    width: 100%; padding: 12px 14px; border-radius: 11px;
    background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.09);
    color: #f1f1f3; font-size: 14px; font-family: 'Inter', sans-serif; outline: none;
    transition: border-color 0.2s ease, box-shadow 0.2s ease, background 0.2s ease;
}
.st-input.has-icon { padding-left: 40px; }
.st-input::placeholder { color: rgba(255,255,255,0.28); }
.st-input:focus { border-color: #7c3aed; background: rgba(124,58,237,0.06); box-shadow: 0 0 0 3px rgba(124,58,237,0.18); }
.st-input.is-valid { border-color: rgba(52,211,153,0.5); }
.st-input.is-invalid { border-color: rgba(251,113,133,0.55); }

.st-form-foot { display: flex; align-items: center; justify-content: space-between; gap: 14px; margin-top: 22px; }
.st-dirty { display: inline-flex; align-items: center; gap: 8px; font-family: 'Inter', sans-serif; font-size: 12px; color: #fbbf24; opacity: 0; transform: translateX(-6px); transition: all 0.3s ease; }
.st-dirty.is-visible { opacity: 1; transform: none; }
.st-dirty-dot { width: 7px; height: 7px; border-radius: 50%; background: #fbbf24; box-shadow: 0 0 10px #fbbf24; animation: st-pulse 1.4s ease-in-out infinite; }

.st-card-title { display: flex; align-items: flex-start; justify-content: space-between; gap: 14px; margin-bottom: 20px; }
.st-eye {
    display: inline-flex; align-items: center; gap: 7px; padding: 7px 12px; border-radius: 9px; cursor: pointer;
    color: #c4b5fd; background: rgba(124,58,237,0.1); border: 1px solid rgba(124,58,237,0.35);
    font-family: 'Inter', sans-serif; font-size: 12px; font-weight: 500; transition: all 0.2s ease;
}
.st-eye:hover { background: rgba(124,58,237,0.2); border-color: rgba(167,139,250,0.6); }

.st-strength { display: flex; align-items: center; gap: 12px; margin-top: 10px; animation: st-in 0.4s ease both; }
.st-strength-bars { display: flex; gap: 6px; flex: 1; }
.st-strength-bar { flex: 1; height: 5px; border-radius: 9999px; background: rgba(255,255,255,0.08); transition: background 0.3s ease, box-shadow 0.3s ease; }
.st-strength-bar.on.tone-bad { background: #fb7185; box-shadow: 0 0 10px -2px rgba(251,113,133,0.7); }
.st-strength-bar.on.tone-warn { background: #fbbf24; box-shadow: 0 0 10px -2px rgba(251,191,36,0.7); }
.st-strength-bar.on.tone-good { background: #60a5fa; box-shadow: 0 0 10px -2px rgba(96,165,250,0.7); }
.st-strength-bar.on.tone-great { background: #34d399; box-shadow: 0 0 10px -2px rgba(52,211,153,0.7); }
.st-strength-label { font-family: 'Inter', sans-serif; font-size: 12px; font-weight: 600; min-width: 64px; text-align: right; }
.st-strength-label.tone-bad { color: #fb7185; }
.st-strength-label.tone-warn { color: #fbbf24; }
.st-strength-label.tone-good { color: #60a5fa; }
.st-strength-label.tone-great { color: #34d399; }

.st-hint { display: flex; align-items: center; gap: 6px; margin: 8px 0 0 !important; font-size: 12px !important; }
.st-hint-ok { color: #34d399 !important; }
.st-hint-bad { color: #fda4af !important; }

/* ---------- buttons ---------- */
.st-btn {
    position: relative; display: inline-flex; align-items: center; justify-content: center; gap: 8px;
    padding: 11px 18px; border-radius: 11px; cursor: pointer; overflow: hidden; color: white;
    font-family: 'Inter', sans-serif; font-size: 13.5px; font-weight: 600; border: 1px solid transparent;
    transition: transform 0.15s ease, box-shadow 0.25s ease, background-position 0.5s ease, background 0.2s ease, border-color 0.2s ease;
}
.st-btn:disabled { opacity: 0.65; cursor: not-allowed; }
.st-btn:hover:not(:disabled) { transform: translateY(-1px); }
.st-btn-primary { background: linear-gradient(90deg, #7c3aed, #2563eb, #06b6d4); background-size: 200% auto; box-shadow: 0 10px 26px -12px rgba(124,58,237,0.8); }
.st-btn-primary:hover:not(:disabled) { background-position: 100% center; box-shadow: 0 14px 30px -10px rgba(124,58,237,0.9); }
.st-btn-ghost { color: #c4b5fd; background: rgba(124,58,237,0.1); border-color: rgba(124,58,237,0.4); }
.st-btn-ghost:hover:not(:disabled) { background: rgba(124,58,237,0.2); border-color: rgba(167,139,250,0.7); color: #f5f3ff; }
.st-btn-danger { color: #fda4af; background: rgba(251,113,133,0.1); border-color: rgba(251,113,133,0.4); }
.st-btn-danger:hover:not(:disabled) { background: rgba(244,63,94,0.85); border-color: transparent; color: white; box-shadow: 0 12px 28px -10px rgba(244,63,94,0.8); }

/* ---------- account info ---------- */
.st-readonly-grid { display: grid; grid-template-columns: repeat(2, minmax(0,1fr)); gap: 12px; }
.st-readonly {
    padding: 14px 15px; border-radius: 13px; min-width: 0;
    background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.07);
    transition: transform 0.22s ease, border-color 0.22s ease, background 0.22s ease;
    animation: st-in 0.6s cubic-bezier(0.16,1,0.3,1) both;
}
.st-readonly:hover { transform: translateY(-3px); border-color: rgba(167,139,250,0.32); background: rgba(124,58,237,0.06); }
.st-readonly-top { display: flex; align-items: center; gap: 8px; margin-bottom: 9px; font-family: 'Inter', sans-serif; font-size: 11.5px; color: rgba(255,255,255,0.48); }
.st-readonly-icon { display: grid; place-items: center; width: 24px; height: 24px; border-radius: 8px; color: #a78bfa; background: rgba(124,58,237,0.14); }
.st-readonly-lock { margin-left: auto; opacity: 0.35; }
.st-readonly p { color: #e5e7eb !important; font-size: 14px !important; font-weight: 500; overflow-wrap: anywhere; }
.st-readonly p.is-mono { font-family: 'JetBrains Mono', monospace; font-size: 13px !important; color: #93c5fd !important; }
.st-note { margin-top: 16px !important; font-size: 12px !important; color: rgba(255,255,255,0.4) !important; }

/* ---------- danger ---------- */
.st-danger { border-color: rgba(251,113,133,0.25); background: linear-gradient(145deg, rgba(251,113,133,0.05), transparent 60%), rgba(17,20,33,0.72); }
.st-danger-row { display: flex; align-items: center; justify-content: space-between; gap: 20px; }
.st-danger-divider { height: 1px; margin: 20px 0; background: linear-gradient(90deg, transparent, rgba(251,113,133,0.3), transparent); }

/* ---------- toast ---------- */
.st-toast {
    position: fixed; top: 22px; left: 50%; z-index: 60; transform: translateX(-50%);
    display: inline-flex; align-items: center; gap: 9px; max-width: calc(100% - 32px);
    padding: 11px 18px; border-radius: 12px; font-family: 'Inter', sans-serif; font-size: 13px; font-weight: 500;
    backdrop-filter: blur(14px); box-shadow: 0 18px 40px -16px rgba(0,0,0,0.8);
    animation: st-toast 0.4s cubic-bezier(0.16,1,0.3,1) both;
}
.st-toast.is-success { color: #6ee7b7; background: rgba(12,28,26,0.94); border: 1px solid rgba(52,211,153,0.35); }
.st-toast.is-error { color: #fda4af; background: rgba(34,14,20,0.94); border: 1px solid rgba(251,113,133,0.4); }
@keyframes st-toast { from { opacity: 0; top: 4px; } to { opacity: 1; top: 22px; } }

/* ---------- responsive ---------- */
@media (max-width: 860px) {
    .st-layout { grid-template-columns: 1fr; gap: 20px; }
    .st-nav-wrap { position: sticky; top: 8px; z-index: 10; }
    .st-nav { flex-direction: row; overflow-x: auto; padding: 6px; scrollbar-width: none; }
    .st-nav::-webkit-scrollbar { display: none; }
    .st-nav-item { width: auto; white-space: nowrap; padding: 9px 12px; }
    .st-nav-item:hover { transform: none; }
}

@media (max-width: 640px) {
    .st-shell { padding: 14px 14px 60px; }
    .st-crumb { display: none; }
    .st-user-chip { margin-left: auto; }
    .st-back span { display: none; }
    .st-title { font-size: 28px; }
    .st-card { padding: 18px; }
    .st-readonly-grid { grid-template-columns: 1fr; }
    .st-vis-top, .st-danger-row { flex-direction: column; align-items: flex-start; }
    .st-danger-row .st-btn { width: 100%; }
    .st-form-foot .st-btn { width: 100%; }
    .st-form-foot { flex-direction: column-reverse; align-items: stretch; }
}

@media (prefers-reduced-motion: reduce) {
    .st-blob, .st-grad, .st-cursor, .st-user-dot, .st-status-dot, .st-dirty-dot { animation: none; }
    .st-root .spot, .st-readonly, .st-nav, .st-strength, .st-vis-icon-swap { animation: none; }
}
`;
