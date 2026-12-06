import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
    ArrowLeft,
    Search,
    X,
    RotateCcw,
    Users,
    Building2,
    BookOpen,
    ArrowUpRight,
    ChevronLeft,
    ChevronRight,
    AlertTriangle,
    SearchX,
    Globe
} from "lucide-react";
import { discoverStudents } from "../services/profileService";
import { useSearchParams } from "react-router-dom";



const getInitials = (name = "") => {
    return name
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0].toUpperCase())
        .join("") || "U";
};

const SEMESTERS = ["1", "2", "3", "4", "5", "6", "7", "8"];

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
            {!done && <span className="sd-cursor">▍</span>}
        </>
    );
};

const CountUp = ({ value, duration = 900 }) => {
    const [display, setDisplay] = useState(0);
    const previous = useRef(0);

    useEffect(() => {
        let frame;
        const from = previous.current;
        const start = performance.now();

        const tick = (now) => {
            const progress = Math.min(1, (now - start) / duration);
            const eased = 1 - Math.pow(1 - progress, 3);
            setDisplay(Math.round(from + (value - from) * eased));
            if (progress < 1) {
                frame = requestAnimationFrame(tick);
            } else {
                previous.current = value;
            }
        };

        frame = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(frame);
    }, [value, duration]);

    return <>{display}</>;
};

// Avatar with state-based image fallback.
const Avatar = ({ src, name }) => {
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        setFailed(false);
    }, [src]);

    return (
        <div className="sd-avatar-wrap">
            <div className="sd-avatar-ring" />
            {src && !failed ? (
                <img
                    className="sd-avatar"
                    src={src}
                    alt={name}
                    onError={() => setFailed(true)}
                />
            ) : (
                <div className="sd-avatar sd-avatar-fallback">
                    {getInitials(name)}
                </div>
            )}
        </div>
    );
};

const StudentDiscovery = () => {
    const navigate = useNavigate();

    const [students, setStudents] = useState([]);
    const [branch, setBranch] = useState("");
    const [semester, setSemester] = useState("");

    const [page, setPage] = useState(1);
    const [retryKey, setRetryKey] = useState(0);
    const [pagination, setPagination] = useState({
        totalStudents: 0,
        currentPage: 1,
        totalPages: 0,
        hasNextPage: false,
        hasPrevPage: false
    });

    const [searchParams] = useSearchParams();
    const [search, setSearch] = useState(
        searchParams.get("search") || ""
    );
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const rootRef = useRef(null);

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
    }, []);

    // Fetch students whenever filters or page changes
    useEffect(() => {
        let isActive = true;

        const timer = setTimeout(async () => {
            try {
                setLoading(true);
                setError("");

                const response = await discoverStudents({
                    search: search.trim(),
                    branch: branch.trim(),
                    semester,
                    page,
                    limit: 12
                });

                if (!isActive) return;

                setStudents(response.students || []);

                setPagination(
                    response.pagination || {
                        totalStudents: 0,
                        currentPage: 1,
                        totalPages: 0,
                        hasNextPage: false,
                        hasPrevPage: false
                    }
                );

            } catch (err) {
                if (!isActive) return;

                setStudents([]);
                setError(
                    err.response?.data?.message ||
                    "Failed to load students. Please try again."
                );

            } finally {
                if (isActive) {
                    setLoading(false);
                }
            }
        }, 300);

        return () => {
            isActive = false;
            clearTimeout(timer);
        };
    }, [search, branch, semester, page, retryKey]);

    // Reset pagination when filters change
    const handleSearchChange = (value) => {
        setSearch(value);
        setPage(1);
    };

    const handleBranchChange = (value) => {
        setBranch(value);
        setPage(1);
    };

    const handleSemesterChange = (value) => {
        setSemester(value);
        setPage(1);
    };

    const clearFilters = () => {
        setSearch("");
        setBranch("");
        setSemester("");
        setPage(1);
    };

    const handleViewProfile = (publicProfileId) => {
        navigate(`/profile/${publicProfileId}`);
    };

    const hasFilters = Boolean(search || branch || semester);

    const activeFilters = [
        search && { key: "search", label: `"${search}"`, clear: () => handleSearchChange("") },
        branch && { key: "branch", label: `Branch: ${branch}`, clear: () => handleBranchChange("") },
        semester && { key: "semester", label: `Semester ${semester}`, clear: () => handleSemesterChange("") }
    ].filter(Boolean);

    const goToPage = (next) => {
        setPage(next);
        window.scrollTo({ top: 0, behavior: "smooth" });
    };

    const progress = pagination.totalPages
        ? (pagination.currentPage / pagination.totalPages) * 100
        : 0;

    return (
        <main className="sd-root" ref={rootRef}>
            {/* ambient background + cursor torchlight */}
            <div className="sd-bg" aria-hidden="true">
                <div className="sd-blob sd-blob-a" />
                <div className="sd-blob sd-blob-b" />
                <div className="sd-blob sd-blob-c" />
                <div className="sd-grid" />
                <div className="sd-grid-lit" />
                <div className="sd-torch" />
            </div>

            <div className="sd-shell">

                {/* ---------- top bar ---------- */}
                <div className="sd-topbar">
                    <button
                        type="button"
                        className="sd-back"
                        onClick={() => navigate("/")}
                    >
                        <ArrowLeft size={16} />
                        <span>Dashboard</span>
                    </button>

                    <div className="sd-crumb">
                        <span className="sd-crumb-dim">campusos</span>
                        <span className="sd-crumb-sep">/</span>
                        <span>discover</span>
                    </div>

                    <span className="sd-live">
                        <span className="sd-live-dot" />
                        Public profiles only
                    </span>
                </div>

                {/* ---------- header ---------- */}
                <header className="sd-head">
                    <div className="sd-heading">
                        <p className="sd-eyebrow">
                            <TypedText text="// campus community" />
                        </p>

                        <h1 className="sd-title">
                            Discover <span className="sd-grad">Students</span>
                        </h1>

                        <p className="sd-subtitle">
                            Explore student profiles and discover people
                            across IIT (ISM) Dhanbad.
                        </p>
                    </div>

                    <div className="sd-total spot">
                        <div className="sd-total-icon">
                            <Users size={24} />
                        </div>

                        <div className="sd-total-text">
                            <strong className="sd-grad">
                                <CountUp value={pagination.totalStudents} />
                            </strong>
                            <span>Students found</span>
                        </div>
                    </div>
                </header>

                {/* ---------- search + filters ---------- */}
                <section className="sd-filter spot">
                    <div className="sd-search">
                        <Search size={18} className="sd-search-icon" />

                        <input
                            type="text"
                            placeholder="Search by student name or admission number..."
                            value={search}
                            onChange={(e) => handleSearchChange(e.target.value)}
                        />

                        {search && (
                            <button
                                type="button"
                                className="sd-search-clear"
                                onClick={() => handleSearchChange("")}
                                aria-label="Clear search"
                            >
                                <X size={15} />
                            </button>
                        )}
                    </div>

                    <div className="sd-filter-row">
                        <div className="sd-field">
                            <label htmlFor="branch-filter">branch</label>

                            <div className="sd-input-wrap">
                                <Building2 size={15} className="sd-input-icon" />
                                <input
                                    id="branch-filter"
                                    type="text"
                                    placeholder="e.g. ECE"
                                    value={branch}
                                    onChange={(e) => handleBranchChange(e.target.value)}
                                />
                            </div>
                        </div>

                        <div className="sd-field sd-field-grow">
                            <label>semester</label>

                            <div className="sd-chips" role="group" aria-label="Semester filter">
                                <button
                                    type="button"
                                    className={`sd-chip ${semester === "" ? "is-active" : ""}`}
                                    onClick={() => handleSemesterChange("")}
                                >
                                    All
                                </button>

                                {SEMESTERS.map((item) => (
                                    <button
                                        key={item}
                                        type="button"
                                        className={`sd-chip ${semester === item ? "is-active" : ""}`}
                                        onClick={() => handleSemesterChange(item)}
                                        aria-pressed={semester === item}
                                        title={`Semester ${item}`}
                                    >
                                        {item}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <button
                            type="button"
                            className="sd-reset"
                            onClick={clearFilters}
                            disabled={!hasFilters}
                        >
                            <RotateCcw size={15} />
                            Reset
                        </button>
                    </div>

                    {activeFilters.length > 0 && (
                        <div className="sd-active">
                            <span className="sd-active-label">active filters</span>
                            {activeFilters.map((filter) => (
                                <button
                                    key={filter.key}
                                    type="button"
                                    className="sd-tag"
                                    onClick={filter.clear}
                                >
                                    {filter.label}
                                    <X size={12} />
                                </button>
                            ))}
                        </div>
                    )}
                </section>

                {/* ---------- results header ---------- */}
                <div className="sd-results-head">
                    <div>
                        <h2>Student Directory</h2>
                        <p>
                            {loading
                                ? "Finding students..."
                                : `Showing ${students.length} students on this page`}
                        </p>
                    </div>

                    <span className="sd-public-pill">
                        <Globe size={13} />
                        Public profiles
                    </span>
                </div>

                {/* ---------- error ---------- */}
                {error && (
                    <div className="sd-error" role="alert">
                        <AlertTriangle size={16} />
                        <span>{error}</span>
                        <button
                            type="button"
                            onClick={() => setRetryKey((key) => key + 1)}
                        >
                            Retry
                        </button>
                    </div>
                )}

                {/* ---------- content ---------- */}
                {loading ? (
                    <div className="sd-student-grid" aria-busy="true">
                        {Array.from({ length: 8 }).map((_, index) => (
                            <div
                                className="sd-skeleton"
                                key={index}
                                style={{ animationDelay: `${index * 60}ms` }}
                            >
                                <div className="sd-sk-avatar" />
                                <div className="sd-sk-line sd-sk-w60" />
                                <div className="sd-sk-line sd-sk-w40" />
                                <div className="sd-sk-line sd-sk-w80" />
                                <div className="sd-sk-btn" />
                            </div>
                        ))}
                    </div>
                ) : error ? null : students.length === 0 ? (

                    <div className="sd-empty spot">
                        <div className="sd-empty-icon">
                            <SearchX size={34} />
                        </div>

                        <h3>No students found</h3>

                        <p>
                            We couldn&apos;t find any students matching your
                            search. Try changing your search or filters.
                        </p>

                        <button type="button" className="sd-btn" onClick={clearFilters}>
                            <RotateCcw size={15} />
                            Clear all filters
                        </button>
                    </div>

                ) : (

                    <div className="sd-student-grid">
                        {students.map((student, index) => (
                            <article
                                className="sd-card spot"
                                key={student._id}
                                style={{ animationDelay: `${Math.min(index, 11) * 55}ms` }}
                            >
                                <div className="sd-card-top">
                                    <Avatar
                                        src={student.profilePicture}
                                        name={student.fullName}
                                    />

                                    <span className="sd-public-tag">
                                        <span />
                                        Public
                                    </span>
                                </div>

                                <div className="sd-info">
                                    <h3>{student.fullName}</h3>
                                    <p className="sd-admission">
                                        {student.admissionNumber}
                                    </p>
                                </div>

                                <div className="sd-details">
                                    <div className="sd-detail">
                                        <span className="sd-detail-icon sd-detail-violet">
                                            <Building2 size={14} />
                                        </span>
                                        <span>
                                            {student.branch || "Branch not available"}
                                        </span>
                                    </div>

                                    <div className="sd-detail">
                                        <span className="sd-detail-icon sd-detail-cyan">
                                            <BookOpen size={14} />
                                        </span>
                                        <span>
                                            Semester {student.currentSemester || "—"}
                                        </span>
                                    </div>
                                </div>

                                <button
                                    type="button"
                                    className="sd-view"
                                    onClick={() => handleViewProfile(student.publicProfileId)}
                                >
                                    <span>View Profile</span>
                                    <ArrowUpRight size={16} />
                                </button>
                            </article>
                        ))}
                    </div>
                )}

                {/* ---------- pagination ---------- */}
                {!loading && !error && pagination.totalPages > 1 && (
                    <div className="sd-pagination">
                        <button
                            type="button"
                            className="sd-page-btn"
                            disabled={!pagination.hasPrevPage}
                            onClick={() => goToPage(page - 1)}
                        >
                            <ChevronLeft size={16} />
                            Previous
                        </button>

                        <div className="sd-page-mid">
                            <div className="sd-page-indicator">
                                <span>Page</span>
                                <strong>{pagination.currentPage}</strong>
                                <span>of</span>
                                <strong>{pagination.totalPages}</strong>
                            </div>

                            <div className="sd-page-bar">
                                <div
                                    className="sd-page-bar-fill"
                                    style={{ width: `${progress}%` }}
                                />
                            </div>
                        </div>

                        <button
                            type="button"
                            className="sd-page-btn"
                            disabled={!pagination.hasNextPage}
                            onClick={() => goToPage(page + 1)}
                        >
                            Next
                            <ChevronRight size={16} />
                        </button>
                    </div>
                )}
            </div>

            <style>{styles}</style>
        </main>
    );
};

/* =====================================================
   Styles
   ===================================================== */

const styles = `
.sd-root {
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
.sd-root *, .sd-root *::before, .sd-root *::after { box-sizing: border-box; }

/* ---------- background ---------- */
.sd-bg { position: fixed; inset: 0; overflow: hidden; z-index: 0; pointer-events: none; }
.sd-grid {
    position: absolute; inset: 0;
    background-image:
        linear-gradient(rgba(255,255,255,0.035) 1px, transparent 1px),
        linear-gradient(90deg, rgba(255,255,255,0.035) 1px, transparent 1px);
    background-size: 42px 42px;
    mask-image: radial-gradient(ellipse at center, black 0%, transparent 80%);
    -webkit-mask-image: radial-gradient(ellipse at center, black 0%, transparent 80%);
}
.sd-grid-lit {
    position: absolute; inset: 0;
    background-image:
        linear-gradient(rgba(167,139,250,0.28) 1px, transparent 1px),
        linear-gradient(90deg, rgba(167,139,250,0.28) 1px, transparent 1px);
    background-size: 42px 42px;
    mask-image: radial-gradient(260px circle at var(--tx) var(--ty), black 0%, transparent 70%);
    -webkit-mask-image: radial-gradient(260px circle at var(--tx) var(--ty), black 0%, transparent 70%);
}
.sd-torch {
    position: absolute; inset: 0;
    background: radial-gradient(150px circle at var(--tx) var(--ty),
        rgba(124,58,237,0.16), rgba(37,99,235,0.07) 45%, transparent 70%);
}
.sd-blob { position: absolute; border-radius: 9999px; filter: blur(90px); opacity: 0.4; animation: sd-float 16s ease-in-out infinite; }
.sd-blob-a { width: 420px; height: 420px; top: -120px; left: -100px; background: radial-gradient(circle at 30% 30%, #7c3aed, transparent 70%); }
.sd-blob-b { width: 380px; height: 380px; bottom: -140px; right: -80px; background: radial-gradient(circle at 70% 70%, #2563eb, transparent 70%); animation-delay: -5s; }
.sd-blob-c { width: 300px; height: 300px; top: 40%; left: 55%; background: radial-gradient(circle at 50% 50%, #06b6d4, transparent 70%); animation-delay: -9s; opacity: 0.25; }
@keyframes sd-float {
    0%, 100% { transform: translate(0,0) scale(1); }
    33% { transform: translate(30px,-40px) scale(1.08); }
    66% { transform: translate(-25px,25px) scale(0.95); }
}

/* ---------- shell ---------- */
.sd-shell { position: relative; z-index: 1; max-width: 1240px; margin: 0 auto; padding: 22px 28px 80px; }

/* ---------- top bar ---------- */
.sd-topbar {
    display: flex; align-items: center; gap: 14px; flex-wrap: wrap;
    padding: 10px 14px; margin-bottom: 30px; border-radius: 16px;
    background: linear-gradient(110deg, rgba(17,20,33,0.84), rgba(23,20,42,0.8) 52%, rgba(13,24,38,0.84));
    border: 1px solid rgba(167,139,250,0.16);
    box-shadow: 0 8px 28px -20px rgba(124,58,237,0.5);
    backdrop-filter: blur(18px); -webkit-backdrop-filter: blur(18px);
    animation: sd-drop 0.6s cubic-bezier(0.16,1,0.3,1) both;
}
@keyframes sd-drop { from { opacity: 0; transform: translateY(-14px); } to { opacity: 1; transform: translateY(0); } }

.sd-back {
    display: inline-flex; align-items: center; gap: 8px; padding: 9px 14px; border-radius: 11px;
    background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.09);
    color: rgba(255,255,255,0.75); cursor: pointer;
    font-family: 'Inter', sans-serif; font-size: 13.5px; font-weight: 500; transition: all 0.2s ease;
}
.sd-back:hover { color: #f5f5f7; border-color: rgba(167,139,250,0.5); background: rgba(124,58,237,0.12); }
.sd-back svg { transition: transform 0.2s ease; }
.sd-back:hover svg { transform: translateX(-3px); }

.sd-crumb { flex: 1; font-size: 12.5px; color: #c4b5fd; letter-spacing: 0.02em; }
.sd-crumb-dim { color: rgba(255,255,255,0.4); }
.sd-crumb-sep { margin: 0 6px; color: #7c3aed; }

.sd-live {
    display: inline-flex; align-items: center; gap: 8px; padding: 7px 12px; border-radius: 10px;
    font-size: 12px; color: #6ee7b7; background: rgba(52,211,153,0.08); border: 1px solid rgba(52,211,153,0.28);
}
.sd-live-dot { width: 7px; height: 7px; border-radius: 50%; background: #34d399; box-shadow: 0 0 10px #34d399; animation: sd-pulse 2s ease-in-out infinite; }
@keyframes sd-pulse { 0%,100% { opacity: 1; } 50% { opacity: 0.45; } }

/* ---------- header ---------- */
.sd-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 24px; flex-wrap: wrap; margin-bottom: 24px; }
.sd-eyebrow { font-size: 12.5px; color: #7c3aed; margin: 0 0 10px; letter-spacing: 0.02em; min-height: 16px; }
.sd-title { font-family: 'Inter', sans-serif; font-size: 36px; font-weight: 700; color: #f5f5f7; margin: 0 0 8px; letter-spacing: -0.025em; }
.sd-subtitle { font-family: 'Inter', sans-serif; font-size: 14.5px; color: rgba(255,255,255,0.5); margin: 0; max-width: 520px; line-height: 1.6; }

.sd-grad {
    background: linear-gradient(90deg, #a78bfa, #60a5fa, #22d3ee); background-size: 200% auto;
    -webkit-background-clip: text; background-clip: text; color: transparent;
    animation: sd-shine 6s linear infinite;
}
@keyframes sd-shine { to { background-position: 200% center; } }
.sd-cursor { display: inline-block; margin-left: 1px; color: #a78bfa; animation: sd-blink 0.9s step-end infinite; }
@keyframes sd-blink { 0%,100% { opacity: 1; } 50% { opacity: 0; } }

/* ---------- spotlight ---------- */
.sd-root .spot {
    --mx: 50%; --my: 50%;
    position: relative; border-radius: 18px;
    background: rgba(17,20,33,0.72); border: 1px solid rgba(255,255,255,0.08);
    box-shadow: 0 0 0 1px rgba(124,58,237,0.06), 0 24px 50px -24px rgba(0,0,0,0.7);
    backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
    overflow: hidden; animation: sd-in 0.7s cubic-bezier(0.16,1,0.3,1) both;
}
.sd-root .spot::after {
    content: ""; position: absolute; inset: 0; border-radius: inherit;
    background: radial-gradient(320px circle at var(--mx) var(--my), rgba(167,139,250,0.13), transparent 60%);
    opacity: 0; transition: opacity 0.3s ease; pointer-events: none;
}
.sd-root .spot::before {
    content: ""; position: absolute; inset: 0; border-radius: inherit; padding: 1px;
    background: radial-gradient(240px circle at var(--mx) var(--my), rgba(124,58,237,0.95), rgba(6,182,212,0.55) 40%, transparent 70%);
    -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
    -webkit-mask-composite: xor;
    mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0);
    opacity: 0; transition: opacity 0.3s ease; pointer-events: none; z-index: 2;
}
.sd-root .spot:hover::before, .sd-root .spot:hover::after { opacity: 1; }
@keyframes sd-in { from { opacity: 0; transform: translateY(22px) scale(0.98); } to { opacity: 1; transform: translateY(0) scale(1); } }

/* ---------- total ---------- */
.sd-total { display: flex; align-items: center; gap: 16px; padding: 16px 22px; animation-delay: 80ms; }
.sd-total > * { position: relative; z-index: 1; }
.sd-total-icon {
    display: grid; place-items: center; width: 52px; height: 52px; border-radius: 15px; color: #c4b5fd;
    background: rgba(124,58,237,0.14); border: 1px solid rgba(124,58,237,0.38); box-shadow: 0 0 26px -8px rgba(124,58,237,0.9);
}
.sd-total-text { display: flex; flex-direction: column; gap: 2px; }
.sd-total-text strong { font-family: 'Inter', sans-serif; font-size: 30px; font-weight: 700; letter-spacing: -0.03em; font-variant-numeric: tabular-nums; line-height: 1.1; }
.sd-total-text span { font-family: 'Inter', sans-serif; font-size: 12.5px; color: rgba(255,255,255,0.5); }

/* ---------- filters ---------- */
.sd-filter { padding: 20px 22px; margin-bottom: 26px; overflow: visible; animation-delay: 140ms; }
.sd-filter > * { position: relative; z-index: 1; }

.sd-search { position: relative; margin-bottom: 18px; }
.sd-search-icon { position: absolute; left: 16px; top: 50%; transform: translateY(-50%); color: rgba(255,255,255,0.35); pointer-events: none; transition: color 0.2s ease; }
.sd-search:focus-within .sd-search-icon { color: #a78bfa; }
.sd-search input {
    width: 100%; padding: 15px 46px 15px 46px; border-radius: 13px;
    background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.09);
    color: #f1f1f3; font-family: 'Inter', sans-serif; font-size: 15px; outline: none;
    transition: border-color 0.2s ease, box-shadow 0.2s ease, background 0.2s ease;
}
.sd-search input::placeholder { color: rgba(255,255,255,0.3); }
.sd-search input:focus { border-color: #7c3aed; background: rgba(124,58,237,0.06); box-shadow: 0 0 0 3px rgba(124,58,237,0.18), 0 0 34px -12px rgba(124,58,237,0.7); }
.sd-search-clear {
    position: absolute; right: 12px; top: 50%; transform: translateY(-50%); display: grid; place-items: center;
    width: 28px; height: 28px; border-radius: 8px; cursor: pointer; color: rgba(255,255,255,0.6);
    background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.1); transition: all 0.2s ease;
}
.sd-search-clear:hover { color: #fff; background: rgba(251,113,133,0.2); border-color: rgba(251,113,133,0.45); }

.sd-filter-row { display: flex; align-items: flex-end; gap: 18px; flex-wrap: wrap; }
.sd-field { display: flex; flex-direction: column; gap: 8px; }
.sd-field-grow { flex: 1; min-width: 280px; }
.sd-field label { font-size: 11.5px; color: #8b8fa3; text-transform: lowercase; }
.sd-field label::before { content: "> "; color: #7c3aed; }

.sd-input-wrap { position: relative; }
.sd-input-icon { position: absolute; left: 12px; top: 50%; transform: translateY(-50%); color: rgba(255,255,255,0.35); pointer-events: none; transition: color 0.2s ease; }
.sd-input-wrap:focus-within .sd-input-icon { color: #a78bfa; }
.sd-input-wrap input {
    width: 170px; padding: 10px 12px 10px 36px; border-radius: 10px;
    background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.09);
    color: #f1f1f3; font-family: 'Inter', sans-serif; font-size: 14px; outline: none;
    transition: border-color 0.2s ease, box-shadow 0.2s ease, background 0.2s ease;
}
.sd-input-wrap input::placeholder { color: rgba(255,255,255,0.28); }
.sd-input-wrap input:focus { border-color: #7c3aed; background: rgba(124,58,237,0.06); box-shadow: 0 0 0 3px rgba(124,58,237,0.18); }

.sd-chips { display: flex; flex-wrap: wrap; gap: 8px; }
.sd-chip {
    min-width: 38px; padding: 8px 12px; border-radius: 10px; cursor: pointer;
    font-family: 'JetBrains Mono', monospace; font-size: 12.5px; font-weight: 500;
    color: rgba(255,255,255,0.6); background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.09);
    transition: transform 0.15s ease, background 0.2s ease, border-color 0.2s ease, color 0.2s ease, box-shadow 0.25s ease;
}
.sd-chip:hover { color: #f5f5f7; border-color: rgba(167,139,250,0.5); transform: translateY(-2px); }
.sd-chip.is-active {
    color: #fff; border-color: transparent;
    background: linear-gradient(90deg, #7c3aed, #2563eb, #06b6d4);
    box-shadow: 0 8px 22px -8px rgba(124,58,237,0.9);
}

.sd-reset {
    display: inline-flex; align-items: center; gap: 8px; padding: 10px 16px; border-radius: 10px; cursor: pointer;
    color: #c4b5fd; background: rgba(124,58,237,0.1); border: 1px solid rgba(124,58,237,0.4);
    font-family: 'Inter', sans-serif; font-size: 13px; font-weight: 600; transition: all 0.2s ease;
}
.sd-reset svg { transition: transform 0.4s ease; }
.sd-reset:hover:not(:disabled) { background: rgba(124,58,237,0.2); border-color: rgba(167,139,250,0.7); color: #f5f3ff; }
.sd-reset:hover:not(:disabled) svg { transform: rotate(-200deg); }
.sd-reset:disabled { opacity: 0.4; cursor: not-allowed; }

.sd-active { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-top: 16px; padding-top: 14px; border-top: 1px solid rgba(255,255,255,0.07); animation: sd-in 0.4s ease both; }
.sd-active-label { font-size: 11.5px; color: #8b8fa3; margin-right: 4px; }
.sd-tag {
    display: inline-flex; align-items: center; gap: 7px; padding: 5px 11px; border-radius: 9999px; cursor: pointer;
    font-family: 'Inter', sans-serif; font-size: 12px; font-weight: 500; color: #c4b5fd;
    background: rgba(124,58,237,0.12); border: 1px solid rgba(124,58,237,0.35); transition: all 0.2s ease;
}
.sd-tag:hover { color: #fda4af; background: rgba(251,113,133,0.12); border-color: rgba(251,113,133,0.4); }

/* ---------- results header ---------- */
.sd-results-head { display: flex; align-items: center; justify-content: space-between; gap: 14px; flex-wrap: wrap; margin-bottom: 18px; }
.sd-results-head h2 { margin: 0; font-family: 'Inter', sans-serif; font-size: 20px; font-weight: 700; color: #f5f5f7; }
.sd-results-head p { margin: 4px 0 0; font-family: 'Inter', sans-serif; font-size: 13px; color: rgba(255,255,255,0.45); }
.sd-public-pill {
    display: inline-flex; align-items: center; gap: 7px; padding: 6px 12px; border-radius: 9999px;
    font-family: 'Inter', sans-serif; font-size: 12px; font-weight: 600; color: #93c5fd;
    background: rgba(37,99,235,0.1); border: 1px solid rgba(37,99,235,0.35);
}

/* ---------- error ---------- */
.sd-error {
    display: flex; align-items: center; gap: 10px; padding: 12px 15px; margin-bottom: 18px; border-radius: 12px;
    font-family: 'Inter', sans-serif; font-size: 13px; color: #fca5a5;
    background: rgba(248,113,113,0.08); border: 1px solid rgba(248,113,113,0.28); animation: sd-shake 0.4s ease;
}
.sd-error span { flex: 1; }
.sd-error button {
    padding: 6px 14px; border-radius: 8px; cursor: pointer; font-size: 12.5px; font-weight: 600; font-family: inherit;
    color: #fca5a5; background: rgba(248,113,113,0.12); border: 1px solid rgba(248,113,113,0.4); transition: all 0.2s ease;
}
.sd-error button:hover { background: rgba(248,113,113,0.25); }
@keyframes sd-shake { 0%,100% { transform: translateX(0); } 25% { transform: translateX(-4px); } 75% { transform: translateX(4px); } }

/* ---------- grid + cards ---------- */
.sd-student-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 18px; }

.sd-card { display: flex; flex-direction: column; gap: 16px; padding: 20px; transition: transform 0.28s cubic-bezier(0.16,1,0.3,1), box-shadow 0.28s ease; }
.sd-card > * { position: relative; z-index: 1; }
.sd-card:hover { transform: translateY(-6px); box-shadow: 0 0 0 1px rgba(124,58,237,0.15), 0 30px 60px -26px rgba(124,58,237,0.55); }

.sd-card-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }

.sd-avatar-wrap { position: relative; width: 68px; height: 68px; flex-shrink: 0; }
.sd-avatar-ring {
    position: absolute; inset: -3px; border-radius: 20px; opacity: 0.55;
    background: conic-gradient(from 0deg, #7c3aed, #2563eb, #22d3ee, #a78bfa, #7c3aed);
    transition: opacity 0.3s ease; animation: sd-spin 6s linear infinite paused;
}
.sd-card:hover .sd-avatar-ring { opacity: 1; animation-play-state: running; }
@keyframes sd-spin { to { transform: rotate(360deg); } }
.sd-avatar {
    position: relative; width: 100%; height: 100%; border-radius: 17px; object-fit: cover;
    border: 2px solid #0f1220; background: #0f1220; transition: transform 0.35s cubic-bezier(0.16,1,0.3,1);
}
.sd-card:hover .sd-avatar { transform: scale(1.05); }
.sd-avatar-fallback {
    display: flex; align-items: center; justify-content: center;
    font-family: 'Inter', sans-serif; font-size: 22px; font-weight: 700; color: #fff;
    background: linear-gradient(135deg, #7c3aed, #2563eb);
}

.sd-public-tag {
    display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 9999px;
    font-family: 'Inter', sans-serif; font-size: 11px; font-weight: 600; color: #6ee7b7;
    background: rgba(52,211,153,0.1); border: 1px solid rgba(52,211,153,0.3);
}
.sd-public-tag span { width: 6px; height: 6px; border-radius: 50%; background: #34d399; box-shadow: 0 0 8px #34d399; }

.sd-info h3 {
    margin: 0 0 6px; font-family: 'Inter', sans-serif; font-size: 17px; font-weight: 600; color: #f5f5f7;
    letter-spacing: -0.01em; overflow-wrap: anywhere;
}
.sd-admission { margin: 0; font-family: 'JetBrains Mono', monospace; font-size: 12.5px; color: #60a5fa; }

.sd-details { display: flex; flex-direction: column; gap: 9px; padding: 14px 0; border-top: 1px solid rgba(255,255,255,0.07); border-bottom: 1px solid rgba(255,255,255,0.07); }
.sd-detail { display: flex; align-items: center; gap: 10px; font-family: 'Inter', sans-serif; font-size: 13px; color: rgba(255,255,255,0.7); min-width: 0; }
.sd-detail > span:last-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sd-detail-icon { display: grid; place-items: center; width: 28px; height: 28px; border-radius: 9px; flex-shrink: 0; border: 1px solid; }
.sd-detail-violet { color: #a78bfa; background: rgba(124,58,237,0.14); border-color: rgba(124,58,237,0.3); }
.sd-detail-cyan { color: #22d3ee; background: rgba(6,182,212,0.12); border-color: rgba(6,182,212,0.3); }

.sd-view {
    position: relative; display: flex; align-items: center; justify-content: space-between; gap: 8px;
    margin-top: auto; padding: 11px 15px; border-radius: 11px; cursor: pointer; overflow: hidden;
    font-family: 'Inter', sans-serif; font-size: 13.5px; font-weight: 600; color: #c4b5fd;
    background: rgba(124,58,237,0.1); border: 1px solid rgba(124,58,237,0.38);
    transition: color 0.25s ease, border-color 0.25s ease, box-shadow 0.25s ease;
}
.sd-view::before {
    content: ""; position: absolute; inset: 0; z-index: -1;
    background: linear-gradient(90deg, #7c3aed, #2563eb, #06b6d4);
    transform: translateX(-101%); transition: transform 0.4s cubic-bezier(0.16,1,0.3,1);
}
.sd-view { isolation: isolate; }
.sd-view:hover { color: #fff; border-color: transparent; box-shadow: 0 12px 28px -12px rgba(124,58,237,0.9); }
.sd-view:hover::before { transform: translateX(0); }
.sd-view svg { transition: transform 0.25s ease; }
.sd-view:hover svg { transform: translate(3px, -3px); }

/* ---------- skeletons ---------- */
.sd-skeleton {
    display: flex; flex-direction: column; gap: 14px; padding: 20px; border-radius: 18px;
    background: rgba(17,20,33,0.72); border: 1px solid rgba(255,255,255,0.07);
    animation: sd-in 0.6s cubic-bezier(0.16,1,0.3,1) both;
}
.sd-sk-avatar, .sd-sk-line, .sd-sk-btn {
    background: linear-gradient(100deg, rgba(255,255,255,0.05) 30%, rgba(167,139,250,0.14) 50%, rgba(255,255,255,0.05) 70%);
    background-size: 220% 100%; animation: sd-shimmer 1.5s ease-in-out infinite; border-radius: 10px;
}
.sd-sk-avatar { width: 68px; height: 68px; border-radius: 17px; }
.sd-sk-line { height: 13px; }
.sd-sk-w40 { width: 40%; } .sd-sk-w60 { width: 60%; } .sd-sk-w80 { width: 80%; }
.sd-sk-btn { height: 42px; margin-top: 8px; border-radius: 11px; }
@keyframes sd-shimmer { 0% { background-position: 120% 0; } 100% { background-position: -120% 0; } }

/* ---------- empty ---------- */
.sd-empty { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 12px; padding: 56px 24px; }
.sd-empty > * { position: relative; z-index: 1; }
.sd-empty-icon {
    display: grid; place-items: center; width: 78px; height: 78px; border-radius: 24px; color: #d8b4fe; margin-bottom: 6px;
    background: radial-gradient(circle at 30% 20%, rgba(167,139,250,0.28), rgba(37,99,235,0.14));
    border: 1px solid rgba(167,139,250,0.35); box-shadow: 0 0 46px -14px rgba(139,92,246,0.85);
    animation: sd-bob 3.4s ease-in-out infinite;
}
@keyframes sd-bob { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-6px); } }
.sd-empty h3 { margin: 0; font-family: 'Inter', sans-serif; font-size: 22px; font-weight: 700; color: #f5f5f7; letter-spacing: -0.02em; }
.sd-empty p { margin: 0 0 8px; max-width: 420px; font-family: 'Inter', sans-serif; font-size: 14px; line-height: 1.7; color: rgba(255,255,255,0.5); }

.sd-btn {
    display: inline-flex; align-items: center; gap: 8px; padding: 11px 18px; border-radius: 11px; cursor: pointer; color: #fff;
    font-family: 'Inter', sans-serif; font-size: 13.5px; font-weight: 600; border: none;
    background: linear-gradient(90deg, #7c3aed, #2563eb, #06b6d4); background-size: 200% auto;
    box-shadow: 0 10px 26px -12px rgba(124,58,237,0.8); transition: background-position 0.5s ease, transform 0.15s ease;
}
.sd-btn:hover { background-position: 100% center; transform: translateY(-1px); }

/* ---------- pagination ---------- */
.sd-pagination { display: flex; align-items: center; justify-content: center; gap: 20px; margin-top: 34px; flex-wrap: wrap; }
.sd-page-btn {
    display: inline-flex; align-items: center; gap: 6px; padding: 10px 16px; border-radius: 11px; cursor: pointer;
    font-family: 'Inter', sans-serif; font-size: 13.5px; font-weight: 600; color: #c4b5fd;
    background: rgba(124,58,237,0.1); border: 1px solid rgba(124,58,237,0.4); transition: all 0.2s ease;
}
.sd-page-btn:hover:not(:disabled) { background: rgba(124,58,237,0.22); border-color: rgba(167,139,250,0.7); color: #fff; transform: translateY(-1px); }
.sd-page-btn:disabled { opacity: 0.35; cursor: not-allowed; }

.sd-page-mid { display: flex; flex-direction: column; align-items: center; gap: 9px; min-width: 150px; }
.sd-page-indicator { display: flex; align-items: baseline; gap: 7px; font-family: 'Inter', sans-serif; font-size: 13px; color: rgba(255,255,255,0.5); }
.sd-page-indicator strong { color: #f5f5f7; font-size: 15px; font-variant-numeric: tabular-nums; }
.sd-page-bar { width: 100%; height: 4px; border-radius: 9999px; background: rgba(255,255,255,0.08); overflow: hidden; }
.sd-page-bar-fill { height: 100%; border-radius: inherit; background: linear-gradient(90deg, #7c3aed, #60a5fa, #22d3ee); box-shadow: 0 0 12px rgba(96,165,250,0.6); transition: width 0.6s cubic-bezier(0.16,1,0.3,1); }

/* ---------- responsive ---------- */
@media (max-width: 860px) {
    .sd-head { align-items: flex-start; }
    .sd-field-grow { min-width: 100%; order: 3; }
}

@media (max-width: 640px) {
    .sd-shell { padding: 14px 14px 60px; }
    .sd-crumb { display: none; }
    .sd-live { margin-left: auto; }
    .sd-back span { display: none; }
    .sd-title { font-size: 28px; }
    .sd-total { width: 100%; }
    .sd-filter { padding: 16px; }
    .sd-input-wrap input { width: 100%; }
    .sd-field:not(.sd-field-grow) { flex: 1; min-width: 140px; }
    .sd-student-grid { grid-template-columns: 1fr; }
    .sd-pagination { gap: 12px; }
    .sd-page-mid { order: -1; width: 100%; }
    .sd-page-btn { flex: 1; justify-content: center; }
}

@media (prefers-reduced-motion: reduce) {
    .sd-blob, .sd-grad, .sd-cursor, .sd-live-dot, .sd-avatar-ring, .sd-empty-icon,
    .sd-sk-avatar, .sd-sk-line, .sd-sk-btn { animation: none; }
    .sd-root .spot, .sd-skeleton, .sd-active { animation: none; }
    .sd-card:hover { transform: none; }
}
`;

export default StudentDiscovery;