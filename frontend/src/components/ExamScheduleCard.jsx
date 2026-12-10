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
  const [modalInfo, setModalInfo] = useState(null);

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
    setModalInfo(null);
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
      setModalInfo({
        filtered: Boolean(response.filtered),
        courseCount: response.registeredCourseCount || 0,
        missingCourses: response.missingCourses || [],
      });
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

  const tiles = showCompleted ? [...upcoming, ...completed] : upcoming;

  const renderTile = (exam, index) => (
    <div
      className={`exb-tile exb-${countdownTone(exam.days)} ${
        index === 0 && exam.days >= 0 ? "is-next" : ""
      }`}
      key={exam._id || `${exam.date}-${exam.startTime}-${exam.subject}`}
    >
      <div className="exb-tile-top">
        <span className="exb-date">{formatDate(exam.date)}</span>
        <span className="exb-chip">{countdownLabel(exam.days)}</span>
      </div>

      <b className="exb-subject" title={exam.subject}>
        {exam.subject}
      </b>

      <small className="exb-meta">
        {[exam.subjectCode, formatRange(exam), exam.venue]
          .filter(Boolean)
          .join(" · ")}
      </small>
    </div>
  );

  return (
    <section className="exb spot" aria-label="Exam schedule">
      <div className="exb-head">
        <h3 className="exb-title">
          <CalendarCheck size={17} />
          Exam Schedule
          {schedule?.title && (
            <span className="exb-tag">{schedule.title}</span>
          )}
        </h3>

        {!loading && hasEntries && !uploading && (
          <div className="exb-actions">
            {completed.length > 0 && (
              <button
                type="button"
                className="exb-btn"
                onClick={() => setShowCompleted((value) => !value)}
              >
                {showCompleted ? "Hide" : "Show"} completed (
                {completed.length})
              </button>
            )}

            <button type="button" className="exb-btn" onClick={openEditor}>
              <Pencil size={13} /> Edit
            </button>

            <button
              type="button"
              className="exb-btn"
              onClick={() => fileRef.current?.click()}
            >
              <Plus size={13} /> Replace
            </button>

            {confirmDelete ? (
              <>
                <button
                  type="button"
                  className="exb-btn exb-danger"
                  onClick={handleDelete}
                >
                  Confirm delete
                </button>
                <button
                  type="button"
                  className="exb-btn"
                  onClick={() => setConfirmDelete(false)}
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                type="button"
                className="exb-btn exb-danger"
                onClick={() => setConfirmDelete(true)}
                aria-label="Remove exam schedule"
              >
                <Trash2 size={13} />
              </button>
            )}
          </div>
        )}
      </div>

      {loading && (
        <div className="exb-line">
          <span className="exb-spin" />
          Loading exam schedule...
        </div>
      )}

      {uploading && (
        <div className="exb-line">
          <span className="exb-spin" />
          Gemini is reading your exam schedule...
        </div>
      )}

      {!loading && !hasEntries && !uploading && (
        <div className="exb-empty">
          <p>
            <Upload size={16} />
            Add your exam schedule to see every exam with a countdown.
          </p>

          <div className="exb-actions">
            <button
              type="button"
              className="exb-btn exb-primary"
              onClick={() => fileRef.current?.click()}
            >
              Upload exam schedule
            </button>

            <button type="button" className="exb-btn" onClick={openEditor}>
              Add manually
            </button>
          </div>
        </div>
      )}

      {!loading && hasEntries && !uploading && (
        <>
          {tiles.length > 0 ? (
            <div className="exb-scroll">{tiles.map(renderTile)}</div>
          ) : (
            <p className="exb-line">All exams are completed. 🎉</p>
          )}
        </>
      )}

      {error && (
        <p className="exb-msg exb-msg-error" role="alert">
          {error}
        </p>
      )}

      {notice && (
        <p className="exb-msg exb-msg-ok" role="status">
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

      <ExamReviewModal
        isOpen={modalOpen}
        title={modalTitle}
        info={modalInfo}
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
@keyframes exb-spin { to { transform: rotate(360deg); } }

.exb {
    position: relative; margin: 4px 0 22px; padding: 16px 18px 14px; border-radius: 16px;
    background:
        radial-gradient(circle at 0% 0%, rgba(124,58,237,0.14), transparent 55%),
        rgba(255,255,255,0.025);
    border: 1px solid rgba(167,139,250,0.22);
    font-family: 'Inter', 'Helvetica Neue', sans-serif;
    min-width: 0;
}
.exb-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 12px; }
.exb-title { display: flex; align-items: center; gap: 10px; margin: 0; color: #f5f5f7; font-size: 15.5px; font-weight: 600; }
.exb-title svg { color: #a78bfa; }
.exb-tag {
    padding: 3px 10px; border-radius: 9999px; color: #c4b5fd; font-size: 11.5px; font-weight: 500;
    background: rgba(124,58,237,0.12); border: 1px solid rgba(124,58,237,0.3);
}

.exb-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.exb-btn {
    display: inline-flex; align-items: center; gap: 6px; padding: 7px 12px; border-radius: 9px; cursor: pointer;
    color: rgba(226,232,240,0.75); background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.1);
    font: 500 12px 'Inter', sans-serif; transition: transform 0.15s ease, border-color 0.2s ease, color 0.2s ease;
}
.exb-btn:hover { transform: translateY(-1px); color: #fff; border-color: rgba(167,139,250,0.45); }
.exb-primary { color: #fff; background: linear-gradient(135deg, #7c3aed, #2563eb); border-color: transparent; }
.exb-danger { color: #fda4af; }

.exb-scroll {
    display: flex; gap: 12px; overflow-x: auto; padding: 2px 2px 8px; scroll-snap-type: x proximity;
    scrollbar-width: thin; scrollbar-color: rgba(167,139,250,0.35) transparent;
}
.exb-tile {
    flex: 0 0 auto; width: 228px; display: flex; flex-direction: column; gap: 7px; padding: 13px 14px; border-radius: 13px;
    background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.08);
    scroll-snap-align: start; transition: transform 0.2s ease, border-color 0.2s ease;
}
.exb-tile:hover { transform: translateY(-2px); border-color: rgba(167,139,250,0.35); }
.exb-tile.is-next {
    background: linear-gradient(145deg, rgba(124,58,237,0.2), transparent 85%), rgba(255,255,255,0.03);
    border-color: rgba(167,139,250,0.5); box-shadow: 0 0 28px -14px rgba(124,58,237,0.9);
}
.exb-tile-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.exb-date { color: #c4b5fd; font: 600 12px 'JetBrains Mono', ui-monospace, monospace; }
.exb-subject { color: #f5f5f7; font-size: 13.5px; font-weight: 600; line-height: 1.35; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.exb-meta { color: rgba(226,232,240,0.5); font-size: 11.5px; line-height: 1.45; }

.exb-chip { padding: 2px 9px; border-radius: 9999px; font-size: 11px; font-weight: 600; white-space: nowrap; }
.exb-urgent .exb-chip { color: #fda4af; background: rgba(251,113,133,0.12); border: 1px solid rgba(251,113,133,0.3); }
.exb-soon .exb-chip { color: #fcd34d; background: rgba(251,191,36,0.12); border: 1px solid rgba(251,191,36,0.3); }
.exb-later .exb-chip { color: #93c5fd; background: rgba(37,99,235,0.14); border: 1px solid rgba(96,165,250,0.35); }
.exb-done { opacity: 0.5; }
.exb-done .exb-chip { color: rgba(226,232,240,0.6); background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.1); }

.exb-empty { display: flex; align-items: center; justify-content: space-between; gap: 14px; flex-wrap: wrap; }
.exb-empty p { display: flex; align-items: center; gap: 10px; margin: 0; color: rgba(226,232,240,0.6); font-size: 13px; }
.exb-empty p svg { color: #a78bfa; flex-shrink: 0; }

.exb-line { display: flex; align-items: center; gap: 10px; margin: 0; color: rgba(226,232,240,0.6); font-size: 13px; }
.exb-spin { width: 14px; height: 14px; border-radius: 50%; border: 2px solid rgba(167,139,250,0.3); border-top-color: #a78bfa; animation: exb-spin 0.7s linear infinite; }

.exb-msg { margin: 10px 0 0; font-size: 12.5px; }
.exb-msg-error { color: #fca5a5; }
.exb-msg-ok { color: #6ee7b7; }

@media (max-width: 640px) {
    .exb { padding: 14px 12px 12px; }
    .exb-tile { width: 200px; }
}
@media (prefers-reduced-motion: reduce) {
    .exb-spin { animation-duration: 1.6s; }
    .exb-tile, .exb-btn { transition: none; }
}
`;

export default ExamScheduleCard;
