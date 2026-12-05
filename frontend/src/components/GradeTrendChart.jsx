
import {
    ResponsiveContainer,
    LineChart,
    Line,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip
} from "recharts";

const semesterOrder = {
    Monsoon: 1,
    Winter: 2,
    Summer: 3
};

const GradeTrendChart = ({ gradeSheets = [] }) => {
    // Prepare semester-wise data
    const chartData = gradeSheets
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
        });

    // Dynamic width based on available semester records
    const chartWidth = Math.min(
        1000,
        Math.max(360, chartData.length * 220)
    );

    if (chartData.length === 0) {
        return (
            <div style={{
                padding: "28px 16px",
                marginTop: "20px",
                textAlign: "center",
                color: "#94a3b8",
                fontSize: "13px",
                background: "rgba(15, 23, 42, 0.55)",
                border: "1px solid rgba(148, 163, 184, 0.12)",
                borderRadius: "14px"
            }}>
                Sync your grade sheet to view your academic performance trend.
            </div>
        );
    }


    return (
        <section style={{
            width: "fit-content",
            maxWidth: "100%",
            boxSizing: "border-box",
            background: "rgba(15, 23, 42, 0.55)",
            border: "1px solid rgba(148, 163, 184, 0.12)",
            borderRadius: "14px",
            padding: "20px",
            marginTop: "20px",
            overflow: "hidden"
        }}>

            {/* Header */}
            <div style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "12px",
                marginBottom: "18px"
            }}>
                <div>
                    <h3 style={{
                        color: "#e2e8f0",
                        fontSize: "15px",
                        fontWeight: 600,
                        margin: 0
                    }}>
                        Academic Performance
                    </h3>

                    <p style={{
                        color: "#94a3b8",
                        fontSize: "12px",
                        margin: "5px 0 0"
                    }}>
                        Semester-wise SGPA and CGPA
                    </p>
                </div>

                {/* Legend */}
                <div style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "16px",
                    fontSize: "12px",
                    color: "#cbd5e1"
                }}>
                    <span style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "6px"
                    }}>
                        <span style={{
                            width: "8px",
                            height: "8px",
                            borderRadius: "50%",
                            background: "#a78bfa"
                        }} />
                        SGPA
                    </span>

                    <span style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "6px"
                    }}>
                        <span style={{
                            width: "8px",
                            height: "8px",
                            borderRadius: "50%",
                            background: "#38bdf8"
                        }} />
                        CGPA
                    </span>
                </div>
            </div>

            {/* Dynamic Chart */}
            <div style={{
                width: `${chartWidth}px`,
                maxWidth: "100%",
                height: "260px",
                minHeight: "260px"
            }}>
                <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                        data={chartData}
                        margin={{
                            top: 12,
                            right: 30,
                            left: -12,
                            bottom: 8
                        }}
                    >
                        <CartesianGrid
                            stroke="#273244"
                            strokeDasharray="3 5"
                            vertical={false}
                        />

                        <XAxis
                            dataKey="label"
                            tick={{
                                fill: "#94a3b8",
                                fontSize: 10
                            }}
                            axisLine={false}
                            tickLine={false}
                            tickMargin={12}
                            interval={0}
                            padding={{
                                left: 35,
                                right: 45
                            }}
                            height={35}
                        />

                        <YAxis
                            domain={[0, 10]}
                            ticks={[0, 2, 4, 6, 8, 10]}
                            tick={{
                                fill: "#94a3b8",
                                fontSize: 11
                            }}
                            axisLine={false}
                            tickLine={false}
                        />

                        <Tooltip
                            contentStyle={{
                                background: "#111827",
                                border: "1px solid #334155",
                                borderRadius: "10px",
                                color: "#e2e8f0",
                                fontSize: "12px"
                            }}
                            labelStyle={{
                                color: "#cbd5e1",
                                marginBottom: "6px"
                            }}
                            formatter={(value, name) => [
                                Number(value).toFixed(2),
                                name
                            ]}
                        />

                        {/* SGPA */}
                        <Line
                            type="monotone"
                            dataKey="sgpa"
                            name="SGPA"
                            stroke="#a78bfa"
                            strokeWidth={2.5}
                            dot={{
                                r: 4,
                                fill: "#a78bfa",
                                strokeWidth: 0
                            }}
                            activeDot={{ r: 6 }}
                        />

                        {/* CGPA */}
                        <Line
                            type="monotone"
                            dataKey="cgpa"
                            name="CGPA"
                            stroke="#38bdf8"
                            strokeWidth={2.5}
                            dot={{
                                r: 4,
                                fill: "#38bdf8",
                                strokeWidth: 0
                            }}
                            activeDot={{ r: 6 }}
                        />

                    </LineChart>
                </ResponsiveContainer>
            </div>
        </section>
    );

};

export default GradeTrendChart;
