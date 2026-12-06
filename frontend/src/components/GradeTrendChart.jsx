import { useMemo, useState } from "react";
import {
    ResponsiveContainer,
    ComposedChart,
    Area,
    Line,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip
} from "recharts";
import { TrendingUp, TrendingDown, Minus, Award } from "lucide-react";

const semesterOrder = {
    Monsoon: 1,
    Winter: 2,
    Summer: 3
};

const SERIES = [
    { key: "sgpa", name: "SGPA", color: "#a78bfa" },
    { key: "cgpa", name: "CGPA", color: "#38bdf8" }
];

const ChartTip = ({ active, payload, label }) => {
    if (!active || !payload?.length) return null;

    // Area + Line share a dataKey, so keep one row per series.
    const seen = new Set();
    const rows = payload.filter((item) => {
        if (seen.has(item.dataKey)) return false;
        seen.add(item.dataKey);
        return true;
    });

    return (
        <div className="gc-tip">
            <p className="gc-tip-label">{label}</p>
            {rows.map((item) => (
                <p className="gc-tip-row" key={item.dataKey}>
                    <span
                        className="gc-dot"
                        style={{ background: item.stroke || item.color }}
                    />
                    <span>{item.name}</span>
                    <b>{Number(item.value).toFixed(2)}</b>
                </p>
            ))}
        </div>
    );
};

const GradeTrendChart = ({ gradeSheets = [] }) => {
    const [visible, setVisible] = useState({ sgpa: true, cgpa: true });

    // Prepare semester-wise data
    const chartData = useMemo(
        () =>
            gradeSheets
                .flatMap((sheet) =>
                    (sheet.semesters || []).map((semester) => {
                        const startYear = Number(
                            sheet.academicYear?.split("-")[0]
                        );

                        return {
                            academicYear: sheet.academicYear,
                            semester: semester.semester,
                            sgpa: Number(semester.sgpa),
                            cgpa: Number(semester.cgpa),
                            sortKey:
                                startYear * 10 +
                                (semesterOrder[semester.semester] || 0)
                        };
                    })
                )
                .filter(
                    (item) =>
                        Number.isFinite(item.sgpa) &&
                        Number.isFinite(item.cgpa) &&
                        item.sgpa >= 0 &&
                        item.sgpa <= 10 &&
                        item.cgpa >= 0 &&
                        item.cgpa <= 10
                )
                .sort((a, b) => a.sortKey - b.sortKey)
                .map((item) => {
                    const startYear = item.academicYear?.split("-")[0];

                    return {
                        ...item,
                        label: `${item.semester} '${startYear?.slice(-2)}`
                    };
                }),
        [gradeSheets]
    );

    const toggle = (key) =>
        setVisible((previous) => {
            const next = { ...previous, [key]: !previous[key] };
            // Never allow both lines to be hidden.
            return next.sgpa || next.cgpa ? next : previous;
        });

    if (chartData.length === 0) {
        return (
            <section className="gc-card gc-empty spot">
                <span className="gc-empty-icon">
                    <TrendingUp size={22} />
                </span>
                <p>
                    Sync your grade sheet to view your academic
                    performance trend.
                </p>
                <style>{styles}</style>
            </section>
        );
    }

    const last = chartData[chartData.length - 1];
    const previous = chartData[chartData.length - 2];
    const best = chartData.reduce((a, b) => (b.sgpa > a.sgpa ? b : a));
    const delta = previous ? last.sgpa - previous.sgpa : null;

    const DeltaIcon =
        delta === null || Math.abs(delta) < 0.005
            ? Minus
            : delta > 0
                ? TrendingUp
                : TrendingDown;

    const deltaTone =
        delta === null || Math.abs(delta) < 0.005
            ? "flat"
            : delta > 0
                ? "up"
                : "down";

    return (
        <section className="gc-card spot">
            <div className="gc-head">
                <div>
                    <p className="gc-eyebrow">// performance</p>
                    <h3 className="gc-title">Academic Performance</h3>
                    <p className="gc-sub">Semester-wise SGPA and CGPA</p>
                </div>

                <div className="gc-legend" role="group" aria-label="Toggle series">
                    {SERIES.map((series) => (
                        <button
                            key={series.key}
                            type="button"
                            className={`gc-legend-btn ${visible[series.key] ? "is-on" : ""}`}
                            onClick={() => toggle(series.key)}
                            aria-pressed={visible[series.key]}
                        >
                            <span
                                className="gc-dot"
                                style={{ background: series.color }}
                            />
                            {series.name}
                        </button>
                    ))}
                </div>
            </div>

            <div className="gc-chips">
                <span className="gc-chip">
                    <Award size={14} />
                    Best SGPA
                    <b>{best.sgpa.toFixed(2)}</b>
                    <small>{best.label}</small>
                </span>

                <span className={`gc-chip gc-delta gc-${deltaTone}`}>
                    <DeltaIcon size={14} />
                    Latest change
                    <b>
                        {delta === null
                            ? "—"
                            : `${delta > 0 ? "+" : ""}${delta.toFixed(2)}`}
                    </b>
                </span>
            </div>

            <div className="gc-plot">
                <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart
                        data={chartData}
                        margin={{ top: 12, right: 24, left: -14, bottom: 6 }}
                    >
                        <defs>
                            <linearGradient id="gcFillS" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="#a78bfa" stopOpacity={0.32} />
                                <stop offset="100%" stopColor="#a78bfa" stopOpacity={0} />
                            </linearGradient>
                            <linearGradient id="gcFillC" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="#38bdf8" stopOpacity={0.22} />
                                <stop offset="100%" stopColor="#38bdf8" stopOpacity={0} />
                            </linearGradient>
                        </defs>

                        <CartesianGrid
                            stroke="rgba(167,139,250,0.14)"
                            strokeDasharray="3 6"
                            vertical={false}
                        />

                        <XAxis
                            dataKey="label"
                            tick={{ fill: "#8b8fa3", fontSize: 10.5 }}
                            axisLine={false}
                            tickLine={false}
                            tickMargin={12}
                            interval={0}
                            padding={{ left: 30, right: 40 }}
                            height={36}
                        />

                        <YAxis
                            domain={[0, 10]}
                            ticks={[0, 2, 4, 6, 8, 10]}
                            tick={{ fill: "#8b8fa3", fontSize: 11 }}
                            axisLine={false}
                            tickLine={false}
                        />

                        <Tooltip
                            content={<ChartTip />}
                            cursor={{
                                stroke: "rgba(196,181,253,0.35)",
                                strokeDasharray: "4 4"
                            }}
                        />

                        <Area
                            type="monotone"
                            dataKey="sgpa"
                            name="SGPA"
                            stroke="none"
                            fill="url(#gcFillS)"
                            hide={!visible.sgpa}
                            isAnimationActive
                            animationDuration={900}
                        />

                        <Area
                            type="monotone"
                            dataKey="cgpa"
                            name="CGPA"
                            stroke="none"
                            fill="url(#gcFillC)"
                            hide={!visible.cgpa}
                            isAnimationActive
                            animationDuration={900}
                        />

                        <Line
                            type="monotone"
                            dataKey="sgpa"
                            name="SGPA"
                            stroke="#a78bfa"
                            strokeWidth={2.5}
                            hide={!visible.sgpa}
                            dot={{ r: 4, fill: "#a78bfa", strokeWidth: 0 }}
                            activeDot={{ r: 6, stroke: "#0b0d17", strokeWidth: 2 }}
                            animationDuration={900}
                        />

                        <Line
                            type="monotone"
                            dataKey="cgpa"
                            name="CGPA"
                            stroke="#38bdf8"
                            strokeWidth={2.5}
                            hide={!visible.cgpa}
                            dot={{ r: 4, fill: "#38bdf8", strokeWidth: 0 }}
                            activeDot={{ r: 6, stroke: "#0b0d17", strokeWidth: 2 }}
                            animationDuration={900}
                        />
                    </ComposedChart>
                </ResponsiveContainer>
            </div>

            <style>{styles}</style>
        </section>
    );
};

const styles = `
.gc-card {
    padding: 20px 22px 14px;
    margin-top: 0;
    min-width: 0;
    font-family: 'Inter', 'Helvetica Neue', sans-serif;
}
.gc-card > * { position: relative; z-index: 1; }

.gc-head {
    display: flex; align-items: flex-start; justify-content: space-between;
    gap: 14px; flex-wrap: wrap; margin-bottom: 14px;
}
.gc-eyebrow {
    margin: 0 0 6px; color: #7c3aed; font-size: 11.5px;
    font-family: 'JetBrains Mono', ui-monospace, monospace; letter-spacing: 0.02em;
}
.gc-title { margin: 0; color: #f5f5f7; font-size: 17px; font-weight: 650; letter-spacing: -0.01em; }
.gc-sub { margin: 5px 0 0; color: rgba(226,232,240,0.5); font-size: 12px; }

.gc-legend { display: flex; gap: 8px; }
.gc-legend-btn {
    display: inline-flex; align-items: center; gap: 8px;
    padding: 7px 12px; border-radius: 9px; cursor: pointer;
    background: rgba(255,255,255,0.03);
    border: 1px solid rgba(255,255,255,0.09);
    color: rgba(226,232,240,0.45);
    font-family: 'Inter', sans-serif; font-size: 12px; font-weight: 500;
    transition: background 0.2s ease, color 0.2s ease, border-color 0.2s ease, transform 0.15s ease;
}
.gc-legend-btn:hover { transform: translateY(-1px); color: #f1f1f3; }
.gc-legend-btn.is-on {
    color: #f1f1f3; background: rgba(124,58,237,0.14); border-color: rgba(167,139,250,0.4);
}
.gc-legend-btn:not(.is-on) .gc-dot { opacity: 0.35; }

.gc-dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; }

.gc-chips { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 10px; }
.gc-chip {
    display: inline-flex; align-items: center; gap: 8px;
    padding: 7px 12px; border-radius: 9px;
    background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.08);
    color: rgba(226,232,240,0.62); font-size: 12px;
}
.gc-chip svg { color: #a78bfa; }
.gc-chip b { color: #f5f5f7; font-family: 'JetBrains Mono', ui-monospace, monospace; font-weight: 600; }
.gc-chip small { color: rgba(226,232,240,0.4); font-size: 11px; }
.gc-up svg, .gc-up b { color: #34d399; }
.gc-down svg, .gc-down b { color: #fb7185; }
.gc-flat svg { color: #8b8fa3; }

.gc-plot { width: 100%; height: 270px; min-height: 270px; }

.gc-tip {
    padding: 10px 12px; border-radius: 10px; min-width: 140px;
    background: rgba(17,20,33,0.96); border: 1px solid rgba(167,139,250,0.3);
    box-shadow: 0 16px 36px -14px rgba(0,0,0,0.8), 0 0 30px -14px rgba(124,58,237,0.6);
    font-family: 'Inter', sans-serif;
}
.gc-tip-label { margin: 0 0 7px; color: #c4b5fd; font-size: 12px; font-weight: 600; }
.gc-tip-row {
    display: flex; align-items: center; gap: 8px; margin: 4px 0 0;
    color: rgba(226,232,240,0.7); font-size: 12px;
}
.gc-tip-row b { margin-left: auto; color: #f5f5f7; font-family: 'JetBrains Mono', monospace; }

.gc-empty {
    display: flex; flex-direction: column; align-items: center; gap: 12px;
    padding: 34px 18px; text-align: center;
}
.gc-empty p { margin: 0; max-width: 340px; color: rgba(226,232,240,0.5); font-size: 13px; line-height: 1.6; }
.gc-empty-icon {
    display: grid; place-items: center; width: 48px; height: 48px; border-radius: 13px;
    color: #a78bfa; background: rgba(124,58,237,0.14); border: 1px solid rgba(124,58,237,0.3);
}

@media (max-width: 640px) {
    .gc-card { padding: 16px 14px 10px; }
    .gc-plot { height: 230px; min-height: 230px; }
}
`;

export default GradeTrendChart;
