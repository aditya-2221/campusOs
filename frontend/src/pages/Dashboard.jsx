import { useEffect, useMemo, useState, useRef } from "react";
import { useSelector, useDispatch } from "react-redux";
import { useNavigate, useParams } from "react-router-dom";

import MarksTab from "../components/MarksTab";
import GradesTab from "../components/GradesTab";
import GradeCutoffs from "../components/GradeCutoffs";
import StudyHub from "../components/StudyHub";
import AIChat from "../components/AIChat";
import {
    getAttendance,
    syncAttendance,
    getAttendanceTargets,
    updateAttendanceTarget
} from "../services/attendanceService";

import { getGradeSheets } from "../services/gradeSheetService";

import TimetableReviewModal from "../components/TimetableReviewModal";
import ExamScheduleCard from "../components/ExamScheduleCard";
import ResyncBanner from "../components/ResyncBanner";

import {
    uploadTimetable,
    saveTimetableEntries,
    getTodayClasses,
    getMyTimetable
} from "../services/timetableService";

import { Search } from "lucide-react";

import api from "../services/api";
import { clearAuth } from "../features/auth/authSlice.js";

const SEMESTERS = ["Monsoon", "Winter", "Summer"];

/* ---------- CGPA helpers (same logic as GradesTab) ---------- */

const GRADE_POINTS = {
    "A+": 10,
    A: 9,
    "B+": 8,
    B: 7,
    "C+": 6,
    C: 5,
    D: 4,
    F: 0
};

const SEMESTER_ORDER = {
    Monsoon: 1,
    Winter: 2,
    Summer: 3
};

const academicYearStart = (value = "") =>
    Number(String(value).match(/20\d{2}/)?.[0] || 0);

const semesterPosition = (year, semester) =>
    academicYearStart(year) * 10 +
    (SEMESTER_ORDER[semester] || 0);

const formatGpa = (value) =>
    Number.isFinite(value) ? value.toFixed(2) : "—";

const flattenSemesters = (documents) =>
    documents.flatMap((document) =>
        (document.semesters || []).map((semester) => ({
            ...semester,
            academicYear:
                semester.academicYear || document.academicYear
        }))
    );

const calculateTotals = (courses) =>
    courses.reduce(
        (totals, course) => {
            const credits = Number(course.credits) || 0;
            const points = GRADE_POINTS[course.grade] ?? 0;

            return {
                credits: totals.credits + credits,
                creditPoints:
                    totals.creditPoints + credits * points
            };
        },
        { credits: 0, creditPoints: 0 }
    );

const getCurrentAcademicYear = () => {
    const now = new Date();
    const year = now.getFullYear();

    const startYear = now.getMonth() >= 6 ? year : year - 1;

    return `${startYear}-${startYear + 1}`;
};

// Theory: 42 classes
// Laboratory: 14 classes
const getExpectedClasses = (course) => {
    const isLaboratory = /laboratory|\blab\b/i.test(
        course.courseName
    );

    return isLaboratory ? 14 : 42;
};

// Calculate attendance target feasibility.
const getTargetAnalysis = (course, target) => {
    const totalExpected = getExpectedClasses(course);

    const remainingClasses = Math.max(
        0,
        totalExpected - course.totalClasses
    );

    const requiredPresent = Math.ceil(
        (target / 100) * totalExpected
    );

    const classesNeeded = Math.max(
        0,
        requiredPresent - course.present
    );

    const maximumAttendance = course.totalClasses > totalExpected
        ? (course.present / course.totalClasses) * 100
        : ((course.present + remainingClasses) /
            totalExpected) * 100;

    const possible = classesNeeded <= remainingClasses;

    return {
        totalExpected,
        remainingClasses,
        classesNeeded,
        maximumAttendance: Number(
            maximumAttendance.toFixed(2)
        ),
        possible
    };
};

/* =====================================================
   Presentation-only helpers (no effect on data/logic)
   ===================================================== */

const clampPct = (value) =>
    Math.min(100, Math.max(0, Number(value) || 0));

// Visual tone + label for a percentage.
const toneFor = (pct) => {
    if (pct >= 80) return "good";
    if (pct >= 75) return "ok";
    return "low";
};

const TONE_LABEL = { good: "Safe", ok: "Warning", low: "Shortage" };

const getInitials = (name) =>
    (name || "")
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0].toUpperCase())
        .join("") || "U";

const ICONS = {
    home: "M3 11l9-8 9 8M5 10v10h14V10",
    calendar: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
    bars: "M6 20V10M12 20V4M18 20v-7",
    layers: "M12 3l9 5-9 5-9-5zM3 13l9 5 9-5",
    book: "M3 5c3-1 6-1 9 1 3-2 6-2 9-1v14c-3-1-6-1-9 1-3-2-6-2-9-1zM12 6v14",
    spark: "M12 3l2.2 6.3L21 12l-6.8 2.7L12 21l-2.2-6.3L3 12l6.8-2.7z",
    gear: "M12 15a3 3 0 100-6 3 3 0 000 6zM19.4 13a7.5 7.5 0 000-2l2-1.5-2-3.5-2.3 1a7.5 7.5 0 00-1.8-1L15 3h-4l-.3 3a7.5 7.5 0 00-1.8 1l-2.3-1-2 3.5 2 1.5a7.5 7.5 0 000 2l-2 1.5 2 3.5 2.3-1a7.5 7.5 0 001.8 1l.3 3h4l.3-3a7.5 7.5 0 001.8-1l2.3 1 2-3.5z",
    bell: "M6 16v-5a6 6 0 1112 0v5l2 2H4zM10 21h4",
    chevron: "M6 9l6 6 6-6",
    refresh: "M20 11a8 8 0 00-14-4M4 4v4h4M4 13a8 8 0 0014 4M20 20v-4h-4",
    bolt: "M13 2L4 14h7l-1 8 9-12h-7z",
    user: "M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0",
    upload: "M12 16V4M7 9l5-5 5 5M4 20h16",
    logout: "M9 21H5V3h4M16 17l5-5-5-5M21 12H9"
};

const Icon = ({ name, size = 18 }) => (
    <svg
        className="icon"
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
    >
        <path d={ICONS[name]} />
    </svg>
);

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

const Ring = ({ value }) => {
    const radius = 34;
    const circumference = 2 * Math.PI * radius;
    const offset = circumference * (1 - clampPct(value) / 100);

    return (
        <svg className="ring" viewBox="0 0 84 84" aria-hidden="true">
            <defs>
                <linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#a78bfa" />
                    <stop offset="55%" stopColor="#60a5fa" />
                    <stop offset="100%" stopColor="#22d3ee" />
                </linearGradient>
            </defs>
            <circle className="ring-track" cx="42" cy="42" r={radius} />
            <circle
                className="ring-value"
                cx="42"
                cy="42"
                r={radius}
                strokeDasharray={circumference}
                strokeDashoffset={offset}
            />
        </svg>
    );
};

// Decorative campus skyline for the sidebar footer.
const CampusArt = () => (
    <svg className="campus-art" viewBox="0 0 220 110" aria-hidden="true">
        <g fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round">
            <path d="M10 100h200M18 100V68h184v32" />
            <path d="M92 68V38h36v30M100 38V24l10-12 10 12v14" />
            <circle cx="110" cy="48" r="5" />
            <path d="M110 12V6M106 8h8" />
            <path d="M28 100V80M44 100V80M60 100V80M76 100V80M144 100V80M160 100V80M176 100V80M192 100V80" />
            <path d="M18 68h74M128 68h74" />
            <path d="M104 100V84a6 6 0 0112 0v16" />
        </g>
    </svg>
);

/* =====================================================
   Attendance-tab presentation helpers (prefix at-)
   ===================================================== */

const AT_MIN = 75;

// Animated count-up. Respects prefers-reduced-motion.
const useCountUp = (target, duration = 900) => {
    const safeTarget = Number(target) || 0;
    const [value, setValue] = useState(0);

    useEffect(() => {
        const reduce =
            typeof window !== "undefined" &&
            typeof window.matchMedia === "function" &&
            window.matchMedia("(prefers-reduced-motion: reduce)").matches;

        if (reduce) {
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

    return Number(value.toFixed(2));
};

const getAttendanceBreakdown = (courses = []) =>
    courses.reduce(
        (acc, course) => {
            acc[toneFor(course.percentage)] += 1;
            return acc;
        },
        { good: 0, ok: 0, low: 0 }
    );

// Derived from the course's own present / total counts.
const getBunkInfo = (course) => {
    const present = Number(course.present) || 0;
    const total = Number(course.totalClasses) || 0;

    if (!total) return null;

    if (present * 100 >= AT_MIN * total) {
        return {
            kind: "skip",
            count: Math.max(
                0,
                Math.floor((present * 100 - AT_MIN * total) / AT_MIN)
            )
        };
    }

    return {
        kind: "need",
        count: Math.max(
            0,
            Math.ceil((AT_MIN * total - present * 100) / (100 - AT_MIN))
        )
    };
};

const AT_STATUS = {
    good: {
        title: "Safe zone",
        text: "You're comfortably above 80%. Keep the streak going."
    },
    ok: {
        title: "Keep an eye on it",
        text: "Between 75% and 80% - a few absences could push you into shortage."
    },
    low: {
        title: "Attendance shortage",
        text: "Below the 75% minimum. Prioritise the courses flagged below."
    }
};

const AtPct = ({ value, className }) => {
    const shown = useCountUp(value, 900);

    return <span className={className}>{shown}%</span>;
};

const AtGauge = ({ value, tone }) => {
    const radius = 30;
    const circumference = 2 * Math.PI * radius;
    const offset = circumference * (1 - clampPct(value) / 100);

    return (
        <svg className={`at-gauge at-g-${tone}`} viewBox="0 0 72 72" aria-hidden="true">
            <circle className="at-g-track" cx="36" cy="36" r={radius} />
            <circle
                className="at-g-val"
                cx="36"
                cy="36"
                r={radius}
                strokeDasharray={circumference}
                strokeDashoffset={offset}
                style={{ "--at-circ": circumference }}
            />
        </svg>
    );
};

const AtStat = ({ label, value, tone, suffix, sub, delay = 0 }) => {
    const shown = useCountUp(value, 900);

    return (
        <div className="stat spot at-stat" style={{ animationDelay: `${delay}ms` }}>
            <span className="stat-label">{label}</span>
            <span className={`stat-value ${tone || ""}`}>
                {shown}
                {suffix && <small>{suffix}</small>}
            </span>
            {sub && <small className="stat-sub">{sub}</small>}
        </div>
    );
};

const AT_FILTERS = [
    { id: "all", label: "All" },
    { id: "good", label: "Safe" },
    { id: "ok", label: "Warning" },
    { id: "low", label: "Shortage" }
];

const NAV_ITEMS = [
    { id: "overview", label: "Overview", icon: "home", tab: "overview" },
    { id: "attendance", label: "Attendance", icon: "calendar", tab: "attendance" },
    { id: "marks", label: "Marks", icon: "bars", tab: "marks" },
    { id: "grades", label: "Grades", icon: "layers", tab: "grades" },
    { id: "safe-score", label: "Safe Score", icon: "layers", tab: "safe-score" },
    { id: "study-hub", label: "Study Hub", icon: "book", tab: "study-hub" },
    { id: "ai-assistant", label: "AI Assistant", icon: "spark", tab: "ai-assistant" }
];

const VALID_DASHBOARD_TABS = [
    "overview",
    "attendance",
    "marks",
    "grades", "safe-score",
    "study-hub",
    "ai-assistant"
];

const Dashboard = () => {
    const user = useSelector(
        (state) => state.auth.user
    );

    const navigate = useNavigate();
    const dispatch = useDispatch();
    const { tab } = useParams();
    const activeTab = VALID_DASHBOARD_TABS.includes(tab) ? tab : "overview";

    const setActiveTab = (nextTab) => {
        navigate(
            nextTab === "overview"
                ? "/"
                : `/${nextTab}`
        );
    };

    useEffect(() => {
        if (tab && !VALID_DASHBOARD_TABS.includes(tab)) {
            navigate("/", { replace: true });
        }
    }, [tab, navigate]);
    const academicYear = getCurrentAcademicYear();

    const [attendance, setAttendance] = useState([]);

    const [searchQuery, setSearchQuery] = useState("");

    // UI-only: attendance list filter.
    const [attFilter, setAttFilter] = useState("all");

    const handleSearch = (e) => {
        e.preventDefault();

        const query = searchQuery.trim();

        if (!query) return;

        navigate(`/discover?search=${encodeURIComponent(query)}`);
    };

    const [loggingOut, setLoggingOut] = useState(false);

    // Same logout flow as Settings.jsx.
    const handleLogout = async () => {
        try {
            setLoggingOut(true);
            setUserMenuOpen(false);

            await api.post("/auth/logout");

            dispatch(clearAuth());
            navigate("/login", { replace: true });
        } catch (err) {
            setError(
                err.response?.data?.message ||
                "Logout failed. Please try again."
            );
        } finally {
            setLoggingOut(false);
        }
    };

    // Structure:
    // {
    //   Monsoon: { NECC202: 80 },
    //   Winter: { NECC208: 75 }
    // }
    const [courseTargets, setCourseTargets] = useState({});

    // Status is tracked separately for every course.
    const [targetSaveStatus, setTargetSaveStatus] = useState({});

    const saveTimers = useRef({});

    const [selectedSemester, setSelectedSemester] = useState("Monsoon");

    // Saved grade sheets (used for the current CGPA stat).
    const [gradeSheets, setGradeSheets] = useState([]);

    const [loading, setLoading] = useState(true);
    const [syncing, setSyncing] = useState(false);

    const [error, setError] = useState("");
    const [message, setMessage] = useState("");

    const [todayClasses, setTodayClasses] = useState([]);
    const [timetablePreview, setTimetablePreview] = useState([]);
    const [timetableUploaded, setTimetableUploaded] = useState(false);

    const [timetableUploading, setTimetableUploading] = useState(false);
    const [timetableSaving, setTimetableSaving] = useState(false);
    const [showTimetableModal, setShowTimetableModal] = useState(false);

    const timetableFileRef = useRef(null);
    const loadTimetable = async () => {
        try {
            const [todayResponse, timetableResponse] = await Promise.all([
                getTodayClasses(),
                getMyTimetable()
            ]);

            setTodayClasses(todayResponse.classes || []);

            setTimetableUploaded(
                Boolean(timetableResponse.timetable?.originalFile?.url)
            );
        } catch (err) {
            console.error("Failed to load timetable:", err);
        }
    };

    useEffect(() => {
        loadTimetable();
    }, []);


    const handleTimetableUpload = async (event) => {
        const input = event.target;
        const file = input.files?.[0];

        if (!file) return;

        const allowedTypes = [
            "application/pdf",
            "image/jpeg",
            "image/png"
        ];

        if (!allowedTypes.includes(file.type)) {
            setError("Please upload a PDF, JPG or PNG file.");
            input.value = "";
            return;
        }

        if (file.size > 10 * 1024 * 1024) {
            setError("File size must be less than 10 MB.");
            input.value = "";
            return;
        }

        try {
            setTimetableUploading(true);
            setError("");
            setMessage("");
            setTimetablePreview([]);

            const response = await uploadTimetable(file);

            setTimetablePreview(response.preview);
            setShowTimetableModal(true);

        } catch (err) {
            console.error("Timetable upload failed:", err);

            setError(
                err.response?.data?.message ||
                "Failed to process timetable."
            );
        } finally {
            setTimetableUploading(false);
            input.value = "";
        }
    };


    const handleSaveTimetable = async (editedEntries) => {
        try {
            setTimetableSaving(true);

            await saveTimetableEntries(editedEntries);

            setShowTimetableModal(false);
            setTimetablePreview([]);

            setMessage("Timetable saved successfully!");

            await loadTimetable();
        } catch (err) {
            console.error("Failed to save timetable:", err);

            setError(
                err.response?.data?.message ||
                "Failed to save timetable."
            );
        } finally {
            setTimetableSaving(false);
        }
    };
    // Automatically dismiss the successful sync banner after 4 seconds.
    useEffect(() => {
        if (!message) return undefined;

        const timer = setTimeout(() => setMessage(""), 4000);
        return () => clearTimeout(timer);
    }, [message]);

    // Automatically dismiss red error alerts (ARK sync, timetable, targets,
    // logout, etc.) after 6 seconds. Errors last a bit longer than success
    // toasts so they can be read. A new error restarts the timer.
    useEffect(() => {
        if (!error) return undefined;

        const timer = setTimeout(() => setError(""), 6000);
        return () => clearTimeout(timer);
    }, [error]);

    // UI-only state.
    const [userMenuOpen, setUserMenuOpen] = useState(false);
    const [typePhase, setTypePhase] = useState("eyebrow");

    const rootRef = useRef(null);
    const userMenuRef = useRef(null);

    // Torchlight around the cursor + per-card spotlight.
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

    // Close the user menu on outside click / Escape.
    useEffect(() => {
        if (!userMenuOpen) return undefined;

        const handleDown = (event) => {
            if (
                userMenuRef.current &&
                !userMenuRef.current.contains(event.target)
            ) {
                setUserMenuOpen(false);
            }
        };

        const handleKey = (event) => {
            if (event.key === "Escape") setUserMenuOpen(false);
        };

        document.addEventListener("mousedown", handleDown);
        document.addEventListener("keydown", handleKey);

        return () => {
            document.removeEventListener("mousedown", handleDown);
            document.removeEventListener("keydown", handleKey);
        };
    }, [userMenuOpen]);

    // Load attendance and saved targets from MongoDB.
    const loadAttendance = async () => {
        try {
            setLoading(true);
            setError("");

            const [
                attendanceResponse,
                targetResponse
            ] = await Promise.all([
                getAttendance(academicYear),
                getAttendanceTargets(academicYear)
            ]);

            const semesters = attendanceResponse.semesters || [];

            setAttendance(semesters);

            // Restore targets from MongoDB.
            setCourseTargets(targetResponse.targets || {});

            // Do not show saved indicators after refresh.
            setTargetSaveStatus({});

            setSelectedSemester((previous) => {
                if (semesters.some((item) => item.semester === previous)) {
                    return previous;
                }

                return semesters[0]?.semester || "Monsoon";
            });
        } catch (err) {
            setError(
                err.response?.data?.message ||
                err.message ||
                "Unable to load attendance."
            );
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadAttendance();
    }, []);

    // Load saved grade sheets for the CGPA stat.
    useEffect(() => {
        let cancelled = false;

        const loadGrades = async () => {
            try {
                const sheets = await getGradeSheets();

                if (!cancelled) setGradeSheets(sheets);
            } catch {
                // CGPA simply shows "—" if grades are unavailable.
            }
        };

        loadGrades();

        return () => {
            cancelled = true;
        };
    }, []);

    // Sync attendance from ARK.
    const handleSync = async () => {
        try {
            setSyncing(true);
            setError("");
            setMessage("");

            const response = await syncAttendance();

            setMessage(
                response.message ||
                "Attendance synced successfully."
            );

            await loadAttendance();
        } catch (err) {
            setError(
                err.response?.data?.message ||
                err.message ||
                "Attendance sync failed."
            );
        } finally {
            setSyncing(false);
        }
    };

    // Most recent attendance sync across semesters (used by the resync banner).
    const lastAttendanceSyncAt = attendance.reduce(
        (latest, item) =>
            item.syncedAt &&
            (!latest || new Date(item.syncedAt) > new Date(latest))
                ? item.syncedAt
                : latest,
        null
    );

    // Currently selected semester.
    const currentSemester = attendance.find(
        (item) =>
            item.semester === selectedSemester
    );

    // Get target for an individual course.
    // Default target is 100%.
    const getCourseTarget = (
        semester,
        courseCode
    ) => {
        return (
            courseTargets[semester]?.[courseCode] ?? 100
        );
    };

    // Update local target and mark it unsaved.
    const updateCourseTarget = (
        semester,
        courseCode,
        value
    ) => {
        const key = `${semester}-${courseCode}`;

        setCourseTargets((previous) => ({
            ...previous,
            [semester]: {
                ...previous[semester],
                [courseCode]: value
            }
        }));

        setTargetSaveStatus((previous) => ({
            ...previous,
            [key]: "unsaved"
        }));
    };

    // Save an individual course target to MongoDB.
    const saveCourseTarget = async (semester, courseCode) => {
        const key = `${semester}-${courseCode}`;
        const target = courseTargets[semester]?.[courseCode];

        if (
            target === "" ||
            target === undefined ||
            !Number.isFinite(Number(target)) ||
            Number(target) < 0 ||
            Number(target) > 100
        ) {
            return;
        }

        // Clear an existing timer for this course.
        if (saveTimers.current[key]) {
            clearTimeout(saveTimers.current[key]);
        }

        setTargetSaveStatus((previous) => ({
            ...previous,
            [key]: "saving"
        }));

        try {
            await updateAttendanceTarget({
                academicYear,
                semester,
                courseCode,
                targetPercentage: Number(target)
            });

            setTargetSaveStatus((previous) => ({
                ...previous,
                [key]: "saved"
            }));

            setError("");

            // Remove the Saved indicator after 3 seconds.
            saveTimers.current[key] = setTimeout(() => {
                setTargetSaveStatus((previous) => ({
                    ...previous,
                    [key]: null
                }));

                delete saveTimers.current[key];
            }, 1500);

        } catch (err) {
            setTargetSaveStatus((previous) => ({
                ...previous,
                [key]: "error"
            }));

            setError(
                err.response?.data?.message ||
                err.message ||
                `Unable to save target for ${courseCode}.`
            );
        }
    };

    // Semester summary.
    const summary = useMemo(() => {
        if (
            !currentSemester ||
            currentSemester.status !==
            "attendance_available"
        ) {
            return {
                totalCourses:
                    currentSemester?.courses?.length || 0,
                totalClasses: 0,
                present: 0,
                absent: 0,
                percentage: 0,
                impossibleTargets: 0
            };
        }

        const courses = currentSemester.courses;

        const totalClasses = courses.reduce(
            (sum, course) =>
                sum + course.totalClasses,
            0
        );

        const present = courses.reduce(
            (sum, course) =>
                sum + course.present,
            0
        );

        const absent = courses.reduce(
            (sum, course) =>
                sum + course.absent,
            0
        );

        const impossibleTargets = courses.filter(
            (course) => {
                const target = getCourseTarget(
                    currentSemester.semester,
                    course.courseCode
                );

                if (
                    target === "" ||
                    !Number.isFinite(Number(target))
                ) {
                    return false;
                }

                return !getTargetAnalysis(
                    course,
                    Number(target)
                ).possible;
            }
        ).length;

        return {
            totalCourses: courses.length,
            totalClasses,
            present,
            absent,
            percentage: totalClasses
                ? Number(
                    (
                        (present / totalClasses) * 100
                    ).toFixed(2)
                )
                : 0,
            impossibleTargets
        };
    }, [currentSemester, courseTargets]);

    // Completed semesters before the selected (ongoing) semester.
    const cgpaStats = useMemo(() => {
        const targetPosition = semesterPosition(
            academicYear,
            selectedSemester
        );

        const completedCourses = flattenSemesters(gradeSheets)
            .filter(
                (semester) =>
                    semesterPosition(
                        semester.academicYear,
                        semester.semester
                    ) < targetPosition
            )
            .flatMap((semester) => semester.courses || []);

        const totals = calculateTotals(completedCourses);

        return {
            cgpa: totals.credits
                ? totals.creditPoints / totals.credits
                : null,
            credits: totals.credits
        };
    }, [gradeSheets, academicYear, selectedSemester]);

    // Theory / laboratory split for the selected semester.
    const courseTypeCounts = useMemo(() => {
        const courses = currentSemester?.courses || [];
        const labs = courses.filter(
            (course) => getExpectedClasses(course) === 14
        ).length;

        return { theory: courses.length - labs, labs };
    }, [currentSemester]);

    /* ---------- derived UI values ---------- */

    const ready =
        !loading &&
        currentSemester?.status === "attendance_available";

    const todayLabel = new Date().toLocaleDateString("en-IN", {
        weekday: "short",
        day: "numeric",
        month: "short"
    });

    // Loading / empty / semester-status messages, shared by both tabs.
    const dataState = (
        <>
            {loading && (
                <div className="loading-line">
                    <span className="spinner" />
                    Loading attendance...
                </div>
            )}

            {!loading && attendance.length === 0 && (
                <p className="state-text">
                    No saved attendance found.
                    Sync your ARK attendance to get started.
                </p>
            )}

            {!loading &&
                currentSemester?.status ===
                "registered_not_started" && (
                    <p className="state-text">
                        Registered courses found,
                        but classes have not
                        started yet.
                    </p>
                )}

            {!loading &&
                currentSemester?.status ===
                "no_courses" && (
                    <p className="state-text">
                        No registered courses found.
                    </p>
                )}
        </>
    );

    return (
        <main className="dash-root" ref={rootRef}>
            {/* ambient background + cursor torchlight */}
            <div className="dash-bg" aria-hidden="true">
                <div className="blob blob-a" />
                <div className="blob blob-b" />
                <div className="blob blob-c" />
                <div className="grid-overlay" />
                <div className="grid-lit" />
                <div className="torch" />
            </div>

            <div className="dash-shell">
                {/* =============== SIDEBAR =============== */}
                <aside className="side">
                    <div className="side-brand">
                        <img
                            src="/campusos-logo.png"
                            alt="CampusOS Logo"
                            className="side-brand-logo"
                        />

                        <div className="side-brand-text">
                            <div className="side-brand-name">
                                Campus<span>OS</span>
                            </div>
                            <div className="side-brand-subtitle">
                                IIT (ISM) Dhanbad
                            </div>
                        </div>
                    </div>

                    <nav className="nav" aria-label="Main">
                        {NAV_ITEMS.map((item) => {
                            const clickable = Boolean(item.tab);
                            const active = clickable && activeTab === item.tab;

                            return (
                                <button
                                    key={item.id}
                                    type="button"
                                    className={`nav-item ${active ? "is-active" : ""} ${clickable ? "" : "is-soon"}`}
                                    onClick={
                                        clickable
                                            ? () => setActiveTab(item.tab)
                                            : undefined
                                    }
                                    aria-current={active ? "page" : undefined}
                                    aria-disabled={!clickable}
                                    tabIndex={clickable ? 0 : -1}
                                    title={clickable ? undefined : "Coming soon"}
                                >
                                    <Icon name={item.icon} />
                                    <span>{item.label}</span>
                                    {item.chevron && (
                                        <span className="nav-chevron">
                                            <Icon name="chevron" size={15} />
                                        </span>
                                    )}
                                </button>
                            );
                        })}

                        <div className="nav-divider" />

                        <button
                            type="button"
                            className="nav-item"
                            onClick={() => navigate("/settings")}
                        >
                            <Icon name="gear" />
                            <span>Settings</span>
                        </button>
                    </nav>

                    <div className="side-foot">
                        <CampusArt />
                        <p className="foot-name">IIT (ISM) Dhanbad</p>
                        <p className="foot-geo">23.813° N, 86.442° E</p>
                    </div>
                </aside>

                {/* =============== MAIN COLUMN =============== */}
                <div className="main-col">
                    {/* ---------- top navbar ---------- */}
                    <div className="topbar">
                        <div className="topbar-spacer" />

                        <form onSubmit={handleSearch} className="navbar-search">
                            <input
                                type="text"
                                placeholder="Search students..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                            />

                            <button type="submit">
                                <Search size={18} />
                            </button>
                        </form>

                        <div className="sem-pill">
                            <Icon name="calendar" size={16} />
                            <span>
                                {currentSemester?.semester || "No semester selected"}
                            </span>
                        </div>

                        {/* TODO: notifications */}
                        {/* <button
                            type="button"
                            className="bell"
                            aria-disabled="true"
                            tabIndex={-1}
                            title="Notifications (coming soon)"
                        >
                            <Icon name="bell" />
                            <span className="bell-dot" />
                        </button> */}

                        <div className="user-wrap" ref={userMenuRef}>
                            <button
                                type="button"
                                className="user-btn"
                                onClick={() => setUserMenuOpen((open) => !open)}
                                aria-haspopup="menu"
                                aria-expanded={userMenuOpen}
                            >
                                <span className="avatar">
                                    {user?.profilePicture ? (
                                        <img
                                            src={user.profilePicture}
                                            alt={user.fullName}
                                            className="navbar-avatar-img"
                                        />
                                    ) : (
                                        getInitials(user?.fullName)
                                    )}
                                </span>
                                <span className="user-text">
                                    <span className="user-name">
                                        {user?.fullName}
                                    </span>
                                    <span className="user-sub">
                                        {user?.admissionNumber}
                                    </span>
                                </span>
                                <span className={`user-chevron ${userMenuOpen ? "open" : ""}`}>
                                    <Icon name="chevron" size={15} />
                                </span>
                            </button>

                            {userMenuOpen && (
                                <div className="user-menu" role="menu">
                                    <button
                                        type="button"
                                        role="menuitem"
                                        className="menu-item"
                                        onClick={() => {
                                            setUserMenuOpen(false);
                                            navigate("/profile");
                                        }}
                                    >
                                        <Icon name="user" size={16} />
                                        Profile
                                    </button>

                                    <button
                                        type="button"
                                        role="menuitem"
                                        className="menu-item"
                                        onClick={() => {
                                            setUserMenuOpen(false);
                                            handleLogout();
                                        }}
                                        disabled={loggingOut}
                                    >
                                        <Icon name="logout" size={16} />
                                        {loggingOut ? "Logging out..." : "Logout"}
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* ---------- page content ---------- */}
                    <div className="content">
                        <header className="head">
                            <p className="eyebrow" key={activeTab}>
                                <TypedText
                                    text={
                                        activeTab === "overview"
                                            ? "// overview"
                                            : activeTab === "attendance"
                                                ? "// attendance"
                                                : activeTab === "marks"
                                                    ? "// marks"
                                                    : activeTab === "grades"
                                                        ? "// grades"
                                                        : activeTab === "study-hub"
                                                            ? "// study-hub"
                                                            : activeTab === "safe-score" ? "// safe-score" : "// ai-assistant"
                                    }
                                    speed={28}
                                    onDone={() =>
                                        setTypePhase((phase) =>
                                            phase === "eyebrow" ? "welcome" : phase
                                        )
                                    }
                                />
                            </p>

                            <h1 className="auth-title">
                                <span className="grad-text">CampusOS</span> Dashboard
                            </h1>

                            <p className="auth-subtitle">
                                {typePhase !== "eyebrow" && (
                                    <TypedText
                                        text={`Welcome, ${user?.fullName ?? ""}`}
                                        speed={30}
                                        keepCursorAfterDone
                                    />
                                )}
                            </p>

                            <div className="chips">
                                <span className="chip">
                                    Admission Number:{" "}
                                    {user?.admissionNumber}
                                </span>

                                <span className="chip">
                                    Academic Year: {academicYear}
                                </span>
                            </div>
                        </header>

                        {message && (
                            <div className="at-toast" role="status" key={message}>
                                <span className="at-toast-ic">✓</span>
                                <span>{message}</span>
                            </div>
                        )}

                        {error && (
                            <div className="error-banner" role="alert" key={error}>
                                <span>⚠</span> {error}
                            </div>
                        )}



                        {/* Nudge to re-sync when saved attendance is old */}
                        {(activeTab === "overview" || activeTab === "attendance") &&
                            !loading && (
                                <ResyncBanner
                                    lastSyncedAt={lastAttendanceSyncAt}
                                    syncing={syncing}
                                    onSync={handleSync}
                                />
                            )}

                        {/* Exam schedule strip (top of Overview) */}
                        {activeTab === "overview" && <ExamScheduleCard />}

                        {/* ================= OVERVIEW TAB ================= */}
                        {activeTab === "overview" && (
                            <div className="ov-grid">
                                <div className="ov-main">
                                    {ready && (
                                        <>
                                            <h3 className="sub-title">
                                                Semester Summary
                                            </h3>

                                            <div className="stats">
                                                <div
                                                    className="stat spot stat-main"
                                                    style={{ animationDelay: "0ms" }}
                                                >
                                                    <div className="stat-ring">
                                                        <Ring value={summary.percentage} />
                                                    </div>
                                                    <div>
                                                        <span className="stat-label">
                                                            Overall Attendance:
                                                        </span>
                                                        <span className="stat-value grad-text">
                                                            {summary.percentage}%
                                                        </span>
                                                    </div>
                                                </div>

                                                <div
                                                    className="stat spot"
                                                    style={{ animationDelay: "70ms" }}
                                                >
                                                    <span className="stat-label">
                                                        Current CGPA:
                                                    </span>
                                                    <span className="stat-value tone-cyan">
                                                        {formatGpa(cgpaStats.cgpa)}
                                                    </span>
                                                    <small className="stat-sub">
                                                        {cgpaStats.credits} credits completed
                                                    </small>
                                                </div>

                                                <div
                                                    className="stat spot"
                                                    style={{ animationDelay: "105ms" }}
                                                >
                                                    <span className="stat-label">
                                                        Total Subjects:
                                                    </span>
                                                    <span className="stat-value tone-violet">
                                                        {summary.totalCourses}
                                                    </span>
                                                    <small className="stat-sub">
                                                        {courseTypeCounts.theory} Theory · {courseTypeCounts.labs} Lab
                                                    </small>
                                                </div>

                                                <div
                                                    className="stat spot"
                                                    style={{ animationDelay: "140ms" }}
                                                >
                                                    <span className="stat-label">
                                                        Classes Attended:
                                                    </span>
                                                    <span className="stat-value tone-cyan">
                                                        {summary.present}
                                                        <small> / {summary.totalClasses}</small>
                                                    </span>
                                                </div>

                                                <div
                                                    className="stat spot"
                                                    style={{ animationDelay: "175ms" }}
                                                >
                                                    <span className="stat-label">
                                                        Classes Absent:
                                                    </span>
                                                    <span className="stat-value tone-rose">
                                                        {summary.absent}
                                                    </span>
                                                </div>

                                                <div
                                                    className="stat spot"
                                                    style={{ animationDelay: "280ms" }}
                                                >
                                                    <span className="stat-label">
                                                        Courses with impossible targets:
                                                    </span>
                                                    <span
                                                        className={`stat-value ${summary.impossibleTargets
                                                            ? "tone-rose"
                                                            : "tone-green"
                                                            }`}
                                                    >
                                                        {summary.impossibleTargets}
                                                    </span>
                                                </div>
                                            </div>
                                        </>
                                    )}

                                    <section
                                        className="panel spot"
                                        style={{ animationDelay: "120ms" }}
                                    >
                                        <div className="panel-head">
                                            <h3 className="panel-title">
                                                <Icon name="calendar" size={17} />
                                                Course-wise Attendance
                                            </h3>

                                            {currentSemester && (
                                                <span className="panel-tag">
                                                    {currentSemester.semester} Semester
                                                </span>
                                            )}
                                        </div>

                                        {ready ? (
                                            <div className="course-list">
                                                <div className="course-list-head">
                                                    <span>Course</span>
                                                    <span>Attendance</span>
                                                    <span>Classes</span>
                                                    <span>Status</span>
                                                </div>

                                                {currentSemester.courses.map((course) => {
                                                    const tone = toneFor(course.percentage);

                                                    return (
                                                        <div
                                                            className="course-row"
                                                            key={course.courseCode}
                                                        >
                                                            <span className="row-course">
                                                                <b>{course.courseCode}</b>
                                                                {" - "}
                                                                {course.courseName}
                                                            </span>

                                                            <span className="row-att">
                                                                <span className={`row-pct tone-${tone}`}>
                                                                    {course.percentage}%
                                                                </span>
                                                                <span className="bar bar-thin">
                                                                    <span
                                                                        className={`bar-fill fill-${tone}`}
                                                                        style={{
                                                                            width: `${clampPct(course.percentage)}%`
                                                                        }}
                                                                    />
                                                                </span>
                                                            </span>

                                                            <span className="row-classes">
                                                                {course.present} / {course.totalClasses}
                                                            </span>

                                                            <span className={`status-pill pill-${tone}`}>
                                                                {TONE_LABEL[tone]}
                                                            </span>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        ) : (
                                            <div className="panel-body">{dataState}</div>
                                        )}
                                    </section>
                                </div>

                                

                                <div className="ov-side">
                                    {/* Quick actions */}
                                    <section
                                        className="panel spot"
                                        style={{ animationDelay: "220ms" }}
                                    >
                                        <div className="panel-head">
                                            <h3 className="panel-title">
                                                <Icon name="bolt" size={17} />
                                                Quick Actions
                                            </h3>
                                        </div>

                                        <div className="panel-body qa-grid">
                                            <button
                                                type="button"
                                                className="qa qa-violet"
                                                onClick={handleSync}
                                                disabled={syncing || loading}
                                            >
                                                {syncing ? (
                                                    <span className="spinner" />
                                                ) : (
                                                    <Icon name="refresh" size={22} />
                                                )}
                                                {syncing
                                                    ? "Syncing..."
                                                    : "Sync Attendance"}
                                            </button>

                                            <button
                                                type="button"
                                                className="qa qa-blue"
                                                onClick={() => setActiveTab("marks")}
                                            >
                                                <Icon name="bars" size={22} />
                                                View Marks
                                            </button>

                                            <button
                                                type="button"
                                                className="qa qa-green"
                                                onClick={() => setActiveTab("study-hub")}
                                            >
                                                <Icon name="book" size={22} />
                                                Study Material
                                            </button>

                                            <button
                                                type="button"
                                                className="qa qa-purple"
                                                onClick={() => setActiveTab("ai-assistant")}
                                            >
                                                <Icon name="spark" size={22} />
                                                AI Assistant
                                            </button>
                                        </div>
                                    </section>
                                    {/* Today's schedule — placeholder until timetable upload is built */}
                                    <section
                                        className="panel spot"
                                        style={{ animationDelay: "160ms" }}
                                    >
                                        <div className="panel-head">
                                            <h3 className="panel-title">
                                                <Icon name="calendar" size={17} />
                                                Today&apos;s Schedule
                                            </h3>
                                            <span className="panel-tag">{todayLabel}</span>
                                        </div>

                                        <div className="panel-body">
                                            {!timetableUploaded && timetablePreview.length === 0 && (
                                                <div className="dropzone">
                                                    <span className="dropzone-icon">
                                                        <Icon name="upload" size={22} />
                                                    </span>

                                                    <p className="dropzone-title">
                                                        Upload your weekly schedule
                                                    </p>

                                                    <p className="dropzone-text">
                                                        Add your timetable once and today's classes
                                                        will show up here automatically.
                                                    </p>

                                                    <button
                                                        type="button"
                                                        className="ghost-btn"
                                                        onClick={() => timetableFileRef.current?.click()}
                                                        disabled={timetableUploading}
                                                    >
                                                        {timetableUploading
                                                            ? "Extracting timetable..."
                                                            : "Upload timetable"}
                                                    </button>
                                                </div>
                                            )}

                                            {timetableUploading && (
                                                <div className="loading-line">
                                                    <span className="spinner" />
                                                    Gemini is reading your timetable...
                                                </div>
                                            )}

                                            {timetableUploaded && timetablePreview.length === 0 && (
                                                <>
                                                    {todayClasses.length > 0 ? (
                                                        todayClasses.map((item) => (
                                                            <div className="course-row schedule-row" key={item._id}>
                                                                <span className="row-course">
                                                                    <b>{item.subject}</b>
                                                                    <br />
                                                                    {item.room || "Room not specified"}
                                                                </span>

                                                                <span className="row-classes">
                                                                    {item.startTime} - {item.endTime}
                                                                </span>
                                                            </div>
                                                        ))
                                                    ) : (
                                                        <p className="state-text">
                                                            No classes scheduled for today.
                                                        </p>
                                                    )}

                                                    <button
                                                        type="button"
                                                        className="ghost-btn"
                                                        onClick={() => timetableFileRef.current?.click()}
                                                        disabled={timetableUploading}
                                                    >
                                                        Replace timetable
                                                    </button>
                                                </>
                                            )}

                                            {/* Keep only ONE file input */}
                                            <input
                                                ref={timetableFileRef}
                                                type="file"
                                                accept=".pdf,.jpg,.jpeg,.png"
                                                hidden
                                                onChange={handleTimetableUpload}
                                            />
                                        </div>


                                    </section>

                                </div>
                            </div>
                        )}


                        {/* ================= ATTENDANCE TAB ================= */}
                        {activeTab === "attendance" && (
                            <section className="att-section">
                                <div className="att-head">
                                    <h2 className="section-title">
                                        <span className="hash">#</span> Attendance Overview
                                    </h2>

                                    <div className="att-actions">
                                        <div className="sem-pill">
                                            <Icon name="calendar" size={16} />

                                            <span className="sem-label">{selectedSemester}</span>

                                            <Icon name="chevron" size={15} />

                                            <select
                                                id="attendance-semester"
                                                value={selectedSemester}
                                                onChange={(event) => setSelectedSemester(event.target.value)}
                                                aria-label="Select semester"
                                            >
                                                {SEMESTERS.map((semester) => (
                                                    <option
                                                        key={semester}
                                                        value={semester}
                                                        disabled={!attendance.some(
                                                            (item) => item.semester === semester
                                                        )}
                                                    >
                                                        {semester}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>

                                        <button
                                            type="button"
                                            className="submit-btn submit-inline"
                                            onClick={handleSync}
                                            disabled={syncing || loading}
                                        >
                                            <span className="submit-btn-inner">
                                                {syncing ? (
                                                    <>
                                                        <span className="spinner" />
                                                        Syncing...
                                                    </>
                                                ) : (
                                                    <>$ sync --attendance</>
                                                )}
                                            </span>
                                        </button>
                                    </div>
                                </div>

                                {currentSemester && (
                                    <h2 className="semester-title">
                                        {currentSemester.semester}{" "}
                                        Semester
                                    </h2>
                                )}

                                {!ready && dataState}

                                {ready && (() => {
                                    const semesterCourses = currentSemester.courses;
                                    const breakdown = getAttendanceBreakdown(semesterCourses);
                                    const visibleCourses = semesterCourses.filter(
                                        (course) =>
                                            attFilter === "all" ||
                                            toneFor(course.percentage) === attFilter
                                    );

                                    return (
                                        <>
                                            <div className="at-quick">
                                                <AtStat
                                                    label="Overall Attendance"
                                                    value={summary.percentage}
                                                    suffix="%"
                                                    tone={`tone-${toneFor(summary.percentage)}`}
                                                    delay={0}
                                                />
                                                <AtStat
                                                    label="Classes Attended"
                                                    value={summary.present}
                                                    suffix={` / ${summary.totalClasses}`}
                                                    tone="tone-cyan"
                                                    delay={70}
                                                />
                                                <AtStat
                                                    label="Classes Absent"
                                                    value={summary.absent}
                                                    tone="tone-rose"
                                                    delay={140}
                                                />
                                                <AtStat
                                                    label="Courses in Shortage"
                                                    value={breakdown.low}
                                                    tone={breakdown.low ? "tone-rose" : "tone-green"}
                                                    sub={`of ${semesterCourses.length} courses`}
                                                    delay={210}
                                                />
                                            </div>

                                            <div className="at-toolbar">
                                                <h3 className="sub-title">
                                                    Course-wise Attendance
                                                </h3>

                                                <div className="at-filters" role="group" aria-label="Filter courses by status">
                                                    {AT_FILTERS.map((filter) => {
                                                        const count =
                                                            filter.id === "all"
                                                                ? semesterCourses.length
                                                                : breakdown[filter.id];

                                                        return (
                                                            <button
                                                                key={filter.id}
                                                                type="button"
                                                                className={`at-filter at-filter-${filter.id} ${attFilter === filter.id ? "is-on" : ""}`}
                                                                onClick={() => setAttFilter(filter.id)}
                                                                aria-pressed={attFilter === filter.id}
                                                            >
                                                                {filter.label}
                                                                <span className="at-filter-count">{count}</span>
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            </div>

                                            {visibleCourses.length === 0 && (
                                                <p className="state-text">
                                                    No courses in this category.
                                                </p>
                                            )}

                                            <div className="att-list">
                                                {visibleCourses.map(
                                                    (course, index) => {
                                                        const target =
                                                            getCourseTarget(
                                                                currentSemester.semester,
                                                                course.courseCode
                                                            );

                                                        const key =
                                                            `${currentSemester.semester}-${course.courseCode}`;

                                                        const saveStatus =
                                                            targetSaveStatus[key];

                                                        const validTarget =
                                                            target !== "" &&
                                                            Number.isFinite(
                                                                Number(target)
                                                            ) &&
                                                            Number(target) >= 0 &&
                                                            Number(target) <= 100;

                                                        const analysis =
                                                            validTarget
                                                                ? getTargetAnalysis(
                                                                    course,
                                                                    Number(target)
                                                                )
                                                                : null;

                                                        const isLaboratory =
                                                            getExpectedClasses(
                                                                course
                                                            ) === 14;

                                                        const tone = toneFor(
                                                            course.percentage
                                                        );

                                                        const bunk = getBunkInfo(course);

                                                        return (
                                                            <article
                                                                key={course.courseCode}
                                                                className={`at-card spot at-edge-${tone}`}
                                                                style={{
                                                                    animationDelay: `${index * 70}ms`
                                                                }}
                                                            >
                                                                {/* col 1: identity + gauge */}
                                                                <div className="at-id">
                                                                    <div className="at-gauge-wrap">
                                                                        <AtGauge value={course.percentage} tone={tone} />
                                                                        <AtPct
                                                                            value={course.percentage}
                                                                            className={`at-gauge-pct tone-${tone}`}
                                                                        />
                                                                    </div>

                                                                    <div className="at-id-text">
                                                                        <h4 className="course-name">
                                                                            <span className="course-code">
                                                                                {course.courseCode}
                                                                            </span>
                                                                            {" - "}
                                                                            {course.courseName}
                                                                        </h4>

                                                                        <p className="meta-line">
                                                                            Course Type:{" "}
                                                                            <span
                                                                                className={`type-pill ${isLaboratory ? "pill-lab" : "pill-theory"
                                                                                    }`}
                                                                            >
                                                                                {isLaboratory
                                                                                    ? "Laboratory"
                                                                                    : "Theory"}
                                                                            </span>
                                                                        </p>

                                                                        <span className={`status-pill pill-${tone}`}>
                                                                            {TONE_LABEL[tone]}
                                                                        </span>
                                                                    </div>
                                                                </div>

                                                                {/* col 2: progress */}
                                                                <div className="at-stats">
                                                                    <span className="mini-label">
                                                                        Current Attendance:
                                                                    </span>

                                                                    <div
                                                                        className="bar at-bar"
                                                                        role="progressbar"
                                                                        aria-valuenow={clampPct(course.percentage)}
                                                                        aria-valuemin={0}
                                                                        aria-valuemax={100}
                                                                    >
                                                                        <div
                                                                            className={`bar-fill fill-${tone}`}
                                                                            style={{
                                                                                width: `${clampPct(course.percentage)}%`
                                                                            }}
                                                                        />
                                                                        <div
                                                                            className="at-bar-min"
                                                                            style={{ left: `${AT_MIN}%` }}
                                                                            title="75% minimum"
                                                                        />
                                                                        {validTarget && (
                                                                            <div
                                                                                className="bar-target"
                                                                                style={{
                                                                                    left: `${clampPct(target)}%`
                                                                                }}
                                                                                title="Your target"
                                                                            />
                                                                        )}
                                                                    </div>

                                                                    <div className="at-bar-legend">
                                                                        <span><i className="at-key-min" /> 75% minimum</span>
                                                                        {validTarget && (
                                                                            <span><i className="at-key-target" /> your target</span>
                                                                        )}
                                                                    </div>

                                                                    <div className="counts">
                                                                        <p>
                                                                            Present:{" "}
                                                                            <b className="tone-cyan">
                                                                                {course.present} /{" "}
                                                                                {course.totalClasses}
                                                                            </b>
                                                                        </p>

                                                                        <p>
                                                                            Absent:{" "}
                                                                            <b className="tone-rose">
                                                                                {course.absent}
                                                                            </b>
                                                                        </p>
                                                                    </div>

                                                                    {bunk && (
                                                                        <span
                                                                            className={`at-bunk ${bunk.kind === "skip"
                                                                                ? bunk.count === 0
                                                                                    ? "is-edge"
                                                                                    : "is-skip"
                                                                                : "is-need"
                                                                                }`}
                                                                        >
                                                                            {bunk.kind === "skip"
                                                                                ? bunk.count === 0
                                                                                    ? "Right on the 75% edge - don't miss the next one"
                                                                                    : `Can miss ${bunk.count} more and stay above 75%`
                                                                                : `Attend next ${bunk.count} in a row to reach 75%`}
                                                                        </span>
                                                                    )}
                                                                </div>

                                                                {/* col 3: target + analysis */}
                                                                <div className="at-target">
                                                                    <div className="target-row">
                                                                        <label
                                                                            htmlFor={`target-${key}`}
                                                                            className="field-label"
                                                                        >
                                                                            Target
                                                                            Attendance (%)
                                                                        </label>

                                                                        <div className="target-input-wrapper">
                                                                            <input
                                                                                id={`target-${key}`}
                                                                                className="field-input target-input"
                                                                                type="number"
                                                                                min="0"
                                                                                max="100"
                                                                                step="1"
                                                                                value={target}
                                                                                onChange={(event) => {
                                                                                    const value = event.target.value;

                                                                                    if (value === "") {
                                                                                        updateCourseTarget(
                                                                                            currentSemester.semester,
                                                                                            course.courseCode,
                                                                                            ""
                                                                                        );
                                                                                    } else if (
                                                                                        Number(value) >= 0 &&
                                                                                        Number(value) <= 100
                                                                                    ) {
                                                                                        updateCourseTarget(
                                                                                            currentSemester.semester,
                                                                                            course.courseCode,
                                                                                            Number(value)
                                                                                        );
                                                                                    }
                                                                                }}
                                                                                onBlur={() =>
                                                                                    saveCourseTarget(
                                                                                        currentSemester.semester,
                                                                                        course.courseCode
                                                                                    )
                                                                                }
                                                                                placeholder="Enter target %"
                                                                            />
                                                                        </div>

                                                                        <span className="save-line" aria-live="polite">
                                                                            {saveStatus === "unsaved" && (
                                                                                <span className="s-unsaved">Unsaved changes</span>
                                                                            )}

                                                                            {saveStatus === "saving" && (
                                                                                <span className="s-saving">Saving...</span>
                                                                            )}

                                                                            {saveStatus === "saved" && (
                                                                                <span className="s-saved">✓ Saved</span>
                                                                            )}

                                                                            {saveStatus === "error" && (
                                                                                <span className="s-error">Save failed. Click outside to retry.</span>
                                                                            )}
                                                                        </span>
                                                                    </div>

                                                                    {validTarget &&
                                                                        analysis && (
                                                                            <div className="analysis">
                                                                                <div className="at-chips">
                                                                                    <span className="at-chip">
                                                                                        Expected
                                                                                        <b>{analysis.totalExpected}</b>
                                                                                    </span>

                                                                                    <span className="at-chip">
                                                                                        Remaining
                                                                                        <b>{analysis.remainingClasses}</b>
                                                                                    </span>

                                                                                    <span className="at-chip">
                                                                                        Max achievable
                                                                                        <b>{analysis.maximumAttendance}%</b>
                                                                                    </span>
                                                                                </div>

                                                                                {analysis.possible ? (
                                                                                    <p className="verdict verdict-ok">
                                                                                        Attend{" "}
                                                                                        {analysis.classesNeeded}{" "}
                                                                                        more
                                                                                        classes
                                                                                        to reach
                                                                                        your{" "}
                                                                                        {target}%
                                                                                        target.
                                                                                    </p>
                                                                                ) : (
                                                                                    <p className="verdict verdict-bad">
                                                                                        Not
                                                                                        Possible
                                                                                        to reach
                                                                                        your{" "}
                                                                                        {target}%
                                                                                        target.
                                                                                    </p>
                                                                                )}
                                                                            </div>
                                                                        )}

                                                                    {!validTarget && (
                                                                        <p className="verdict verdict-warn">
                                                                            Enter a valid
                                                                            target between
                                                                            0 and 100.
                                                                        </p>
                                                                    )}
                                                                </div>
                                                            </article>
                                                        );
                                                    }
                                                )}
                                            </div>
                                        </>
                                    );
                                })()}
                            </section>
                        )}

                        {/* ================= MARKS TAB ================= */}
                        {activeTab === "marks" && (
                            <MarksTab academicYear={academicYear} />
                        )}

                        {/* ================= GRADES TAB ================= */}
                        {activeTab === "grades" && (
                            <GradesTab academicYear={academicYear} />
                        )}

                        {activeTab === "safe-score" && (
                            <GradeCutoffs currentCourses={currentSemester?.courses || []} />
                        )}

                        {/* ================= STUDY HUB TAB ================= */}
                        {activeTab === "study-hub" && (
                            <StudyHub />
                        )}

                        {/* ================= AI ASSISTANT TAB ================= */}
                        {activeTab === "ai-assistant" && (
                            <AIChat />
                        )}
                    </div>
                </div>

            </div>
            <TimetableReviewModal
                isOpen={showTimetableModal}
                entries={timetablePreview}
                onSave={handleSaveTimetable}
                onCancel={() => {
                    setShowTimetableModal(false);
                    setTimetablePreview([]);
                }}
                saving={timetableSaving}
            />

            <style>{`
                .ai-assistant-panel { min-height: 420px; }
                .ai-assistant-empty {
                    display: flex; flex-direction: column; align-items: center; justify-content: center;
                    text-align: center; padding: 52px 20px 46px; min-height: 340px;
                }
                .ai-assistant-orb {
                    display: grid; place-items: center; width: 76px; height: 76px; border-radius: 24px;
                    color: #d8b4fe; background: radial-gradient(circle at 30% 20%, rgba(167,139,250,.28), rgba(37,99,235,.14));
                    border: 1px solid rgba(167,139,250,.35); box-shadow: 0 0 46px -14px rgba(139,92,246,.85);
                    margin-bottom: 22px;
                }
                .ai-assistant-kicker {
                    margin: 0 0 10px; color: #a78bfa; font: 600 11px 'JetBrains Mono', monospace;
                    letter-spacing: .16em;
                }
                .ai-assistant-empty h2 {
                    margin: 0; color: #f5f5f7; font: 700 clamp(22px, 3vw, 30px) 'Inter', sans-serif;
                    letter-spacing: -.04em;
                }
                .ai-assistant-description {
                    max-width: 590px; margin: 14px 0 22px; color: rgba(255,255,255,.55);
                    font: 14px/1.75 'Inter', sans-serif;
                }
                .ai-assistant-features {
                    display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; margin-bottom: 24px;
                }
                .ai-assistant-features span {
                    display: inline-flex; align-items: center; gap: 8px; padding: 9px 12px; border-radius: 10px;
                    color: rgba(226,232,240,.78); background: rgba(255,255,255,.045);
                    border: 1px solid rgba(255,255,255,.08); font: 12px 'Inter', sans-serif;
                }
                .ai-assistant-features .icon { color: #a78bfa; }
                .ai-assistant-status {
                    display: inline-flex; align-items: center; gap: 8px; color: rgba(255,255,255,.42);
                    font: 11px 'JetBrains Mono', monospace;
                }
                .ai-status-dot { width: 7px; height: 7px; border-radius: 50%; background: #a78bfa; box-shadow: 0 0 10px #a78bfa; }

                .dash-root {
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

                .dash-root *, .dash-root *::before, .dash-root *::after { box-sizing: border-box; }

                .sr-only {
                    position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
                    overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0;
                }

                .icon { flex-shrink: 0; }

                /* ---------- background ---------- */
                .dash-bg { position: fixed; inset: 0; overflow: hidden; z-index: 0; pointer-events: none; }

                .grid-overlay {
                    position: absolute; inset: 0;
                    background-image:
                        linear-gradient(rgba(255,255,255,0.035) 1px, transparent 1px),
                        linear-gradient(90deg, rgba(255,255,255,0.035) 1px, transparent 1px);
                    background-size: 42px 42px;
                    mask-image: radial-gradient(ellipse at center, black 0%, transparent 80%);
                    -webkit-mask-image: radial-gradient(ellipse at center, black 0%, transparent 80%);
                }

                .grid-lit {
                    position: absolute; inset: 0;
                    background-image:
                        linear-gradient(rgba(167,139,250,0.28) 1px, transparent 1px),
                        linear-gradient(90deg, rgba(167,139,250,0.28) 1px, transparent 1px);
                    background-size: 42px 42px;
                    mask-image: radial-gradient(260px circle at var(--tx) var(--ty), black 0%, transparent 70%);
                    -webkit-mask-image: radial-gradient(260px circle at var(--tx) var(--ty), black 0%, transparent 70%);
                }

                .torch {
                    position: absolute; inset: 0;
                    background: radial-gradient(
                        150px circle at var(--tx) var(--ty),
                        rgba(124, 58, 237, 0.16),
                        rgba(37, 99, 235, 0.07) 45%,
                        transparent 70%
                    );
                }

                .blob { position: absolute; border-radius: 9999px; filter: blur(90px); opacity: 0.4; animation: float 16s ease-in-out infinite; }
                .blob-a { width: 420px; height: 420px; top: -120px; left: -100px; background: radial-gradient(circle at 30% 30%, #7c3aed, transparent 70%); }
                .blob-b { width: 380px; height: 380px; bottom: -140px; right: -80px; background: radial-gradient(circle at 70% 70%, #2563eb, transparent 70%); animation-delay: -5s; }
                .blob-c { width: 300px; height: 300px; top: 40%; left: 55%; background: radial-gradient(circle at 50% 50%, #06b6d4, transparent 70%); animation-delay: -9s; opacity: 0.25; }

                @keyframes float {
                    0%, 100% { transform: translate(0, 0) scale(1); }
                    33% { transform: translate(30px, -40px) scale(1.08); }
                    66% { transform: translate(-25px, 25px) scale(0.95); }
                }

                /* ---------- shell ---------- */
                .dash-shell {
                    position: relative; z-index: 1;
                    display: grid;
                    grid-template-columns: 250px minmax(0, 1fr);
                    min-height: 100vh;
                    align-items: stretch;
                }

                /* ---------- sidebar ---------- */
                .side {
                    position: sticky; top: 0; align-self: start;
                    height: 100vh; min-height: 100vh; max-height: 100vh;
                    overflow-y: auto;
                    display: flex; flex-direction: column; gap: 22px;
                    padding: 22px 16px 18px;
                    background: rgba(17, 20, 33, 0.74);
                    border-right: 1px solid rgba(255, 255, 255, 0.07);
                    backdrop-filter: blur(18px);
                    -webkit-backdrop-filter: blur(18px);
                    z-index: 5;
                }

                .side-brand {
                    display: flex; align-items: center; gap: 12px;
                    padding: 0 6px;
                    font-family: 'Inter', 'Helvetica Neue', sans-serif;
                }
                .side-brand {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 0 6px;
    font-family: 'Inter', sans-serif;
}

.side-brand-logo {
    width: 48px;
    height: 48px;
    object-fit: contain;
    flex-shrink: 0;
}

.side-brand-text {
    display: flex;
    flex-direction: column;
    gap: 2px;
}

.side-brand-name {
    font-size: 21px;
    font-weight: 750;
    color: #f1f1f3;
    letter-spacing: -0.8px;
}

.side-brand-name span {
    background: linear-gradient(120deg, #818cf8, #38bdf8);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
}

.side-brand-subtitle {
    font-size: 12px;
    color: #85859a;
}
                .brand-mark {
                    display: grid; place-items: center;
                    width: 40px; height: 40px; border-radius: 10px;
                    font-family: 'JetBrains Mono', ui-monospace, monospace;
                    font-size: 14px; color: #a78bfa;
                    background: rgba(124, 58, 237, 0.12);
                    border: 1px solid rgba(124, 58, 237, 0.35);
                    box-shadow: 0 0 24px -6px rgba(124, 58, 237, 0.6);
                }

                .brand-name { display: block; font-size: 18px; font-weight: 700; color: #f5f5f7; letter-spacing: -0.01em; }
                .brand-sub { display: block; font-size: 11.5px; color: rgba(255, 255, 255, 0.4); margin-top: 1px; }

                .nav { display: flex; flex-direction: column; gap: 4px; }

                .nav-item {
                    position: relative;
                    display: flex; align-items: center; gap: 12px;
                    width: 100%;
                    padding: 11px 14px;
                    border-radius: 10px;
                    border: 1px solid transparent;
                    background: transparent;
                    color: rgba(255, 255, 255, 0.62);
                    font-family: 'Inter', 'Helvetica Neue', sans-serif;
                    font-size: 14px; font-weight: 500; text-align: left;
                    cursor: pointer;
                    transition: background 0.2s ease, color 0.2s ease, border-color 0.2s ease;
                }

                .nav-item:hover:not(.is-soon) { background: rgba(255, 255, 255, 0.05); color: #f5f5f7; }

                .nav-item.is-active {
                    color: #f5f5f7;
                    background: linear-gradient(90deg, rgba(124, 58, 237, 0.34), rgba(37, 99, 235, 0.16));
                    border-color: rgba(124, 58, 237, 0.4);
                    box-shadow: 0 0 22px -8px rgba(124, 58, 237, 0.7);
                }

                .nav-item.is-active .icon { color: #c4b5fd; }
                .nav-item.is-soon { cursor: default; opacity: 0.5; }
                .nav-chevron { margin-left: auto; display: inline-flex; }

                .nav-divider { height: 1px; margin: 10px 4px; background: rgba(255, 255, 255, 0.08); }

                .side-foot { margin-top: auto; text-align: center; color: rgba(167, 139, 250, 0.5); }
                .campus-art { width: 100%; max-width: 200px; height: auto; display: block; margin: 0 auto 8px; opacity: 0.75; }
                .foot-name { margin: 0; font-family: 'Inter', 'Helvetica Neue', sans-serif; font-size: 13.5px; font-weight: 600; color: #e5e5ea; }
                .foot-geo { margin: 3px 0 0; font-size: 11.5px; color: rgba(255, 255, 255, 0.38); }

                /* ---------- main column + topbar ---------- */
                .main-col { min-width: 0; display: flex; flex-direction: column; }

                .topbar {
                    position: sticky; top: 0; z-index: 4;
                    display: flex; align-items: center; gap: 14px;
                    padding: 14px 32px;
                    background: linear-gradient(
                        110deg,
                        rgba(17, 20, 33, 0.94) 0%,
                        rgba(23, 20, 42, 0.92) 52%,
                        rgba(13, 24, 38, 0.94) 100%
                    );
                    border-bottom: 1px solid rgba(167, 139, 250, 0.16);
                    box-shadow: 0 8px 28px -20px rgba(124, 58, 237, 0.45);
                    backdrop-filter: blur(18px);
                    -webkit-backdrop-filter: blur(18px);
                }

                .topbar-spacer { display: none; }

                .navbar-search {
                    flex: 1;
                    display: flex;
                    align-items: center;
                    max-width: 460px;
                    margin-right: auto;
                    border-radius: 12px;
                    background: rgba(255, 255, 255, 0.04);
                    border: 1px solid rgba(255, 255, 255, 0.09);
                    transition: border-color 0.2s ease, box-shadow 0.2s ease, background 0.2s ease;
                }

                .navbar-search:focus-within {
                    border-color: #7c3aed;
                    background: rgba(124, 58, 237, 0.06);
                    box-shadow: 0 0 0 3px rgba(124, 58, 237, 0.18);
                }

                .navbar-search input {
                    flex: 1;
                    min-width: 0;
                    padding: 10px 14px;
                    background: transparent;
                    border: none;
                    outline: none;
                    color: #f1f1f3;
                    font-family: 'Inter', 'Helvetica Neue', sans-serif;
                    font-size: 14px;
                }

                .navbar-search input::placeholder { color: rgba(255, 255, 255, 0.35); }

                .navbar-search button {
                    display: grid;
                    place-items: center;
                    width: 40px;
                    height: 40px;
                    flex-shrink: 0;
                    background: transparent;
                    border: none;
                    border-radius: 0 12px 12px 0;
                    color: rgba(255, 255, 255, 0.6);
                    cursor: pointer;
                    transition: color 0.2s ease, background 0.2s ease;
                }

                .navbar-search button:hover { color: #c4b5fd; background: rgba(124, 58, 237, 0.14); }

                .sem-pill {
                    position: relative;
                    display: inline-flex; align-items: center; gap: 10px;
                    padding: 9px 14px;
                    border-radius: 12px;
                    background: rgba(124, 58, 237, 0.1);
                    border: 1px solid rgba(124, 58, 237, 0.4);
                    color: #c4b5fd;
                    transition: box-shadow 0.2s ease, border-color 0.2s ease;
                }

                .sem-pill:focus-within { box-shadow: 0 0 0 3px rgba(124, 58, 237, 0.2); border-color: #7c3aed; }

                .sem-pill select {
                    appearance: none; -webkit-appearance: none;
                    background: transparent; border: none; outline: none;
                    color: #f1f1f3;
                    font-family: 'Inter', 'Helvetica Neue', sans-serif;
                    font-size: 14px; font-weight: 600;
                    cursor: pointer; padding-right: 2px;
                }

                .sem-pill select option { background: #111421; color: #f1f1f3; }
                .sem-pill select option:disabled { color: rgba(255, 255, 255, 0.3); }

                .bell {
                    position: relative;
                    display: grid; place-items: center;
                    width: 42px; height: 42px; border-radius: 12px;
                    background: rgba(255, 255, 255, 0.04);
                    border: 1px solid rgba(255, 255, 255, 0.09);
                    color: rgba(255, 255, 255, 0.7);
                    cursor: default;
                }

                .bell-dot {
                    position: absolute; top: 9px; right: 10px;
                    width: 8px; height: 8px; border-radius: 9999px;
                    background: #a78bfa; box-shadow: 0 0 8px #a78bfa;
                }

                .user-wrap { position: relative; }

                .user-btn {
                    display: flex; align-items: center; gap: 12px;
                    padding: 6px 10px 6px 6px;
                    border-radius: 14px;
                    background: transparent;
                    border: 1px solid transparent;
                    color: inherit; cursor: pointer;
                    font-family: 'Inter', 'Helvetica Neue', sans-serif;
                    transition: background 0.2s ease, border-color 0.2s ease;
                }

                .user-btn:hover, .user-btn[aria-expanded="true"] { background: rgba(255, 255, 255, 0.05); border-color: rgba(255, 255, 255, 0.09); }

                .avatar {
                    display: grid; place-items: center;
                    width: 40px; height: 40px; border-radius: 9999px;
                    font-size: 14px; font-weight: 700; color: white;
                    background: linear-gradient(135deg, #7c3aed, #2563eb);
                    box-shadow: 0 0 18px -4px rgba(124, 58, 237, 0.8);
                }

                .user-text { display: flex; flex-direction: column; text-align: left; line-height: 1.25; }
                .user-name { font-size: 14px; font-weight: 600; color: #f5f5f7; }
                .user-sub { font-size: 12px; color: rgba(255, 255, 255, 0.45); }
                .user-chevron { display: inline-flex; color: rgba(255, 255, 255, 0.5); transition: transform 0.2s ease; }
                .user-chevron.open { transform: rotate(180deg); }

                .user-menu {
                    position: absolute; right: 0; top: calc(100% + 8px);
                    min-width: 190px; padding: 6px;
                    border-radius: 12px;
                    background: rgba(17, 20, 33, 0.96);
                    border: 1px solid rgba(255, 255, 255, 0.1);
                    box-shadow: 0 24px 50px -16px rgba(0, 0, 0, 0.8), 0 0 40px -16px rgba(124, 58, 237, 0.5);
                    backdrop-filter: blur(18px);
                    animation: card-in 0.2s ease;
                }

                .menu-item {
                    display: flex; align-items: center; gap: 10px;
                    width: 100%; padding: 10px 12px;
                    border: none; border-radius: 8px;
                    background: transparent; color: rgba(255, 255, 255, 0.8);
                    font-family: 'Inter', 'Helvetica Neue', sans-serif; font-size: 13.5px;
                    cursor: pointer; text-align: left;
                    transition: background 0.15s ease, color 0.15s ease;
                }

                .menu-item:disabled { opacity: 0.6; cursor: default; }
                .menu-item:hover { background: rgba(124, 58, 237, 0.18); color: #f5f5f7; }

                .avatar {
                    overflow: hidden;
                }

                .navbar-avatar-img {
                    width: 100%;
                    height: 100%;
                    object-fit: cover;
                    border-radius: 50%;
                    display: block;
                }

                /* ---------- header ---------- */
                .content { padding: 28px 32px 60px; min-width: 0; }

                .eyebrow { font-size: 12.5px; color: #7c3aed; margin: 0 0 10px; letter-spacing: 0.02em; min-height: 16px; }

                .auth-title {
                    font-family: 'Inter', 'Helvetica Neue', sans-serif;
                    font-size: 30px; font-weight: 700; color: #f5f5f7;
                    margin: 0 0 8px; letter-spacing: -0.01em;
                }

                .grad-text {
                    background: linear-gradient(90deg, #a78bfa, #60a5fa, #22d3ee);
                    background-size: 200% auto;
                    -webkit-background-clip: text; background-clip: text;
                    color: transparent;
                    animation: shine 6s linear infinite;
                }

                @keyframes shine { to { background-position: 200% center; } }

                .auth-subtitle {
                    font-family: 'Inter', 'Helvetica Neue', sans-serif;
                    font-size: 15px; color: rgba(255, 255, 255, 0.55);
                    margin: 0 0 16px; line-height: 1.5; min-height: 22px;
                }

                .type-cursor { display: inline-block; margin-left: 1px; color: #a78bfa; animation: blink 0.9s step-end infinite; }
                @keyframes blink { 0%, 100% { opacity: 1; } 50% { opacity: 0; } }

                .head { margin-bottom: 22px; }
                .chips { display: flex; flex-wrap: wrap; gap: 10px; }

                .chip {
                    display: inline-flex; align-items: center;
                    padding: 7px 12px; border-radius: 9px;
                    font-family: 'Inter', 'Helvetica Neue', sans-serif;
                    font-size: 12.5px; color: rgba(255, 255, 255, 0.7);
                    background: rgba(255, 255, 255, 0.04);
                    border: 1px solid rgba(255, 255, 255, 0.08);
                }

                .section-title { margin: 0; font-family: 'Inter', 'Helvetica Neue', sans-serif; font-size: 18px; font-weight: 700; color: #f5f5f7; }
                .hash { color: #7c3aed; margin-right: 4px; }

                .semester-title { margin: 8px 0 2px; font-family: 'Inter', 'Helvetica Neue', sans-serif; font-size: 22px; font-weight: 700; color: #f5f5f7; }

                .sub-title { margin: 6px 0 12px; font-size: 12.5px; font-weight: 500; color: #8b8fa3; letter-spacing: 0.02em; }
                .sub-title::before { content: "> "; color: #7c3aed; }

                /* ---------- spotlight cards ---------- */
                .spot {
                    --mx: 50%; --my: 50%;
                    position: relative;
                    border-radius: 16px;
                    background: rgba(17, 20, 33, 0.72);
                    border: 1px solid rgba(255, 255, 255, 0.08);
                    box-shadow: 0 0 0 1px rgba(124, 58, 237, 0.06), 0 24px 50px -24px rgba(0, 0, 0, 0.7);
                    backdrop-filter: blur(14px);
                    -webkit-backdrop-filter: blur(14px);
                    overflow: hidden;
                    transition: transform 0.25s ease, box-shadow 0.25s ease;
                    animation: card-in 0.6s cubic-bezier(0.16, 1, 0.3, 1) both;
                }

                .spot::after {
                    content: ""; position: absolute; inset: 0; border-radius: inherit;
                    background: radial-gradient(300px circle at var(--mx) var(--my), rgba(167, 139, 250, 0.13), transparent 60%);
                    opacity: 0; transition: opacity 0.3s ease; pointer-events: none;
                }

                .spot::before {
                    content: ""; position: absolute; inset: 0; border-radius: inherit; padding: 1px;
                    background: radial-gradient(240px circle at var(--mx) var(--my), rgba(124, 58, 237, 0.95), rgba(6, 182, 212, 0.55) 40%, transparent 70%);
                    -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
                    -webkit-mask-composite: xor;
                    mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0);
                    opacity: 0; transition: opacity 0.3s ease; pointer-events: none; z-index: 2;
                }

                .spot:hover { transform: translateY(-2px); }
                .spot:hover::before, .spot:hover::after { opacity: 1; }

                @keyframes card-in {
                    from { opacity: 0; transform: translateY(22px) scale(0.98); }
                    to { opacity: 1; transform: translateY(0) scale(1); }
                }

                /* ---------- overview layout ---------- */
                .ov-grid { display: grid; grid-template-columns: minmax(0, 1.7fr) minmax(300px, 1fr); gap: 18px; align-items: start; }
                .ov-main, .ov-side { display: flex; flex-direction: column; gap: 18px; min-width: 0; }

                .stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; isolation: isolate; }
                .stat {
                    display: flex; flex-direction: column; justify-content: center; gap: 7px;
                    padding: 17px 18px; min-height: 112px;
                    border-color: rgba(255,255,255,0.09);
                    background: linear-gradient(145deg, rgba(255,255,255,0.045), transparent 65%), rgba(17,20,33,0.78);
                    transition: transform 0.22s ease, border-color 0.22s ease, box-shadow 0.22s ease;
                }
                .stat:hover { transform: translateY(-3px); border-color: rgba(167,139,250,0.28); box-shadow: 0 16px 34px -24px rgba(124,58,237,0.75); }
                .stat:nth-child(2) { background: linear-gradient(145deg, rgba(34,211,238,0.09), transparent 75%), rgba(17,20,33,0.78); }
                .stat:nth-child(3) { background: linear-gradient(145deg, rgba(167,139,250,0.10), transparent 75%), rgba(17,20,33,0.78); }
                .stat:nth-child(4) { background: linear-gradient(145deg, rgba(34,211,238,0.09), transparent 75%), rgba(17,20,33,0.78); }
                .stat:nth-child(5) { background: linear-gradient(145deg, rgba(251,113,133,0.09), transparent 75%), rgba(17,20,33,0.78); }
                .stat:nth-child(6) { grid-column: span 2; background: linear-gradient(145deg, rgba(52,211,153,0.08), transparent 75%), rgba(17,20,33,0.78); }
                .stat-sub { display: block; font-family: 'Inter', 'Helvetica Neue', sans-serif; font-size: 11.5px; color: rgba(255,255,255,0.4); }
                .stat-main {
                    grid-column: span 2; flex-direction: row; align-items: center; justify-content: flex-start;
                    gap: 18px; min-height: 112px;
                    background: radial-gradient(circle at 12% 50%, rgba(124,58,237,0.18), transparent 58%), linear-gradient(145deg, rgba(96,165,250,0.08), transparent 75%), rgba(17,20,33,0.82);
                    border-color: rgba(167,139,250,0.2);
                }
                .stat-label { display: block; font-family: 'Inter', 'Helvetica Neue', sans-serif; font-size: 12px; color: rgba(255,255,255,0.58); line-height: 1.4; }
                .stat-value { display: block; font-family: 'Inter', 'Helvetica Neue', sans-serif; font-size: clamp(22px, 2vw, 29px); font-weight: 700; letter-spacing: -0.03em; margin-top: 3px; font-variant-numeric: tabular-nums; }
                .stat-value small { font-size: 14px; font-weight: 500; color: rgba(255, 255, 255, 0.4); }
                .stat-ring { width: 68px; height: 68px; flex-shrink: 0; padding: 3px; border-radius: 50%; background: rgba(167,139,250,0.08); box-shadow: 0 0 26px -12px rgba(167,139,250,0.8); }

                .ring { width: 100%; height: 100%; transform: rotate(-90deg); }
                .ring-track { fill: none; stroke: rgba(255, 255, 255, 0.08); stroke-width: 8; }
                .ring-value {
                    fill: none; stroke: url(#ringGrad); stroke-width: 8; stroke-linecap: round;
                    transition: stroke-dashoffset 1s cubic-bezier(0.16, 1, 0.3, 1);
                    filter: drop-shadow(0 0 6px rgba(96, 165, 250, 0.55));
                }

                .tone-cyan { color: #22d3ee; }
                .tone-rose { color: #fb7185; }
                .tone-violet { color: #a78bfa; }
                .tone-green, .tone-good { color: #34d399; }
                .tone-ok { color: #fbbf24; }
                .tone-low { color: #fb7185; }

                /* ---------- panels ---------- */
                .panel-head {
                    display: flex; align-items: center; justify-content: space-between; gap: 10px;
                    padding: 16px 20px 12px; position: relative; z-index: 1;
                }

                .panel-title {
                    display: flex; align-items: center; gap: 10px; margin: 0;
                    font-family: 'Inter', 'Helvetica Neue', sans-serif;
                    font-size: 16px; font-weight: 600; color: #f5f5f7;
                }

                .panel-title .icon { color: #a78bfa; }
                .panel-tag { font-family: 'Inter', 'Helvetica Neue', sans-serif; font-size: 12.5px; color: rgba(255, 255, 255, 0.5); }
                .panel-body { padding: 4px 20px 20px; position: relative; z-index: 1; }

                /* course list (overview) */
                .course-list { padding: 0 20px 14px; position: relative; z-index: 1; }

                .course-list-head, .course-row {
                    display: grid;
                    grid-template-columns: minmax(0, 2.1fr) minmax(0, 1.8fr) 80px 92px;
                    gap: 14px; align-items: center;
                }

                .course-list-head { padding: 6px 0 10px; font-size: 11.5px; color: #8b8fa3; border-bottom: 1px solid rgba(255, 255, 255, 0.07); }
                .course-row { padding: 13px 0; border-bottom: 1px solid rgba(255, 255, 255, 0.05); font-family: 'Inter', 'Helvetica Neue', sans-serif; font-size: 13.5px; color: rgba(255, 255, 255, 0.72); transition: background 0.2s ease; }
                .course-row:last-child { border-bottom: none; }
                .course-row:hover { background: rgba(255, 255, 255, 0.025); }
                .row-course { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
                .row-course b { color: #f5f5f7; font-weight: 600; }
                .row-att { display: flex; align-items: center; gap: 12px; }
                .row-pct { min-width: 52px; font-weight: 700; }
                .row-classes { color: rgba(255, 255, 255, 0.55); font-size: 13px; }

                /* Today's Schedule rows */
                .course-row.schedule-row {
                    grid-template-columns: minmax(0, 1fr) 140px;
                    gap: 16px;
                }

                .schedule-row .row-course {
                    min-width: 0;
                    white-space: normal;
                    overflow: visible;
                    text-overflow: unset;
                    line-height: 1.5;
                }

                .schedule-row .row-classes {
                    white-space: nowrap;
                    text-align: right;
                }

                .status-pill { justify-self: start; padding: 3px 11px; border-radius: 9999px; font-size: 12px; font-weight: 600; }
                .pill-good { color: #6ee7b7; background: rgba(52, 211, 153, 0.12); border: 1px solid rgba(52, 211, 153, 0.3); }
                .pill-ok { color: #fcd34d; background: rgba(251, 191, 36, 0.12); border: 1px solid rgba(251, 191, 36, 0.3); }
                .pill-low { color: #fda4af; background: rgba(251, 113, 133, 0.12); border: 1px solid rgba(251, 113, 133, 0.3); }

                /* schedule placeholder */
                .dropzone {
                    display: flex; flex-direction: column; align-items: center; text-align: center; gap: 8px;
                    padding: 26px 18px; border-radius: 12px;
                    border: 1.5px dashed rgba(167, 139, 250, 0.35);
                    background: rgba(124, 58, 237, 0.05);
                }

                .dropzone-icon { display: grid; place-items: center; width: 48px; height: 48px; border-radius: 12px; color: #a78bfa; background: rgba(124, 58, 237, 0.14); border: 1px solid rgba(124, 58, 237, 0.3); }
                .dropzone-title { margin: 6px 0 0; font-family: 'Inter', 'Helvetica Neue', sans-serif; font-size: 14.5px; font-weight: 600; color: #f5f5f7; }
                .dropzone-text { margin: 0; max-width: 260px; font-family: 'Inter', 'Helvetica Neue', sans-serif; font-size: 12.5px; line-height: 1.5; color: rgba(255, 255, 255, 0.45); }

                .ghost-btn {
                    margin-top: 8px;
                    padding: 9px 14px;
                    border-radius: 9px;
                    background: rgba(124, 58, 237, 0.14);
                    border: 1px solid rgba(124, 58, 237, 0.4);
                    color: #c4b5fd;
                    font-family: inherit;
                    font-size: 12px;
                    cursor: pointer;
                    transition: all 0.2s ease;
                }

                .ghost-btn:hover {
                    background: rgba(124, 58, 237, 0.25);
                    border-color: rgba(167, 139, 250, 0.7);
                    transform: translateY(-1px);
                }

                /* quick actions */
                .qa-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }

                .qa {
                    display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px;
                    min-height: 84px; padding: 14px 10px; border-radius: 12px;
                    font-family: 'Inter', 'Helvetica Neue', sans-serif; font-size: 13px; font-weight: 500; text-align: center;
                    border: 1px solid; cursor: pointer;
                    transition: transform 0.2s ease, box-shadow 0.2s ease, filter 0.2s ease;
                }

                .qa-violet { color: #c4b5fd; background: rgba(124, 58, 237, 0.16); border-color: rgba(124, 58, 237, 0.4); }
                .qa-blue { color: #93c5fd; background: rgba(37, 99, 235, 0.14); border-color: rgba(37, 99, 235, 0.4); }
                .qa-green { color: #6ee7b7; background: rgba(16, 185, 129, 0.12); border-color: rgba(16, 185, 129, 0.35); }
                .qa-purple { color: #d8b4fe; background: rgba(147, 51, 234, 0.14); border-color: rgba(147, 51, 234, 0.4); }

                .qa:hover:not(:disabled) { transform: translateY(-2px); box-shadow: 0 10px 26px -10px currentColor; }
                .qa:disabled { cursor: default; }
                .qa.is-soon { opacity: 0.6; }
                .qa:disabled:not(.is-soon) { opacity: 0.7; cursor: not-allowed; }

                /* ---------- attendance tab ---------- */
                .att-head { display: flex; align-items: center; justify-content: space-between; gap: 14px; flex-wrap: wrap; margin-bottom: 6px; }
                .att-list { display: flex; flex-direction: column; gap: 12px; }

                .att-card {
                    display: grid;
                    grid-template-columns: minmax(0, 1.15fr) minmax(0, 1.2fr) minmax(0, 1.7fr);
                    gap: 28px; align-items: center;
                    padding: 18px 24px;
                }

                .att-card > * { position: relative; z-index: 1; }

                .att-actions {
                    display: flex;
                    align-items: center;
                    gap: 12px;
                    flex-wrap: wrap;
                }
                

                .sem-pill {
                    position: relative;
                    cursor: pointer;
                }

                .sem-label {
                    color: #c4b5fd;
                    pointer-events: none;
                }

                .sem-pill select {
                    position: absolute;
                    inset: 0;
                    width: 100%;
                    height: 100%;
                    opacity: 0;
                    cursor: pointer;
                    z-index: 2;
                }

                .sem-pill > svg {
                    pointer-events: none;
                }
                .course-name { margin: 0 0 8px; font-family: 'Inter', 'Helvetica Neue', sans-serif; font-size: 15px; font-weight: 600; line-height: 1.4; color: #f5f5f7; }
                .course-code { color: #a78bfa; font-family: 'JetBrains Mono', ui-monospace, monospace; font-size: 13.5px; }
                .meta-line { margin: 0; font-family: 'Inter', 'Helvetica Neue', sans-serif; font-size: 12.5px; color: rgba(255, 255, 255, 0.5); }

                .type-pill { display: inline-block; margin-left: 4px; padding: 2px 9px; border-radius: 9999px; font-size: 11.5px; font-weight: 600; }
                .type-pill.pill-theory { color: #a78bfa; background: rgba(124, 58, 237, 0.14); border: 1px solid rgba(124, 58, 237, 0.3); }
                .type-pill.pill-lab { color: #22d3ee; background: rgba(6, 182, 212, 0.12); border: 1px solid rgba(6, 182, 212, 0.3); }

                .att-pct-row { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; margin-bottom: 8px; }
                .mini-label { font-family: 'Inter', 'Helvetica Neue', sans-serif; font-size: 12px; color: rgba(255, 255, 255, 0.45); }
                .pct { font-family: 'Inter', 'Helvetica Neue', sans-serif; font-size: 26px; font-weight: 700; letter-spacing: -0.02em; }

                .bar { position: relative; display: block; flex: 1; height: 8px; border-radius: 9999px; background: rgba(255, 255, 255, 0.07); margin-bottom: 10px; }
                .bar-thin { height: 6px; margin: 0; }
                .bar-fill { display: block; height: 100%; border-radius: inherit; transition: width 0.9s cubic-bezier(0.16, 1, 0.3, 1); }
                .fill-good { background: linear-gradient(90deg, #059669, #34d399); box-shadow: 0 0 14px -2px rgba(52, 211, 153, 0.6); }
                .fill-ok { background: linear-gradient(90deg, #d97706, #fbbf24); box-shadow: 0 0 14px -2px rgba(251, 191, 36, 0.55); }
                .fill-low { background: linear-gradient(90deg, #e11d48, #fb7185); box-shadow: 0 0 14px -2px rgba(251, 113, 133, 0.55); }

                .bar-target {
                    position: absolute; top: -4px; bottom: -4px; width: 2px; margin-left: -1px;
                    background: #f1f1f3; border-radius: 2px; box-shadow: 0 0 8px rgba(255, 255, 255, 0.7);
                    transition: left 0.3s ease;
                }

                .counts { display: flex; gap: 20px; flex-wrap: wrap; }
                .counts p { margin: 0; font-family: 'Inter', 'Helvetica Neue', sans-serif; font-size: 12.5px; color: rgba(255, 255, 255, 0.55); }
                .counts b { font-weight: 600; }

                .att-target { display: flex; flex-direction: column; gap: 10px; min-width: 0; padding-left: 24px; border-left: 1px solid rgba(255, 255, 255, 0.07); }

                .target-row { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
                
                
                .target-input {
                    width: 120px;
                    padding: 9px 12px;
                    appearance: textfield;
                    -moz-appearance: textfield;
                }

                .target-input::-webkit-inner-spin-button,
                .target-input::-webkit-outer-spin-button {
                    -webkit-appearance: none;
                    margin: 0;
                }

                .analysis { display: flex; flex-direction: column; gap: 8px; }
                .analysis-row { display: flex; flex-wrap: wrap; gap: 6px 18px; font-family: 'Inter', 'Helvetica Neue', sans-serif; font-size: 12px; color: rgba(255, 255, 255, 0.5); }
                .analysis-row b { color: #f1f1f3; font-weight: 600; }

                .verdict { margin: 0; padding: 8px 12px; border-radius: 9px; font-family: 'Inter', 'Helvetica Neue', sans-serif; font-size: 12.5px; line-height: 1.45; }
                .verdict-ok { color: #6ee7b7; background: rgba(52, 211, 153, 0.08); border: 1px solid rgba(52, 211, 153, 0.25); }
                .verdict-bad { color: #fca5a5; background: rgba(248, 113, 113, 0.08); border: 1px solid rgba(248, 113, 113, 0.25); }
                .verdict-warn { color: #fcd34d; background: rgba(251, 191, 36, 0.08); border: 1px solid rgba(251, 191, 36, 0.25); }

                /* ---------- form controls (as login) ---------- */
                .field-label { font-size: 11.5px; color: #8b8fa3; text-transform: lowercase; }
                .field-label::before { content: "> "; color: #7c3aed; }

                .field-input {
                    width: 100%; padding: 12px 14px; border-radius: 10px;
                    background: rgba(255, 255, 255, 0.04); border: 1px solid rgba(255, 255, 255, 0.09);
                    color: #f1f1f3; font-size: 14px; font-family: 'Inter', 'Helvetica Neue', sans-serif; outline: none;
                    transition: border-color 0.2s ease, box-shadow 0.2s ease, background 0.2s ease;
                }

                .field-input::placeholder { color: rgba(255, 255, 255, 0.28); }
                .field-input:focus { border-color: #7c3aed; background: rgba(124, 58, 237, 0.06); box-shadow: 0 0 0 3px rgba(124, 58, 237, 0.18); }

                .save-line { min-height: 16px; font-family: 'Inter', 'Helvetica Neue', sans-serif; font-size: 12px; }
                .s-unsaved { color: #fbbf24; }
                .s-saving { color: #60a5fa; }
                .s-saved { color: #34d399; }
                .s-error { color: #fca5a5; }

                /* ---------- banners / states ---------- */
                .error-banner, .note-banner { display: flex; align-items: center; gap: 8px; font-size: 12.5px; border-radius: 8px; padding: 10px 13px; margin-bottom: 14px; }
                .error-banner { color: #fca5a5; background: rgba(248, 113, 113, 0.08); border: 1px solid rgba(248, 113, 113, 0.25); animation: shake 0.4s ease; }
                .note-banner { color: #6ee7b7; background: rgba(52, 211, 153, 0.08); border: 1px solid rgba(52, 211, 153, 0.25); }

                @keyframes shake { 0%, 100% { transform: translateX(0); } 25% { transform: translateX(-4px); } 75% { transform: translateX(4px); } }

                .loading-line { display: flex; align-items: center; gap: 10px; font-size: 13px; color: rgba(255, 255, 255, 0.55); padding: 8px 0; }
                .state-text { margin: 0; padding: 6px 0; font-family: 'Inter', 'Helvetica Neue', sans-serif; font-size: 14px; line-height: 1.55; color: rgba(255, 255, 255, 0.6); }

                /* ---------- button (as login) ---------- */
                .submit-btn {
                    position: relative; padding: 11px 20px; border-radius: 10px; border: none; cursor: pointer;
                    background: linear-gradient(90deg, #7c3aed, #2563eb, #06b6d4); background-size: 200% auto;
                    color: white; font-family: inherit; font-size: 13px; font-weight: 600; letter-spacing: 0.01em;
                    transition: background-position 0.5s ease, transform 0.15s ease, opacity 0.2s ease; overflow: hidden;
                }

                .submit-btn:hover:not(:disabled) { background-position: 100% center; transform: translateY(-1px); }
                .submit-btn:disabled { opacity: 0.7; cursor: not-allowed; }
                .submit-btn-inner { display: flex; align-items: center; justify-content: center; gap: 9px; }

                .spinner { width: 14px; height: 14px; border-radius: 50%; border: 2px solid rgba(255, 255, 255, 0.35); border-top-color: white; animation: spin 0.7s linear infinite; display: inline-block; }
                @keyframes spin { to { transform: rotate(360deg); } }

                /* ---------- responsive ---------- */
                @media (max-width: 1180px) {
                    .ov-grid { grid-template-columns: 1fr; }
                    .stats { grid-template-columns: repeat(4, minmax(0, 1fr)); }
                    .att-card { grid-template-columns: 1fr 1fr; gap: 18px 24px; }
                    .att-target { grid-column: span 2; padding-left: 0; border-left: none; padding-top: 14px; border-top: 1px solid rgba(255, 255, 255, 0.07); }
                }

                @media (max-width: 860px) {
                    .dash-shell { grid-template-columns: 1fr; }
                    .stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
                    .stat-main { grid-column: 1 / -1; }
                    .side { position: relative; height: auto; flex-direction: row; flex-wrap: wrap; align-items: center; gap: 12px; padding: 14px 16px; border-right: none; border-bottom: 1px solid rgba(255, 255, 255, 0.07); }
                    .nav { flex-direction: row; overflow-x: auto; width: 100%; gap: 6px; }
                    .nav-item { width: auto; white-space: nowrap; padding: 9px 12px; }
                    .nav-divider, .side-foot, .nav-chevron { display: none; }
                    .topbar { padding: 12px 16px; gap: 10px; }
                    .user-text { display: none; }
                    .content { padding: 22px 16px 48px; }
                    .auth-title { font-size: 24px; }
                    .course-list-head { display: none; }
                    .course-row { grid-template-columns: 1fr auto; row-gap: 8px; }
                    .row-att { grid-column: 1 / -1; order: 3; }
                    .att-card { grid-template-columns: 1fr; padding: 16px; }
                    .att-target { grid-column: auto; }
                    .stat-main { grid-column: auto; }
                    .torch, .grid-lit { display: none; }
                }

                @media (max-width: 480px) {
                    .stats { grid-template-columns: 1fr 1fr; gap: 9px; }
                    .stat { min-height: 96px; padding: 13px; }
                    .stat-main { gap: 12px; }
                    .stat-ring { width: 56px; height: 56px; }
                    .stat-label { font-size: 11px; }
                    .stat-value { font-size: 22px; }
                }

                @media (prefers-reduced-motion: reduce) {
                    .blob, .grad-text, .type-cursor { animation: none; }
                    .spot { animation: none; }
                    .spot:hover { transform: none; }
                }


                /* ---------- marks tab ---------- */
                .marks-section {
                    display: flex;
                    flex-direction: column;
                    gap: 16px;
                }

                .marks-year-label {
                    margin: -4px 0 4px;
                    color: rgba(255,255,255,0.42);
                    font-family: 'JetBrains Mono', monospace;
                    font-size: 12px;
                }

                .marks-summary-grid {
                    display: grid;
                    grid-template-columns: repeat(4, minmax(0, 1fr));
                    gap: 12px;
                }

                .marks-summary-grid .stat {
                    min-height: 105px;
                }

                .marks-list {
                    display: flex;
                    flex-direction: column;
                    gap: 12px;
                }

                .marks-card {
                    padding: 20px 22px;
                }

                .marks-course-head {
                    display: flex;
                    align-items: flex-start;
                    justify-content: space-between;
                    gap: 16px;
                    margin-bottom: 18px;
                }

                .marks-status {
                    flex-shrink: 0;
                    padding: 5px 10px;
                    border-radius: 999px;
                    border: 1px solid rgba(167,139,250,0.25);
                    background: rgba(124,58,237,0.1);
                    color: #c4b5fd;
                    font-size: 11px;
                    text-transform: capitalize;
                }

                .marks-target_achieved,
                .marks-target_achieved_so_far {
                    color: #6ee7b7;
                    border-color: rgba(52,211,153,0.3);
                    background: rgba(52,211,153,0.08);
                }

                .marks-target_unreachable,
                .marks-target_missed {
                    color: #fda4af;
                    border-color: rgba(251,113,133,0.3);
                    background: rgba(251,113,133,0.08);
                }

                .marks-components {
                    display: grid;
                    grid-template-columns: repeat(4, minmax(0, 1fr));
                    gap: 10px;
                }

                .marks-component {
                    display: flex;
                    flex-direction: column;
                    gap: 12px;
                    padding: 13px 14px;
                    min-width: 0;
                    border: 1px solid rgba(255,255,255,0.07);
                    border-radius: 11px;
                    background: rgba(255,255,255,0.025);
                }

                .marks-component > div {
                    display: flex;
                    flex-direction: column;
                    gap: 4px;
                }

                .marks-component-name {
                    color: rgba(255,255,255,0.78);
                    font-size: 12px;
                    text-transform: capitalize;
                    overflow-wrap: anywhere;
                }

                .marks-component-max {
                    color: rgba(255,255,255,0.35);
                    font-size: 11px;
                }

                .marks-component strong {
                    font-size: 20px;
                    font-weight: 700;
                }

                .marks-component strong small {
                    color: rgba(255,255,255,0.4);
                    font-size: 12px;
                    font-weight: 500;
                }

                .marks-pending {
                    color: #fbbf24;
                    font-size: 13px;
                    font-weight: 600;
                }

                .marks-target-area {
                    display: grid;
                    grid-template-columns: minmax(180px, 0.7fr) minmax(0, 1.8fr);
                    gap: 22px;
                    align-items: center;
                    margin-top: 18px;
                    padding-top: 16px;
                    border-top: 1px solid rgba(255,255,255,0.07);
                }

                .marks-target-input {
                    display: flex;
                    flex-direction: column;
                    align-items: flex-start;
                    gap: 8px;
                }

                .marks-analysis {
                    display: flex;
                    flex-direction: column;
                    gap: 8px;
                    min-width: 0;
                }

                .marks-progress-meta {
                    display: flex;
                    flex-wrap: wrap;
                    gap: 8px 20px;
                    color: rgba(255,255,255,0.48);
                    font-size: 12px;
                }

                .marks-no-target {
                    margin-top: 12px;
                }

                .marks-practical-title {
                    margin-top: 18px;
                }

                .marks-sync-time {
                    margin: 4px 0 0;
                    color: rgba(255,255,255,0.35);
                    font-size: 11px;
                    text-align: right;
                }

                @media (max-width: 1100px) {
                    .marks-components {
                        grid-template-columns: repeat(2, minmax(0, 1fr));
                    }

                    .marks-summary-grid {
                        grid-template-columns: repeat(2, minmax(0, 1fr));
                    }
                }

                @media (max-width: 700px) {
                    .marks-target-area {
                        grid-template-columns: 1fr;
                        gap: 14px;
                    }

                    .marks-course-head {
                        flex-direction: column;
                    }
                }

                @media (max-width: 480px) {
                    .marks-components {
                        grid-template-columns: 1fr 1fr;
                    }

                    .marks-card {
                        padding: 15px;
                    }

                    .marks-summary-grid {
                        gap: 9px;
                    }
                }

                /* =====================================================
                   Attendance tab (prefix at-)
                   ===================================================== */
                .at-toast {
                    position: fixed; top: 22px; left: 50%; z-index: 60; transform: translateX(-50%);
                    display: inline-flex; align-items: center; gap: 9px; max-width: calc(100% - 32px);
                    padding: 11px 18px; border-radius: 12px;
                    font-family: 'Inter', 'Helvetica Neue', sans-serif; font-size: 13px; font-weight: 500;
                    color: #6ee7b7; background: rgba(12, 28, 26, 0.94); border: 1px solid rgba(52, 211, 153, 0.35);
                    backdrop-filter: blur(14px); box-shadow: 0 18px 40px -16px rgba(0, 0, 0, 0.8);
                    animation: at-toast 0.4s cubic-bezier(0.16, 1, 0.3, 1) both;
                }
                .at-toast-ic { display: grid; place-items: center; width: 18px; height: 18px; border-radius: 50%; font-size: 11px; background: rgba(52, 211, 153, 0.18); }
                @keyframes at-toast { from { opacity: 0; top: 4px; } to { opacity: 1; top: 22px; } }

                .att-section { display: flex; flex-direction: column; gap: 4px; }

                .at-quick { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin: 6px 0 22px; }
                .at-stat { min-height: 96px; }
                @media (max-width: 860px) { .at-quick { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; } }

                /* toolbar + filters */
                .at-toolbar { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 12px; }
                .at-toolbar .sub-title { margin: 0; }
                .at-filters { display: inline-flex; gap: 6px; padding: 4px; border-radius: 12px; background: rgba(255, 255, 255, 0.035); border: 1px solid rgba(255, 255, 255, 0.08); }
                .at-filter {
                    display: inline-flex; align-items: center; gap: 8px; padding: 7px 12px; border: 1px solid transparent; border-radius: 9px;
                    background: transparent; color: rgba(255, 255, 255, 0.55); cursor: pointer;
                    font-family: 'Inter', 'Helvetica Neue', sans-serif; font-size: 12.5px; font-weight: 500;
                    transition: all 0.2s ease;
                }
                .at-filter:hover { color: #f5f5f7; background: rgba(255, 255, 255, 0.05); }
                .at-filter.is-on { color: #f5f5f7; background: linear-gradient(90deg, rgba(124, 58, 237, 0.34), rgba(37, 99, 235, 0.16)); border-color: rgba(124, 58, 237, 0.4); }
                .at-filter-count { min-width: 20px; padding: 1px 6px; border-radius: 9999px; font-size: 11px; text-align: center; color: #c4b5fd; background: rgba(124, 58, 237, 0.18); }

                /* course card */
                .at-card {
                    display: grid;
                    grid-template-columns: minmax(0, 1.2fr) minmax(0, 1.15fr) minmax(0, 1.6fr);
                    gap: 28px; align-items: center; padding: 20px 24px 20px 28px;
                }
                .at-card > * { position: relative; z-index: 1; }
                .at-card > .at-id, .at-card > .at-stats, .at-card > .at-target { min-width: 0; }
                .at-card::after { z-index: 0; }
                .at-edge-good { box-shadow: inset 3px 0 0 #34d399, 0 24px 50px -24px rgba(0, 0, 0, 0.7); }
                .at-edge-ok { box-shadow: inset 3px 0 0 #fbbf24, 0 24px 50px -24px rgba(0, 0, 0, 0.7); }
                .at-edge-low { box-shadow: inset 3px 0 0 #fb7185, 0 24px 50px -24px rgba(0, 0, 0, 0.7); }

                .at-id { display: flex; align-items: center; gap: 16px; }
                .at-id-text { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; min-width: 0; }
                .at-id-text .course-name { margin: 0; }
                .at-id-text .meta-line { margin: 0; }

                .at-gauge-wrap { position: relative; width: 74px; height: 74px; flex-shrink: 0; display: grid; place-items: center; }
                .at-gauge { position: absolute; inset: 0; width: 100%; height: 100%; transform: rotate(-90deg); }
                .at-g-track { fill: none; stroke: rgba(255, 255, 255, 0.08); stroke-width: 6; }
                .at-g-val { fill: none; stroke-width: 6; stroke-linecap: round; animation: at-ring 1s cubic-bezier(0.16, 1, 0.3, 1) both; }
                @keyframes at-ring { from { stroke-dashoffset: var(--at-circ); } }
                .at-g-good .at-g-val { stroke: #34d399; filter: drop-shadow(0 0 5px rgba(52, 211, 153, 0.6)); }
                .at-g-ok .at-g-val { stroke: #fbbf24; filter: drop-shadow(0 0 5px rgba(251, 191, 36, 0.55)); }
                .at-g-low .at-g-val { stroke: #fb7185; filter: drop-shadow(0 0 5px rgba(251, 113, 133, 0.55)); }
                .at-gauge-pct { position: relative; font-family: 'Inter', 'Helvetica Neue', sans-serif; font-size: 14px; font-weight: 700; font-variant-numeric: tabular-nums; }

                .at-stats { display: flex; flex-direction: column; gap: 10px; }
                .at-bar { margin: 4px 0 0; }
                .at-bar .bar-fill { animation: at-grow 1s cubic-bezier(0.16, 1, 0.3, 1) both; transform-origin: left; }
                .at-bar-min { position: absolute; top: -4px; bottom: -4px; width: 0; margin-left: -1px; border-left: 2px dashed rgba(255, 255, 255, 0.5); }
                .at-bar-legend { display: flex; gap: 14px; flex-wrap: wrap; font-family: 'Inter', 'Helvetica Neue', sans-serif; font-size: 11px; color: rgba(255, 255, 255, 0.4); }
                .at-bar-legend span { display: inline-flex; align-items: center; gap: 6px; }
                .at-key-min { display: inline-block; width: 0; height: 10px; border-left: 2px dashed rgba(255, 255, 255, 0.5); }
                .at-key-target { display: inline-block; width: 2px; height: 10px; background: #f1f1f3; box-shadow: 0 0 6px rgba(255, 255, 255, 0.7); }

                .at-bunk { align-self: flex-start; padding: 5px 11px; border-radius: 9px; font-family: 'Inter', 'Helvetica Neue', sans-serif; font-size: 12px; line-height: 1.4; border: 1px solid; }
                .at-bunk.is-skip { color: #6ee7b7; background: rgba(52, 211, 153, 0.08); border-color: rgba(52, 211, 153, 0.25); }
                .at-bunk.is-edge { color: #fcd34d; background: rgba(251, 191, 36, 0.08); border-color: rgba(251, 191, 36, 0.25); }
                .at-bunk.is-need { color: #fda4af; background: rgba(251, 113, 133, 0.08); border-color: rgba(251, 113, 133, 0.28); }

                .at-target { display: flex; flex-direction: column; gap: 10px; min-width: 0; padding-left: 24px; border-left: 1px solid rgba(255, 255, 255, 0.07); }
                .at-chips { display: flex; flex-wrap: wrap; gap: 8px; }
                .at-chip { display: inline-flex; align-items: center; gap: 8px; padding: 5px 10px; border-radius: 9px; font-family: 'Inter', 'Helvetica Neue', sans-serif; font-size: 11.5px; color: rgba(255, 255, 255, 0.5); background: rgba(255, 255, 255, 0.04); border: 1px solid rgba(255, 255, 255, 0.07); }
                .at-chip b { color: #f1f1f3; font-weight: 600; }

                @media (max-width: 1180px) {
                    .at-card { grid-template-columns: 1fr 1fr; gap: 18px 24px; }
                    .at-target { grid-column: span 2; padding-left: 0; border-left: none; padding-top: 14px; border-top: 1px solid rgba(255, 255, 255, 0.07); }
                }

                @media (max-width: 860px) {
                    .at-card { grid-template-columns: 1fr; padding: 16px 16px 16px 20px; }
                    .at-target { grid-column: auto; }
                    .at-filters { width: 100%; overflow-x: auto; }
                    .at-filter { flex: 1; justify-content: center; white-space: nowrap; }
                }

                @media (max-width: 480px) {
                    .at-filter { padding: 7px 8px; gap: 6px; font-size: 12px; }
                    .at-id { gap: 12px; }
                }

                @media (prefers-reduced-motion: reduce) {
                    .at-toast, .at-g-val, .at-bar .bar-fill { animation: none; }
                }

            `}</style>
        </main>
    );
};

export default Dashboard;