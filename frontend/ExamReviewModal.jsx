import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertTriangle,
  CalendarCheck,
  Check,
  Plus,
  Trash2,
  X,
} from "lucide-react";

const NO_ENTRIES = [];

const emptyExam = () => ({
  date: "",
  subject: "",
  subjectCode: "",
  startTime: "09:00",
  endTime: "",
  venue: "",
});

const isInvalid = (exam) =>
  !exam.date ||
  !exam.subject.trim() ||
  !exam.startTime ||
  (exam.endTime && exam.endTime <= exam.startTime);

// Two exams clash when they fall on the same day at overlapping times.
const clashes = (a, b) => {
  if (!a.date || a.date !== b.date || !a.startTime || !b.startTime) {
    return false;
  }

  const aEnd = a.endTime || a.startTime;
  const bEnd = b.endTime || b.startTime;

  return a.startTime <= bEnd && b.startTime <= aEnd;
};

const ExamReviewModal = ({
  isOpen,
  title = "",
  info = null,
  entries = NO_ENTRIES,
  onSave,
  onCancel,
  saving = false,
}) => {
  const [rows, setRows] = useState([]);
  const [examTitle, setExamTitle] = useState("");
  const [showInvalid, setShowInvalid] = useState(false);

  useEffect(() => {
    if (!isOpen) return;

    setRows(
      entries.length
        ? entries.map((entry) => ({ ...emptyExam(), ...entry }))
        : [emptyExam()]
    );
    setExamTitle(title || "");
    setShowInvalid(false);
  }, [isOpen, entries, title]);

  useEffect(() => {
    if (!isOpen) return undefined;

    const onKey = (event) => {
      if (event.key === "Escape" && !saving) onCancel();
    };

    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [isOpen, saving, onCancel]);

  const clashSet = useMemo(() => {
    const set = new Set();

    for (let i = 0; i < rows.length; i += 1) {
      for (let j = i + 1; j < rows.length; j += 1) {
        if (clashes(rows[i], rows[j])) {
          set.add(i);
          set.add(j);
        }
      }
    }

    return set;
  }, [rows]);

  if (!isOpen) return null;

  const update = (index, field, value) =>
    setRows((current) =>
      current.map((row, i) =>
        i === index ? { ...row, [field]: value } : row
      )
    );

  const remove = (index) =>
    setRows((current) => current.filter((_, i) => i !== index));

  const add = () => setRows((current) => [...current, emptyExam()]);

  const invalidCount = rows.filter(isInvalid).length;

  const handleSave = () => {
    if (rows.length === 0 || invalidCount > 0) {
      setShowInvalid(true);
      return;
    }

    onSave(
      rows.map((row) => ({
        date: row.date,
        subject: row.subject.trim(),
        subjectCode: row.subjectCode.trim(),
        startTime: row.startTime,
        endTime: row.endTime || "",
        venue: row.venue.trim(),
      })),
      examTitle.trim()
    );
  };

  const modal = (
    <div
      className="ex-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Review exam schedule"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onCancel();
      }}
    >
      <div className="ex-modal">
        <header className="ex-header">
          <span className="ex-header-icon">
            <CalendarCheck size={22} />
          </span>

          <div className="ex-header-text">
            <p className="ex-eyebrow">// exam-schedule</p>
            <h2 className="ex-title">Review your exams</h2>
            <p className="ex-sub">
              Check each date and time against your official schedule,
              fix anything that looks wrong, then save.
            </p>
          </div>

          <button
            type="button"
            className="ex-close"
            onClick={onCancel}
            disabled={saving}
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </header>

        <div className="ex-toolbar">
          <label className="ex-title-field">
            <span>Exam name</span>
            <input
              type="text"
              value={examTitle}
              maxLength={120}
              placeholder="e.g. Mid-Semester Examination"
              onChange={(event) => setExamTitle(event.target.value)}
            />
          </label>

          <span className="ex-count">
            {rows.length} {rows.length === 1 ? "exam" : "exams"}
          </span>
        </div>

        {info?.filtered && (
          <div className="ex-info" role="status">
            <Check size={15} />
            <span>
            Showing {rows.length} {rows.length === 1 ? "exam" : "exams"} for
            your {info.courseCount} registered{" "}
            {info.courseCount === 1 ? "course" : "courses"}.
            {info.missingCourses.length > 0 && (
              <>
                {" "}
                No exam found for{" "}
                <b>
                  {info.missingCourses
                    .map((course) => course.courseCode)
                    .join(", ")}
                </b>
                . Add it manually below if it is missing.
              </>
            )}
            </span>
          </div>
        )}

        {info && !info.filtered && (
          <div className="ex-warn" role="status">
            <AlertTriangle size={15} />
            <span>
              No registered courses found, so every exam in the file is shown.
              Sync your ARK courses to filter automatically.
            </span>
          </div>
        )}

        {showInvalid && invalidCount > 0 && (
          <div className="ex-alert" role="alert">
            <AlertTriangle size={15} />
            {invalidCount} {invalidCount === 1 ? "exam needs" : "exams need"} a
            date, a subject and a valid time (end must be after start).
          </div>
        )}

        {clashSet.size > 0 && (
          <div className="ex-warn" role="status">
            <AlertTriangle size={15} />
            Some exams are on the same day at overlapping times. Please
            confirm they are correct.
          </div>
        )}

        <div className="ex-body">
          {rows.map((row, index) => {
            const bad = showInvalid && isInvalid(row);

            return (
              <div
                className={`ex-row ${bad ? "is-bad" : ""} ${
                  clashSet.has(index) ? "is-clash" : ""
                }`}
                key={index}
              >
                <label className="ex-f ex-f-date">
                  <span>Date</span>
                  <input
                    type="date"
                    value={row.date}
                    onChange={(e) => update(index, "date", e.target.value)}
                  />
                </label>

                <label className="ex-f ex-f-time">
                  <span>Start</span>
                  <input
                    type="time"
                    value={row.startTime}
                    onChange={(e) => update(index, "startTime", e.target.value)}
                  />
                </label>

                <label className="ex-f ex-f-time">
                  <span>End (optional)</span>
                  <input
                    type="time"
                    value={row.endTime}
                    onChange={(e) => update(index, "endTime", e.target.value)}
                  />
                </label>

                <label className="ex-f ex-f-code">
                  <span>Code</span>
                  <input
                    type="text"
                    value={row.subjectCode}
                    placeholder="MCC101"
                    onChange={(e) => update(index, "subjectCode", e.target.value)}
                  />
                </label>

                <label className="ex-f ex-f-subject">
                  <span>Subject</span>
                  <input
                    type="text"
                    value={row.subject}
                    placeholder="Subject name"
                    onChange={(e) => update(index, "subject", e.target.value)}
                  />
                </label>

                <label className="ex-f ex-f-venue">
                  <span>Venue</span>
                  <input
                    type="text"
                    value={row.venue}
                    placeholder="Hall / room"
                    onChange={(e) => update(index, "venue", e.target.value)}
                  />
                </label>

                <button
                  type="button"
                  className="ex-del"
                  onClick={() => remove(index)}
                  aria-label="Remove exam"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            );
          })}

          <button type="button" className="ex-add" onClick={add}>
            <Plus size={15} /> Add exam
          </button>
        </div>

        <footer className="ex-footer">
          <button
            type="button"
            className="ex-btn ex-btn-ghost"
            onClick={onCancel}
            disabled={saving}
          >
            Cancel
          </button>

          <button
            type="button"
            className="ex-btn ex-btn-primary"
            onClick={handleSave}
            disabled={saving || rows.length === 0}
          >
            {saving ? (
              <>
                <span className="ex-spin" /> Saving...
              </>
            ) : (
              <>
                <Check size={15} /> Save exam schedule
              </>
            )}
          </button>
        </footer>
      </div>

      <style>{styles}</style>
    </div>
  );

  return createPortal(modal, document.body);
};

const styles = `
@keyframes ex-fade { from { opacity: 0; } to { opacity: 1; } }
@keyframes ex-pop { from { opacity: 0; transform: translateY(20px) scale(0.97); } to { opacity: 1; transform: none; } }
@keyframes ex-spin { to { transform: rotate(360deg); } }

.ex-overlay {
    position: fixed; inset: 0; z-index: 100;
    display: flex; align-items: center; justify-content: center; padding: 24px;
    background: radial-gradient(circle at 50% 20%, rgba(124,58,237,0.18), transparent 60%), rgba(5,6,12,0.76);
    backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px);
    animation: ex-fade 0.25s ease both;
    font-family: 'Inter', 'Helvetica Neue', sans-serif;
}
.ex-overlay *, .ex-overlay *::before, .ex-overlay *::after { box-sizing: border-box; }

.ex-modal {
    display: flex; flex-direction: column; width: min(1040px, 100%); max-height: min(90vh, 820px);
    border-radius: 20px; overflow: hidden; color: #f1f1f3;
    background:
        radial-gradient(circle at 0% 0%, rgba(124,58,237,0.16), transparent 45%),
        radial-gradient(circle at 100% 100%, rgba(6,182,212,0.08), transparent 50%),
        #0f1220;
    border: 1px solid rgba(167,139,250,0.22);
    box-shadow: 0 40px 90px -30px rgba(0,0,0,0.9), 0 0 70px -30px rgba(124,58,237,0.6);
    animation: ex-pop 0.4s cubic-bezier(0.16,1,0.3,1) both;
}

.ex-header { display: flex; align-items: flex-start; gap: 16px; padding: 20px 24px 14px; border-bottom: 1px solid rgba(255,255,255,0.07); }
.ex-header-icon {
    display: grid; place-items: center; width: 46px; height: 46px; flex-shrink: 0; border-radius: 13px;
    color: #c4b5fd; background: rgba(124,58,237,0.16); border: 1px solid rgba(124,58,237,0.4);
    box-shadow: 0 0 26px -8px rgba(124,58,237,0.8);
}
.ex-header-text { flex: 1; min-width: 0; }
.ex-eyebrow { margin: 0 0 6px; color: #7c3aed; font: 11.5px 'JetBrains Mono', ui-monospace, monospace; }
.ex-title { margin: 0; color: #f5f5f7; font-size: 22px; font-weight: 700; letter-spacing: -0.02em; }
.ex-sub { margin: 6px 0 0; color: rgba(226,232,240,0.5); font-size: 12.5px; line-height: 1.55; }
.ex-close {
    display: grid; place-items: center; width: 34px; height: 34px; border-radius: 10px; cursor: pointer;
    color: rgba(226,232,240,0.6); background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.09);
}
.ex-close:hover:not(:disabled) { color: #fff; border-color: rgba(167,139,250,0.4); }

.ex-toolbar { display: flex; align-items: flex-end; justify-content: space-between; gap: 14px; padding: 14px 24px 6px; flex-wrap: wrap; }
.ex-title-field { display: flex; flex-direction: column; gap: 6px; flex: 1 1 280px; max-width: 420px; }
.ex-title-field span, .ex-f span { color: rgba(226,232,240,0.45); font-size: 11px; }
.ex-count { color: #c4b5fd; font: 12px 'JetBrains Mono', ui-monospace, monospace; }

.ex-overlay input {
    width: 100%; padding: 9px 11px; border-radius: 9px; outline: none;
    background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.1);
    color: #f1f1f3; font: 13px 'Inter', sans-serif; color-scheme: dark;
    transition: border-color 0.2s ease, box-shadow 0.2s ease;
}
.ex-overlay input:focus { border-color: #7c3aed; box-shadow: 0 0 0 3px rgba(124,58,237,0.2); }

.ex-alert, .ex-warn, .ex-info {
    display: flex; align-items: center; gap: 8px; margin: 8px 24px 0; padding: 9px 12px; border-radius: 10px; font-size: 12.5px;
}
.ex-alert { color: #fca5a5; background: rgba(248,113,113,0.08); border: 1px solid rgba(248,113,113,0.25); }
.ex-info { color: #6ee7b7; background: rgba(52,211,153,0.08); border: 1px solid rgba(52,211,153,0.25); }
.ex-info svg, .ex-warn svg, .ex-alert svg { flex-shrink: 0; }
.ex-warn { color: #fcd34d; background: rgba(251,191,36,0.08); border: 1px solid rgba(251,191,36,0.25); }

.ex-body { flex: 1; overflow-y: auto; padding: 12px 24px 8px; display: flex; flex-direction: column; gap: 10px; }

.ex-row {
    display: grid; align-items: end; gap: 10px;
    grid-template-columns: 150px 105px 120px 100px minmax(0, 1.6fr) minmax(0, 1fr) 36px;
    padding: 12px; border-radius: 13px;
    background: rgba(255,255,255,0.025); border: 1px solid rgba(255,255,255,0.07);
}
.ex-row.is-clash { border-color: rgba(251,191,36,0.4); }
.ex-row.is-bad { border-color: rgba(248,113,113,0.55); background: rgba(248,113,113,0.05); }
.ex-f { display: flex; flex-direction: column; gap: 6px; min-width: 0; }

.ex-del {
    display: grid; place-items: center; width: 36px; height: 36px; border-radius: 9px; cursor: pointer;
    color: #fda4af; background: rgba(251,113,133,0.08); border: 1px solid rgba(251,113,133,0.25);
}
.ex-del:hover { background: rgba(251,113,133,0.16); }

.ex-add {
    display: inline-flex; align-items: center; justify-content: center; gap: 8px; padding: 11px; border-radius: 12px; cursor: pointer;
    color: #c4b5fd; background: rgba(124,58,237,0.08); border: 1px dashed rgba(167,139,250,0.4);
    font: 600 13px 'Inter', sans-serif;
}
.ex-add:hover { background: rgba(124,58,237,0.14); }

.ex-footer { display: flex; justify-content: flex-end; gap: 10px; padding: 14px 24px; border-top: 1px solid rgba(255,255,255,0.07); }
.ex-btn {
    display: inline-flex; align-items: center; gap: 8px; padding: 10px 18px; border-radius: 10px; cursor: pointer;
    font: 600 13px 'Inter', sans-serif; border: 1px solid transparent; transition: transform 0.15s ease, opacity 0.2s ease;
}
.ex-btn:disabled { opacity: 0.6; cursor: not-allowed; }
.ex-btn:hover:not(:disabled) { transform: translateY(-1px); }
.ex-btn-ghost { color: rgba(226,232,240,0.75); background: rgba(255,255,255,0.04); border-color: rgba(255,255,255,0.1); }
.ex-btn-primary { color: #fff; background: linear-gradient(135deg, #7c3aed, #2563eb); box-shadow: 0 10px 26px -12px rgba(124,58,237,0.9); }
.ex-spin { width: 14px; height: 14px; border-radius: 50%; border: 2px solid rgba(255,255,255,0.3); border-top-color: #fff; animation: ex-spin 0.7s linear infinite; }

@media (max-width: 900px) {
    .ex-row { grid-template-columns: 1fr 1fr; }
    .ex-f-subject, .ex-f-venue { grid-column: 1 / -1; }
    .ex-del { grid-column: 1 / -1; width: 100%; }
    .ex-overlay { padding: 12px; }
}
@media (prefers-reduced-motion: reduce) {
    .ex-overlay, .ex-modal { animation: none; }
    .ex-spin { animation-duration: 1.6s; }
}
`;

export default ExamReviewModal;
