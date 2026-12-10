import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
    getGradeSheets,
    getRegisteredCourses,
    syncGradeSheet
} from "../services/gradeSheetService";

import GradeTrendChart from "./GradeTrendChart";

import {
    Check,
    ChevronDown,
    GraduationCap,
    Layers,
    RefreshCw,
    Sparkles,
    TrendingDown,
    TrendingUp,
    Minus
} from "lucide-react";
const SEMESTERS = ["Monsoon", "Winter", "Summer"];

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

const GRADES = Object.keys(GRADE_POINTS);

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


/* =====================================================
   Presentation-only helpers (no effect on data/logic)
   ===================================================== */

const prefersReducedMotion = () =>
    typeof window !== "undefined" &&
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Colour tier for a letter grade.
const gradeTone = (grade) => {
    if (grade === "A+" || grade === "A") return "top";
    if (grade === "B+" || grade === "B") return "good";
    if (grade === "C+" || grade === "C") return "mid";
    return "low";
};

// Animated number counter (animates from the previous value).
const CountUp = ({ value, decimals = 0, duration = 900 }) => {
    const [display, setDisplay] = useState(0);
    const fromRef = useRef(0);

    useEffect(() => {
        if (!Number.isFinite(value)) return undefined;

        if (prefersReducedMotion()) {
            fromRef.current = value;
            setDisplay(value);
            return undefined;
        }

        let frame;
        const from = fromRef.current;
        const start = performance.now();

        const tick = (now) => {
            const progress = Math.min(1, (now - start) / duration);
            const eased = 1 - Math.pow(1 - progress, 3);
            const next = from + (value - from) * eased;

            fromRef.current = next;
            setDisplay(next);

            if (progress < 1) frame = requestAnimationFrame(tick);
        };

        frame = requestAnimationFrame(tick);

        return () => cancelAnimationFrame(frame);
    }, [value, duration]);

    if (!Number.isFinite(value)) return <>—</>;

    return <>{display.toFixed(decimals)}</>;
};

// Circular gauge, value out of `max`.
const Gauge = ({ value, max = 10, id }) => {
    const radius = 42;
    const circumference = 2 * Math.PI * radius;
    const [shown, setShown] = useState(0);

    useEffect(() => {
        const pct = Number.isFinite(value)
            ? Math.min(100, Math.max(0, (value / max) * 100))
            : 0;
        const timer = setTimeout(() => setShown(pct), 150);
        return () => clearTimeout(timer);
    }, [value, max]);

    return (
        <svg className="gd-gauge" viewBox="0 0 100 100" aria-hidden="true">
            <defs>
                <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#a78bfa" />
                    <stop offset="55%" stopColor="#60a5fa" />
                    <stop offset="100%" stopColor="#22d3ee" />
                </linearGradient>
            </defs>
            <circle className="gd-gauge-track" cx="50" cy="50" r={radius} />
            <circle
                className="gd-gauge-value"
                cx="50"
                cy="50"
                r={radius}
                stroke={`url(#${id})`}
                strokeDasharray={circumference}
                strokeDashoffset={circumference * (1 - shown / 100)}
            />
        </svg>
    );
};

// Horizontal meter that animates in after mount.
const Meter = ({ value, max = 10 }) => {
    const [shown, setShown] = useState(0);

    useEffect(() => {
        const pct = Number.isFinite(value)
            ? Math.min(100, Math.max(0, (value / max) * 100))
            : 0;
        const timer = setTimeout(() => setShown(pct), 120);
        return () => clearTimeout(timer);
    }, [value, max]);

    return (
        <span className="gd-meter" aria-hidden="true">
            <span className="gd-meter-fill" style={{ width: `${shown}%` }} />
        </span>
    );
};

const DeltaBadge = ({ from, to }) => {
    if (!Number.isFinite(from) || !Number.isFinite(to)) return null;

    const diff = to - from;
    const flat = Math.abs(diff) < 0.005;
    const Icon = flat ? Minus : diff > 0 ? TrendingUp : TrendingDown;

    return (
        <span className={`gd-delta ${flat ? "is-flat" : diff > 0 ? "is-up" : "is-down"}`}>
            <Icon size={12} />
            {flat ? "no change" : `${diff > 0 ? "+" : ""}${diff.toFixed(2)} vs current`}
        </span>
    );
};

export default function GradesTab({ academicYear }) {
    const [gradeSheets, setGradeSheets] = useState([]);
    const [registeredCourses, setRegisteredCourses] = useState([]);

    const [selectedSemester, setSelectedSemester] =
        useState("Winter");

    const [predictedGrades, setPredictedGrades] = useState({});

    const [loading, setLoading] = useState(true);
    const [syncing, setSyncing] = useState(false);

    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [progress, setProgress] = useState("");
    const [noRecords, setNoRecords] = useState(false);

    // Load saved grade sheets.
    const loadData = useCallback(async () => {
        setLoading(true);
        setError("");

        try {
            const sheets = await getGradeSheets();
            setGradeSheets(sheets);
        } catch (err) {
            setError(
                err.response?.data?.message ||
                err.message ||
                "Unable to load saved grades."
            );
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadData();
    }, [loadData]);

    // Load registered courses whenever the selected semester changes.
    useEffect(() => {
        let cancelled = false;

        const loadCourses = async () => {
            setRegisteredCourses([]);
            setPredictedGrades({});

            try {
                const courses = await getRegisteredCourses(
                    academicYear,
                    selectedSemester
                );

                if (cancelled) return;

                setRegisteredCourses(courses);

                setPredictedGrades(
                    Object.fromEntries(
                        courses.map((course) => [
                            course.courseCode,
                            "A"
                        ])
                    )
                );
            } catch (err) {
                if (!cancelled) {
                    setError(
                        err.response?.data?.message ||
                        err.message ||
                        "Unable to load registered courses."
                    );
                }
            }
        };

        loadCourses();

        return () => {
            cancelled = true;
        };
    }, [academicYear, selectedSemester]);

    const semesters = useMemo(
        () => flattenSemesters(gradeSheets),
        [gradeSheets]
    );

    const latestSemester = useMemo(() => {
        return [...semesters].sort(
            (a, b) =>
                semesterPosition(
                    b.academicYear,
                    b.semester
                ) -
                semesterPosition(
                    a.academicYear,
                    a.semester
                )
        )[0];
    }, [semesters]);

    // Only completed semesters before the selected semester count.
    const historicalCourses = useMemo(() => {
        const targetPosition = semesterPosition(
            academicYear,
            selectedSemester
        );

        return semesters
            .filter(
                (semester) =>
                    semesterPosition(
                        semester.academicYear,
                        semester.semester
                    ) < targetPosition
            )
            .flatMap((semester) => semester.courses || []);
    }, [semesters, academicYear, selectedSemester]);

    const historicalTotals = useMemo(
        () => calculateTotals(historicalCourses),
        [historicalCourses]
    );

    // Attach the selected predicted grade to each registered course.
    const predictionCourses = useMemo(
        () =>
            registeredCourses.map((course) => ({
                ...course,
                grade:
                    predictedGrades[course.courseCode] || "A"
            })),
        [registeredCourses, predictedGrades]
    );

    const predictedTotals = useMemo(
        () => calculateTotals(predictionCourses),
        [predictionCourses]
    );

    const predictedSgpa = predictedTotals.credits
        ? predictedTotals.creditPoints / predictedTotals.credits
        : null;

    const totalProjectedCredits =
        historicalTotals.credits + predictedTotals.credits;

    const predictedCgpa = totalProjectedCredits
        ? (
            historicalTotals.creditPoints +
            predictedTotals.creditPoints
        ) / totalProjectedCredits
        : null;

    const actualCgpa = useMemo(() => {
        const totals = calculateTotals(historicalCourses);

        return totals.credits
            ? totals.creditPoints / totals.credits
            : null;
    }, [historicalCourses]);

    // Sync grades from ARK.
    const handleSync = async () => {
        setSyncing(true);
        setError("");
        setNotice("");
        setNoRecords(false);

        try {
            const result = await syncGradeSheet(setProgress);

            setNotice(
                result?.message ||
                "Grade sheet synced successfully."
            );

            await loadData();
        } catch (err) {
            if (err.noRecords) {
                // Nothing on ARK to import: show an empty state, not an error.
                setNoRecords(true);
            } else {
                setError(
                    err.response?.data?.message ||
                    err.message ||
                    "Grade-sheet sync failed."
                );
            }
        } finally {
            setSyncing(false);
            setProgress("");
        }
    };
    useEffect(() => {
        if (!notice) return;

        const timer = setTimeout(() => {
            setNotice("");
        }, 2000);

        return () => clearTimeout(timer);
    }, [notice]);

    const updateGrade = (courseCode, grade) => {
        setPredictedGrades((previous) => ({
            ...previous,
            [courseCode]: grade
        }));
    };

    const sortedSemesters = [...semesters].sort(
        (a, b) =>
            semesterPosition(b.academicYear, b.semester) -
            semesterPosition(a.academicYear, a.semester)
    );

    const latestSgpa = Number(latestSemester?.sgpa);
    const latestCgpa = Number(latestSemester?.cgpa);

    return (
        <section className="gd-module">
            {/* toast */}
            {notice && (
                <div className="gd-toast" role="status">
                    <Check size={15} /> {notice}
                </div>
            )}

            {/* ---------- HERO ---------- */}
            <header className="gd-hero spot">
                <div className="gd-hero-text">
                    <p className="gd-eyebrow">// grade-analytics</p>

                    <h2 className="gd-title">
                        <span className="gd-hash">#</span> Grade{" "}
                        <span className="grad-text">Analytics</span>
                    </h2>

                    <p className="gd-sub">
                        Your academic results and credit-weighted
                        grade prediction.
                    </p>

                    <div className="gd-hero-actions">
                        <button
                            type="button"
                            className="gd-sync"
                            onClick={handleSync}
                            disabled={syncing}
                        >
                            <span className="gd-sync-inner">
                                {syncing ? (
                                    <>
                                        <span className="gd-spinner" />
                                        Syncing grades...
                                    </>
                                ) : (
                                    <>
                                        <RefreshCw size={14} />
                                        $ sync --grades
                                    </>
                                )}
                            </span>
                        </button>

                        {progress && (
                            <span className="gd-progress" role="status">
                                <span className="gd-progress-dot" />
                                {progress}
                            </span>
                        )}
                    </div>
                </div>

                <div className="gd-hero-stats">
                    <article className="gd-gstat">
                        <div className="gd-gstat-ring">
                            <Gauge value={latestSgpa} id="gdGaugeSgpa" />
                            <span className="gd-gstat-num">
                                <CountUp value={latestSgpa} decimals={2} />
                            </span>
                        </div>
                        <div className="gd-gstat-text">
                            <span className="gd-gstat-label">Latest SGPA</span>
                            <small>
                                {latestSemester
                                    ? `${latestSemester.semester} · ${latestSemester.academicYear}`
                                    : "No synced result"}
                            </small>
                        </div>
                    </article>

                    <article className="gd-gstat">
                        <div className="gd-gstat-ring">
                            <Gauge value={latestCgpa} id="gdGaugeCgpa" />
                            <span className="gd-gstat-num">
                                <CountUp value={latestCgpa} decimals={2} />
                            </span>
                        </div>
                        <div className="gd-gstat-text">
                            <span className="gd-gstat-label">Latest CGPA</span>
                            <small>As reported by ARK</small>
                        </div>
                    </article>

                    <article className="gd-gstat">
                        <div className="gd-gstat-icon">
                            <GraduationCap size={26} />
                        </div>
                        <div className="gd-gstat-text">
                            <span className="gd-gstat-label">Completed credits</span>
                            <strong className="gd-gstat-big grad-text">
                                <CountUp value={historicalTotals.credits || 0} />
                            </strong>
                            <small>
                                Before {selectedSemester} {academicYear}
                            </small>
                        </div>
                    </article>
                </div>
            </header>

            {error && (
                <div className="gd-error" role="alert">
                    <span>⚠</span> {error}
                </div>
            )}

            {noRecords && (
                <div className="gd-info" role="status">
                    <span>ℹ</span> No records found.
                </div>
            )}

            {/* ---------- TREND CHART ---------- */}
            <GradeTrendChart gradeSheets={gradeSheets} />

            {/* ---------- GRADE SHEET HISTORY ---------- */}
            <section className="gd-panel spot">
                <div className="gd-panel-head">
                    <h3 className="gd-panel-title">
                        <Layers size={17} />
                        Semester Grade Sheet
                    </h3>

                    <span className="gd-tag">ARK synced</span>
                </div>

                {loading ? (
                    <div className="gd-panel-body">
                        <p className="gd-state">
                            <span className="gd-spinner" />
                            Loading grade history...
                        </p>
                    </div>
                ) : semesters.length === 0 ? (
                    <div className="gd-panel-body">
                        <p className="gd-state">
                            {noRecords
                                ? "No records found."
                                : "No grade sheet found yet. Open your ARK grade sheet page and sync it to import your results."}
                        </p>
                    </div>
                ) : (
                    <div className="gd-history">
                        {sortedSemesters.map((semester, index) => (
                            <details
                                className="gd-sem"
                                key={`${semester.academicYear}-${semester.semester}`}
                                style={{ "--d": `${index * 60}ms` }}
                            >
                                <summary>
                                    <span className="gd-sem-id">
                                        <b>{semester.semester}</b>
                                        <small>{semester.academicYear}</small>
                                    </span>

                                    <span className="gd-sem-values">
                                        <span className="gd-sem-val">
                                            <span>SGPA</span>
                                            <b>{formatGpa(Number(semester.sgpa))}</b>
                                            <Meter value={Number(semester.sgpa)} />
                                        </span>

                                        <span className="gd-sem-val">
                                            <span>CGPA</span>
                                            <b>{formatGpa(Number(semester.cgpa))}</b>
                                            <Meter value={Number(semester.cgpa)} />
                                        </span>
                                    </span>

                                    <span className="gd-chev">
                                        <ChevronDown size={16} />
                                    </span>
                                </summary>

                                <div className="gd-table-wrap">
                                    <table className="gd-table">
                                        <thead>
                                            <tr>
                                                <th>Course</th>
                                                <th>Credits</th>
                                                <th>Grade</th>
                                            </tr>
                                        </thead>

                                        <tbody>
                                            {(semester.courses || []).map(
                                                (course) => (
                                                    <tr key={course.courseCode}>
                                                        <td>
                                                            <b>{course.courseCode}</b>
                                                            <small>{course.courseName}</small>
                                                        </td>

                                                        <td>{course.credits}</td>

                                                        <td>
                                                            <span
                                                                className={`gd-grade gd-grade-${gradeTone(course.grade)}`}
                                                            >
                                                                {course.grade}
                                                            </span>
                                                        </td>
                                                    </tr>
                                                )
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                            </details>
                        ))}
                    </div>
                )}
            </section>

            {/* ---------- GRADE PREDICTOR ---------- */}
            <section className="gd-panel spot">
                <div className="gd-panel-head gd-panel-head-top">
                    <div>
                        <h3 className="gd-panel-title">
                            <Sparkles size={17} />
                            Grade Predictor
                        </h3>

                        <p className="gd-panel-desc">
                            Choose an expected letter grade for
                            each course. Predictions use course
                            credits only.
                        </p>
                    </div>

                    <label className="gd-select">
                        <span>Semester</span>

                        <select
                            value={selectedSemester}
                            onChange={(event) =>
                                setSelectedSemester(event.target.value)
                            }
                        >
                            {SEMESTERS.map((semester) => (
                                <option key={semester} value={semester}>
                                    {semester}
                                </option>
                            ))}
                        </select>
                    </label>
                </div>

                {registeredCourses.length === 0 ? (
                    <div className="gd-panel-body">
                        <p className="gd-state">
                            No registered courses were found for{" "}
                            {selectedSemester} {academicYear}.
                            Check that the semester's course
                            registration has been synced to CampusOS.
                        </p>
                    </div>
                ) : (
                    <>
                        <div className="gd-predictor">
                            {predictionCourses.map((course, index) => (
                                <div
                                    className="gd-prow"
                                    key={course.courseCode}
                                    style={{ "--d": `${index * 50}ms` }}
                                >
                                    <div className="gd-prow-id">
                                        <b>{course.courseCode}</b>
                                        <span>{course.courseName}</span>
                                    </div>

                                    <span className="gd-credits">
                                        {course.credits} cr
                                    </span>

                                    <div
                                        className="gd-picker"
                                        role="radiogroup"
                                        aria-label={`Predicted grade for ${course.courseCode}`}
                                    >
                                        {GRADES.map((grade) => (
                                            <button
                                                key={grade}
                                                type="button"
                                                role="radio"
                                                aria-checked={course.grade === grade}
                                                title={`${grade} · ${GRADE_POINTS[grade]} pts`}
                                                className={`gd-pick gd-pick-${gradeTone(grade)} ${course.grade === grade ? "is-on" : ""}`}
                                                onClick={() =>
                                                    updateGrade(
                                                        course.courseCode,
                                                        grade
                                                    )
                                                }
                                            >
                                                {grade}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            ))}
                        </div>

                        {/* PREDICTION RESULTS */}
                        <div className="gd-results">
                            <div className="gd-result">
                                <span>Predicted SGPA</span>
                                <strong>
                                    <CountUp value={predictedSgpa} decimals={2} />
                                </strong>
                                <Meter value={predictedSgpa} />
                                <small>
                                    {predictedTotals.credits} semester credits
                                </small>
                            </div>

                            <div className="gd-result">
                                <span>Projected CGPA</span>
                                <strong>
                                    <CountUp value={predictedCgpa} decimals={2} />
                                </strong>
                                <Meter value={predictedCgpa} />
                                <small>
                                    {totalProjectedCredits} total credits
                                </small>
                                <DeltaBadge from={actualCgpa} to={predictedCgpa} />
                            </div>

                            <div className="gd-result">
                                <span>Current calculated CGPA</span>
                                <strong>
                                    <CountUp value={actualCgpa} decimals={2} />
                                </strong>
                                <Meter value={actualCgpa} />
                                <small>
                                    Based on completed course grades
                                </small>
                            </div>
                        </div>

                        <p className="gd-footnote">
                            Projection assumes the selected grades
                            are achieved in every listed course.
                            Historical CGPA is recalculated from
                            the imported course grades.
                        </p>
                    </>
                )}
            </section>

            {/* ---------- SCALE ---------- */}
            <div className="gd-scale">
                <b>Grade-point scale</b>
                <span className="gd-scale-list">
                    {GRADES.map((grade) => (
                        <span
                            key={grade}
                            className={`gd-scale-item gd-grade-${gradeTone(grade)}`}
                        >
                            {grade} <i>=</i> {GRADE_POINTS[grade]}
                        </span>
                    ))}
                </span>
            </div>

            <style>{styles}</style>
        </section>
    );
}

const styles = `
.gd-module {
    display: flex; flex-direction: column; gap: 18px; min-width: 0;
    font-family: 'Inter', 'Helvetica Neue', sans-serif;
}

/* ---------- toast ---------- */
.gd-toast {
    position: fixed; top: 22px; left: 50%; transform: translateX(-50%); z-index: 80;
    display: inline-flex; align-items: center; gap: 8px;
    padding: 11px 18px; border-radius: 12px;
    color: #6ee7b7; background: rgba(12,28,26,0.94);
    border: 1px solid rgba(52,211,153,0.35);
    box-shadow: 0 20px 44px -16px rgba(0,0,0,0.8), 0 0 30px -12px rgba(52,211,153,0.5);
    font-size: 13px; font-weight: 500;
    animation: gd-toast 0.4s cubic-bezier(0.16,1,0.3,1) both;
}
@keyframes gd-toast { from { opacity: 0; top: 4px; } to { opacity: 1; top: 22px; } }

/* ---------- entrance ---------- */
@keyframes gd-in { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: translateY(0); } }

.gd-hero, .gd-panel, .gd-scale { animation: gd-in 0.6s cubic-bezier(0.16,1,0.3,1) both; }
.gd-panel:nth-of-type(2) { animation-delay: 80ms; }
.gd-panel:nth-of-type(3) { animation-delay: 140ms; }
.gd-scale { animation-delay: 200ms; }

/* ---------- hero ---------- */
.gd-hero {
    display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 26px; align-items: center;
    padding: 24px 26px;
    background:
        radial-gradient(circle at 8% 0%, rgba(124,58,237,0.20), transparent 55%),
        radial-gradient(circle at 100% 100%, rgba(6,182,212,0.10), transparent 55%),
        rgba(17,20,33,0.72);
}
.gd-hero > * { position: relative; z-index: 1; }

.gd-eyebrow {
    margin: 0 0 8px; color: #7c3aed; font-size: 12px;
    font-family: 'JetBrains Mono', ui-monospace, monospace; letter-spacing: 0.02em;
}
.gd-title { margin: 0; color: #f5f5f7; font-size: 26px; font-weight: 700; letter-spacing: -0.02em; }
.gd-hash { color: #7c3aed; margin-right: 4px; font-family: 'JetBrains Mono', monospace; }
.gd-sub { margin: 8px 0 0; max-width: 420px; color: rgba(226,232,240,0.56); font-size: 13px; line-height: 1.6; }

.gd-hero-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 12px; margin-top: 18px; }

.gd-sync {
    position: relative; padding: 11px 18px; border-radius: 10px; border: none; cursor: pointer; overflow: hidden;
    background: linear-gradient(90deg, #7c3aed, #2563eb, #06b6d4); background-size: 200% auto;
    color: #fff; font-family: 'JetBrains Mono', ui-monospace, monospace; font-size: 12.5px; font-weight: 600;
    box-shadow: 0 10px 26px -12px rgba(124,58,237,0.8);
    transition: background-position 0.5s ease, transform 0.15s ease, opacity 0.2s ease;
}
.gd-sync:hover:not(:disabled) { background-position: 100% center; transform: translateY(-1px); }
.gd-sync:disabled { opacity: 0.75; cursor: not-allowed; }
.gd-sync-inner { display: inline-flex; align-items: center; gap: 9px; }

.gd-spinner {
    display: inline-block; width: 14px; height: 14px; border-radius: 50%;
    border: 2px solid rgba(255,255,255,0.3); border-top-color: #fff; animation: gd-spin 0.7s linear infinite;
}
@keyframes gd-spin { to { transform: rotate(360deg); } }

.gd-progress {
    display: inline-flex; align-items: center; gap: 8px;
    padding: 7px 12px; border-radius: 9px; color: #a5f3fc; font-size: 12px;
    background: rgba(6,182,212,0.08); border: 1px solid rgba(6,182,212,0.25);
}
.gd-progress-dot { width: 7px; height: 7px; border-radius: 50%; background: #22d3ee; box-shadow: 0 0 10px #22d3ee; animation: gd-pulse 1.2s ease-in-out infinite; }
@keyframes gd-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.35; } }

.gd-hero-stats { display: flex; gap: 12px; }

.gd-gstat {
    display: flex; flex-direction: column; align-items: center; gap: 12px; text-align: center;
    width: 158px; padding: 16px 12px; border-radius: 14px;
    background: rgba(255,255,255,0.035); border: 1px solid rgba(255,255,255,0.08);
    transition: transform 0.25s ease, border-color 0.25s ease, box-shadow 0.25s ease;
}
.gd-gstat:hover { transform: translateY(-3px); border-color: rgba(167,139,250,0.35); box-shadow: 0 16px 34px -22px rgba(124,58,237,0.8); }

.gd-gstat-ring { position: relative; width: 84px; height: 84px; }
.gd-gauge { width: 100%; height: 100%; transform: rotate(-90deg); }
.gd-gauge-track { fill: none; stroke: rgba(255,255,255,0.08); stroke-width: 8; }
.gd-gauge-value {
    fill: none; stroke-width: 8; stroke-linecap: round;
    transition: stroke-dashoffset 1.1s cubic-bezier(0.16,1,0.3,1);
    filter: drop-shadow(0 0 6px rgba(96,165,250,0.55));
}
.gd-gstat-num {
    position: absolute; inset: 0; display: grid; place-items: center;
    color: #f5f5f7; font: 700 17px 'JetBrains Mono', ui-monospace, monospace;
}
.gd-gstat-icon {
    display: grid; place-items: center; width: 84px; height: 84px; border-radius: 50%;
    color: #a78bfa; background: rgba(124,58,237,0.12); border: 1px dashed rgba(167,139,250,0.4);
}
.gd-gstat-text { display: flex; flex-direction: column; gap: 3px; }
.gd-gstat-label { color: rgba(226,232,240,0.7); font-size: 12px; font-weight: 600; }
.gd-gstat-text small { color: rgba(226,232,240,0.4); font-size: 11px; }
.gd-gstat-big { font: 700 26px 'JetBrains Mono', ui-monospace, monospace; line-height: 1.1; }

.gd-info {
    display: flex; align-items: center; gap: 8px; padding: 10px 13px; border-radius: 10px;
    color: #c4b5fd; background: rgba(124,58,237,0.1); border: 1px solid rgba(124,58,237,0.3);
    font-size: 12.5px;
}
.gd-error {
    display: flex; align-items: center; gap: 8px; padding: 10px 13px; border-radius: 10px;
    color: #fca5a5; background: rgba(248,113,113,0.08); border: 1px solid rgba(248,113,113,0.25);
    font-size: 12.5px; animation: gd-shake 0.4s ease;
}
@keyframes gd-shake { 0%, 100% { transform: translateX(0); } 25% { transform: translateX(-4px); } 75% { transform: translateX(4px); } }

/* ---------- panels ---------- */
.gd-panel { min-width: 0; }
.gd-panel > * { position: relative; z-index: 1; }

.gd-panel-head {
    display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
    padding: 18px 22px 12px;
}
.gd-panel-head-top { align-items: flex-start; }

.gd-panel-title {
    display: flex; align-items: center; gap: 10px; margin: 0;
    color: #f5f5f7; font-size: 16px; font-weight: 600;
}
.gd-panel-title svg { color: #a78bfa; }
.gd-panel-desc { margin: 7px 0 0; max-width: 440px; color: rgba(226,232,240,0.5); font-size: 12px; line-height: 1.6; }
.gd-tag {
    padding: 4px 11px; border-radius: 9999px; color: #c4b5fd; font-size: 11.5px;
    background: rgba(124,58,237,0.12); border: 1px solid rgba(124,58,237,0.3);
}
.gd-panel-body { padding: 4px 22px 22px; }
.gd-state { display: flex; align-items: center; gap: 10px; margin: 0; color: rgba(226,232,240,0.58); font-size: 13.5px; line-height: 1.6; }

/* ---------- history ---------- */
.gd-history { padding: 0 14px 12px; }

.gd-sem {
    border-bottom: 1px solid rgba(255,255,255,0.06);
    animation: gd-in 0.5s cubic-bezier(0.16,1,0.3,1) var(--d, 0ms) both;
}
.gd-sem:last-child { border-bottom: 0; }

.gd-sem summary {
    list-style: none; cursor: pointer;
    display: grid; grid-template-columns: minmax(0, 1fr) auto auto; align-items: center; gap: 18px;
    padding: 15px 8px; border-radius: 10px; transition: background 0.2s ease;
}
.gd-sem summary::-webkit-details-marker { display: none; }
.gd-sem summary:hover { background: rgba(255,255,255,0.03); }

.gd-sem-id { display: flex; flex-direction: column; gap: 4px; }
.gd-sem-id b { color: #f1f1f3; font-size: 14px; font-weight: 600; }
.gd-sem-id small { color: rgba(226,232,240,0.45); font-size: 11.5px; font-family: 'JetBrains Mono', monospace; }

.gd-sem-values { display: flex; gap: 22px; }
.gd-sem-val { display: grid; grid-template-columns: auto auto; align-items: baseline; gap: 2px 8px; min-width: 96px; }
.gd-sem-val > span:first-child { color: rgba(226,232,240,0.45); font-size: 11px; }
.gd-sem-val b { color: #a5f3fc; font: 600 14px 'JetBrains Mono', monospace; justify-self: end; }
.gd-sem-val .gd-meter { grid-column: 1 / -1; }

.gd-chev { display: inline-flex; color: rgba(226,232,240,0.5); transition: transform 0.25s ease, color 0.2s ease; }
.gd-sem[open] .gd-chev { transform: rotate(180deg); color: #c4b5fd; }

.gd-meter { display: block; height: 5px; border-radius: 9999px; background: rgba(255,255,255,0.07); overflow: hidden; }
.gd-meter-fill {
    display: block; height: 100%; border-radius: inherit;
    background: linear-gradient(90deg, #7c3aed, #2563eb, #22d3ee);
    box-shadow: 0 0 12px -2px rgba(96,165,250,0.7);
    transition: width 1s cubic-bezier(0.16,1,0.3,1);
}

.gd-table-wrap { overflow-x: auto; padding: 0 8px 14px; animation: gd-in 0.35s ease both; }
.gd-table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
.gd-table th {
    text-align: left; padding: 9px 12px; color: rgba(226,232,240,0.45); font-weight: 500;
    border-bottom: 1px solid rgba(255,255,255,0.08);
}
.gd-table td { padding: 11px 12px; color: #d7d8e2; border-bottom: 1px solid rgba(255,255,255,0.045); }
.gd-table tbody tr { transition: background 0.2s ease; }
.gd-table tbody tr:hover { background: rgba(255,255,255,0.025); }
.gd-table td:first-child { display: flex; flex-direction: column; gap: 4px; }
.gd-table td b { color: #c4b5fd; font-family: 'JetBrains Mono', monospace; font-size: 12.5px; font-weight: 600; }
.gd-table td small { color: rgba(226,232,240,0.5); font-size: 12px; }

/* grade chips */
.gd-grade {
    display: inline-flex; align-items: center; padding: 4px 10px; border-radius: 8px; font-weight: 700; font-size: 12px;
    font-family: 'JetBrains Mono', monospace;
}
.gd-grade-top { color: #6ee7b7; background: rgba(52,211,153,0.12); border: 1px solid rgba(52,211,153,0.3); }
.gd-grade-good { color: #93c5fd; background: rgba(37,99,235,0.14); border: 1px solid rgba(96,165,250,0.35); }
.gd-grade-mid { color: #fcd34d; background: rgba(251,191,36,0.12); border: 1px solid rgba(251,191,36,0.3); }
.gd-grade-low { color: #fda4af; background: rgba(251,113,133,0.12); border: 1px solid rgba(251,113,133,0.3); }

/* ---------- predictor ---------- */
.gd-select {
    position: relative; display: inline-flex; align-items: center; gap: 10px;
    color: rgba(226,232,240,0.55); font-size: 12px;
}
.gd-select select {
    appearance: none; -webkit-appearance: none; cursor: pointer;
    padding: 9px 32px 9px 14px; border-radius: 10px; outline: none;
    background: rgba(124,58,237,0.1) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%23c4b5fd' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E") no-repeat right 11px center;
    border: 1px solid rgba(124,58,237,0.4); color: #f1f1f3;
    font-family: 'Inter', sans-serif; font-size: 13px; font-weight: 600;
    transition: box-shadow 0.2s ease, border-color 0.2s ease;
}
.gd-select select:focus { border-color: #7c3aed; box-shadow: 0 0 0 3px rgba(124,58,237,0.2); }
.gd-select select option { background: #111421; color: #f1f1f3; }

.gd-predictor { padding: 4px 22px 14px; }
.gd-prow {
    display: grid; grid-template-columns: minmax(0, 1fr) 54px auto; align-items: center; gap: 16px;
    padding: 13px 4px; border-bottom: 1px solid rgba(255,255,255,0.06);
    animation: gd-in 0.5s cubic-bezier(0.16,1,0.3,1) var(--d, 0ms) both;
}
.gd-prow:last-child { border-bottom: 0; }
.gd-prow-id { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.gd-prow-id b { color: #c4b5fd; font: 600 12.5px 'JetBrains Mono', monospace; }
.gd-prow-id span { color: rgba(226,232,240,0.55); font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.gd-credits { color: rgba(226,232,240,0.55); font: 11.5px 'JetBrains Mono', monospace; }

.gd-picker { display: flex; gap: 5px; flex-wrap: wrap; justify-content: flex-end; }
.gd-pick {
    min-width: 36px; padding: 7px 8px; border-radius: 8px; cursor: pointer;
    background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.09);
    color: rgba(226,232,240,0.55); font: 600 11.5px 'JetBrains Mono', monospace;
    transition: transform 0.15s ease, background 0.2s ease, color 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease;
}
.gd-pick:hover { transform: translateY(-2px); color: #f5f5f7; border-color: rgba(167,139,250,0.4); }
.gd-pick.is-on.gd-pick-top { color: #6ee7b7; background: rgba(52,211,153,0.14); border-color: rgba(52,211,153,0.5); box-shadow: 0 0 16px -6px rgba(52,211,153,0.8); }
.gd-pick.is-on.gd-pick-good { color: #93c5fd; background: rgba(37,99,235,0.18); border-color: rgba(96,165,250,0.55); box-shadow: 0 0 16px -6px rgba(96,165,250,0.8); }
.gd-pick.is-on.gd-pick-mid { color: #fcd34d; background: rgba(251,191,36,0.14); border-color: rgba(251,191,36,0.5); box-shadow: 0 0 16px -6px rgba(251,191,36,0.8); }
.gd-pick.is-on.gd-pick-low { color: #fda4af; background: rgba(251,113,133,0.14); border-color: rgba(251,113,133,0.5); box-shadow: 0 0 16px -6px rgba(251,113,133,0.8); }

.gd-results { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin: 4px 22px 14px; }
.gd-result {
    display: flex; flex-direction: column; gap: 8px; padding: 16px; border-radius: 13px;
    background: linear-gradient(145deg, rgba(124,58,237,0.12), transparent 80%), rgba(255,255,255,0.025);
    border: 1px solid rgba(167,139,250,0.2);
    transition: transform 0.25s ease, border-color 0.25s ease;
}
.gd-result:hover { transform: translateY(-3px); border-color: rgba(167,139,250,0.4); }
.gd-result > span { color: rgba(226,232,240,0.6); font-size: 12px; }
.gd-result strong { color: #a5f3fc; font: 700 27px 'JetBrains Mono', monospace; letter-spacing: -0.02em; }
.gd-result small { color: rgba(226,232,240,0.4); font-size: 11px; }

.gd-delta {
    align-self: flex-start; display: inline-flex; align-items: center; gap: 5px;
    padding: 3px 9px; border-radius: 9999px; font-size: 11px; font-weight: 600;
}
.gd-delta.is-up { color: #6ee7b7; background: rgba(52,211,153,0.12); border: 1px solid rgba(52,211,153,0.3); }
.gd-delta.is-down { color: #fda4af; background: rgba(251,113,133,0.12); border: 1px solid rgba(251,113,133,0.3); }
.gd-delta.is-flat { color: rgba(226,232,240,0.6); background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.1); }

.gd-footnote { margin: 0 22px 20px; color: rgba(226,232,240,0.45); font-size: 11.5px; line-height: 1.6; }

/* ---------- scale ---------- */
.gd-scale {
    display: flex; align-items: center; flex-wrap: wrap; gap: 12px 16px;
    padding: 13px 16px; border-radius: 12px;
    background: rgba(255,255,255,0.025); border: 1px solid rgba(255,255,255,0.07);
}
.gd-scale > b { color: #c4b5fd; font: 600 12px 'JetBrains Mono', monospace; }
.gd-scale-list { display: flex; flex-wrap: wrap; gap: 8px; }
.gd-scale-item { padding: 4px 10px; border-radius: 8px; font: 600 11.5px 'JetBrains Mono', monospace; }
.gd-scale-item i { opacity: 0.55; font-style: normal; margin: 0 2px; }

/* ---------- responsive ---------- */
@media (max-width: 1180px) {
    .gd-hero { grid-template-columns: 1fr; }
    .gd-hero-stats { flex-wrap: wrap; }
    .gd-gstat { flex: 1 1 150px; width: auto; }
}

@media (max-width: 860px) {
    .gd-prow { grid-template-columns: minmax(0, 1fr) auto; row-gap: 10px; }
    .gd-picker { grid-column: 1 / -1; justify-content: flex-start; }
    .gd-results { grid-template-columns: 1fr; }
}

@media (max-width: 640px) {
    .gd-hero { padding: 18px 16px; }
    .gd-title { font-size: 22px; }
    .gd-panel-head { padding: 16px 16px 10px; }
    .gd-history, .gd-predictor { padding-left: 8px; padding-right: 8px; }
    .gd-results { margin-left: 16px; margin-right: 16px; }
    .gd-footnote { margin-left: 16px; margin-right: 16px; }
    .gd-sem summary { grid-template-columns: minmax(0, 1fr) auto; gap: 10px; }
    .gd-sem-values { grid-column: 1 / -1; order: 3; gap: 14px; }
    .gd-sem-val { flex: 1; min-width: 0; }
    .gd-pick { flex: 1 1 36px; }
}

@media (prefers-reduced-motion: reduce) {
    .gd-hero, .gd-panel, .gd-scale, .gd-sem, .gd-prow, .gd-table-wrap, .gd-toast { animation: none; }
    .gd-progress-dot, .gd-spinner { animation: none; }
    .gd-gauge-value, .gd-meter-fill, .gd-chev { transition: none; }
    .gd-gstat:hover, .gd-result:hover, .gd-pick:hover, .gd-sync:hover:not(:disabled) { transform: none; }
}
`;