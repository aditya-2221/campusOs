
import { useCallback, useEffect, useMemo, useState } from "react";
import {
    getMarks,
    getMarksTargets,
    syncMarks,
    updateMarksTarget
} from "../services/marksService";

const SEMESTERS = ["Monsoon", "Winter", "Summer"];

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

    const renderCourse = (course) => {
        const isTheory =
            course.courseType?.trim().toLowerCase() === "theory";

        const progress = course.progress || {};
        const target = course.target;
        const targetValue = getTarget(course.courseCode);

        return (
            <article className="marks-card spot" key={course.courseCode}>
                <div className="marks-course-head">
                    <div>
                        <h3 className="course-name">
                            <span className="course-code">
                                {course.courseCode}
                            </span>
                            {" - "}
                            {course.courseName}
                        </h3>

                        <p className="meta-line">
                            {course.category || "Course"} · {course.ltp || "L-T-P N/A"}
                            {" · "}
                            <span className={`type-pill ${isTheory ? "pill-theory" : "pill-lab"}`}>
                                {course.courseType}
                            </span>
                        </p>
                    </div>

                    {isTheory && target && (
                        <span className={`marks-status marks-${target.status}`}>
                            {target.status.replaceAll("_", " ")}
                        </span>
                    )}
                </div>

                {course.error ? (
                    <p className="state-text">
                        Marks extraction failed: {course.error}
                    </p>
                ) : (
                    <>
                        <div className="marks-components">
                            {course.components?.map((component) => (
                                <div className="marks-component" key={component.name}>
                                    <div>
                                        <span className="marks-component-name">
                                            {component.name.replaceAll("_", " ")}
                                        </span>
                                        <span className="marks-component-max">
                                            Out of {formatMarks(component.fullMarks)}
                                        </span>
                                    </div>

                                    {component.status === "published" ? (
                                        <strong className="tone-cyan">
                                            {formatMarks(component.obtainedMarks)}
                                            <small> / {formatMarks(component.fullMarks)}</small>
                                        </strong>
                                    ) : (
                                        <span className="marks-pending">
                                            Pending
                                        </span>
                                    )}
                                </div>
                            ))}
                        </div>

                        {isTheory ? (
                            <div className="marks-target-area">
                                <div className="marks-target-input">
                                    <label className="field-label" htmlFor={`marks-target-${course.courseCode}`}>
                                        Target marks (out of 100)
                                    </label>

                                    <input
                                        id={`marks-target-${course.courseCode}`}
                                        className="field-input target-input"
                                        type="number"
                                        min="0"
                                        max="100"
                                        step="1"
                                        defaultValue={targetValue}
                                        key={`${selectedSemester}-${course.courseCode}-${targetValue}`}
                                        onBlur={(event) => {
                                            const value = event.target.value;
                                            if (value !== "") {
                                                saveTarget(course.courseCode, value);
                                            }
                                        }}
                                    />

                                    <span className="save-line">
                                        {saving[course.courseCode] === "saving" && (
                                            <span className="s-saving">Saving...</span>
                                        )}
                                        {saving[course.courseCode] === "saved" && (
                                            <span className="s-saved">Saved</span>
                                        )}
                                        {saving[course.courseCode] === "error" && (
                                            <span className="s-error">Save failed</span>
                                        )}
                                    </span>
                                </div>

                                <div className="marks-analysis">
                                    {target?.status === "target_possible" && (
                                        <p className="verdict verdict-ok">
                                            You need <b>{formatMarks(target.remainingRequired)}</b> out of{" "}
                                            <b>{formatMarks(target.pendingMaxMarks)}</b> remaining marks
                                            ({formatMarks(target.requiredPendingPercentage)}%) to reach your target.
                                        </p>
                                    )}

                                    {target?.status === "target_achieved_so_far" && (
                                        <p className="verdict verdict-ok">
                                            Target already secured with published marks. Pending components can improve your final score.
                                        </p>
                                    )}

                                    {target?.status === "target_unreachable" && (
                                        <p className="verdict verdict-bad">
                                            This target is no longer achievable with the remaining components.
                                        </p>
                                    )}

                                    {target?.status === "target_achieved" && (
                                        <p className="verdict verdict-ok">
                                            Final score: {formatMarks(target.finalMarks)}/100. Target achieved.
                                        </p>
                                    )}

                                    {target?.status === "target_missed" && (
                                        <p className="verdict verdict-bad">
                                            Final score: {formatMarks(target.finalMarks)}/100. Target not achieved.
                                        </p>
                                    )}

                                    {target?.status === "calculation_unavailable" && (
                                        <p className="verdict verdict-warn">
                                            {target.reason || "Target calculation is currently unavailable."}
                                        </p>
                                    )}

                                    {progress.status === "in_progress" && (
                                        <div className="marks-progress-meta">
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
                        ) : (
                            <p className="state-text marks-no-target">
                                Marks target is available for theory courses only.
                            </p>
                        )}
                    </>
                )}
            </article>
        );
    };

    return (
        <section className="marks-section">
            <div className="att-head">
                <h2 className="section-title">
                    <span className="hash">#</span> Marks Overview
                </h2>

                <div className="att-actions">
                    <div className="sem-pill">
                        <span className="sem-label">{selectedSemester}</span>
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
                    </div>

                    <button
                        type="button"
                        className="submit-btn submit-inline"
                        onClick={handleSync}
                        disabled={syncing}
                    >
                        <span className="submit-btn-inner">
                            {syncing ? (
                                <>
                                    <span className="spinner" />
                                    Syncing...
                                </>
                            ) : (
                                <>$ sync --marks</>
                            )}
                        </span>
                    </button>
                </div>
            </div>

            <p className="marks-year-label">
                Academic Year: {academicYear}
            </p>

            {message && <div className="note-banner" role="status">✓ {message}</div>}
            {error && <div className="error-banner" role="alert">⚠ {error}</div>}

            {loading ? (
                <div className="loading-line">
                    <span className="spinner" />
                    Loading marks...
                </div>
            ) : !currentRecord ? (
                <section className="panel">
                    <div className="panel-body">
                        <p className="state-text">
                            No marks found for {selectedSemester}. Sync your ARK marks to get started.
                        </p>
                    </div>
                </section>
            ) : (
                <>
                    <div className="marks-summary-grid">
                        <div className="stat spot">
                            <span className="stat-label">Total Courses</span>
                            <span className="stat-value tone-violet">{summary.courses}</span>
                        </div>
                        <div className="stat spot">
                            <span className="stat-label">Theory Courses</span>
                            <span className="stat-value tone-cyan">{summary.theory}</span>
                        </div>
                        <div className="stat spot">
                            <span className="stat-label">Published Marks</span>
                            <span className="stat-value tone-green">
                                {formatMarks(summary.secured)}
                                <small> / {formatMarks(summary.evaluated)}</small>
                            </span>
                        </div>
                        <div className="stat spot">
                            <span className="stat-label">Pending Components</span>
                            <span className="stat-value tone-rose">{summary.pending}</span>
                        </div>
                    </div>

                    <h3 className="sub-title">Theory Courses</h3>
                    {theoryCourses.length ? (
                        <div className="marks-list">
                            {theoryCourses.map(renderCourse)}
                        </div>
                    ) : (
                        <p className="state-text">No theory courses found for this semester.</p>
                    )}

                    {practicalCourses.length > 0 && (
                        <>
                            <h3 className="sub-title marks-practical-title">
                                Practical / Laboratory Courses
                            </h3>
                            <div className="marks-list">
                                {practicalCourses.map(renderCourse)}
                            </div>
                        </>
                    )}

                    <p className="marks-sync-time">
                        Last synced: {currentRecord.syncedAt
                            ? new Date(currentRecord.syncedAt).toLocaleString("en-IN")
                            : "Not available"}
                    </p>
                </>
            )}
        </section>
    );
};

export default MarksTab;
