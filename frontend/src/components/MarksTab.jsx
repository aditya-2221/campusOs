import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    getMarks,
    getMarksTargets,
    syncMarks,
    updateMarksTarget
} from "../services/marksService";

import {
    BookOpen,
    CalendarDays,
    Check,
    ChevronDown,
    Clock,
    FlaskConical,
    Hourglass,
    Layers,
    RefreshCw,
    Target
} from "lucide-react";

const SEMESTERS = ["Monsoon", "Winter", "Summer"];

/* =====================================================
   Presentation-only helpers (no effect on data/logic)
   ===================================================== */

const prefersReducedMotion = () =>
    typeof window !== "undefined" &&
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const clampPct = (value) =>
    Math.min(100, Math.max(0, Number(value) || 0));

// Total for a lab course, calculated from its components.
const getLabTotal = (course) => {
    const components = course.components || [];
    const published = components.filter(
        (component) => component.status === "published"
    );

    return {
        secured: published.reduce(
            (sum, component) => sum + component.obtainedMarks,
            0
        ),
        evaluated: published.reduce(
            (sum, component) => sum + component.fullMarks,
            0
        ),
        max: components.reduce(
            (sum, component) => sum + component.fullMarks,
            0
        )
    };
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

// Horizontal bar that animates in after mount.
const Bar = ({ value, max = 100, tone = "brand", target }) => {
    const [shown, setShown] = useState(0);

    const pct =
        Number.isFinite(value) && max > 0
            ? clampPct((value / max) * 100)
            : 0;

    useEffect(() => {
        const timer = setTimeout(() => setShown(pct), 120);
        return () => clearTimeout(timer);
    }, [pct]);

    return (
        <span className="mk-bar" aria-hidden="true">
            <span
                className={`mk-bar-fill mk-fill-${tone}`}
                style={{ width: `${shown}%` }}
            />
            {Number.isFinite(target) && (
                <span
                    className="mk-bar-target"
                    style={{ left: `${clampPct(target)}%` }}
                />
            )}
        </span>
    );
};

// Secured marks + still-pending weightage, with a target marker.
const Stack = ({ secured, pending, target }) => {
    const [shown, setShown] = useState({ s: 0, p: 0 });

    const s = clampPct(secured);
    const p = clampPct(Math.min(100 - s, Number(pending) || 0));

    useEffect(() => {
        const timer = setTimeout(() => setShown({ s, p }), 120);
        return () => clearTimeout(timer);
    }, [s, p]);

    return (
        <span className="mk-stack" aria-hidden="true">
            <span className="mk-stack-secured" style={{ width: `${shown.s}%` }} />
            <span
                className="mk-stack-pending"
                style={{ left: `${shown.s}%`, width: `${shown.p}%` }}
            />
            {Number.isFinite(Number(target)) && (
                <span
                    className="mk-bar-target"
                    style={{ left: `${clampPct(target)}%` }}
                />
            )}
        </span>
    );
};

const MarksTab = ({ academicYear }) => {
    const [records, setRecords] = useState([]);
    const [targets, setTargets] = useState({});
    const [selectedSemester, setSelectedSemester] = useState("Monsoon");

    const [loading, setLoading] = useState(true);
    const [syncing, setSyncing] = useState(false);
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");
    const [saving, setSaving] = useState({});

    const loadMarks = useCallback(async () => {
        try {
            setLoading(true);
            setError("");

            const [marksResponse, targetsResponse] = await Promise.all([
                getMarks(academicYear),
                getMarksTargets(academicYear)
            ]);

            const nextRecords = marksResponse.data || [];

            setRecords(nextRecords);
            setTargets(targetsResponse.data || {});

            setSelectedSemester((previous) =>
                nextRecords.some((record) => record.semester === previous)
                    ? previous
                    : nextRecords[0]?.semester || "Monsoon"
            );
        } catch (err) {
            setError(
                err.response?.data?.message ||
                err.message ||
                "Unable to load marks."
            );
        } finally {
            setLoading(false);
        }
    }, [academicYear]);

    useEffect(() => {
        loadMarks();
    }, [loadMarks]);

    useEffect(() => {
        if (!message) return undefined;

        const timer = setTimeout(() => setMessage(""), 4000);
        return () => clearTimeout(timer);
    }, [message]);

    const currentRecord = records.find(
        (record) => record.semester === selectedSemester
    );

    const courses = currentRecord?.courses || [];

    const theoryCourses = courses.filter(
        (course) => course.courseType?.trim().toLowerCase() === "theory"
    );

    const practicalCourses = courses.filter(
        (course) => course.courseType?.trim().toLowerCase() !== "theory"
    );

    const summary = useMemo(() => {
        const published = theoryCourses.flatMap((course) =>
            (course.components || []).filter(
                (component) => component.status === "published"
            )
        );

        const pending = theoryCourses.flatMap((course) =>
            (course.components || []).filter(
                (component) => component.status === "pending"
            )
        );

        const secured = published.reduce(
            (sum, component) => sum + component.obtainedMarks,
            0
        );

        const evaluated = published.reduce(
            (sum, component) => sum + component.fullMarks,
            0
        );

        return {
            courses: courses.length,
            theory: theoryCourses.length,
            secured,
            evaluated,
            pending: pending.length
        };
    }, [courses, theoryCourses]);

    const getTarget = (courseCode) =>
        targets[selectedSemester]?.[courseCode] ?? 100;


    const saveTarget = async (courseCode, value) => {
        const targetMarks = Number(value);

        if (
            value === "" ||
            !Number.isFinite(targetMarks) ||
            targetMarks < 0 ||
            targetMarks > 100
        ) {
            return;
        }

        const previousValue = getTarget(courseCode);

        setSaving((previous) => ({
            ...previous,
            [courseCode]: "saving"
        }));

        try {
            // 1. Save target in the backend.
            await updateMarksTarget({
                academicYear,
                semester: selectedSemester,
                courseCode,
                targetMarks
            });

            // 2. Update the local target.
            setTargets((previous) => ({
                ...previous,
                [selectedSemester]: {
                    ...previous[selectedSemester],
                    [courseCode]: targetMarks
                }
            }));

            // 3. Fetch recalculated target feasibility from backend.
            const response = await getMarks(academicYear);

            setRecords(response.data || []);

            setSaving((previous) => ({
                ...previous,
                [courseCode]: "saved"
            }));

        } catch (err) {
            setTargets((previous) => ({
                ...previous,
                [selectedSemester]: {
                    ...previous[selectedSemester],
                    [courseCode]: previousValue
                }
            }));

            setSaving((previous) => ({
                ...previous,
                [courseCode]: "error"
            }));

            setError(
                err.response?.data?.message ||
                err.message ||
                "Unable to save or calculate target."
            );
        }
    };


    const handleSync = async () => {
        try {
            setSyncing(true);
            setError("");
            setMessage("");

            const response = await syncMarks();

            setMessage(
                response.message || "Marks synced successfully."
            );

            if (response.extractionErrors?.length) {
                setMessage(
                    `Marks synced with ${response.extractionErrors.length} extraction error(s).`
                );
            }

            await loadMarks();
        } catch (err) {
            setError(
                err.response?.data?.message ||
                err.message ||
                "Marks sync failed."
            );
        } finally {
            setSyncing(false);
        }
    };

    const formatMarks = (value) =>
        Number.isInteger(value) ? value : Number(value).toFixed(2);

    // Live preview of the target marker while typing (visual only).
    const [drafts, setDrafts] = useState({});

    useEffect(() => {
        setDrafts({});
    }, [targets, selectedSemester]);

    const countDecimals = (value) =>
        Number.isInteger(Number(value)) ? 0 : 2;

    const renderCourse = (course, index) => {
        const isTheory =
            course.courseType?.trim().toLowerCase() === "theory";

        const progress = course.progress || {};
        const target = course.target;
        const targetValue = getTarget(course.courseCode);
        const markerValue = drafts[course.courseCode] ?? targetValue;
        const hasProgress = Number.isFinite(Number(progress.securedMarks));

        const labTotal = !isTheory ? getLabTotal(course) : null;
        const labFinal =
            labTotal &&
            labTotal.max > 0 &&
            labTotal.evaluated === labTotal.max;

        return (
            <article
                className="mk-card spot"
                key={course.courseCode}
                style={{ "--d": `${index * 70}ms` }}
            >
                <div className="mk-card-head">
                    <div className="mk-card-id">
                        <span className={`mk-card-icon ${isTheory ? "is-theory" : "is-lab"}`}>
                            {isTheory ? <BookOpen size={18} /> : <FlaskConical size={18} />}
                        </span>

                        <div>
                            <h3 className="mk-course-name">
                                <span className="mk-course-code">
                                    {course.courseCode}
                                </span>
                                {" - "}
                                {course.courseName}
                            </h3>

                            <p className="mk-meta">
                                {course.category || "Course"} · {course.ltp || "L-T-P N/A"}
                                {" · "}
                                <span className={`mk-type ${isTheory ? "is-theory" : "is-lab"}`}>
                                    {course.courseType}
                                </span>
                            </p>
                        </div>
                    </div>

                    {isTheory && target && (
                        <span className={`mk-status mk-status-${target.status}`}>
                            {target.status.replaceAll("_", " ")}
                        </span>
                    )}
                </div>

                {course.error ? (
                    <p className="mk-state">
                        Marks extraction failed: {course.error}
                    </p>
                ) : (
                    <>
                        <div className="mk-components">
                            {course.components?.map((component) => (
                                <div className="mk-comp" key={component.name}>
                                    <div className="mk-comp-top">
                                        <span className="mk-comp-name">
                                            {component.name.replaceAll("_", " ")}
                                        </span>
                                        <span className="mk-comp-max">
                                            Out of {formatMarks(component.fullMarks)}
                                        </span>
                                    </div>

                                    {component.status === "published" ? (
                                        <>
                                            <strong className="mk-comp-score">
                                                {formatMarks(component.obtainedMarks)}
                                                <small> / {formatMarks(component.fullMarks)}</small>
                                            </strong>
                                            <Bar
                                                value={component.obtainedMarks}
                                                max={component.fullMarks}
                                            />
                                        </>
                                    ) : (
                                        <>
                                            <span className="mk-pending">
                                                <Hourglass size={13} /> Pending
                                            </span>
                                            <span className="mk-bar mk-bar-empty" aria-hidden="true" />
                                        </>
                                    )}
                                </div>
                            ))}

                            {labTotal && (
                                <div className="mk-comp mk-comp-total">
                                    <div className="mk-comp-top">
                                        <span className="mk-comp-name">
                                            <FlaskConical size={12} />
                                            {labFinal ? "Lab total" : "Lab total so far"}
                                        </span>
                                        <span className="mk-comp-max">
                                            Out of {formatMarks(labTotal.max)}
                                        </span>
                                    </div>

                                    <strong className="mk-comp-score">
                                        {formatMarks(labTotal.secured)}
                                        <small> / {formatMarks(labTotal.max)}</small>
                                    </strong>

                                    <Bar
                                        value={labTotal.secured}
                                        max={labTotal.max}
                                        tone="green"
                                    />
                                </div>
                            )}
                        </div>

                        {isTheory ? (
                            <div className="mk-target">
                                <div className="mk-target-input">
                                    <label
                                        className="mk-label"
                                        htmlFor={`marks-target-${course.courseCode}`}
                                    >
                                        Target marks (out of 100)
                                    </label>

                                    <input
                                        id={`marks-target-${course.courseCode}`}
                                        className="mk-input"
                                        type="number"
                                        min="0"
                                        max="100"
                                        step="1"
                                        defaultValue={targetValue}
                                        key={`${selectedSemester}-${course.courseCode}-${targetValue}`}
                                        onChange={(event) => {
                                            const value = event.target.value;
                                            setDrafts((previous) => ({
                                                ...previous,
                                                [course.courseCode]:
                                                    value === "" ? undefined : Number(value)
                                            }));
                                        }}
                                        onBlur={(event) => {
                                            const value = event.target.value;
                                            if (value !== "") {
                                                saveTarget(course.courseCode, value);
                                            }
                                        }}
                                    />

                                    <span className="mk-save-line" aria-live="polite">
                                        {saving[course.courseCode] === "saving" && (
                                            <span className="mk-s-saving">Saving...</span>
                                        )}
                                        {saving[course.courseCode] === "saved" && (
                                            <span className="mk-s-saved">✓ Saved</span>
                                        )}
                                        {saving[course.courseCode] === "error" && (
                                            <span className="mk-s-error">Save failed</span>
                                        )}
                                    </span>
                                </div>

                                <div className="mk-analysis">
                                    {hasProgress && (
                                        <div className="mk-progress">
                                            <div className="mk-progress-top">
                                                <span>
                                                    <Target size={13} /> Progress to target
                                                </span>
                                                <b>
                                                    {formatMarks(progress.securedMarks)}
                                                    <small> / 100 secured</small>
                                                </b>
                                            </div>

                                            <Stack
                                                secured={Number(progress.securedMarks)}
                                                pending={Number(progress.pendingMaxMarks)}
                                                target={markerValue}
                                            />

                                            <div className="mk-progress-legend">
                                                <span><i className="mk-lg mk-lg-secured" /> Secured</span>
                                                <span><i className="mk-lg mk-lg-pending" /> Still available</span>
                                                <span><i className="mk-lg mk-lg-target" /> Target</span>
                                            </div>
                                        </div>
                                    )}

                                    {target?.status === "target_possible" && (
                                        <p className="mk-verdict mk-ok">
                                            You need <b>{formatMarks(target.remainingRequired)}</b> out of{" "}
                                            <b>{formatMarks(target.pendingMaxMarks)}</b> remaining marks
                                            ({formatMarks(target.requiredPendingPercentage)}%) to reach your target.
                                        </p>
                                    )}

                                    {target?.status === "target_achieved_so_far" && (
                                        <p className="mk-verdict mk-ok">
                                            Target already secured with published marks. Pending components can improve your final score.
                                        </p>
                                    )}

                                    {target?.status === "target_unreachable" && (
                                        <p className="mk-verdict mk-bad">
                                            This target is no longer achievable with the remaining components.
                                        </p>
                                    )}

                                    {target?.status === "target_achieved" && (
                                        <p className="mk-verdict mk-ok">
                                            Final score: {formatMarks(target.finalMarks)}/100. Target achieved.
                                        </p>
                                    )}

                                    {target?.status === "target_missed" && (
                                        <p className="mk-verdict mk-bad">
                                            Final score: {formatMarks(target.finalMarks)}/100. Target not achieved.
                                        </p>
                                    )}

                                    {target?.status === "calculation_unavailable" && (
                                        <p className="mk-verdict mk-warn">
                                            {target.reason || "Target calculation is currently unavailable."}
                                        </p>
                                    )}

                                    {progress.status === "in_progress" && (
                                        <div className="mk-progress-meta">
                                            <span>
                                                Secured: {formatMarks(progress.securedMarks)}/100
                                            </span>
                                            <span>
                                                Pending weightage: {formatMarks(progress.pendingMaxMarks)}
                                            </span>
                                        </div>
                                    )}
                                </div>
                            </div>
                        ) : null}
                    </>
                )}
            </article>
        );
    };

    return (
        <section className="mk-module">
            {/* toast */}
            {message && (
                <div className="mk-toast" role="status">
                    <Check size={15} /> {message}
                </div>
            )}

            {/* ---------- HERO ---------- */}
            <header className="mk-hero spot">
                <div className="mk-hero-text">
                    <p className="mk-eyebrow">// marks-overview</p>

                    <h2 className="mk-title">
                        <span className="mk-hash">#</span> Marks{" "}
                        <span className="grad-text">Overview</span>
                    </h2>

                    <div className="mk-chips">
                        <span className="mk-chip">
                            <CalendarDays size={13} />
                            Academic Year: {academicYear}
                        </span>

                        {currentRecord && (
                            <span className="mk-chip">
                                <Clock size={13} />
                                Last synced:{" "}
                                {currentRecord.syncedAt
                                    ? new Date(currentRecord.syncedAt).toLocaleString("en-IN")
                                    : "Not available"}
                            </span>
                        )}
                    </div>
                </div>

                <div className="mk-hero-actions">
                    <label className="mk-select">
                        <span className="mk-select-label">{selectedSemester}</span>
                        <ChevronDown size={15} />

                        <select
                            value={selectedSemester}
                            onChange={(event) => setSelectedSemester(event.target.value)}
                            aria-label="Select marks semester"
                        >
                            {SEMESTERS.map((semester) => (
                                <option key={semester} value={semester}>
                                    {semester}
                                </option>
                            ))}
                        </select>
                    </label>

                    <button
                        type="button"
                        className="mk-sync"
                        onClick={handleSync}
                        disabled={syncing}
                    >
                        <span className="mk-sync-inner">
                            {syncing ? (
                                <>
                                    <span className="mk-spinner" />
                                    Syncing...
                                </>
                            ) : (
                                <>
                                    <RefreshCw size={14} />
                                    $ sync --marks
                                </>
                            )}
                        </span>
                    </button>
                </div>
            </header>

            {error && (
                <div className="mk-error" role="alert">
                    <span>⚠</span> {error}
                </div>
            )}

            {loading ? (
                <div className="mk-loading">
                    <span className="mk-spinner" />
                    Loading marks...
                </div>
            ) : !currentRecord ? (
                <section className="mk-empty spot">
                    <span className="mk-empty-icon">
                        <Layers size={22} />
                    </span>
                    <p>
                        No marks found for {selectedSemester}. Sync your ARK marks to get started.
                    </p>
                </section>
            ) : (
                <>
                    <div className="mk-stats">
                        <div className="mk-stat spot" style={{ "--d": "0ms" }}>
                            <span className="mk-stat-label">Total Courses</span>
                            <span className="mk-stat-value mk-violet">
                                <CountUp value={summary.courses} />
                            </span>
                        </div>

                        <div className="mk-stat spot" style={{ "--d": "70ms" }}>
                            <span className="mk-stat-label">Theory Courses</span>
                            <span className="mk-stat-value mk-cyan">
                                <CountUp value={summary.theory} />
                            </span>
                        </div>

                        <div className="mk-stat spot" style={{ "--d": "140ms" }}>
                            <span className="mk-stat-label">Published Marks</span>
                            <span className="mk-stat-value mk-green">
                                <CountUp
                                    value={summary.secured}
                                    decimals={countDecimals(summary.secured)}
                                />
                                <small> / {formatMarks(summary.evaluated)}</small>
                            </span>
                            <Bar
                                value={summary.secured}
                                max={summary.evaluated}
                                tone="green"
                            />
                        </div>

                        <div className="mk-stat spot" style={{ "--d": "210ms" }}>
                            <span className="mk-stat-label">Pending Components</span>
                            <span className="mk-stat-value mk-rose">
                                <CountUp value={summary.pending} />
                            </span>
                        </div>
                    </div>

                    <h3 className="mk-sub">Theory Courses</h3>
                    {theoryCourses.length ? (
                        <div className="mk-list">
                            {theoryCourses.map(renderCourse)}
                        </div>
                    ) : (
                        <p className="mk-state">No theory courses found for this semester.</p>
                    )}

                    {practicalCourses.length > 0 && (
                        <>
                            <h3 className="mk-sub mk-sub-lab">
                                Practical / Laboratory Courses
                            </h3>
                            <div className="mk-list">
                                {practicalCourses.map(renderCourse)}
                            </div>
                        </>
                    )}
                </>
            )}

            <style>{styles}</style>
        </section>
    );
};

const styles = `
.mk-module {
    display: flex; flex-direction: column; gap: 16px; min-width: 0;
    font-family: 'Inter', 'Helvetica Neue', sans-serif;
}

@keyframes mk-in { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: translateY(0); } }
@keyframes mk-spin { to { transform: rotate(360deg); } }
@keyframes mk-shake { 0%, 100% { transform: translateX(0); } 25% { transform: translateX(-4px); } 75% { transform: translateX(4px); } }
@keyframes mk-toast { from { opacity: 0; top: 4px; } to { opacity: 1; top: 22px; } }

/* ---------- toast ---------- */
.mk-toast {
    position: fixed; top: 22px; left: 50%; transform: translateX(-50%); z-index: 80;
    display: inline-flex; align-items: center; gap: 8px; padding: 11px 18px; border-radius: 12px;
    color: #6ee7b7; background: rgba(12,28,26,0.94); border: 1px solid rgba(52,211,153,0.35);
    box-shadow: 0 20px 44px -16px rgba(0,0,0,0.8), 0 0 30px -12px rgba(52,211,153,0.5);
    font-size: 13px; font-weight: 500;
    animation: mk-toast 0.4s cubic-bezier(0.16,1,0.3,1) both;
}

/* ---------- hero ---------- */
.mk-hero {
    display: flex; align-items: center; justify-content: space-between; gap: 20px; flex-wrap: wrap;
    padding: 22px 26px;
    background:
        radial-gradient(circle at 6% 0%, rgba(124,58,237,0.20), transparent 55%),
        radial-gradient(circle at 100% 100%, rgba(37,99,235,0.12), transparent 55%),
        rgba(17,20,33,0.72);
    animation: mk-in 0.6s cubic-bezier(0.16,1,0.3,1) both;
}
.mk-hero > * { position: relative; z-index: 1; }

.mk-eyebrow { margin: 0 0 8px; color: #7c3aed; font: 12px 'JetBrains Mono', ui-monospace, monospace; letter-spacing: 0.02em; }
.mk-title { margin: 0; color: #f5f5f7; font-size: 26px; font-weight: 700; letter-spacing: -0.02em; }
.mk-hash { margin-right: 4px; color: #7c3aed; font-family: 'JetBrains Mono', monospace; }

.mk-chips { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; }
.mk-chip {
    display: inline-flex; align-items: center; gap: 7px; padding: 6px 11px; border-radius: 9px;
    color: rgba(226,232,240,0.62); font-size: 12px;
    background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.08);
}
.mk-chip svg { color: #a78bfa; }

.mk-hero-actions { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }

.mk-select {
    position: relative; display: inline-flex; align-items: center; gap: 10px;
    padding: 10px 14px; border-radius: 12px; cursor: pointer; color: #c4b5fd;
    background: rgba(124,58,237,0.1); border: 1px solid rgba(124,58,237,0.4);
    transition: box-shadow 0.2s ease, border-color 0.2s ease;
}
.mk-select:focus-within { border-color: #7c3aed; box-shadow: 0 0 0 3px rgba(124,58,237,0.2); }
.mk-select-label { color: #f1f1f3; font-size: 14px; font-weight: 600; pointer-events: none; }
.mk-select svg { pointer-events: none; }
.mk-select select { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; }

.mk-sync {
    position: relative; padding: 11px 18px; border-radius: 10px; border: none; cursor: pointer; overflow: hidden;
    background: linear-gradient(90deg, #7c3aed, #2563eb, #06b6d4); background-size: 200% auto;
    color: #fff; font: 600 12.5px 'JetBrains Mono', ui-monospace, monospace;
    box-shadow: 0 10px 26px -12px rgba(124,58,237,0.8);
    transition: background-position 0.5s ease, transform 0.15s ease, opacity 0.2s ease;
}
.mk-sync:hover:not(:disabled) { background-position: 100% center; transform: translateY(-1px); }
.mk-sync:disabled { opacity: 0.75; cursor: not-allowed; }
.mk-sync-inner { display: inline-flex; align-items: center; gap: 9px; }

.mk-spinner {
    display: inline-block; width: 14px; height: 14px; border-radius: 50%;
    border: 2px solid rgba(255,255,255,0.3); border-top-color: #fff; animation: mk-spin 0.7s linear infinite;
}

.mk-error {
    display: flex; align-items: center; gap: 8px; padding: 10px 13px; border-radius: 10px;
    color: #fca5a5; background: rgba(248,113,113,0.08); border: 1px solid rgba(248,113,113,0.25);
    font-size: 12.5px; animation: mk-shake 0.4s ease;
}

.mk-loading { display: flex; align-items: center; gap: 10px; padding: 10px 0; color: rgba(226,232,240,0.58); font-size: 13px; }
.mk-loading .mk-spinner { border-color: rgba(167,139,250,0.3); border-top-color: #a78bfa; }

.mk-empty {
    display: flex; flex-direction: column; align-items: center; gap: 12px; padding: 38px 18px; text-align: center;
    animation: mk-in 0.6s cubic-bezier(0.16,1,0.3,1) both;
}
.mk-empty > * { position: relative; z-index: 1; }
.mk-empty p { margin: 0; max-width: 360px; color: rgba(226,232,240,0.55); font-size: 13.5px; line-height: 1.6; }
.mk-empty-icon {
    display: grid; place-items: center; width: 50px; height: 50px; border-radius: 14px;
    color: #a78bfa; background: rgba(124,58,237,0.14); border: 1px solid rgba(124,58,237,0.3);
}

/* ---------- stats ---------- */
.mk-stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; isolation: isolate; }

.mk-stat {
    display: flex; flex-direction: column; justify-content: center; gap: 8px;
    padding: 17px 18px; min-height: 108px; min-width: 0;
    background: linear-gradient(145deg, rgba(255,255,255,0.045), transparent 65%), rgba(17,20,33,0.78);
    animation: mk-in 0.6s cubic-bezier(0.16,1,0.3,1) var(--d, 0ms) both;
    transition: transform 0.22s ease, border-color 0.22s ease, box-shadow 0.22s ease;
}
.mk-stat > * { position: relative; z-index: 1; }
.mk-stat:hover { transform: translateY(-3px); border-color: rgba(167,139,250,0.28); box-shadow: 0 16px 34px -24px rgba(124,58,237,0.75); }
.mk-stat:nth-child(1) { background: linear-gradient(145deg, rgba(167,139,250,0.12), transparent 75%), rgba(17,20,33,0.78); }
.mk-stat:nth-child(2) { background: linear-gradient(145deg, rgba(34,211,238,0.10), transparent 75%), rgba(17,20,33,0.78); }
.mk-stat:nth-child(3) { background: linear-gradient(145deg, rgba(52,211,153,0.09), transparent 75%), rgba(17,20,33,0.78); }
.mk-stat:nth-child(4) { background: linear-gradient(145deg, rgba(251,113,133,0.09), transparent 75%), rgba(17,20,33,0.78); }

.mk-stat-label { color: rgba(255,255,255,0.58); font-size: 12px; line-height: 1.4; }
.mk-stat-value { font-size: clamp(24px, 2.2vw, 30px); font-weight: 700; letter-spacing: -0.03em; font-variant-numeric: tabular-nums; font-family: 'JetBrains Mono', ui-monospace, monospace; }
.mk-stat-value small { font-size: 13px; font-weight: 500; color: rgba(255,255,255,0.4); }
.mk-violet { color: #a78bfa; }
.mk-cyan { color: #22d3ee; }
.mk-green { color: #34d399; }
.mk-rose { color: #fb7185; }

/* ---------- bars ---------- */
.mk-bar { position: relative; display: block; height: 6px; border-radius: 9999px; background: rgba(255,255,255,0.07); }
.mk-bar-empty { background: repeating-linear-gradient(135deg, rgba(251,191,36,0.16) 0 6px, rgba(251,191,36,0.05) 6px 12px); }
.mk-bar-fill { display: block; height: 100%; border-radius: inherit; transition: width 1s cubic-bezier(0.16,1,0.3,1); }
.mk-fill-brand { background: linear-gradient(90deg, #7c3aed, #2563eb, #22d3ee); box-shadow: 0 0 12px -2px rgba(96,165,250,0.7); }
.mk-fill-green { background: linear-gradient(90deg, #059669, #34d399); box-shadow: 0 0 14px -2px rgba(52,211,153,0.6); }
.mk-bar-target {
    position: absolute; top: -4px; bottom: -4px; width: 2px; margin-left: -1px; border-radius: 2px;
    background: #f1f1f3; box-shadow: 0 0 8px rgba(255,255,255,0.7); transition: left 0.3s ease;
}

.mk-stack { position: relative; display: block; height: 10px; border-radius: 9999px; background: rgba(255,255,255,0.07); margin: 10px 0 2px; }
.mk-stack-secured {
    position: absolute; left: 0; top: 0; bottom: 0; border-radius: 9999px 0 0 9999px;
    background: linear-gradient(90deg, #7c3aed, #2563eb, #22d3ee); box-shadow: 0 0 14px -2px rgba(96,165,250,0.7);
    transition: width 1s cubic-bezier(0.16,1,0.3,1);
}
.mk-stack-pending {
    position: absolute; top: 0; bottom: 0;
    background: repeating-linear-gradient(135deg, rgba(167,139,250,0.34) 0 5px, rgba(167,139,250,0.12) 5px 10px);
    transition: left 1s cubic-bezier(0.16,1,0.3,1), width 1s cubic-bezier(0.16,1,0.3,1);
}

/* ---------- section titles ---------- */
.mk-sub { margin: 6px 0 0; color: #8b8fa3; font: 500 12.5px 'JetBrains Mono', ui-monospace, monospace; letter-spacing: 0.02em; }
.mk-sub::before { content: "> "; color: #7c3aed; }

.mk-list { display: flex; flex-direction: column; gap: 14px; }
.mk-state { margin: 0; padding: 6px 0; color: rgba(226,232,240,0.58); font-size: 13.5px; line-height: 1.6; }

/* ---------- course card ---------- */
.mk-card {
    padding: 20px 22px; min-width: 0;
    animation: mk-in 0.6s cubic-bezier(0.16,1,0.3,1) var(--d, 0ms) both;
}
.mk-card > * { position: relative; z-index: 1; }

.mk-card-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 14px; margin-bottom: 16px; }
.mk-card-id { display: flex; align-items: flex-start; gap: 14px; min-width: 0; }
.mk-card-icon {
    display: grid; place-items: center; width: 40px; height: 40px; border-radius: 11px; flex-shrink: 0;
}
.mk-card-icon.is-theory { color: #a78bfa; background: rgba(124,58,237,0.14); border: 1px solid rgba(124,58,237,0.32); }
.mk-card-icon.is-lab { color: #22d3ee; background: rgba(6,182,212,0.12); border: 1px solid rgba(6,182,212,0.3); }

.mk-course-name { margin: 0 0 6px; color: #f5f5f7; font-size: 15px; font-weight: 600; line-height: 1.4; }
.mk-course-code { color: #a78bfa; font: 600 13.5px 'JetBrains Mono', ui-monospace, monospace; }
.mk-meta { margin: 0; color: rgba(255,255,255,0.5); font-size: 12.5px; }

.mk-type { display: inline-block; margin-left: 2px; padding: 2px 9px; border-radius: 9999px; font-size: 11.5px; font-weight: 600; }
.mk-type.is-theory { color: #a78bfa; background: rgba(124,58,237,0.14); border: 1px solid rgba(124,58,237,0.3); }
.mk-type.is-lab { color: #22d3ee; background: rgba(6,182,212,0.12); border: 1px solid rgba(6,182,212,0.3); }

.mk-status {
    flex-shrink: 0; padding: 5px 11px; border-radius: 9999px; font-size: 11px; font-weight: 600; text-transform: capitalize;
    color: #c4b5fd; background: rgba(124,58,237,0.1); border: 1px solid rgba(167,139,250,0.25);
}
.mk-status-target_achieved, .mk-status-target_achieved_so_far { color: #6ee7b7; background: rgba(52,211,153,0.08); border-color: rgba(52,211,153,0.3); }
.mk-status-target_unreachable, .mk-status-target_missed { color: #fda4af; background: rgba(251,113,133,0.08); border-color: rgba(251,113,133,0.3); }

/* ---------- components ---------- */
.mk-components { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
.mk-comp {
    display: flex; flex-direction: column; gap: 10px; padding: 13px 14px; min-width: 0; border-radius: 12px;
    background: rgba(255,255,255,0.025); border: 1px solid rgba(255,255,255,0.07);
    transition: transform 0.2s ease, border-color 0.2s ease;
}
.mk-comp:hover { transform: translateY(-2px); border-color: rgba(167,139,250,0.3); }
.mk-comp-top { display: flex; flex-direction: column; gap: 3px; }
.mk-comp-name { color: rgba(255,255,255,0.8); font-size: 12px; text-transform: capitalize; overflow-wrap: anywhere; }
.mk-comp-max { color: rgba(255,255,255,0.35); font-size: 11px; }
.mk-comp-score { color: #22d3ee; font: 700 20px 'JetBrains Mono', ui-monospace, monospace; }
.mk-comp-score small { color: rgba(255,255,255,0.4); font-size: 12px; font-weight: 500; }
.mk-pending { display: inline-flex; align-items: center; gap: 6px; color: #fbbf24; font-size: 13px; font-weight: 600; }

/* lab total tile (4th tile in the components grid) */
.mk-comp-total {
    background: linear-gradient(145deg, rgba(52,211,153,0.10), transparent 75%), rgba(255,255,255,0.025);
    border-color: rgba(52,211,153,0.28);
}
.mk-comp-total:hover { border-color: rgba(52,211,153,0.5); }
.mk-comp-total .mk-comp-name { display: inline-flex; align-items: center; gap: 5px; color: #6ee7b7; }
.mk-comp-total .mk-comp-score { color: #34d399; }

/* ---------- target ---------- */
.mk-target {
    display: grid; grid-template-columns: minmax(180px, 0.7fr) minmax(0, 1.8fr); gap: 24px; align-items: start;
    margin-top: 18px; padding-top: 16px; border-top: 1px solid rgba(255,255,255,0.07);
}
.mk-target-input { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; }
.mk-label { color: #8b8fa3; font: 11.5px 'JetBrains Mono', ui-monospace, monospace; text-transform: lowercase; }
.mk-label::before { content: "> "; color: #7c3aed; }

.mk-input {
    width: 120px; padding: 10px 12px; border-radius: 10px; outline: none;
    background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.09);
    color: #f1f1f3; font: 14px 'Inter', sans-serif;
    appearance: textfield; -moz-appearance: textfield;
    transition: border-color 0.2s ease, box-shadow 0.2s ease, background 0.2s ease;
}
.mk-input::-webkit-inner-spin-button, .mk-input::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }
.mk-input:focus { border-color: #7c3aed; background: rgba(124,58,237,0.06); box-shadow: 0 0 0 3px rgba(124,58,237,0.18); }

.mk-save-line { min-height: 16px; font-size: 12px; }
.mk-s-saving { color: #60a5fa; }
.mk-s-saved { color: #34d399; }
.mk-s-error { color: #fca5a5; }

.mk-analysis { display: flex; flex-direction: column; gap: 10px; min-width: 0; }

.mk-progress { padding: 12px 14px; border-radius: 12px; background: rgba(255,255,255,0.025); border: 1px solid rgba(255,255,255,0.07); }
.mk-progress-top { display: flex; align-items: center; justify-content: space-between; gap: 10px; color: rgba(226,232,240,0.6); font-size: 12px; }
.mk-progress-top span { display: inline-flex; align-items: center; gap: 6px; }
.mk-progress-top svg { color: #a78bfa; }
.mk-progress-top b { color: #f5f5f7; font: 600 13px 'JetBrains Mono', monospace; }
.mk-progress-top small { color: rgba(255,255,255,0.4); font-size: 11px; font-weight: 400; font-family: 'Inter', sans-serif; }
.mk-progress-legend { display: flex; flex-wrap: wrap; gap: 6px 16px; margin-top: 8px; color: rgba(226,232,240,0.45); font-size: 11px; }
.mk-progress-legend span { display: inline-flex; align-items: center; gap: 6px; }
.mk-lg { display: inline-block; width: 10px; height: 10px; border-radius: 3px; }
.mk-lg-secured { background: linear-gradient(90deg, #7c3aed, #22d3ee); }
.mk-lg-pending { background: repeating-linear-gradient(135deg, rgba(167,139,250,0.55) 0 3px, rgba(167,139,250,0.2) 3px 6px); }
.mk-lg-target { width: 2px; border-radius: 1px; background: #f1f1f3; }

.mk-verdict { margin: 0; padding: 9px 13px; border-radius: 10px; font-size: 12.5px; line-height: 1.5; }
.mk-verdict b { font-weight: 700; }
.mk-ok { color: #6ee7b7; background: rgba(52,211,153,0.08); border: 1px solid rgba(52,211,153,0.25); }
.mk-bad { color: #fca5a5; background: rgba(248,113,113,0.08); border: 1px solid rgba(248,113,113,0.25); }
.mk-warn { color: #fcd34d; background: rgba(251,191,36,0.08); border: 1px solid rgba(251,191,36,0.25); }

.mk-progress-meta { display: flex; flex-wrap: wrap; gap: 8px 20px; color: rgba(255,255,255,0.48); font-size: 12px; }

/* ---------- responsive ---------- */
@media (max-width: 1100px) {
    .mk-components { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .mk-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}

@media (max-width: 700px) {
    .mk-target { grid-template-columns: 1fr; gap: 14px; }
    .mk-card-head { flex-direction: column; }
    .mk-hero { padding: 18px 16px; }
    .mk-title { font-size: 22px; }
    .mk-hero-actions { width: 100%; }
    .mk-sync { flex: 1; }
}

@media (max-width: 480px) {
    .mk-components { grid-template-columns: 1fr 1fr; }
    .mk-card { padding: 15px; }
    .mk-stats { gap: 9px; }
    .mk-stat { min-height: 96px; padding: 13px; }
}

@media (prefers-reduced-motion: reduce) {
    .mk-hero, .mk-stat, .mk-card, .mk-empty, .mk-toast, .mk-error, .mk-spinner { animation: none; }
    .mk-bar-fill, .mk-stack-secured, .mk-stack-pending, .mk-bar-target { transition: none; }
    .mk-stat:hover, .mk-comp:hover, .mk-sync:hover:not(:disabled) { transform: none; }
}
`;

export default MarksTab;