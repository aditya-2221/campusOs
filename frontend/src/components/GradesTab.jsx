
import { useCallback, useEffect, useMemo, useState } from "react";

import {
    getGradeSheets,
    getRegisteredCourses,
    syncGradeSheet
} from "../services/gradeSheetService";

import GradeTrendChart from "./GradeTrendChart";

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

        try {
            const result = await syncGradeSheet(setProgress);

            setNotice(
                result?.message ||
                "Grade sheet synced successfully."
            );

            await loadData();
        } catch (err) {
            setError(
                err.response?.data?.message ||
                err.message ||
                "Grade-sheet sync failed."
            );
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

    return (
        <section className="att-section grades-module">

            {/* HEADER */}
            <div className="grades-heading-row">
                <div>
                    <h2 className="section-title">
                        <span className="hash">#</span> Grade Analytics
                    </h2>

                    <p className="grades-subtitle">
                        Your academic results and credit-weighted
                        grade prediction.
                    </p>
                </div>

                <button
                    type="button"
                    className="submit-btn submit-inline"
                    onClick={handleSync}
                    disabled={syncing}
                >
                    <span className="submit-btn-inner">
                        {syncing
                            ? "Syncing grades..."
                            : "$ sync --grades"}
                    </span>
                </button>
            </div>

            {progress && (
                <div className="grades-message">
                    {progress}
                </div>
            )}

            {notice && (
                <div className="note-banner" role="status">
                    ✓ {notice}
                </div>
            )}

            {error && (
                <div className="error-banner" role="alert">
                    ⚠ {error}
                </div>
            )}

            {/* SUMMARY CARDS */}
            <div className="grades-stats-grid">
                <article className="grades-stat-card">
                    <span>Latest SGPA</span>
                    <strong>
                        {formatGpa(
                            Number(latestSemester?.sgpa)
                        )}
                    </strong>
                    <small>
                        {latestSemester
                            ? `${latestSemester.semester} · ${latestSemester.academicYear}`
                            : "No synced result"}
                    </small>
                </article>

                <article className="grades-stat-card">
                    <span>Latest CGPA</span>
                    <strong>
                        {formatGpa(
                            Number(latestSemester?.cgpa)
                        )}
                    </strong>
                    <small>As reported by ARK</small>
                </article>

                <article className="grades-stat-card">
                    <span>Completed credits</span>
                    <strong>
                        {historicalTotals.credits || 0}
                    </strong>
                    <small>
                        Before {selectedSemester} {academicYear}
                    </small>
                </article>
            </div>
            <GradeTrendChart gradeSheets={gradeSheets} />
            {/* GRADE SHEET HISTORY */}
            <section className="panel grades-panel">
                <div className="panel-head grades-panel-head">
                    <h3 className="panel-title">
                        Semester Grade Sheet
                    </h3>

                    <span className="panel-tag">
                        ARK synced
                    </span>
                </div>

                {loading ? (
                    <div className="panel-body">
                        <p className="state-text">
                            Loading grade history...
                        </p>
                    </div>
                ) : semesters.length === 0 ? (
                    <div className="panel-body">
                        <p className="state-text">
                            No grade sheet found yet. Open your
                            ARK grade sheet page and sync it to
                            import your results.
                        </p>
                    </div>
                ) : (
                    <div className="grades-history-list">
                        {[...semesters]
                            .sort(
                                (a, b) =>
                                    semesterPosition(
                                        b.academicYear,
                                        b.semester
                                    ) -
                                    semesterPosition(
                                        a.academicYear,
                                        a.semester
                                    )
                            )
                            .map((semester) => (
                                <details
                                    className="grades-semester"
                                    key={`${semester.academicYear}-${semester.semester}`}
                                >
                                    <summary>
                                        <span>
                                            <b>{semester.semester}</b>
                                            <small>
                                                {semester.academicYear}
                                            </small>
                                        </span>

                                        <span className="grades-summary-values">
                                            <span>
                                                SGPA{" "}
                                                <b>
                                                    {formatGpa(
                                                        Number(semester.sgpa)
                                                    )}
                                                </b>
                                            </span>

                                            <span>
                                                CGPA{" "}
                                                <b>
                                                    {formatGpa(
                                                        Number(semester.cgpa)
                                                    )}
                                                </b>
                                            </span>
                                        </span>
                                    </summary>

                                    <div className="grades-table-wrap">
                                        <table className="grades-table">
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
                                                                <b>
                                                                    {course.courseCode}
                                                                </b>
                                                                <small>
                                                                    {course.courseName}
                                                                </small>
                                                            </td>

                                                            <td>
                                                                {course.credits}
                                                            </td>

                                                            <td>
                                                                <span className="grade-chip">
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

            {/* GRADE PREDICTOR */}
            <section className="panel grades-panel predictor-panel">
                <div className="panel-head grades-panel-head">
                    <div>
                        <h3 className="panel-title">
                            Grade Predictor
                        </h3>

                        <p className="grades-panel-description">
                            Choose an expected letter grade for
                            each course. Predictions use course
                            credits only.
                        </p>
                    </div>

                    <label className="grades-semester-select">
                        Semester

                        <select
                            value={selectedSemester}
                            onChange={(event) =>
                                setSelectedSemester(event.target.value)
                            }
                        >
                            {SEMESTERS.map((semester) => (
                                <option
                                    key={semester}
                                    value={semester}
                                >
                                    {semester}
                                </option>
                            ))}
                        </select>
                    </label>
                </div>

                {registeredCourses.length === 0 ? (
                    <div className="panel-body">
                        <p className="state-text">
                            No registered courses were found for{" "}
                            {selectedSemester} {academicYear}.
                            Check that the semester's course
                            registration has been synced to CampusOS.
                        </p>
                    </div>
                ) : (
                    <>
                        <div className="grades-predictor-list">
                            {predictionCourses.map((course) => (
                                <div
                                    className="grades-predictor-row"
                                    key={course.courseCode}
                                >
                                    <div>
                                        <b>{course.courseCode}</b>
                                        <span>{course.courseName}</span>
                                    </div>

                                    <span className="grades-credit-count">
                                        {course.credits} cr
                                    </span>

                                    <select
                                        aria-label={`Predicted grade for ${course.courseCode}`}
                                        value={course.grade}
                                        onChange={(event) =>
                                            updateGrade(
                                                course.courseCode,
                                                event.target.value
                                            )
                                        }
                                    >
                                        {GRADES.map((grade) => (
                                            <option
                                                key={grade}
                                                value={grade}
                                            >
                                                {grade} ·{" "}
                                                {GRADE_POINTS[grade]} pts
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            ))}
                        </div>

                        {/* PREDICTION RESULTS */}
                        <div className="grades-prediction-results">
                            <div>
                                <span>Predicted SGPA</span>
                                <strong>
                                    {formatGpa(predictedSgpa)}
                                </strong>
                                <small>
                                    {predictedTotals.credits} semester credits
                                </small>
                            </div>

                            <div>
                                <span>Projected CGPA</span>
                                <strong>
                                    {formatGpa(predictedCgpa)}
                                </strong>
                                <small>
                                    {totalProjectedCredits} total credits
                                </small>
                            </div>

                            <div>
                                <span>Current calculated CGPA</span>
                                <strong>
                                    {formatGpa(actualCgpa)}
                                </strong>
                                <small>
                                    Based on completed course grades
                                </small>
                            </div>
                        </div>

                        <p className="grades-footnote">
                            Projection assumes the selected grades
                            are achieved in every listed course.
                            Historical CGPA is recalculated from
                            the imported course grades.
                        </p>
                    </>
                )}
            </section>

            <div className="grades-scale-note">
                <b>Grade-point scale:</b>{" "}
                A+ = 10 · A = 9 · B+ = 8 · B = 7 ·
                C+ = 6 · C = 5 · D = 4 · F = 0
            </div>

            {/* COMPONENT STYLES */}
            <style>{`
                .grades-module {
                    display: flex;
                    flex-direction: column;
                    gap: 20px;
                }

                .grades-heading-row {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    gap: 16px;
                    flex-wrap: wrap;
                }

                .grades-subtitle,
                .grades-panel-description {
                    margin: 6px 0 0;
                    color: rgba(226,232,240,.56);
                    font: 12px 'Inter',sans-serif;
                    line-height: 1.6;
                }

                .grades-stats-grid {
                    display: grid;
                    grid-template-columns: repeat(3,minmax(0,1fr));
                    gap: 14px;
                }

                .grades-stat-card {
                    min-width: 0;
                    padding: 19px;
                    border: 1px solid rgba(167,139,250,.17);
                    border-radius: 15px;
                    background: linear-gradient(
                        145deg,
                        rgba(30,27,55,.78),
                        rgba(14,22,39,.78)
                    );
                    display: flex;
                    flex-direction: column;
                    gap: 7px;
                }

                .grades-stat-card span,
                .grades-prediction-results span {
                    color: rgba(226,232,240,.58);
                    font: 12px 'Inter',sans-serif;
                }

                .grades-stat-card strong {
                    font: 700 29px 'JetBrains Mono',monospace;
                    color: #c4b5fd;
                }

                .grades-stat-card small {
                    color: rgba(226,232,240,.42);
                    font: 11px 'Inter',sans-serif;
                }

                .grades-panel {
                    overflow: hidden;
                }

                .grades-panel-head {
                    align-items: flex-start;
                }

                .grades-history-list {
                    padding: 0 18px 14px;
                }

                .grades-semester {
                    border-bottom: 1px solid rgba(255,255,255,.07);
                }

                .grades-semester:last-child {
                    border-bottom: 0;
                }

                .grades-semester summary {
                    list-style: none;
                    cursor: pointer;
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    gap: 16px;
                    padding: 16px 3px;
                }

                .grades-semester summary::-webkit-details-marker {
                    display: none;
                }

                .grades-semester summary > span:first-child {
                    display: flex;
                    flex-direction: column;
                    gap: 4px;
                }

                .grades-semester summary b {
                    color: #f1f1f3;
                    font: 600 13px 'Inter',sans-serif;
                }

                .grades-semester summary small {
                    color: rgba(226,232,240,.45);
                    font-size: 11px;
                }

                .grades-summary-values {
                    display: flex;
                    gap: 18px;
                    color: rgba(226,232,240,.52);
                    font: 11px 'Inter',sans-serif;
                }

                .grades-summary-values b {
                    margin-left: 5px;
                    color: #a5f3fc !important;
                }

                .grades-table-wrap {
                    overflow-x: auto;
                    padding: 0 0 14px;
                }

                .grades-table {
                    width: 100%;
                    border-collapse: collapse;
                    font: 12px 'Inter',sans-serif;
                }

                .grades-table th {
                    text-align: left;
                    color: rgba(226,232,240,.45);
                    font-weight: 500;
                    padding: 9px 12px;
                    border-bottom: 1px solid rgba(255,255,255,.08);
                }

                .grades-table td {
                    padding: 11px 12px;
                    color: #d7d8e2;
                    border-bottom: 1px solid rgba(255,255,255,.045);
                }

                .grades-table td:first-child {
                    display: flex;
                    flex-direction: column;
                    gap: 4px;
                }

                .grades-table td small {
                    color: rgba(226,232,240,.45);
                }

                .grade-chip {
                    display: inline-flex;
                    padding: 4px 9px;
                    border-radius: 7px;
                    color: #c4b5fd;
                    background: rgba(124,58,237,.15);
                    border: 1px solid rgba(167,139,250,.25);
                    font-weight: 700;
                }

                .grades-semester-select {
                    display: flex;
                    align-items: center;
                    gap: 9px;
                    color: rgba(226,232,240,.55);
                    font: 11px 'Inter',sans-serif;
                    white-space: nowrap;
                }

                .grades-semester-select select,
                .grades-predictor-row select {
                    border: 1px solid rgba(167,139,250,.28);
                    background: #15172a;
                    color: #e9e7ff;
                    border-radius: 9px;
                    padding: 9px 11px;
                    font: 12px 'Inter',sans-serif;
                }

                .grades-predictor-list {
                    padding: 4px 18px 16px;
                }

                .grades-predictor-row {
                    display: grid;
                    grid-template-columns: minmax(0,1fr) 55px 150px;
                    align-items: center;
                    gap: 14px;
                    padding: 13px 2px;
                    border-bottom: 1px solid rgba(255,255,255,.06);
                }

                .grades-predictor-row > div {
                    display: flex;
                    flex-direction: column;
                    gap: 4px;
                    min-width: 0;
                }

                .grades-predictor-row > div b {
                    color: #e9e7ff;
                    font: 600 12px 'Inter',sans-serif;
                }

                .grades-predictor-row > div span {
                    color: rgba(226,232,240,.48);
                    font: 11px 'Inter',sans-serif;
                    overflow: hidden;
                    text-overflow: ellipsis;
                    white-space: nowrap;
                }

                .grades-credit-count {
                    color: rgba(226,232,240,.55);
                    font: 11px 'JetBrains Mono',monospace;
                }

                .grades-prediction-results {
                    display: grid;
                    grid-template-columns: repeat(3,minmax(0,1fr));
                    gap: 12px;
                    margin: 0 18px 16px;
                }

                .grades-prediction-results > div {
                    display: flex;
                    flex-direction: column;
                    gap: 6px;
                    padding: 15px;
                    border-radius: 12px;
                    background: rgba(124,58,237,.09);
                    border: 1px solid rgba(167,139,250,.18);
                }

                .grades-prediction-results strong {
                    color: #a5f3fc;
                    font: 700 25px 'JetBrains Mono',monospace;
                }

                .grades-prediction-results small {
                    color: rgba(226,232,240,.4);
                    font: 10px 'Inter',sans-serif;
                }

                .grades-footnote,
                .grades-scale-note {
                    color: rgba(226,232,240,.45);
                    font: 11px 'Inter',sans-serif;
                    line-height: 1.6;
                }

                .grades-footnote {
                    margin: 0 18px 18px;
                }

                .grades-scale-note {
                    padding: 12px 15px;
                    border: 1px solid rgba(255,255,255,.07);
                    border-radius: 10px;
                    background: rgba(255,255,255,.025);
                }

                .grades-scale-note b {
                    color: #c4b5fd;
                }

                .grades-message {
                    color: #a5f3fc;
                    font: 11px 'Inter',sans-serif;
                }

                @media(max-width:760px) {
                    .grades-stats-grid,
                    .grades-prediction-results {
                        grid-template-columns: 1fr;
                    }

                    .grades-predictor-row {
                        grid-template-columns: minmax(0,1fr) 45px 125px;
                        gap: 8px;
                    }

                    .grades-semester summary {
                        align-items: flex-start;
                        flex-direction: column;
                    }


                    .grades-chart-panel {
                        background: rgba(15, 23, 42, 0.55);
                        border: 1px solid rgba(148, 163, 184, 0.12);
                        border-radius: 14px;
                        padding: 20px;
                        margin-top: 20px;
                    }

                    .grades-chart-header {
                        display: flex;
                        align-items: center;
                        justify-content: space-between;
                        gap: 12px;
                        margin-bottom: 18px;
                        flex-wrap: wrap;
                    }

                    .grades-chart-header h3 {
                        color: #e2e8f0;
                        font-size: 15px;
                        font-weight: 600;
                        margin: 0;
                    }

                    .grades-chart-header p {
                        color: #94a3b8;
                        font-size: 12px;
                        margin: 5px 0 0;
                    }

                    .grades-chart-legend {
                        display: flex;
                        gap: 16px;
                        color: #cbd5e1;
                        font-size: 12px;
                    }

                    .grades-chart-legend span {
                        display: flex;
                        align-items: center;
                        gap: 6px;
                    }

                    .legend-dot {
                        width: 8px;
                        height: 8px;
                        border-radius: 50%;
                    }

                    .sgpa-dot {
                        background: #a78bfa;
                    }

                    .cgpa-dot {
                        background: #38bdf8;
                    }

                    .grades-chart-container {
                        width: 100%;
                        height: 260px;
                    }

                    .grades-chart-empty {
                        padding: 35px 16px;
                        margin-top: 20px;
                        text-align: center;
                        color: #94a3b8;
                        font-size: 13px;
                        background: rgba(15, 23, 42, 0.55);
                        border: 1px solid rgba(148, 163, 184, 0.12);
                        border-radius: 14px;
                    }

                    @media (max-width: 640px) {
                        .grades-chart-panel {
                            padding: 14px;
                        }

                        .grades-chart-container {
                            height: 230px;
                        }
                    }

                }

            `}</style>
        </section>
    );
}
