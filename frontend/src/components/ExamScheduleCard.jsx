import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarCheck,
  Pencil,
  Plus,
  Trash2,
  Upload,
} from "lucide-react";

import ExamReviewModal from "./ExamReviewModal";
import {
  deleteExamSchedule,
  getMyExamSchedule,
  saveExamEntries,
  uploadExamSchedule,
} from "../services/examScheduleService";

const ALLOWED_TYPES = ["application/pdf", "image/jpeg", "image/png"];
const MAX_FILE_SIZE = 10 * 1024 * 1024;

// "2026-12-15" -> local Date at midnight (no time-zone shift).
const parseLocalDate = (value) => {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
};

const daysUntil = (value) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  return Math.round((parseLocalDate(value) - today) / 86400000);
};

const countdownLabel = (days) => {
  if (days < 0) return "Done";
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  return `in ${days} days`;
};

const countdownTone = (days) => {
  if (days < 0) return "done";
  if (days <= 2) return "urgent";
  if (days <= 7) return "soon";
  return "later";
};

const formatDate = (value) =>
  parseLocalDate(value).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });

// 14:30 -> "2:30 PM"
const formatTime = (time) => {
  if (!time) return "";

  const [h, m] = time.split(":").map(Number);
  const hour = ((h + 11) % 12) + 1;

  return `${hour}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
};

const formatRange = (exam) =>
  exam.endTime
    ? `${formatTime(exam.startTime)} – ${formatTime(exam.endTime)}`
    : formatTime(exam.startTime);

const ExamScheduleCard = () => {
  const [schedule, setSchedule] = useState(null);
  const [loading, setLoading] = useState(true);

  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalEntries, setModalEntries] = useState([]);
  const [modalTitle, setModalTitle] = useState("");

  const [showCompleted, setShowCompleted] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const fileRef = useRef(null);

  const load = useCallback(async () => {
    try {
      const response = await getMyExamSchedule();
      setSchedule(response.schedule || null);
    } catch (err) {
      console.error("Failed to load exam schedule:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Auto-dismiss messages.
  useEffect(() => {
    if (!notice && !error) return undefined;

    const timer = setTimeout(() => {
      setNotice("");
      setError("");
    }, 4000);

    return () => clearTimeout(timer);
  }, [notice, error]);

  const entries = useMemo(
    () => schedule?.entries || [],
    [schedule]
  );

  const { upcoming, completed } = useMemo(() => {
    const withDays = entries.map((exam) => ({
      ...exam,
      days: daysUntil(exam.date),
    }));

    return {
      upcoming: withDays.filter((exam) => exam.days >= 0),
      completed: withDays.filter((exam) => exam.days < 0),
    };
  }, [entries]);

  const nextExam = upcoming[0];
  const hasEntries = entries.length > 0;

  const openEditor = () => {
    setModalEntries(entries.map((entry) => ({ ...entry })));
    setModalTitle(schedule?.title || "");
    setModalOpen(true);
  };

  const handleUpload = async (event) => {
    const input = event.target;
    const file = input.files?.[0];

    if (!file) return;

    if (!ALLOWED_TYPES.includes(file.type)) {
      setError("Please upload a PDF, JPG or PNG file.");
      input.value = "";
      return;
    }

    if (file.size > MAX_FILE_SIZE) {
      setError("File size must be less than 10 MB.");
      input.value = "";
      return;
    }

    try {
      setUploading(true);
      setError("");

      const response = await uploadExamSchedule(file);

      setModalEntries(response.preview || []);
      setModalTitle(response.title || "");
      setModalOpen(true);
    } catch (err) {
      console.error("Exam schedule upload failed:", err);
      setError(
        err.response?.data?.message || "Failed to process exam schedule."
      );
    } finally {
      setUploading(false);
      input.value = "";
    }
  };

  const handleSave = async (editedEntries, title) => {
    try {
      setSaving(true);
      setError("");

      await saveExamEntries(editedEntries, title);

      setModalOpen(false);
      setNotice("Exam schedule saved.");
      await load();
    } catch (err) {
      console.error("Failed to save exam schedule:", err);
      setError(
        err.response?.data?.message || "Failed to save exam schedule."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    try {
      await deleteExamSchedule();
      setSchedule(null);
      setConfirmDelete(false);
      setNotice("Exam schedule removed.");
    } catch (err) {
      console.error("Failed to delete exam schedule:", err);
      setError(
        err.response?.data?.message || "Failed to delete exam schedule."
      );
      setConfirmDelete(false);
    }
  };

  const renderRow = (exam) => (
    <div
      className={`ex-item ex-${countdownTone(exam.days)}`}
      key={exam._id || `${exam.date}-${exam.startTime}-${exam.subject}`}
    >
      <div className="ex-item-date">
        <b>{formatDate(exam.date)}</b>
        <small>{formatRange(exam)}</small>
      </div>

      <div className="ex-item-main">
        <b>{exam.subject}</b>
        <small>
          {[exam.subjectCode, exam.venue].filter(Boolean).join(" · ") ||
            "Venue not specified"}
        </small>
      </div>

      <span className="ex-chip">{countdownLabel(exam.days)}</span>
    </div>
  );

  return (
    <section
      className="panel spot ex-card"
      style={{ animationDelay: "220ms" }}
    >
      <div className="panel-head">
        <h3 className="panel-title">
          <CalendarCheck size={17} />
          Exam Schedule
        </h3>

        <span className="panel-tag">
          {schedule?.title ||
            (hasEntries
              ? `${upcoming.length} upcoming`
              : "Not added")}
        </span>
      </div>

      <div className="panel-body">
        {loading && (
          <div className="loading-line">
            <span className="spinner" />
            Loading exam schedule...
          </div>
        )}

        {!loading && !hasEntries && !uploading && (
          <div className="dropzone">
            <span className="dropzone-icon">
              <Upload size={22} />
            </span>

            <p className="dropzone-title">Add your exam schedule</p>

            <p className="dropzone-text">
              Upload the exam timetable PDF or photo and see every
              exam with a countdown.
            </p>

            <div className="ex-actions ex-actions-center">
              <button
                type="button"
                className="ghost-btn"
                onClick={() => fileRef.current?.click()}
              >
                Upload exam schedule
              </button>

              <button
                type="button"
                className="ghost-btn"
                onClick={openEditor}
              >
                Add manually
              </button>
            </div>
          </div>
        )}

        {uploading && (
          <div className="loading-line">
            <span className="spinner" />
            Gemini is reading your exam schedule...
          </div>
        )}

        {!loading && hasEntries && !uploading && (
          <>
            {nextExam && (
              <div className="ex-next">
                <span>Next exam</span>
                <b>{nextExam.subject}</b>
                <small>
                  {formatDate(nextExam.date)} ·{" "}
                  {countdownLabel(nextExam.days)}
                </small>
              </div>
            )}

            {upcoming.length > 0 ? (
              <div className="ex-list">{upcoming.map(renderRow)}</div>
            ) : (
              <p className="state-text">All exams are completed. 🎉</p>
            )}

            {completed.length > 0 && (
              <>
                <button
                  type="button"
                  className="ex-link"
                  onClick={() => setShowCompleted((value) => !value)}
                >
                  {showCompleted ? "Hide" : "Show"} completed (
                  {completed.length})
                </button>

                {showCompleted && (
                  <div className="ex-list">
                    {completed.map(renderRow)}
                  </div>
                )}
              </>
            )}

            <div className="ex-actions">
              <button
                type="button"
                className="ghost-btn"
                onClick={openEditor}
              >
                <Pencil size={13} /> Edit
              </button>

              <button
                type="button"
                className="ghost-btn"
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
              >
                <Plus size={13} /> Replace
              </button>

              {confirmDelete ? (
                <>
                  <button
                    type="button"
                    className="ghost-btn ex-danger"
                    onClick={handleDelete}
                  >
                    Confirm delete
                  </button>
                  <button
                    type="button"
                    className="ghost-btn"
                    onClick={() => setConfirmDelete(false)}
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="ghost-btn ex-danger"
                  onClick={() => setConfirmDelete(true)}
                >
                  <Trash2 size={13} /> Remove
                </button>
              )}
            </div>
          </>
        )}

        {error && (
          <p className="ex-msg ex-msg-error" role="alert">
            {error}
          </p>
        )}

        {notice && (
          <p className="ex-msg ex-msg-ok" role="status">
            {notice}
          </p>
        )}

        <input
          ref={fileRef}
          type="file"
          accept=".pdf,.jpg,.jpeg,.png"
          hidden
          onChange={handleUpload}
        />
      </div>

      <ExamReviewModal
        isOpen={modalOpen}
        title={modalTitle}
        entries={modalEntries}
        onSave={handleSave}
        onCancel={() => setModalOpen(false)}
        saving={saving}
      />

      <style>{styles}</style>
    </section>
  );
};

const styles = `
.ex-card .ghost-btn { display: inline-flex; align-items: center; gap: 6px; }

.ex-next {
    display: flex; flex-direction: column; gap: 4px; margin-bottom: 12px; padding: 13px 15px; border-radius: 13px;
    background: linear-gradient(145deg, rgba(124,58,237,0.16), transparent 80%), rgba(255,255,255,0.025);
    border: 1px solid rgba(167,139,250,0.28);
    font-family: 'Inter', 'Helvetica Neue', sans-serif;
}
.ex-next span { color: #c4b5fd; font: 11px 'JetBrains Mono', ui-monospace, monospace; }
.ex-next b { color: #f5f5f7; font-size: 15px; font-weight: 650; }
.ex-next small { color: rgba(226,232,240,0.6); font-size: 12.5px; }

.ex-list { display: flex; flex-direction: column; }
.ex-item {
    display: grid; grid-template-columns: 132px minmax(0, 1fr) auto; align-items: center; gap: 14px;
    padding: 12px 0; border-bottom: 1px solid rgba(255,255,255,0.05);
    font-family: 'Inter', 'Helvetica Neue', sans-serif;
}
.ex-item:last-child { border-bottom: 0; }
.ex-item-date, .ex-item-main { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.ex-item-date b { color: #c4b5fd; font: 600 12.5px 'JetBrains Mono', ui-monospace, monospace; }
.ex-item-main b { color: #f5f5f7; font-size: 13.5px; font-weight: 600; }
.ex-item small { color: rgba(226,232,240,0.5); font-size: 12px; }
.ex-item-main small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.ex-chip { padding: 3px 11px; border-radius: 9999px; font-size: 11.5px; font-weight: 600; white-space: nowrap; }
.ex-urgent .ex-chip { color: #fda4af; background: rgba(251,113,133,0.12); border: 1px solid rgba(251,113,133,0.3); }
.ex-soon .ex-chip { color: #fcd34d; background: rgba(251,191,36,0.12); border: 1px solid rgba(251,191,36,0.3); }
.ex-later .ex-chip { color: #93c5fd; background: rgba(37,99,235,0.14); border: 1px solid rgba(96,165,250,0.35); }
.ex-done { opacity: 0.55; }
.ex-done .ex-chip { color: rgba(226,232,240,0.6); background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.1); }

.ex-link { align-self: flex-start; margin: 8px 0 0; padding: 0; cursor: pointer; color: #a78bfa; background: none; border: 0; font: 12.5px 'Inter', sans-serif; }
.ex-link:hover { color: #c4b5fd; }

.ex-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; }
.ex-actions-center { justify-content: center; margin-top: 6px; }
.ex-danger { color: #fda4af; }

.ex-msg { margin: 12px 0 0; font: 12.5px 'Inter', sans-serif; }
.ex-msg-error { color: #fca5a5; }
.ex-msg-ok { color: #6ee7b7; }

@media (max-width: 640px) {
    .ex-item { grid-template-columns: minmax(0, 1fr) auto; row-gap: 6px; }
    .ex-item-date { grid-column: 1 / -1; flex-direction: row; gap: 10px; align-items: baseline; }
}
`;

export default ExamScheduleCard;
