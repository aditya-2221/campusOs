import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
    getMyProfile,
    updateMyProfile,
    uploadProfilePicture
} from "../services/profileService";

import { useDispatch } from "react-redux";
import { updateUser } from "../features/auth/authSlice.js";

import {
    User, Edit3, Globe, Copy, ExternalLink, GraduationCap, Save, X,
    ShieldCheck, ArrowLeft, Mail, Hash, BookOpen, Check, Camera,
    CircleDashed, Sparkles
} from "lucide-react";

/* =====================================================
   Small presentation helpers
   ===================================================== */

const getInitials = (name) =>
    (name || "")
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0].toUpperCase())
        .join("") || "U";

const TypedText = ({ text, speed = 30, keepCursorAfterDone = false }) => {
    const [count, setCount] = useState(0);
    const done = count >= text.length;

    useEffect(() => {
        setCount(0);
    }, [text]);

    useEffect(() => {
        if (done) return undefined;
        const timer = setTimeout(() => setCount((c) => c + 1), speed);
        return () => clearTimeout(timer);
    }, [count, done, speed]);

    return (
        <>
            {text.slice(0, count)}
            {(!done || keepCursorAfterDone) && <span className="pf-cursor">▍</span>}
        </>
    );
};

// Animated number counter.
const CountUp = ({ value, duration = 1100 }) => {
    const [display, setDisplay] = useState(0);

    useEffect(() => {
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

const Ring = ({ value }) => {
    const radius = 42;
    const circumference = 2 * Math.PI * radius;
    const [shown, setShown] = useState(0);

    useEffect(() => {
        const t = setTimeout(() => setShown(value), 150);
        return () => clearTimeout(t);
    }, [value]);

    const offset = circumference * (1 - shown / 100);

    return (
        <svg className="pf-ring" viewBox="0 0 100 100" aria-hidden="true">
            <defs>
                <linearGradient id="pfRingGrad" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#a78bfa" />
                    <stop offset="55%" stopColor="#60a5fa" />
                    <stop offset="100%" stopColor="#22d3ee" />
                </linearGradient>
            </defs>
            <circle className="pf-ring-track" cx="50" cy="50" r={radius} />
            <circle
                className="pf-ring-value"
                cx="50"
                cy="50"
                r={radius}
                strokeDasharray={circumference}
                strokeDashoffset={offset}
            />
        </svg>
    );
};

const GithubGlyph = ({ size = 16 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M12 .5a11.5 11.5 0 00-3.64 22.41c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.52-1.33-1.28-1.69-1.28-1.69-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.19 1.76 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.7 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11 11 0 015.78 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.84 1.19 3.1 0 4.43-2.7 5.4-5.27 5.69.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0012 .5z" />
    </svg>
);

const LinkedinGlyph = ({ size = 16 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M4.98 3.5a2.5 2.5 0 11-.01 5 2.5 2.5 0 01.01-5zM3 9.75h4V21H3zM9.75 9.75h3.83v1.54h.05c.53-1 1.84-2.06 3.79-2.06 4.05 0 4.8 2.66 4.8 6.12V21h-4v-4.9c0-1.17-.02-2.67-1.63-2.67-1.63 0-1.88 1.27-1.88 2.58V21h-4z" />
    </svg>
);

const SOCIAL_FIELDS = [
    { label: "GitHub", name: "github", icon: GithubGlyph, tone: "violet" },
    { label: "LinkedIn", name: "linkedin", icon: LinkedinGlyph, tone: "blue" },
    { label: "Portfolio", name: "portfolio", icon: Globe, tone: "cyan" }
];

/* =====================================================
   Profile page
   ===================================================== */

const Profile = () => {
    const navigate = useNavigate();
    const dispatch = useDispatch();

    const [profile, setProfile] = useState(null);
    const [loading, setLoading] = useState(true);
    const [editing, setEditing] = useState(false);
    const [saving, setSaving] = useState(false);
    const [imgError, setImgError] = useState(false);
    const [toast, setToast] = useState("");
    const [selectedImage, setSelectedImage] = useState(null);
    const [imagePreview, setImagePreview] = useState("");
    const [uploadingImage, setUploadingImage] = useState(false);
    const fileInputRef = useRef(null);

    const [formData, setFormData] = useState({
        fullName: "",
        profilePicture: "",
        github: "",
        linkedin: "",
        portfolio: ""
    });

    

    const rootRef = useRef(null);
    const heroRef = useRef(null);

    useEffect(() => {
        fetchProfile();
    }, []);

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

    const fetchProfile = async () => {
        try {
            const data = await getMyProfile();
            const user = data.profile;

            setProfile(user);
            setFormData({
                fullName: user.fullName || "",
                profilePicture: user.profilePicture || "",
                github: user.socialLinks?.github || "",
                linkedin: user.socialLinks?.linkedin || "",
                portfolio: user.socialLinks?.portfolio || ""
            });
        } catch (error) {
            console.error("Failed to load profile:", error);
        } finally {
            setLoading(false);
        }
    };

    const handleChange = (e) => {
        if (e.target.name === "profilePicture") setImgError(false);

        setFormData(prev => ({
            ...prev,
            [e.target.name]: e.target.value
        }));
    };



    const toggleEditing = () => {
        if (editing) resetForm();
        setEditing(!editing);
    };

    const handleImageSelect = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const allowedTypes = ["image/jpeg", "image/png", "image/webp"];

        if (!allowedTypes.includes(file.type)) {
            setToast("Please select a JPG, PNG or WEBP image");
            e.target.value = "";
            return;
        }

        if (file.size > 5 * 1024 * 1024) {
            setToast("Image must be smaller than 5 MB");
            e.target.value = "";
            return;
        }

        setSelectedImage(file);
        setImagePreview(URL.createObjectURL(file));
        setImgError(false);
    };

    useEffect(() => {
        return () => {
            if (imagePreview) {
                URL.revokeObjectURL(imagePreview);
            }
        };
    }, [imagePreview]);

    const resetForm = () => {
        if (!profile) return;
        setFormData({
            fullName: profile.fullName || "",
            profilePicture: profile.profilePicture || "",
            github: profile.socialLinks?.github || "",
            linkedin: profile.socialLinks?.linkedin || "",
            portfolio: profile.socialLinks?.portfolio || ""
        });
        setImgError(false);
        setSelectedImage(null);
        setImagePreview("");
    };



    const handleSave = async () => {
        try {
            setSaving(true);

            let profilePicture = formData.profilePicture;

            // Upload selected image first
            if (selectedImage) {
                setUploadingImage(true);

                const uploadData = await uploadProfilePicture(selectedImage);
                profilePicture = uploadData.profilePicture;
            }

            const data = await updateMyProfile({
                fullName: formData.fullName,
                profilePicture,
                socialLinks: {
                    github: formData.github,
                    linkedin: formData.linkedin,
                    portfolio: formData.portfolio
                }
            });

            setProfile(data.profile);
            setFormData(prev => ({
                ...prev,
                profilePicture
            }));

            dispatch(updateUser({
                fullName: formData.fullName,
                profilePicture,
                socialLinks: {
                    github: formData.github,
                    linkedin: formData.linkedin,
                    portfolio: formData.portfolio
                }
            }));

            setSelectedImage(null);
            setImagePreview("");
            setImgError(false);
            setEditing(false);
            setToast("Profile updated successfully");

        } catch (error) {
            setToast(
                error.response?.data?.message ||
                "Failed to update profile"
            );
        } finally {
            setSaving(false);
            setUploadingImage(false);
        }
    };
    const copyText = async (text, successMessage) => {
        try {
            await navigator.clipboard.writeText(text);
            setToast(successMessage);
        } catch {
            setToast("Unable to copy");
        }
    };

    const copyProfileLink = () => {
        const link = `${window.location.origin}/profile/${profile.publicProfileId}`;
        copyText(link, "Profile link copied!");
    };

    // Subtle 3D tilt on the hero card.
    const handleHeroMove = (event) => {
        const el = heroRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const x = (event.clientX - rect.left) / rect.width - 0.5;
        const y = (event.clientY - rect.top) / rect.height - 0.5;
        el.style.setProperty("--rx", `${(-y * 3).toFixed(2)}deg`);
        el.style.setProperty("--ry", `${(x * 4).toFixed(2)}deg`);
    };

    const handleHeroLeave = () => {
        const el = heroRef.current;
        if (!el) return;
        el.style.setProperty("--rx", "0deg");
        el.style.setProperty("--ry", "0deg");
    };

    // Profile completeness.
    const completeness = useMemo(() => {
        if (!profile) return { percent: 0, items: [] };

        const items = [
            { label: "Full name", done: Boolean(profile.fullName) },
            { label: "Profile picture", done: Boolean(profile.profilePicture) },
            { label: "GitHub link", done: Boolean(profile.socialLinks?.github) },
            { label: "LinkedIn link", done: Boolean(profile.socialLinks?.linkedin) },
            { label: "Portfolio link", done: Boolean(profile.socialLinks?.portfolio) }
        ];

        const percent = Math.round(
            (items.filter((i) => i.done).length / items.length) * 100
        );

        return { percent, items };
    }, [profile]);

    if (loading) {
        return (
            <main className="pf-root" ref={rootRef}>
                <div className="pf-loading">
                    <span className="pf-spinner" />
                    Loading profile...
                </div>
                <style>{styles}</style>
            </main>
        );
    }

    if (!profile) {
        return (
            <main className="pf-root" ref={rootRef}>
                <div className="pf-loading">Unable to load profile.</div>
                <style>{styles}</style>
            </main>
        );
    }

    const previewPicture = imagePreview || (editing ? formData.profilePicture : profile.profilePicture);
    const previewName = editing ? formData.fullName : profile.fullName;
    const showImage = previewPicture && !imgError;

    const inputClass = "pf-input";

    return (
        <main className="pf-root" ref={rootRef}>
            {/* ambient background + cursor torchlight */}
            <div className="pf-bg" aria-hidden="true">
                <div className="pf-blob pf-blob-a" />
                <div className="pf-blob pf-blob-b" />
                <div className="pf-blob pf-blob-c" />
                <div className="pf-grid" />
                <div className="pf-grid-lit" />
                <div className="pf-torch" />
            </div>

            {/* toast */}
            {toast && (
                <div className="pf-toast" role="status">
                    <Check size={15} /> {toast}
                </div>
            )}

            <div className="pf-shell">

                {/* ---------- top bar ---------- */}
                <div className="pf-topbar">
                    <button
                        type="button"
                        className="pf-back"
                        onClick={() => navigate("/")}
                    >
                        <ArrowLeft size={16} />
                        <span>Dashboard</span>
                    </button>

                    <div className="pf-crumb">
                        <span className="pf-crumb-dim">campusos</span>
                        <span className="pf-crumb-sep">/</span>
                        <span>profile</span>
                    </div>

                    <div className="pf-actions">
                        <button
                            type="button"
                            onClick={copyProfileLink}
                            className="pf-btn pf-btn-ghost"
                        >
                            <Copy size={15} />
                            <span>Share Profile</span>
                        </button>

                        <button
                            type="button"
                            onClick={toggleEditing}
                            className={`pf-btn ${editing ? "pf-btn-danger" : "pf-btn-primary"}`}
                        >
                            {editing ? <X size={15} /> : <Edit3 size={15} />}
                            <span>{editing ? "Cancel" : "Edit Profile"}</span>
                        </button>
                    </div>
                </div>

                {/* ---------- heading ---------- */}
                <header className="pf-head">
                    <p className="pf-eyebrow">
                        <TypedText text="// student profile" speed={28} />
                    </p>
                    <h1 className="pf-title">
                        My <span className="pf-grad">Profile</span>
                    </h1>
                    <p className="pf-subtitle">
                        Manage your CampusOS student identity
                    </p>
                </header>

                {/* ---------- hero card ---------- */}
                <section
                    className="pf-hero spot"
                    ref={heroRef}
                    onMouseMove={handleHeroMove}
                    onMouseLeave={handleHeroLeave}
                >
                    <div className="pf-hero-banner" aria-hidden="true">
                        <div className="pf-banner-orb pf-banner-orb-a" />
                        <div className="pf-banner-orb pf-banner-orb-b" />
                        <div className="pf-banner-lines" />
                    </div>

                    <div className="pf-hero-body">
                        <div className="pf-avatar-wrap">
                            <div className="pf-avatar-ring" />

                            {showImage ? (
                                <img
                                    src={previewPicture}
                                    alt="Profile"
                                    className="pf-avatar"
                                    onError={() => setImgError(true)}
                                />
                            ) : (
                                <div className="pf-avatar pf-avatar-fallback">
                                    {getInitials(previewName)}
                                </div>
                            )}

                            <div className="pf-avatar-badge">
                                {editing ? <Camera size={17} /> : <GraduationCap size={18} />}
                            </div>
                        </div>

                        <div className="pf-hero-text">
                            <div className="pf-badges">
                                <span className="pf-badge pf-badge-violet">
                                    <Sparkles size={12} />
                                    Student
                                </span>

                                <span className="pf-badge pf-badge-green">
                                    <ShieldCheck size={12} />
                                    CampusOS Member
                                </span>
                            </div>

                            <h2 className="pf-name">
                                <span className="pf-grad">{previewName || "Unnamed"}</span>
                            </h2>

                            <p className="pf-meta">
                                {profile.branch}
                                <span className="pf-dot" />
                                Semester {profile.currentSemester || "N/A"}
                            </p>

                            <button
                                type="button"
                                className="pf-admission"
                                onClick={() =>
                                    profile.admissionNumber &&
                                    copyText(profile.admissionNumber, "Admission number copied!")
                                }
                                title="Click to copy"
                            >
                                <Hash size={13} />
                                {profile.admissionNumber || "N/A"}
                                <Copy size={12} className="pf-admission-copy" />
                            </button>
                        </div>

                        {/* quick stat tiles */}
                        <div className="pf-hero-stats">
                            <div className="pf-mini">
                                <span className="pf-mini-label">Profile Strength</span>
                                <span className="pf-mini-value pf-grad">
                                    <CountUp value={completeness.percent} />%
                                </span>
                            </div>

                            <div className="pf-mini">
                                <span className="pf-mini-label">Links Added</span>
                                <span className="pf-mini-value pf-tone-cyan">
                                    <CountUp
                                        value={
                                            ["github", "linkedin", "portfolio"].filter(
                                                (k) => profile.socialLinks?.[k]
                                            ).length
                                        }
                                    />
                                    <small> / 3</small>
                                </span>
                            </div>

                            <div className="pf-mini">
                                <span className="pf-mini-label">Visibility</span>
                                <span
                                    className={`pf-mini-value ${profile.isProfilePublic ? "pf-tone-green" : "pf-tone-muted"
                                        }`}
                                >
                                    {profile.isProfilePublic ? "Public" : "Private"}
                                </span>
                            </div>
                        </div>
                    </div>
                </section>

                {/* ---------- main grid ---------- */}
                <div className="pf-grid-layout">

                    {/* LEFT COLUMN */}
                    <div className="pf-col">
                        <section className="pf-panel spot" style={{ animationDelay: "80ms" }}>
                            <div className="pf-panel-head">
                                <div className="pf-icon-box pf-icon-violet">
                                    <User size={18} />
                                </div>
                                <div>
                                    <h3 className="pf-panel-title">Personal Information</h3>
                                    <p className="pf-panel-sub">Your student identity</p>
                                </div>
                                {editing && <span className="pf-editing-tag">editing</span>}
                            </div>

                            {editing && (
                                <div className="pf-form">
                                    <div>
                                        <label className="pf-label" htmlFor="pf-fullName">
                                            full name
                                        </label>
                                        <input
                                            id="pf-fullName"
                                            name="fullName"
                                            value={formData.fullName}
                                            onChange={handleChange}
                                            className={inputClass}
                                        />
                                    </div>

                                    <div>
                                        <label className="pf-label">
                                            profile picture
                                        </label>

                                        <button
                                            type="button"
                                            className="pf-change-picture-btn"
                                            onClick={() => fileInputRef.current?.click()}
                                        >
                                            <Camera size={16} />
                                            Change picture
                                        </button>

                                        <input
                                            ref={fileInputRef}
                                            type="file"
                                            accept="image/png,image/jpeg,image/webp"
                                            hidden
                                            onChange={handleImageSelect}
                                        />

                                        <p className="pf-hint">
                                            JPG, PNG or WEBP · Maximum 5 MB
                                        </p>
                                    </div>
                                </div>
                            )}

                            <div className="pf-info-grid">
                                {!editing && (
                                    <Info
                                        icon={User}
                                        label="Full Name"
                                        value={profile.fullName}
                                        delay={0}
                                    />
                                )}
                                <Info
                                    icon={Mail}
                                    label="Email Address"
                                    value={profile.email}
                                    delay={60}
                                    onCopy={() => copyText(profile.email, "Email copied!")}
                                />
                                <Info
                                    icon={Hash}
                                    label="Admission Number"
                                    value={profile.admissionNumber}
                                    delay={120}
                                    mono
                                    onCopy={() =>
                                        copyText(profile.admissionNumber, "Admission number copied!")
                                    }
                                />
                                <Info
                                    icon={BookOpen}
                                    label="Academic Branch"
                                    value={profile.branch}
                                    delay={180}
                                />
                                <Info
                                    icon={GraduationCap}
                                    label="Current Semester"
                                    value={profile.currentSemester || "N/A"}
                                    delay={240}
                                />
                            </div>
                        </section>

                        <section className="pf-panel spot" style={{ animationDelay: "160ms" }}>
                            <div className="pf-panel-head">
                                <div className="pf-icon-box pf-icon-green">
                                    <ShieldCheck size={18} />
                                </div>
                                <div>
                                    <h3 className="pf-panel-title">Profile Visibility</h3>
                                    <p className="pf-panel-sub">Manage visibility from Settings</p>
                                </div>
                            </div>

                            <div className="pf-visibility">
                                <div className="pf-visibility-text">
                                    <span className="pf-visibility-title">Public Profile</span>
                                    <span className="pf-visibility-desc">
                                        {profile.isProfilePublic
                                            ? "Anyone with your link can view your profile."
                                            : "Only you can see your profile right now."}
                                    </span>
                                </div>

                                <span
                                    className={`pf-status ${profile.isProfilePublic ? "pf-status-on" : "pf-status-off"
                                        }`}
                                >
                                    <span className="pf-status-dot" />
                                    {profile.isProfilePublic ? "Public" : "Private"}
                                </span>
                            </div>
                        </section>
                    </div>

                    {/* RIGHT COLUMN */}
                    <div className="pf-col">

                        <section className="pf-panel spot" style={{ animationDelay: "120ms" }}>
                            <div className="pf-panel-head">
                                <div className="pf-icon-box pf-icon-violet">
                                    <Sparkles size={18} />
                                </div>
                                <div>
                                    <h3 className="pf-panel-title">Profile Strength</h3>
                                    <p className="pf-panel-sub">Complete your profile</p>
                                </div>
                            </div>

                            <div className="pf-strength">
                                <div className="pf-strength-ring">
                                    <Ring value={completeness.percent} />
                                    <span className="pf-strength-num">
                                        <CountUp value={completeness.percent} />
                                        <small>%</small>
                                    </span>
                                </div>

                                <ul className="pf-checklist">
                                    {completeness.items.map((item) => (
                                        <li
                                            key={item.label}
                                            className={item.done ? "is-done" : ""}
                                        >
                                            {item.done ? (
                                                <Check size={14} />
                                            ) : (
                                                <CircleDashed size={14} />
                                            )}
                                            {item.label}
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        </section>

                        <section className="pf-panel spot" style={{ animationDelay: "200ms" }}>
                            <div className="pf-panel-head">
                                <div className="pf-icon-box pf-icon-blue">
                                    <Globe size={18} />
                                </div>
                                <div>
                                    <h3 className="pf-panel-title">Social Links</h3>
                                    <p className="pf-panel-sub">Connect your online presence</p>
                                </div>
                            </div>

                            <div className="pf-socials">
                                {SOCIAL_FIELDS.map(({ label, name, icon: Icon, tone }, index) => {
                                    const value = editing
                                        ? formData[name]
                                        : profile.socialLinks?.[name];

                                    return (
                                        <div
                                            key={name}
                                            className="pf-social"
                                            style={{ animationDelay: `${index * 70}ms` }}
                                        >
                                            <div className={`pf-social-label pf-tone-${tone}`}>
                                                <Icon size={15} />
                                                {label}
                                            </div>

                                            {editing ? (
                                                <input
                                                    name={name}
                                                    value={formData[name]}
                                                    onChange={handleChange}
                                                    placeholder={`Your ${label} URL`}
                                                    className={inputClass}
                                                />
                                            ) : value ? (
                                                <a
                                                    href={value}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className={`pf-link pf-link-${tone}`}
                                                >
                                                    <span className="pf-link-text">{value}</span>
                                                    <ExternalLink size={14} className="pf-link-arrow" />
                                                </a>
                                            ) : (
                                                <div className="pf-empty">
                                                    Not added yet
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        </section>
                    </div>
                </div>
            </div>

            {/* floating save bar */}
            <div className={`pf-savebar ${editing ? "is-open" : ""}`} aria-hidden={!editing}>
                <span className="pf-savebar-text">
                    <span className="pf-savebar-dot" />
                    You&apos;re editing your profile
                </span>

                <div className="pf-savebar-actions">
                    <button
                        type="button"
                        className="pf-btn pf-btn-ghost"
                        onClick={toggleEditing}
                        disabled={saving}
                        tabIndex={editing ? 0 : -1}
                    >
                        Discard
                    </button>

                    <button
                        type="button"
                        className="pf-btn pf-btn-primary"
                        onClick={handleSave}
                        disabled={saving}
                        tabIndex={editing ? 0 : -1}
                    >
                        {saving ? <span className="pf-spinner" /> : <Save size={15} />}
                        {saving ? "Saving..." : "Save Changes"}
                    </button>
                </div>
            </div>

            <style>{styles}</style>
        </main>
    );
};

const Info = ({ icon: Icon, label, value, onCopy, mono = false, delay = 0 }) => (
    <div
        className={`pf-info ${onCopy ? "is-copyable" : ""}`}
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
        <div className="pf-info-top">
            <span className="pf-info-icon">
                <Icon size={14} />
            </span>
            <span className="pf-info-label">{label}</span>
            {onCopy && <Copy size={12} className="pf-info-copy" />}
        </div>
        <p className={`pf-info-value ${mono ? "is-mono" : ""}`}>
            {value || "Not available"}
        </p>
    </div>
);

/* =====================================================
   Styles
   ===================================================== */

const styles = `
.pf-root {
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
.pf-root *, .pf-root *::before, .pf-root *::after { box-sizing: border-box; }

/* ---------- background ---------- */
.pf-bg { position: fixed; inset: 0; overflow: hidden; z-index: 0; pointer-events: none; }

.pf-grid {
    position: absolute; inset: 0;
    background-image:
        linear-gradient(rgba(255,255,255,0.035) 1px, transparent 1px),
        linear-gradient(90deg, rgba(255,255,255,0.035) 1px, transparent 1px);
    background-size: 42px 42px;
    mask-image: radial-gradient(ellipse at center, black 0%, transparent 80%);
    -webkit-mask-image: radial-gradient(ellipse at center, black 0%, transparent 80%);
}
.pf-grid-lit {
    position: absolute; inset: 0;
    background-image:
        linear-gradient(rgba(167,139,250,0.28) 1px, transparent 1px),
        linear-gradient(90deg, rgba(167,139,250,0.28) 1px, transparent 1px);
    background-size: 42px 42px;
    mask-image: radial-gradient(260px circle at var(--tx) var(--ty), black 0%, transparent 70%);
    -webkit-mask-image: radial-gradient(260px circle at var(--tx) var(--ty), black 0%, transparent 70%);
}
.pf-torch {
    position: absolute; inset: 0;
    background: radial-gradient(150px circle at var(--tx) var(--ty),
        rgba(124,58,237,0.16), rgba(37,99,235,0.07) 45%, transparent 70%);
}
.pf-blob { position: absolute; border-radius: 9999px; filter: blur(90px); opacity: 0.4; animation: pf-float 16s ease-in-out infinite; }
.pf-blob-a { width: 420px; height: 420px; top: -120px; left: -100px; background: radial-gradient(circle at 30% 30%, #7c3aed, transparent 70%); }
.pf-blob-b { width: 380px; height: 380px; bottom: -140px; right: -80px; background: radial-gradient(circle at 70% 70%, #2563eb, transparent 70%); animation-delay: -5s; }
.pf-blob-c { width: 300px; height: 300px; top: 40%; left: 55%; background: radial-gradient(circle at 50% 50%, #06b6d4, transparent 70%); animation-delay: -9s; opacity: 0.25; }

@keyframes pf-float {
    0%, 100% { transform: translate(0,0) scale(1); }
    33% { transform: translate(30px,-40px) scale(1.08); }
    66% { transform: translate(-25px,25px) scale(0.95); }
}

/* ---------- shell ---------- */
.pf-shell {
    position: relative; z-index: 1;
    max-width: 1180px; margin: 0 auto;
    padding: 22px 28px 120px;
}

.pf-loading {
    position: relative; z-index: 1;
    display: flex; align-items: center; gap: 12px;
    min-height: 100vh; justify-content: center;
    font-size: 13.5px; color: rgba(255,255,255,0.55);
}

/* ---------- top bar ---------- */
.pf-topbar {
    display: flex; align-items: center; gap: 14px; flex-wrap: wrap;
    padding: 10px 14px; margin-bottom: 30px;
    border-radius: 16px;
    background: linear-gradient(110deg, rgba(17,20,33,0.84), rgba(23,20,42,0.8) 52%, rgba(13,24,38,0.84));
    border: 1px solid rgba(167,139,250,0.16);
    box-shadow: 0 8px 28px -20px rgba(124,58,237,0.5);
    backdrop-filter: blur(18px); -webkit-backdrop-filter: blur(18px);
    animation: pf-drop 0.6s cubic-bezier(0.16,1,0.3,1) both;
}
@keyframes pf-drop { from { opacity: 0; transform: translateY(-14px); } to { opacity: 1; transform: translateY(0); } }

.pf-back {
    display: inline-flex; align-items: center; gap: 8px;
    padding: 9px 14px; border-radius: 11px;
    background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.09);
    color: rgba(255,255,255,0.75); cursor: pointer;
    font-family: 'Inter', 'Helvetica Neue', sans-serif; font-size: 13.5px; font-weight: 500;
    transition: all 0.2s ease;
}
.pf-back:hover { color: #f5f5f7; border-color: rgba(167,139,250,0.5); background: rgba(124,58,237,0.12); }
.pf-back svg { transition: transform 0.2s ease; }
.pf-back:hover svg { transform: translateX(-3px); }

.pf-crumb { flex: 1; font-size: 12.5px; color: #c4b5fd; letter-spacing: 0.02em; }
.pf-crumb-dim { color: rgba(255,255,255,0.4); }
.pf-crumb-sep { margin: 0 6px; color: #7c3aed; }

.pf-actions { display: flex; gap: 10px; flex-wrap: wrap; }

.pf-avatar-upload {
    position: absolute;
    right: -8px;
    bottom: -8px;
    z-index: 4;
    width: 38px;
    height: 38px;
    display: grid;
    place-items: center;
    border-radius: 12px;
    color: white;
    background: linear-gradient(135deg, #7c3aed, #2563eb);
    border: 2px solid #0f1220;
    cursor: pointer;
    box-shadow: 0 4px 18px rgba(124,58,237,0.5);
    transition: transform 0.2s ease;
}

.pf-avatar-upload:hover {
    transform: scale(1.1);
}

.pf-change-picture-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 10px 16px;
    margin-top: 10px;
    border-radius: 10px;
    color: white;
    background: linear-gradient(135deg, #7c3aed, #2563eb);
    border: 1px solid rgba(255,255,255,0.12);
    cursor: pointer;
    font-size: 13px;
    font-weight: 600;
    white-space: nowrap;
    transition: transform 0.2s ease;
}

.pf-change-picture-btn:hover {
    transform: translateY(-2px);
}

/* ---------- buttons ---------- */
.pf-btn {
    position: relative; display: inline-flex; align-items: center; justify-content: center; gap: 8px;
    padding: 10px 16px; border-radius: 11px; cursor: pointer; overflow: hidden;
    font-family: 'Inter', 'Helvetica Neue', sans-serif; font-size: 13.5px; font-weight: 600;
    border: 1px solid transparent; color: white;
    transition: transform 0.15s ease, box-shadow 0.25s ease, background-position 0.5s ease, border-color 0.2s ease, background 0.2s ease;
}
.pf-btn:disabled { opacity: 0.65; cursor: not-allowed; }
.pf-btn:hover:not(:disabled) { transform: translateY(-1px); }
.pf-btn-primary {
    background: linear-gradient(90deg, #7c3aed, #2563eb, #06b6d4); background-size: 200% auto;
    box-shadow: 0 10px 26px -12px rgba(124,58,237,0.8);
}
.pf-btn-primary:hover:not(:disabled) { background-position: 100% center; box-shadow: 0 14px 30px -10px rgba(124,58,237,0.9); }
.pf-btn-ghost { background: rgba(124,58,237,0.1); border-color: rgba(124,58,237,0.4); color: #c4b5fd; }
.pf-btn-ghost:hover:not(:disabled) { background: rgba(124,58,237,0.2); border-color: rgba(167,139,250,0.7); color: #f5f3ff; }
.pf-btn-danger { background: rgba(251,113,133,0.1); border-color: rgba(251,113,133,0.4); color: #fda4af; }
.pf-btn-danger:hover:not(:disabled) { background: rgba(251,113,133,0.2); }

.pf-spinner {
    width: 14px; height: 14px; border-radius: 50%; display: inline-block;
    border: 2px solid rgba(255,255,255,0.35); border-top-color: white;
    animation: pf-spin 0.7s linear infinite;
}
@keyframes pf-spin { to { transform: rotate(360deg); } }

/* ---------- heading ---------- */
.pf-head { margin-bottom: 22px; }
.pf-eyebrow { font-size: 12.5px; color: #7c3aed; margin: 0 0 10px; letter-spacing: 0.02em; min-height: 16px; }
.pf-title {
    font-family: 'Inter', 'Helvetica Neue', sans-serif;
    font-size: 32px; font-weight: 700; color: #f5f5f7; margin: 0 0 8px; letter-spacing: -0.02em;
}
.pf-subtitle { font-family: 'Inter', 'Helvetica Neue', sans-serif; font-size: 14.5px; color: rgba(255,255,255,0.5); margin: 0; }

.pf-grad {
    background: linear-gradient(90deg, #a78bfa, #60a5fa, #22d3ee);
    background-size: 200% auto;
    -webkit-background-clip: text; background-clip: text; color: transparent;
    animation: pf-shine 6s linear infinite;
}
@keyframes pf-shine { to { background-position: 200% center; } }

.pf-cursor { display: inline-block; margin-left: 1px; color: #a78bfa; animation: pf-blink 0.9s step-end infinite; }
@keyframes pf-blink { 0%,100% { opacity: 1; } 50% { opacity: 0; } }

/* ---------- spotlight cards ---------- */
.spot {
    --mx: 50%; --my: 50%;
    position: relative;
    border-radius: 18px;
    background: rgba(17,20,33,0.72);
    border: 1px solid rgba(255,255,255,0.08);
    box-shadow: 0 0 0 1px rgba(124,58,237,0.06), 0 24px 50px -24px rgba(0,0,0,0.7);
    backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
    overflow: hidden;
    animation: pf-in 0.7s cubic-bezier(0.16,1,0.3,1) both;
}
.spot::after {
    content: ""; position: absolute; inset: 0; border-radius: inherit;
    background: radial-gradient(320px circle at var(--mx) var(--my), rgba(167,139,250,0.13), transparent 60%);
    opacity: 0; transition: opacity 0.3s ease; pointer-events: none;
}
.spot::before {
    content: ""; position: absolute; inset: 0; border-radius: inherit; padding: 1px;
    background: radial-gradient(240px circle at var(--mx) var(--my), rgba(124,58,237,0.95), rgba(6,182,212,0.55) 40%, transparent 70%);
    -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
    -webkit-mask-composite: xor;
    mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0);
    opacity: 0; transition: opacity 0.3s ease; pointer-events: none; z-index: 2;
}
.spot:hover::before, .spot:hover::after { opacity: 1; }

@keyframes pf-in {
    from { opacity: 0; transform: translateY(22px) scale(0.98); }
    to { opacity: 1; transform: translateY(0) scale(1); }
}

/* ---------- hero ---------- */
.pf-hero {
    --rx: 0deg; --ry: 0deg;
    margin-bottom: 20px;
    transform: perspective(1200px) rotateX(var(--rx)) rotateY(var(--ry));
    transition: transform 0.25s ease-out;
    animation-delay: 40ms;
}
.pf-hero > * { position: relative; z-index: 1; }

.pf-hero-banner {
    position: relative; height: 150px; overflow: hidden;
    background: linear-gradient(120deg, rgba(124,58,237,0.5), rgba(37,99,235,0.38) 55%, rgba(6,182,212,0.3));
    border-bottom: 1px solid rgba(255,255,255,0.07);
}
.pf-banner-orb { position: absolute; border-radius: 50%; filter: blur(40px); animation: pf-float 12s ease-in-out infinite; }
.pf-banner-orb-a { width: 220px; height: 220px; top: -90px; left: 8%; background: rgba(167,139,250,0.55); }
.pf-banner-orb-b { width: 260px; height: 260px; bottom: -150px; right: 6%; background: rgba(34,211,238,0.4); animation-delay: -6s; }
.pf-banner-lines {
    position: absolute; inset: 0; opacity: 0.55;
    background-image:
        linear-gradient(rgba(255,255,255,0.08) 1px, transparent 1px),
        linear-gradient(90deg, rgba(255,255,255,0.08) 1px, transparent 1px);
    background-size: 28px 28px;
    mask-image: linear-gradient(to bottom, black, transparent);
    -webkit-mask-image: linear-gradient(to bottom, black, transparent);
}
.pf-banner-lines::after {
    content: ""; position: absolute; top: 0; bottom: 0; width: 120px; left: -140px;
    background: linear-gradient(90deg, transparent, rgba(255,255,255,0.2), transparent);
    animation: pf-sweep 5.5s ease-in-out infinite;
}
@keyframes pf-sweep { 0% { left: -140px; } 60%, 100% { left: 110%; } }

.pf-hero-body {
    display: grid; grid-template-columns: auto minmax(0,1fr) auto;
    align-items: end; gap: 26px;
    padding: 0 30px 28px; margin-top: -58px;
}

.pf-avatar-wrap { position: relative; width: 136px; height: 136px; flex-shrink: 0; }
.pf-avatar-ring {
    position: absolute; inset: -5px; border-radius: 28px;
    background: conic-gradient(from 0deg, #7c3aed, #2563eb, #22d3ee, #a78bfa, #7c3aed);
    animation: pf-spin 6s linear infinite;
    filter: blur(0.5px);
    box-shadow: 0 0 34px -6px rgba(124,58,237,0.8);
}
.pf-avatar {
    position: relative; width: 100%; height: 100%;
    border-radius: 24px; object-fit: cover;
    border: 3px solid #0f1220; background: #0f1220;
    transition: transform 0.35s cubic-bezier(0.16,1,0.3,1);
}
.pf-avatar-wrap:hover .pf-avatar { transform: scale(1.04); }
.pf-avatar-fallback {
    display: flex; align-items: center; justify-content: center;
    font-family: 'Inter', sans-serif; font-size: 44px; font-weight: 700; color: white;
    background: linear-gradient(135deg, #7c3aed, #2563eb);
}
.pf-avatar-badge {
    position: absolute; right: -8px; bottom: -8px; z-index: 2;
    display: grid; place-items: center; width: 38px; height: 38px; border-radius: 12px;
    color: #c4b5fd; background: #151830; border: 1px solid rgba(167,139,250,0.4);
    box-shadow: 0 0 18px -4px rgba(124,58,237,0.8);
    animation: pf-bob 3.2s ease-in-out infinite;
}
@keyframes pf-bob { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-4px); } }

.pf-hero-text { min-width: 0; padding-bottom: 4px; }
.pf-badges { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; }
.pf-badge {
    display: inline-flex; align-items: center; gap: 6px;
    padding: 4px 11px; border-radius: 9999px;
    font-family: 'Inter', sans-serif; font-size: 11.5px; font-weight: 600;
}
.pf-badge-violet { color: #c4b5fd; background: rgba(124,58,237,0.14); border: 1px solid rgba(124,58,237,0.38); }
.pf-badge-green { color: #6ee7b7; background: rgba(52,211,153,0.1); border: 1px solid rgba(52,211,153,0.3); }

.pf-name {
    margin: 0 0 8px; font-family: 'Inter', sans-serif;
    font-size: clamp(26px, 3.4vw, 36px); font-weight: 700; letter-spacing: -0.03em;
    overflow-wrap: anywhere;
}
.pf-meta {
    display: flex; align-items: center; flex-wrap: wrap; gap: 10px;
    margin: 0 0 14px; font-family: 'Inter', sans-serif; font-size: 14px; color: rgba(255,255,255,0.58);
}
.pf-dot { width: 4px; height: 4px; border-radius: 50%; background: #7c3aed; }

.pf-admission {
    display: inline-flex; align-items: center; gap: 8px;
    padding: 7px 12px; border-radius: 10px; cursor: pointer;
    color: #60a5fa; background: rgba(37,99,235,0.1); border: 1px solid rgba(37,99,235,0.35);
    font-family: 'JetBrains Mono', monospace; font-size: 13px;
    transition: all 0.2s ease;
}
.pf-admission:hover { background: rgba(37,99,235,0.2); box-shadow: 0 0 22px -8px rgba(96,165,250,0.9); }
.pf-admission-copy { opacity: 0; margin-left: 2px; transition: opacity 0.2s ease; }
.pf-admission:hover .pf-admission-copy { opacity: 0.85; }

.pf-hero-stats { display: flex; gap: 10px; align-self: end; }
.pf-mini {
    display: flex; flex-direction: column; gap: 6px; min-width: 112px;
    padding: 13px 15px; border-radius: 13px;
    background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.08);
    transition: transform 0.2s ease, border-color 0.2s ease;
}
.pf-mini:hover { transform: translateY(-3px); border-color: rgba(167,139,250,0.35); }
.pf-mini-label { font-family: 'Inter', sans-serif; font-size: 11.5px; color: rgba(255,255,255,0.5); }
.pf-mini-value { font-family: 'Inter', sans-serif; font-size: 21px; font-weight: 700; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
.pf-mini-value small { font-size: 13px; font-weight: 500; color: rgba(255,255,255,0.4); }

.pf-tone-cyan { color: #22d3ee; }
.pf-tone-green { color: #34d399; }
.pf-tone-muted { color: rgba(255,255,255,0.45); }
.pf-tone-violet { color: #a78bfa; }
.pf-tone-blue { color: #60a5fa; }

/* ---------- layout ---------- */
.pf-grid-layout { display: grid; grid-template-columns: minmax(0, 1.45fr) minmax(0, 1fr); gap: 20px; align-items: start; }
.pf-col { display: flex; flex-direction: column; gap: 20px; min-width: 0; }

/* ---------- panels ---------- */
.pf-panel { padding: 22px 24px 24px; }
.pf-panel > * { position: relative; z-index: 1; }

.pf-panel-head { display: flex; align-items: center; gap: 13px; margin-bottom: 20px; }
.pf-panel-title { margin: 0; font-family: 'Inter', sans-serif; font-size: 16px; font-weight: 600; color: #f5f5f7; }
.pf-panel-sub { margin: 3px 0 0; font-family: 'Inter', sans-serif; font-size: 12px; color: rgba(255,255,255,0.42); }

.pf-icon-box { display: grid; place-items: center; width: 40px; height: 40px; border-radius: 12px; border: 1px solid; flex-shrink: 0; }
.pf-icon-violet { color: #a78bfa; background: rgba(124,58,237,0.14); border-color: rgba(124,58,237,0.32); }
.pf-icon-blue { color: #60a5fa; background: rgba(37,99,235,0.14); border-color: rgba(37,99,235,0.35); }
.pf-icon-green { color: #34d399; background: rgba(16,185,129,0.12); border-color: rgba(16,185,129,0.3); }

.pf-editing-tag {
    margin-left: auto; padding: 3px 10px; border-radius: 9999px;
    font-size: 11px; color: #fbbf24; background: rgba(251,191,36,0.1); border: 1px solid rgba(251,191,36,0.3);
    animation: pf-pulse 1.8s ease-in-out infinite;
}
@keyframes pf-pulse { 0%,100% { opacity: 1; } 50% { opacity: 0.55; } }

/* ---------- info cards ---------- */
.pf-info-grid { display: grid; grid-template-columns: repeat(2, minmax(0,1fr)); gap: 12px; }

.pf-info {
    padding: 14px 15px; border-radius: 13px; min-width: 0;
    background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.07);
    transition: transform 0.22s ease, border-color 0.22s ease, background 0.22s ease, box-shadow 0.22s ease;
    animation: pf-in 0.6s cubic-bezier(0.16,1,0.3,1) both;
}
.pf-info:hover { transform: translateY(-3px); border-color: rgba(167,139,250,0.32); background: rgba(124,58,237,0.06); box-shadow: 0 14px 30px -22px rgba(124,58,237,0.9); }
.pf-info.is-copyable { cursor: pointer; }
.pf-info.is-copyable:focus-visible { outline: 2px solid #7c3aed; outline-offset: 2px; }

.pf-info-top { display: flex; align-items: center; gap: 8px; margin-bottom: 9px; }
.pf-info-icon { display: grid; place-items: center; width: 24px; height: 24px; border-radius: 8px; color: #a78bfa; background: rgba(124,58,237,0.14); }
.pf-info-label { font-family: 'Inter', sans-serif; font-size: 11.5px; color: rgba(255,255,255,0.48); }
.pf-info-copy { margin-left: auto; color: #a78bfa; opacity: 0; transition: opacity 0.2s ease; }
.pf-info:hover .pf-info-copy { opacity: 0.9; }
.pf-info-value { margin: 0; font-family: 'Inter', sans-serif; font-size: 14px; font-weight: 500; color: #e5e7eb; overflow-wrap: anywhere; }
.pf-info-value.is-mono { font-family: 'JetBrains Mono', monospace; font-size: 13px; color: #93c5fd; }

/* ---------- form ---------- */
.pf-form { display: flex; flex-direction: column; gap: 16px; margin-bottom: 18px; animation: pf-in 0.45s cubic-bezier(0.16,1,0.3,1) both; }
.pf-label { display: block; margin-bottom: 8px; font-size: 11.5px; color: #8b8fa3; text-transform: lowercase; }
.pf-label::before { content: "> "; color: #7c3aed; }

.pf-input {
    width: 100%; padding: 12px 14px; border-radius: 11px;
    background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.09);
    color: #f1f1f3; font-size: 14px; font-family: 'Inter', 'Helvetica Neue', sans-serif; outline: none;
    transition: border-color 0.2s ease, box-shadow 0.2s ease, background 0.2s ease;
}
.pf-input::placeholder { color: rgba(255,255,255,0.28); }
.pf-input:focus { border-color: #7c3aed; background: rgba(124,58,237,0.06); box-shadow: 0 0 0 3px rgba(124,58,237,0.18); }

.pf-hint { margin: 8px 0 0; font-family: 'Inter', sans-serif; font-size: 12px; }
.pf-hint-warn { color: #fcd34d; }

/* ---------- visibility ---------- */
.pf-visibility {
    display: flex; align-items: center; justify-content: space-between; gap: 16px;
    padding: 15px 16px; border-radius: 13px;
    background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.07);
}
.pf-visibility-text { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.pf-visibility-title { font-family: 'Inter', sans-serif; font-size: 14px; font-weight: 600; color: #e5e7eb; }
.pf-visibility-desc { font-family: 'Inter', sans-serif; font-size: 12.5px; color: rgba(255,255,255,0.45); line-height: 1.5; }

.pf-status {
    display: inline-flex; align-items: center; gap: 8px; flex-shrink: 0;
    padding: 6px 13px; border-radius: 9999px;
    font-family: 'Inter', sans-serif; font-size: 12px; font-weight: 600;
}
.pf-status-dot { width: 7px; height: 7px; border-radius: 50%; background: currentColor; }
.pf-status-on { color: #6ee7b7; background: rgba(52,211,153,0.1); border: 1px solid rgba(52,211,153,0.3); }
.pf-status-on .pf-status-dot { box-shadow: 0 0 10px currentColor; animation: pf-pulse 1.8s ease-in-out infinite; }
.pf-status-off { color: rgba(255,255,255,0.5); background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.12); }

/* ---------- strength ---------- */
.pf-strength { display: flex; align-items: center; gap: 22px; }
.pf-strength-ring { position: relative; width: 112px; height: 112px; flex-shrink: 0; }
.pf-ring { width: 100%; height: 100%; transform: rotate(-90deg); }
.pf-ring-track { fill: none; stroke: rgba(255,255,255,0.08); stroke-width: 8; }
.pf-ring-value {
    fill: none; stroke: url(#pfRingGrad); stroke-width: 8; stroke-linecap: round;
    transition: stroke-dashoffset 1.2s cubic-bezier(0.16,1,0.3,1);
    filter: drop-shadow(0 0 6px rgba(96,165,250,0.55));
}
.pf-strength-num {
    position: absolute; inset: 0; display: grid; place-items: center;
    font-family: 'Inter', sans-serif; font-size: 26px; font-weight: 700; letter-spacing: -0.03em;
    font-variant-numeric: tabular-nums;
}
.pf-strength-num small { font-size: 13px; color: rgba(255,255,255,0.45); margin-left: 1px; }

.pf-checklist { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; flex: 1; min-width: 0; }
.pf-checklist li {
    display: flex; align-items: center; gap: 9px;
    font-family: 'Inter', sans-serif; font-size: 12.5px; color: rgba(255,255,255,0.4);
    transition: color 0.2s ease, transform 0.2s ease;
}
.pf-checklist li:hover { transform: translateX(3px); }
.pf-checklist li.is-done { color: rgba(255,255,255,0.82); }
.pf-checklist li.is-done svg { color: #34d399; filter: drop-shadow(0 0 5px rgba(52,211,153,0.7)); }

/* ---------- socials ---------- */
.pf-socials { display: flex; flex-direction: column; gap: 16px; }
.pf-social { animation: pf-in 0.6s cubic-bezier(0.16,1,0.3,1) both; }
.pf-social-label { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; font-family: 'Inter', sans-serif; font-size: 12.5px; font-weight: 500; }

.pf-link {
    position: relative; display: flex; align-items: center; justify-content: space-between; gap: 10px;
    padding: 12px 14px; border-radius: 12px; text-decoration: none; overflow: hidden;
    font-family: 'Inter', sans-serif; font-size: 13px;
    background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.08);
    transition: transform 0.2s ease, border-color 0.2s ease, background 0.2s ease, box-shadow 0.25s ease;
}
.pf-link-violet { color: #c4b5fd; }
.pf-link-blue { color: #93c5fd; }
.pf-link-cyan { color: #67e8f9; }
.pf-link:hover { transform: translateX(4px); background: rgba(124,58,237,0.08); border-color: rgba(167,139,250,0.45); box-shadow: 0 12px 28px -18px rgba(124,58,237,0.9); }
.pf-link-text { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pf-link-arrow { flex-shrink: 0; transition: transform 0.2s ease; }
.pf-link:hover .pf-link-arrow { transform: translate(2px, -2px); }

.pf-empty {
    padding: 12px 14px; border-radius: 12px;
    font-family: 'Inter', sans-serif; font-size: 13px; color: rgba(255,255,255,0.3);
    border: 1px dashed rgba(167,139,250,0.28); background: rgba(124,58,237,0.04);
}

/* ---------- toast ---------- */
.pf-toast {
    position: fixed; top: 22px; left: 50%; z-index: 50;
    display: inline-flex; align-items: center; gap: 8px;
    padding: 11px 18px; border-radius: 12px;
    font-family: 'Inter', sans-serif; font-size: 13px; font-weight: 500; color: #6ee7b7;
    background: rgba(12,28,26,0.92); border: 1px solid rgba(52,211,153,0.35);
    box-shadow: 0 18px 40px -16px rgba(0,0,0,0.8), 0 0 30px -12px rgba(52,211,153,0.6);
    backdrop-filter: blur(14px);
    animation: pf-toast 0.4s cubic-bezier(0.16,1,0.3,1) both;
    transform: translateX(-50%);
}
@keyframes pf-toast { from { opacity: 0; top: 4px; } to { opacity: 1; top: 22px; } }

/* ---------- floating save bar ---------- */
.pf-savebar {
    position: fixed; left: 50%; bottom: 22px; z-index: 40;
    display: flex; align-items: center; justify-content: space-between; gap: 22px;
    width: min(620px, calc(100% - 32px));
    padding: 12px 14px 12px 20px; border-radius: 16px;
    background: rgba(17,20,33,0.92); border: 1px solid rgba(167,139,250,0.3);
    box-shadow: 0 24px 50px -16px rgba(0,0,0,0.85), 0 0 44px -16px rgba(124,58,237,0.6);
    backdrop-filter: blur(18px); -webkit-backdrop-filter: blur(18px);
    transform: translate(-50%, 140%); opacity: 0; pointer-events: none;
    transition: transform 0.5s cubic-bezier(0.16,1,0.3,1), opacity 0.3s ease;
}
.pf-savebar.is-open { transform: translate(-50%, 0); opacity: 1; pointer-events: auto; }
.pf-savebar-text { display: flex; align-items: center; gap: 10px; font-family: 'Inter', sans-serif; font-size: 13px; color: rgba(255,255,255,0.7); }
.pf-savebar-dot { width: 8px; height: 8px; border-radius: 50%; background: #fbbf24; box-shadow: 0 0 10px #fbbf24; animation: pf-pulse 1.6s ease-in-out infinite; }
.pf-savebar-actions { display: flex; gap: 10px; }

/* ---------- responsive ---------- */
@media (max-width: 1020px) {
    .pf-hero-body { grid-template-columns: auto minmax(0,1fr); }
    .pf-hero-stats { grid-column: 1 / -1; }
    .pf-mini { flex: 1; }
    .pf-grid-layout { grid-template-columns: 1fr; }
}

@media (max-width: 640px) {
    .pf-shell { padding: 14px 14px 130px; }
    .pf-topbar { padding: 10px; }
    .pf-crumb { display: none; }
    .pf-actions { width: 100%; }
    .pf-actions .pf-btn { flex: 1; }
    .pf-back span { display: none; }
    .pf-hero-banner { height: 120px; }
    .pf-hero-body { grid-template-columns: 1fr; justify-items: center; text-align: center; padding: 0 18px 22px; gap: 18px; }
    .pf-badges, .pf-meta { justify-content: center; }
    .pf-hero-stats { width: 100%; flex-wrap: wrap; }
    .pf-mini { min-width: 0; flex: 1 1 100px; }
    .pf-info-grid { grid-template-columns: 1fr; }
    .pf-strength { flex-direction: column; align-items: flex-start; }
    .pf-visibility { flex-direction: column; align-items: flex-start; }
    .pf-savebar { flex-direction: column; align-items: stretch; gap: 10px; }
    .pf-savebar-actions .pf-btn { flex: 1; }
    .pf-panel { padding: 18px; }
}

@media (prefers-reduced-motion: reduce) {
    .pf-blob, .pf-grad, .pf-cursor, .pf-avatar-ring, .pf-avatar-badge, .pf-banner-orb, .pf-banner-lines::after { animation: none; }
    .spot, .pf-info, .pf-social, .pf-form { animation: none; }
    .pf-hero { transform: none; }
}
`;

export default Profile;
