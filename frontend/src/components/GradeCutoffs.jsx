import { useEffect, useState } from "react";
import api from "../services/api";

const box = { background: "#12121c", border: "1px solid #2a2a40", borderRadius: 12, padding: 20, marginTop: 24, color: "#e5e7eb", fontFamily: "Inter, system-ui, sans-serif", fontSize: 14, lineHeight: 1.6, display: "flex", flexDirection: "column", gap: 12 };
const field = { background: "#0b0b14", border: "1px solid #2a2a40", borderRadius: 8, padding: "8px 10px", color: "inherit", maxWidth: "100%" };
const button = { ...field, background: "#7c3aed", cursor: "pointer" };
const row = { display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" };

export default function GradeCutoffs() {
    const [mine, setMine] = useState([]);
    const [pick, setPick] = useState("");
    const [marks, setMarks] = useState("");
    const [code, setCode] = useState("");
    const [terms, setTerms] = useState(null);
    const [message, setMessage] = useState("");

    useEffect(() => {
        api.get("/marks/cutoffs/mine")
            .then((res) => setMine(res.data.data))
            .catch((error) => setMessage(`Could not load your courses (error ${error.response?.status ?? "network"}).`));
    }, []);

    const course = pick === "" ? null : mine[Number(pick)];

    const share = async () => {
        try {
            await api.post("/marks/cutoffs", { ...course, marks: marks === "" ? null : Number(marks) });
            setMessage("Shared anonymously. Thank you!");
        } catch (error) {
            setMessage(error.response?.data?.message || "Could not share. Try again.");
        }
    };

    const search = async () => {
        try {
            const res = await api.get("/marks/cutoffs", { params: { courseCode: code } });
            setTerms(res.data.data);
        } catch {
            setMessage("Could not search. Try again.");
        }
    };

    return (
        <section style={box}>
            <h3 style={{ margin: 0, fontSize: 20 }}>Safe score guide</h3>
            <p style={{ margin: 0, color: "#9ca3af" }}>Past marks and grades shared by students. Rough idea only; cutoffs change every term.</p>
            <div style={row}>
                <input style={field} placeholder="Course code" value={code} onChange={(e) => setCode(e.target.value)} />
                <button style={button} onClick={search}>Search</button>
            </div>
            {terms?.length === 0 && <p>Not enough reports yet (at least 3 per term are needed).</p>}
            {terms?.map((t) => (
                <div key={t.term} style={{ overflowX: "auto", marginBottom: 12 }}>
                    <strong>{t.term}</strong> ({t.count} reports)
                    <table style={{ width: "100%", textAlign: "left" }}>
                        <thead><tr><th>Grade</th><th>Safe score</th><th>Lowest seen</th><th>Students</th></tr></thead>
                        <tbody>
                            {t.grades.map((g) => (
                                <tr key={g.grade}><td>{g.grade}</td><td>{g.safe}</td><td>{g.lowest}</td><td>{g.students}</td></tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            ))}
            <h4 style={{ margin: "8px 0 0", fontSize: 16 }}>Share your result</h4>
            <div style={row}>
                <select style={field} value={pick} onChange={(e) => { setPick(e.target.value); setMarks(""); setMessage(""); }}>
                    <option value="">Pick a graded course</option>
                    {mine.map((c, i) => (
                        <option key={i} value={i}>{c.courseCode} {c.courseName}, {c.semester} {c.academicYear}: {c.grade}</option>
                    ))}
                </select>
                {course && (course.syncedTotal === null ? (
                    <input style={{ ...field, width: 170 }} type="number" min="0" max="100" placeholder="Total out of 100" value={marks} onChange={(e) => setMarks(e.target.value)} />
                ) : <span>Synced total: {course.syncedTotal}/100</span>)}
                <button style={button} disabled={!course || (course.syncedTotal === null && marks === "")} onClick={share}>Share</button>
            </div>
            {message && <p role="status">{message}</p>}
        </section>
    );
}
