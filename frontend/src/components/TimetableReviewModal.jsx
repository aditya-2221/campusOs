import { Fragment, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertTriangle,
  CalendarClock,
  CalendarDays,
  Check,
  Clock,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";

const DAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

const WEEKDAYS = DAYS.slice(0, 5);
const WEEKEND = DAYS.slice(5);

const emptyEntry = () => ({
  day: "Monday",
  subject: "",
  subjectCode: "",
  startTime: "09:00",
  endTime: "09:50",
  room: "",
  faculty: "",
});

/* =====================================================
   Presentation-only helpers (no effect on saved data)
   ===================================================== */

const DEFAULT_SLOTS = [
  ["08:00", "08:50"],
  ["09:00", "09:50"],
  ["10:00", "10:50"],
  ["11:00", "11:50"],
  ["12:00", "12:50"],
  ["14:00", "14:50"],
  ["15:00", "15:50"],
  ["16:00", "16:50"],
  ["17:00", "17:50"],
].map(([startTime, endTime]) => ({ startTime, endTime }));

// "RGB triplets" so cards can use rgba(var(--rgb), alpha).
const PALETTE = [
  "251,113,133", // rose
  "251,146,60", // orange
  "96,165,250", // blue
  "45,212,191", // teal
  "192,132,252", // purple
  "74,222,128", // green
  "244,114,182", // pink
  "250,204,21", // yellow
];
const NEUTRAL = "148,163,184";

const slotKey = (item) => `${item.startTime || ""}|${item.endTime || ""}`;

// 14:00 -> "2:00" (12-hour clock without am/pm, like a printed timetable).
const fmt12 = (time) => {
  if (!time) return "--:--";
  const [h, m] = String(time).split(":");
  const hour = ((Number(h) + 11) % 12) + 1;
  return Number.isFinite(hour) && m !== undefined ? `${hour}:${m}` : time;
};

const isEntryInvalid = (entry) =>
  !entry.subject.trim() ||
  !entry.day ||
  !entry.startTime ||
  !entry.endTime ||
  entry.startTime >= entry.endTime;

const overlaps = (a, b) =>
  a.day === b.day &&
  a.startTime &&
  a.endTime &&
  b.startTime &&
  b.endTime &&
  a.startTime < b.endTime &&
  b.startTime < a.endTime;

const TimetableReviewModal = ({
  isOpen,
  entries = [],
  onSave,
  onCancel,
  saving = false,
}) => {
  const [editableEntries, setEditableEntries] = useState([]);
  const [slots, setSlots] = useState([]);
  const [formError, setFormError] = useState("");
  const [showInvalid, setShowInvalid] = useState(false);
  const [showWeekend, setShowWeekend] = useState(false);
  const [editor, setEditor] = useState(null); // { mode, index, draft, fromSlot }
  const [slotForm, setSlotForm] = useState({
    open: false,
    startTime: "16:00",
    endTime: "16:50",
  });
  const [undo, setUndo] = useState(null); // { entry, index }

  useEffect(() => {
    if (isOpen) {
      const copy = entries.map((entry) => ({ ...entry }));

      setEditableEntries(copy);

      const seen = new Set();
      const seeded = [];

      copy.forEach((entry) => {
        const key = slotKey(entry);
        if (!seen.has(key)) {
          seen.add(key);
          seeded.push({
            startTime: entry.startTime || "",
            endTime: entry.endTime || "",
          });
        }
      });

      setSlots(seeded.length ? seeded : DEFAULT_SLOTS);
      setFormError("");
      setShowInvalid(false);
      setEditor(null);
      setUndo(null);
      setSlotForm((current) => ({ ...current, open: false }));
    }
  }, [isOpen, entries]);

  // Escape closes the class editor first, then the modal.
  useEffect(() => {
    if (!isOpen) return undefined;

    const handleKey = (event) => {
      if (event.key !== "Escape") return;
      if (editor) setEditor(null);
      else if (!saving) onCancel();
    };

    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [isOpen, saving, onCancel, editor]);

  // Lock page scroll while the modal is open.
  useEffect(() => {
    if (!isOpen) return undefined;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [isOpen]);

  // Auto-dismiss the undo toast.
  useEffect(() => {
    if (!undo) return undefined;
    const timer = setTimeout(() => setUndo(null), 6000);
    return () => clearTimeout(timer);
  }, [undo]);

  /* ---------- derived grid data ---------- */

  const allSlots = useMemo(() => {
    const map = new Map();

    [...slots, ...editableEntries].forEach((item) => {
      const key = slotKey(item);
      if (!map.has(key)) {
        map.set(key, {
          key,
          startTime: item.startTime || "",
          endTime: item.endTime || "",
        });
      }
    });

    return [...map.values()].sort((a, b) => {
      const sa = a.startTime || "99:99";
      const sb = b.startTime || "99:99";
      return sa === sb
        ? (a.endTime || "").localeCompare(b.endTime || "")
        : sa.localeCompare(sb);
    });
  }, [slots, editableEntries]);

  const visibleDays = useMemo(() => {
    const hasWeekend = editableEntries.some((entry) =>
      WEEKEND.includes(entry.day)
    );
    return showWeekend || hasWeekend ? DAYS : WEEKDAYS;
  }, [editableEntries, showWeekend]);

  const cellMap = useMemo(() => {
    const map = {};
    editableEntries.forEach((entry, index) => {
      const key = `${entry.day}|${slotKey(entry)}`;
      (map[key] = map[key] || []).push({ entry, index });
    });
    return map;
  }, [editableEntries]);

  const strayEntries = useMemo(
    () =>
      editableEntries
        .map((entry, index) => ({ entry, index }))
        .filter(({ entry }) => !DAYS.includes(entry.day)),
    [editableEntries]
  );

  const colorMap = useMemo(() => {
    const map = {};
    let next = 0;

    editableEntries.forEach((entry) => {
      const key = (entry.subjectCode || entry.subject || "")
        .trim()
        .toLowerCase();

      if (key && !(key in map)) {
        map[key] = PALETTE[next % PALETTE.length];
        next += 1;
      }
    });

    return map;
  }, [editableEntries]);

  const colorFor = (entry) =>
    colorMap[
      (entry.subjectCode || entry.subject || "").trim().toLowerCase()
    ] || NEUTRAL;

  const conflicts = useMemo(() => {
    const set = new Set();

    for (let i = 0; i < editableEntries.length; i += 1) {
      for (let j = i + 1; j < editableEntries.length; j += 1) {
        if (overlaps(editableEntries[i], editableEntries[j])) {
          set.add(i);
          set.add(j);
        }
      }
    }

    return set;
  }, [editableEntries]);

  const dayCounts = useMemo(() => {
    const counts = {};
    editableEntries.forEach((entry) => {
      counts[entry.day] = (counts[entry.day] || 0) + 1;
    });
    return counts;
  }, [editableEntries]);

  // Distinct subjects, used for quick-fill in the editor.
  const knownSubjects = useMemo(() => {
    const seen = new Set();
    return editableEntries.filter((entry) => {
      const key = entry.subject.trim().toLowerCase();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [editableEntries]);

  const emptySlotCount = useMemo(
    () =>
      allSlots.reduce(
        (total, slot) =>
          total +
          visibleDays.filter(
            (day) => !(cellMap[`${day}|${slot.key}`] || []).length
          ).length,
        0
      ),
    [allSlots, visibleDays, cellMap]
  );

  if (!isOpen) return null;

  /* ---------- handlers ---------- */

  const updateEntry = (index, field, value) => {
    setEditableEntries((current) =>
      current.map((entry, i) =>
        i === index ? { ...entry, [field]: value } : entry
      )
    );
  };

  const addEntry = () => {
    setEditableEntries((current) => [
      ...current,
      emptyEntry(),
    ]);
  };

  const removeEntry = (index) => {
    setEditableEntries((current) =>
      current.filter((_, i) => i !== index)
    );
  };

  const handleSave = () => {
    const invalid = editableEntries.some(
      (entry) =>
        !entry.subject.trim() ||
        !entry.day ||
        !entry.startTime ||
        !entry.endTime ||
        entry.startTime >= entry.endTime
    );

    if (invalid) {
      setShowInvalid(true);
      setFormError(
        "Please complete all required fields and check class timings."
      );
      return;
    }

    setFormError("");
    onSave(editableEntries);
  };

  const removeWithUndo = (index) => {
    const entry = editableEntries[index];
    if (!entry) return;
    removeEntry(index);
    setUndo({ entry, index });
    setEditor(null);
  };

  const handleUndo = () => {
    if (!undo) return;
    setEditableEntries((current) => {
      const next = [...current];
      next.splice(Math.min(undo.index, next.length), 0, undo.entry);
      return next;
    });
    setUndo(null);
  };

  const openEdit = (index) => {
    setEditor({
      mode: "edit",
      index,
      draft: { ...editableEntries[index] },
      fromSlot: false,
    });
  };

  const openAdd = (day, slot) => {
    setEditor({
      mode: "add",
      index: null,
      draft: {
        ...emptyEntry(),
        day,
        startTime: slot?.startTime || "09:00",
        endTime: slot?.endTime || "09:50",
      },
      fromSlot: Boolean(slot),
    });
  };

  const updateDraft = (field, value) =>
    setEditor((current) =>
      current
        ? { ...current, draft: { ...current.draft, [field]: value } }
        : current
    );

  const quickFill = (source) =>
    setEditor((current) =>
      current
        ? {
            ...current,
            draft: {
              ...current.draft,
              subject: source.subject,
              subjectCode: source.subjectCode || "",
              faculty: source.faculty || "",
              room: current.draft.room || source.room || "",
            },
          }
        : current
    );

  const commitEditor = () => {
    if (!editor || isEntryInvalid(editor.draft)) return;

    const draft = {
      ...editor.draft,
      subject: editor.draft.subject.trim(),
    };

    if (editor.mode === "edit") {
      setEditableEntries((current) =>
        current.map((entry, i) => (i === editor.index ? draft : entry))
      );
    } else {
      setEditableEntries((current) => [...current, draft]);
    }

    setEditor(null);
    setFormError("");
  };

  const addSlot = () => {
    const { startTime, endTime } = slotForm;
    if (!startTime || !endTime || startTime >= endTime) return;

    setSlots((current) =>
      current.some((slot) => slotKey(slot) === slotKey(slotForm))
        ? current
        : [...current, { startTime, endTime }]
    );
    setSlotForm((current) => ({ ...current, open: false }));
  };

  const removeSlot = (key) =>
    setSlots((current) => current.filter((slot) => slotKey(slot) !== key));

  const invalidCount = editableEntries.filter(isEntryInvalid).length;
  const slotFormValid =
    slotForm.startTime && slotForm.endTime && slotForm.startTime < slotForm.endTime;

  const draft = editor?.draft;
  const draftBadTiming =
    draft && draft.startTime && draft.endTime && draft.startTime >= draft.endTime;
  const draftValid = draft ? !isEntryInvalid(draft) : false;

  /* ---------- class card ---------- */

  const renderClass = ({ entry, index }) => {
    const bad = showInvalid && isEntryInvalid(entry);
    const conflict = conflicts.has(index);
    const meta = [entry.subjectCode, entry.room].filter(Boolean).join(" • ");

    return (
      <div
        className={`tm-class ${bad ? "is-bad" : ""} ${conflict ? "is-conflict" : ""}`}
        style={{ "--rgb": colorFor(entry) }}
        key={index}
      >
        <button
          type="button"
          className="tm-class-main"
          onClick={() => openEdit(index)}
          disabled={saving}
          aria-label={`Edit ${entry.subject || "class"}`}
        >
          <span className="tm-class-name">
            {entry.subject || "Untitled class"}
          </span>
          {meta && <span className="tm-class-meta">{meta}</span>}
          {entry.faculty && <span className="tm-class-fac">{entry.faculty}</span>}
        </button>

        <span className="tm-class-actions">
          <button
            type="button"
            className="tm-mini"
            onClick={() => openEdit(index)}
            disabled={saving}
            aria-label="Edit class"
            title="Edit"
          >
            <Pencil size={12} />
          </button>
          <button
            type="button"
            className="tm-mini tm-mini-danger"
            onClick={() => removeWithUndo(index)}
            disabled={saving}
            aria-label="Remove class"
            title="Remove"
          >
            <Trash2 size={12} />
          </button>
        </span>

        {(conflict || bad) && (
          <span
            className="tm-flag"
            title={
              bad
                ? "Missing details or invalid timing"
                : "Overlaps with another class on this day"
            }
          >
            <AlertTriangle size={11} />
            {bad ? "Fix" : "Clash"}
          </span>
        )}
      </div>
    );
  };

  const modal = (
    <div
      className="tm-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !saving) onCancel();
      }}
    >
      <div
        className="tm-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="timetable-modal-title"
      >
        {/* ---------- header ---------- */}
        <div className="tm-header">
          <div className="tm-header-main">
            <span className="tm-header-icon">
              <CalendarClock size={22} />
            </span>

            <div>
              <p className="tm-eyebrow">// review-timetable</p>
              <h2 id="timetable-modal-title" className="tm-title">
                Review your <span className="tm-grad">timetable</span>
              </h2>
              <p className="tm-sub">
                {editableEntries.length} classes extracted.
                Click a class to edit it, or an empty slot to fill it.
              </p>
            </div>
          </div>

          <button
            type="button"
            className="tm-close"
            onClick={onCancel}
            disabled={saving}
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        {/* ---------- toolbar ---------- */}
        <div className="tm-toolbar">
          <div className="tm-stats">
            <span className="tm-stat">
              <b>{editableEntries.length}</b> classes
            </span>
            <span className="tm-stat">
              <b>{emptySlotCount}</b> empty slots
            </span>
            {conflicts.size > 0 && (
              <span className="tm-stat tm-stat-warn">
                <AlertTriangle size={12} />
                <b>{conflicts.size}</b> clashing
              </span>
            )}
          </div>

          <div className="tm-tools">
            <button
              type="button"
              className={`tm-tool ${showWeekend ? "is-on" : ""}`}
              onClick={() => setShowWeekend((value) => !value)}
              disabled={saving}
              aria-pressed={showWeekend}
            >
              <CalendarDays size={14} />
              Weekend
            </button>

            <button
              type="button"
              className="tm-tool"
              onClick={() =>
                setSlotForm((current) => ({ ...current, open: !current.open }))
              }
              disabled={saving}
            >
              <Clock size={14} />
              Time slot
            </button>

            <button
              type="button"
              className="tm-add"
              onClick={() => openAdd("Monday", null)}
              disabled={saving}
            >
              <Plus size={15} />
              Add class
            </button>
          </div>
        </div>

        {slotForm.open && (
          <div className="tm-slotform">
            <span className="tm-label">New time slot</span>

            <input
              className="tm-input"
              type="time"
              value={slotForm.startTime}
              onChange={(e) =>
                setSlotForm((current) => ({ ...current, startTime: e.target.value }))
              }
            />
            <span className="tm-slotform-dash">–</span>
            <input
              className="tm-input"
              type="time"
              value={slotForm.endTime}
              onChange={(e) =>
                setSlotForm((current) => ({ ...current, endTime: e.target.value }))
              }
            />

            <button
              type="button"
              className="tm-add"
              onClick={addSlot}
              disabled={!slotFormValid}
            >
              <Plus size={14} />
              Add row
            </button>

            {!slotFormValid && (
              <span className="tm-hint-inline">End must be after start.</span>
            )}
          </div>
        )}

        {formError && (
          <div className="tm-error" role="alert">
            <span>⚠</span> {formError}
            {invalidCount > 0 && (
              <b>
                {invalidCount} class{invalidCount > 1 ? "es" : ""} need
                attention
              </b>
            )}
          </div>
        )}

        {/* ---------- body ---------- */}
        <div className="tm-body">
          {strayEntries.length > 0 && (
            <div className="tm-stray">
              <p className="tm-stray-title">
                <AlertTriangle size={13} />
                {strayEntries.length} class
                {strayEntries.length > 1 ? "es have" : " has"} an unrecognised
                day. Edit {strayEntries.length > 1 ? "them" : "it"} to place
                {strayEntries.length > 1 ? " them" : " it"} on the grid.
              </p>
              <div className="tm-stray-list">
                {strayEntries.map(renderClass)}
              </div>
            </div>
          )}

          <div className="tm-gridwrap">
            <div
              className="tm-grid"
              style={{
                gridTemplateColumns: `92px repeat(${visibleDays.length}, minmax(150px, 1fr))`,
              }}
            >
              <div className="tm-h tm-h-time">Time</div>

              {visibleDays.map((day) => (
                <div className="tm-h" key={day}>
                  {day}
                  <span className="tm-h-count">{dayCounts[day] || 0}</span>
                </div>
              ))}

              {allSlots.map((slot) => {
                const rowEmpty = !editableEntries.some(
                  (entry) => slotKey(entry) === slot.key
                );

                return (
                  <Fragment key={slot.key}>
                    <div className="tm-time">
                      <span>
                        {fmt12(slot.startTime)} – {fmt12(slot.endTime)}
                      </span>

                      {rowEmpty && (
                        <button
                          type="button"
                          className="tm-time-x"
                          onClick={() => removeSlot(slot.key)}
                          disabled={saving}
                          aria-label="Remove empty time slot"
                          title="Remove this empty row"
                        >
                          <X size={11} />
                        </button>
                      )}
                    </div>

                    {visibleDays.map((day) => {
                      const items = cellMap[`${day}|${slot.key}`] || [];

                      return (
                        <div className="tm-cell" key={`${day}-${slot.key}`}>
                          {items.map(renderClass)}

                          {items.length === 0 && (
                            <button
                              type="button"
                              className="tm-empty-slot"
                              onClick={() => openAdd(day, slot)}
                              disabled={saving}
                              aria-label={`Add class on ${day} at ${fmt12(slot.startTime)}`}
                            >
                              <Plus size={14} />
                              <span>Fill slot</span>
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </Fragment>
                );
              })}
            </div>
          </div>

          {editableEntries.length === 0 && (
            <div className="tm-empty">
              <span className="tm-empty-icon">
                <CalendarClock size={22} />
              </span>
              No classes added yet. Click an empty slot or Add class to begin.
            </div>
          )}
        </div>

        {/* ---------- footer ---------- */}
        <div className="tm-footer">
          <button
            type="button"
            className="tm-cancel"
            onClick={onCancel}
            disabled={saving}
          >
            Cancel
          </button>

          <button
            type="button"
            className="tm-save"
            onClick={handleSave}
            disabled={saving || editableEntries.length === 0}
          >
            <span className="tm-save-inner">
              {saving ? (
                <>
                  <span className="tm-spinner" />
                  Saving...
                </>
              ) : (
                <>
                  <Check size={15} />
                  Save timetable
                </>
              )}
            </span>
          </button>
        </div>

        {/* ---------- undo toast ---------- */}
        {undo && (
          <div className="tm-undo" role="status">
            <span>
              Removed “{undo.entry.subject || "class"}”
            </span>
            <button type="button" onClick={handleUndo}>
              <RotateCcw size={13} />
              Undo
            </button>
          </div>
        )}

        {/* ---------- class editor ---------- */}
        {editor && (
          <div
            className="tm-editor-backdrop"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setEditor(null);
            }}
          >
            <div
              className="tm-editor"
              role="dialog"
              aria-modal="true"
              aria-label="Class editor"
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  e.target.tagName === "INPUT" &&
                  draftValid
                ) {
                  e.preventDefault();
                  commitEditor();
                }
              }}
            >
              <div className="tm-editor-head">
                <div>
                  <p className="tm-eyebrow">
                    {editor.mode === "edit"
                      ? "// edit-class"
                      : editor.fromSlot
                        ? "// fill-slot"
                        : "// new-class"}
                  </p>
                  <h3 className="tm-editor-title">
                    {editor.mode === "edit"
                      ? "Edit class"
                      : editor.fromSlot
                        ? "Fill empty slot"
                        : "Add class"}
                  </h3>
                </div>

                <button
                  type="button"
                  className="tm-close"
                  onClick={() => setEditor(null)}
                  aria-label="Close editor"
                >
                  <X size={16} />
                </button>
              </div>

              {knownSubjects.length > 0 && (
                <div className="tm-quick">
                  <span className="tm-label">
                    <Sparkles size={11} /> quick fill
                  </span>
                  <div className="tm-quick-list">
                    {knownSubjects.slice(0, 8).map((source) => (
                      <button
                        type="button"
                        key={source.subject}
                        className="tm-quick-chip"
                        style={{ "--rgb": colorFor(source) }}
                        onClick={() => quickFill(source)}
                      >
                        {source.subject}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="tm-fields">
                <label className="tm-field">
                  <span className="tm-label">Day</span>
                  <select
                    className="tm-input tm-select"
                    value={draft.day}
                    onChange={(e) => updateDraft("day", e.target.value)}
                  >
                    {DAYS.map((day) => (
                      <option key={day} value={day}>
                        {day}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="tm-field">
                  <span className="tm-label">Start time</span>
                  <input
                    className={`tm-input ${draftBadTiming ? "is-bad" : ""}`}
                    type="time"
                    value={draft.startTime}
                    onChange={(e) => updateDraft("startTime", e.target.value)}
                  />
                </label>

                <label className="tm-field">
                  <span className="tm-label">End time</span>
                  <input
                    className={`tm-input ${draftBadTiming ? "is-bad" : ""}`}
                    type="time"
                    value={draft.endTime}
                    onChange={(e) => updateDraft("endTime", e.target.value)}
                  />
                </label>

                <label className="tm-field tm-wide">
                  <span className="tm-label">Subject</span>
                  <input
                    className="tm-input"
                    type="text"
                    list="tm-subject-options"
                    value={draft.subject}
                    onChange={(e) => updateDraft("subject", e.target.value)}
                    placeholder="Subject name"
                    autoFocus
                  />
                  <datalist id="tm-subject-options">
                    {knownSubjects.map((source) => (
                      <option key={source.subject} value={source.subject} />
                    ))}
                  </datalist>
                </label>

                <label className="tm-field">
                  <span className="tm-label">Subject code</span>
                  <input
                    className="tm-input"
                    type="text"
                    value={draft.subjectCode || ""}
                    onChange={(e) => updateDraft("subjectCode", e.target.value)}
                    placeholder="Optional"
                  />
                </label>

                <label className="tm-field">
                  <span className="tm-label">Room</span>
                  <input
                    className="tm-input"
                    type="text"
                    value={draft.room || ""}
                    onChange={(e) => updateDraft("room", e.target.value)}
                    placeholder="Optional"
                  />
                </label>

                <label className="tm-field tm-wide">
                  <span className="tm-label">Faculty</span>
                  <input
                    className="tm-input"
                    type="text"
                    value={draft.faculty || ""}
                    onChange={(e) => updateDraft("faculty", e.target.value)}
                    placeholder="Optional"
                  />
                </label>
              </div>

              {draftBadTiming && (
                <p className="tm-hint">End time must be after the start time.</p>
              )}

              {editor.mode === "add" &&
                draft.startTime &&
                draft.endTime &&
                editableEntries.some((entry) =>
                  overlaps(entry, draft)
                ) && (
                  <p className="tm-hint tm-hint-warn">
                    This overlaps with another class on {draft.day}.
                  </p>
                )}

              <div className="tm-editor-foot">
                {editor.mode === "edit" ? (
                  <button
                    type="button"
                    className="tm-remove"
                    onClick={() => removeWithUndo(editor.index)}
                  >
                    <Trash2 size={13} />
                    Remove class
                  </button>
                ) : (
                  <span />
                )}

                <div className="tm-editor-btns">
                  <button
                    type="button"
                    className="tm-cancel"
                    onClick={() => setEditor(null)}
                  >
                    Cancel
                  </button>

                  <button
                    type="button"
                    className="tm-save"
                    onClick={commitEditor}
                    disabled={!draftValid}
                  >
                    <span className="tm-save-inner">
                      <Check size={15} />
                      {editor.mode === "edit" ? "Update class" : "Add to timetable"}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      <style>{styles}</style>
    </div>
  );

  // Render above everything else so it is always centred on screen.
  return createPortal(modal, document.body);
};

const styles = `
@keyframes tm-fade { from { opacity: 0; } to { opacity: 1; } }
@keyframes tm-pop { from { opacity: 0; transform: translateY(22px) scale(0.97); } to { opacity: 1; transform: translateY(0) scale(1); } }
@keyframes tm-in { from { opacity: 0; transform: translateY(8px) scale(0.98); } to { opacity: 1; transform: translateY(0) scale(1); } }
@keyframes tm-spin { to { transform: rotate(360deg); } }
@keyframes tm-shake { 0%, 100% { transform: translateX(0); } 25% { transform: translateX(-4px); } 75% { transform: translateX(4px); } }
@keyframes tm-toast { from { opacity: 0; transform: translate(-50%, 10px); } to { opacity: 1; transform: translate(-50%, 0); } }

.tm-overlay {
    position: fixed; inset: 0; z-index: 100;
    display: flex; align-items: center; justify-content: center; padding: 24px;
    background: radial-gradient(circle at 50% 20%, rgba(124,58,237,0.18), transparent 60%), rgba(5,6,12,0.76);
    backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px);
    animation: tm-fade 0.25s ease both;
    font-family: 'Inter', 'Helvetica Neue', sans-serif;
}
.tm-overlay *, .tm-overlay *::before, .tm-overlay *::after { box-sizing: border-box; }

.tm-modal {
    position: relative; display: flex; flex-direction: column;
    width: min(1180px, 100%); height: min(90vh, 920px);
    border-radius: 20px; overflow: hidden;
    background:
        radial-gradient(circle at 0% 0%, rgba(124,58,237,0.16), transparent 45%),
        radial-gradient(circle at 100% 100%, rgba(6,182,212,0.08), transparent 50%),
        #0f1220;
    border: 1px solid rgba(167,139,250,0.22);
    box-shadow: 0 40px 90px -30px rgba(0,0,0,0.9), 0 0 70px -30px rgba(124,58,237,0.6);
    color: #f1f1f3;
    animation: tm-pop 0.4s cubic-bezier(0.16,1,0.3,1) both;
}

/* ---------- header ---------- */
.tm-header {
    display: flex; align-items: flex-start; justify-content: space-between; gap: 16px;
    padding: 20px 24px 14px; border-bottom: 1px solid rgba(255,255,255,0.07);
}
.tm-header-main { display: flex; align-items: flex-start; gap: 16px; min-width: 0; }
.tm-header-icon {
    display: grid; place-items: center; width: 46px; height: 46px; flex-shrink: 0; border-radius: 13px;
    color: #c4b5fd; background: rgba(124,58,237,0.16); border: 1px solid rgba(124,58,237,0.4);
    box-shadow: 0 0 26px -8px rgba(124,58,237,0.8);
}
.tm-eyebrow { margin: 0 0 6px; color: #7c3aed; font: 11.5px 'JetBrains Mono', ui-monospace, monospace; letter-spacing: 0.02em; }
.tm-title { margin: 0; color: #f5f5f7; font-size: 22px; font-weight: 700; letter-spacing: -0.02em; }
.tm-grad {
    background: linear-gradient(90deg, #a78bfa, #60a5fa, #22d3ee);
    -webkit-background-clip: text; background-clip: text; color: transparent;
}
.tm-sub { margin: 6px 0 0; color: rgba(226,232,240,0.55); font-size: 13px; line-height: 1.5; }

.tm-close {
    display: grid; place-items: center; width: 36px; height: 36px; flex-shrink: 0; border-radius: 10px; cursor: pointer;
    color: rgba(255,255,255,0.6); background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.09);
    transition: background 0.2s ease, color 0.2s ease, transform 0.2s ease;
}
.tm-close:hover:not(:disabled) { color: #fff; background: rgba(251,113,133,0.15); transform: rotate(90deg); }
.tm-close:disabled { opacity: 0.4; cursor: not-allowed; }

/* ---------- toolbar ---------- */
.tm-toolbar {
    display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
    padding: 12px 24px;
}
.tm-stats, .tm-tools { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.tm-stat {
    display: inline-flex; align-items: center; gap: 6px; padding: 5px 10px; border-radius: 9px;
    color: rgba(226,232,240,0.6); font-size: 12px;
    background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.08);
}
.tm-stat b { color: #c4b5fd; font: 600 12px 'JetBrains Mono', monospace; }
.tm-stat-warn { color: #fcd34d; background: rgba(251,191,36,0.08); border-color: rgba(251,191,36,0.3); }
.tm-stat-warn b { color: #fcd34d; }

.tm-tool, .tm-add {
    display: inline-flex; align-items: center; gap: 7px; padding: 8px 13px; border-radius: 10px; cursor: pointer;
    font: 600 12.5px 'Inter', sans-serif;
    transition: transform 0.15s ease, background 0.2s ease, box-shadow 0.2s ease, color 0.2s ease;
}
.tm-tool { color: rgba(226,232,240,0.7); background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.1); }
.tm-tool:hover:not(:disabled) { color: #fff; background: rgba(255,255,255,0.09); }
.tm-tool.is-on { color: #c4b5fd; background: rgba(124,58,237,0.16); border-color: rgba(124,58,237,0.45); }
.tm-add { color: #c4b5fd; background: rgba(124,58,237,0.12); border: 1px solid rgba(124,58,237,0.4); }
.tm-add:hover:not(:disabled) { transform: translateY(-1px); background: rgba(124,58,237,0.22); box-shadow: 0 10px 24px -14px rgba(124,58,237,0.9); }
.tm-tool:disabled, .tm-add:disabled { opacity: 0.5; cursor: not-allowed; }

.tm-slotform {
    display: flex; align-items: center; flex-wrap: wrap; gap: 10px; margin: 0 24px 10px; padding: 10px 14px; border-radius: 12px;
    background: rgba(124,58,237,0.07); border: 1px dashed rgba(167,139,250,0.4); animation: tm-in 0.25s ease both;
}
.tm-slotform .tm-input { width: 130px; padding: 8px 10px; }
.tm-slotform-dash { color: rgba(255,255,255,0.4); }
.tm-hint-inline { color: #fca5a5; font-size: 12px; }

.tm-error {
    display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin: 0 24px 10px; padding: 10px 13px; border-radius: 10px;
    color: #fca5a5; background: rgba(248,113,113,0.08); border: 1px solid rgba(248,113,113,0.25);
    font-size: 12.5px; animation: tm-shake 0.4s ease;
}
.tm-error b { margin-left: auto; color: #fda4af; font: 600 11.5px 'JetBrains Mono', monospace; }

/* ---------- body / grid ---------- */
.tm-body {
    flex: 1; min-height: 0; overflow: auto; padding: 4px 24px 18px;
    scrollbar-width: thin; scrollbar-color: rgba(167,139,250,0.35) transparent;
}
.tm-body::-webkit-scrollbar { width: 8px; height: 8px; }
.tm-body::-webkit-scrollbar-thumb { background: rgba(167,139,250,0.3); border-radius: 9999px; }

.tm-gridwrap { min-width: 0; }
.tm-grid { display: grid; gap: 6px; min-width: min-content; }

.tm-h {
    position: sticky; top: 0; z-index: 3;
    display: flex; align-items: center; justify-content: center; gap: 8px;
    padding: 12px 8px; border-radius: 11px;
    color: #e9e7ff; font: 700 12.5px 'Inter', sans-serif; letter-spacing: 0.04em; text-transform: uppercase;
    background: linear-gradient(135deg, #2c2f87, #3b2f8f); border: 1px solid rgba(167,139,250,0.3);
    box-shadow: 0 8px 20px -14px rgba(0,0,0,0.8);
}
.tm-h-time { left: 0; z-index: 5; }
.tm-h-count {
    min-width: 20px; padding: 1px 6px; border-radius: 9999px; text-align: center;
    color: #c4b5fd; background: rgba(0,0,0,0.3); font: 600 10.5px 'JetBrains Mono', monospace;
}

.tm-time {
    position: sticky; left: 0; z-index: 2;
    display: flex; align-items: center; justify-content: center; gap: 6px; padding: 8px 6px; min-height: 76px;
    border-radius: 11px; color: #c9c8ff; text-align: center;
    font: 700 12.5px 'JetBrains Mono', ui-monospace, monospace;
    background: #1a1d36; border: 1px solid rgba(255,255,255,0.08);
}
.tm-time-x {
    display: grid; place-items: center; width: 18px; height: 18px; border-radius: 6px; cursor: pointer;
    color: rgba(253,164,175,0.8); background: rgba(251,113,133,0.1); border: 1px solid rgba(251,113,133,0.25);
    opacity: 0; transition: opacity 0.2s ease;
}
.tm-time:hover .tm-time-x, .tm-time-x:focus-visible { opacity: 1; }

.tm-cell {
    display: flex; flex-direction: column; gap: 6px; min-width: 0; min-height: 76px; padding: 4px;
    border-radius: 11px; background: rgba(255,255,255,0.025); border: 1px solid rgba(255,255,255,0.05);
}

.tm-empty-slot {
    flex: 1; display: flex; align-items: center; justify-content: center; gap: 6px; min-height: 64px;
    border-radius: 9px; cursor: pointer; color: rgba(167,139,250,0.55);
    background: transparent; border: 1.5px dashed rgba(167,139,250,0.22);
    font: 500 12px 'Inter', sans-serif;
    transition: color 0.2s ease, background 0.2s ease, border-color 0.2s ease;
}
.tm-empty-slot:hover:not(:disabled), .tm-empty-slot:focus-visible {
    color: #c4b5fd; background: rgba(124,58,237,0.12); border-color: rgba(167,139,250,0.6);
}
.tm-empty-slot:disabled { cursor: not-allowed; opacity: 0.5; }

/* ---------- class card ---------- */
.tm-class {
    --rgb: 148,163,184;
    position: relative; flex: 1; min-width: 0; display: flex; border-radius: 9px; overflow: hidden;
    background: linear-gradient(135deg, rgba(var(--rgb), 0.24), rgba(var(--rgb), 0.12));
    border: 1px solid rgba(var(--rgb), 0.35); border-left: 4px solid rgb(var(--rgb));
    animation: tm-in 0.35s cubic-bezier(0.16,1,0.3,1) both;
    transition: transform 0.2s ease, box-shadow 0.2s ease;
}
.tm-class:hover { transform: translateY(-2px); box-shadow: 0 12px 26px -16px rgb(var(--rgb)); }
.tm-class.is-bad { border-color: rgba(248,113,113,0.8); box-shadow: 0 0 0 1px rgba(248,113,113,0.4), 0 0 18px -6px rgba(248,113,113,0.7); }
.tm-class.is-conflict { border-style: dashed; border-color: rgba(251,191,36,0.75); border-left-style: solid; border-left-color: rgb(var(--rgb)); }

.tm-class-main {
    flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; padding: 9px 10px; text-align: left;
    background: transparent; border: none; cursor: pointer; color: inherit; font-family: 'Inter', sans-serif;
}
.tm-class-main:disabled { cursor: not-allowed; }
.tm-class-name { color: #f8f8fb; font-size: 12.5px; font-weight: 650; line-height: 1.3; overflow-wrap: anywhere; }
.tm-class-meta { color: rgb(var(--rgb)); font: 600 11px 'JetBrains Mono', ui-monospace, monospace; overflow-wrap: anywhere; filter: brightness(1.15); }
.tm-class-fac { color: rgba(226,232,240,0.6); font-size: 11px; }

.tm-class-actions {
    position: absolute; top: 4px; right: 4px; display: flex; gap: 4px;
    opacity: 0; transform: translateY(-2px); transition: opacity 0.2s ease, transform 0.2s ease;
}
.tm-class:hover .tm-class-actions, .tm-class:focus-within .tm-class-actions { opacity: 1; transform: translateY(0); }
.tm-mini {
    display: grid; place-items: center; width: 22px; height: 22px; border-radius: 7px; cursor: pointer;
    color: #fff; background: rgba(15,18,32,0.82); border: 1px solid rgba(255,255,255,0.18);
    transition: background 0.2s ease;
}
.tm-mini:hover:not(:disabled) { background: rgba(124,58,237,0.7); }
.tm-mini-danger:hover:not(:disabled) { background: rgba(225,29,72,0.8); }
.tm-mini:disabled { opacity: 0.4; cursor: not-allowed; }

.tm-flag {
    position: absolute; right: 6px; bottom: 5px; display: inline-flex; align-items: center; gap: 4px;
    padding: 1px 6px; border-radius: 9999px; color: #fcd34d; background: rgba(15,18,32,0.85);
    border: 1px solid rgba(251,191,36,0.4); font: 600 10px 'JetBrains Mono', monospace;
}
.tm-class.is-bad .tm-flag { color: #fda4af; border-color: rgba(248,113,113,0.5); }

@media (hover: none) {
    .tm-class-actions { opacity: 1; transform: none; }
    .tm-time-x { opacity: 1; }
}

.tm-stray { margin-bottom: 14px; padding: 12px 14px; border-radius: 12px; background: rgba(251,191,36,0.06); border: 1px solid rgba(251,191,36,0.28); }
.tm-stray-title { display: flex; align-items: center; gap: 8px; margin: 0 0 10px; color: #fcd34d; font-size: 12.5px; }
.tm-stray-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 8px; }

.tm-empty {
    display: flex; flex-direction: column; align-items: center; gap: 12px; margin-top: 14px; padding: 30px 18px; text-align: center;
    color: rgba(226,232,240,0.55); font-size: 13.5px;
    border: 1.5px dashed rgba(167,139,250,0.35); border-radius: 14px; background: rgba(124,58,237,0.05);
}
.tm-empty-icon {
    display: grid; place-items: center; width: 48px; height: 48px; border-radius: 12px;
    color: #a78bfa; background: rgba(124,58,237,0.14); border: 1px solid rgba(124,58,237,0.3);
}

/* ---------- footer ---------- */
.tm-footer {
    display: flex; justify-content: flex-end; gap: 10px; padding: 14px 24px 18px;
    border-top: 1px solid rgba(255,255,255,0.07); background: rgba(10,12,22,0.6);
}
.tm-cancel {
    padding: 11px 18px; border-radius: 10px; cursor: pointer;
    color: rgba(255,255,255,0.7); background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.1);
    font: 500 13px 'Inter', sans-serif; transition: background 0.2s ease, color 0.2s ease;
}
.tm-cancel:hover:not(:disabled) { color: #fff; background: rgba(255,255,255,0.09); }
.tm-cancel:disabled { opacity: 0.5; cursor: not-allowed; }

.tm-save {
    padding: 11px 20px; border-radius: 10px; border: none; cursor: pointer; overflow: hidden;
    background: linear-gradient(90deg, #7c3aed, #2563eb, #06b6d4); background-size: 200% auto;
    color: #fff; font: 600 13px 'Inter', sans-serif;
    box-shadow: 0 10px 26px -12px rgba(124,58,237,0.8);
    transition: background-position 0.5s ease, transform 0.15s ease, opacity 0.2s ease;
}
.tm-save:hover:not(:disabled) { background-position: 100% center; transform: translateY(-1px); }
.tm-save:disabled { opacity: 0.5; cursor: not-allowed; }
.tm-save-inner { display: inline-flex; align-items: center; gap: 8px; }
.tm-spinner {
    display: inline-block; width: 14px; height: 14px; border-radius: 50%;
    border: 2px solid rgba(255,255,255,0.3); border-top-color: #fff; animation: tm-spin 0.7s linear infinite;
}

/* ---------- undo toast ---------- */
.tm-undo {
    position: absolute; left: 50%; bottom: 84px; z-index: 12; transform: translateX(-50%);
    display: flex; align-items: center; gap: 14px; padding: 10px 14px 10px 16px; border-radius: 12px;
    color: #e9e7ff; font-size: 13px; background: rgba(24,22,48,0.96); border: 1px solid rgba(167,139,250,0.4);
    box-shadow: 0 20px 44px -16px rgba(0,0,0,0.8), 0 0 30px -12px rgba(124,58,237,0.6);
    animation: tm-toast 0.35s cubic-bezier(0.16,1,0.3,1) both;
}
.tm-undo button {
    display: inline-flex; align-items: center; gap: 6px; padding: 5px 10px; border-radius: 8px; cursor: pointer;
    color: #c4b5fd; background: rgba(124,58,237,0.2); border: 1px solid rgba(124,58,237,0.5);
    font: 600 12px 'Inter', sans-serif;
}
.tm-undo button:hover { background: rgba(124,58,237,0.35); }

/* ---------- editor ---------- */
.tm-editor-backdrop {
    position: absolute; inset: 0; z-index: 20; display: flex; align-items: center; justify-content: center; padding: 20px;
    background: rgba(5,6,12,0.66); backdrop-filter: blur(4px); -webkit-backdrop-filter: blur(4px);
    animation: tm-fade 0.2s ease both;
}
.tm-editor {
    width: min(560px, 100%); max-height: 100%; overflow-y: auto; padding: 20px 22px; border-radius: 16px;
    background: #12152a; border: 1px solid rgba(167,139,250,0.3);
    box-shadow: 0 30px 70px -24px rgba(0,0,0,0.9), 0 0 50px -24px rgba(124,58,237,0.7);
    animation: tm-pop 0.3s cubic-bezier(0.16,1,0.3,1) both;
}
.tm-editor-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; margin-bottom: 14px; }
.tm-editor-title { margin: 0; color: #f5f5f7; font-size: 18px; font-weight: 700; letter-spacing: -0.01em; }

.tm-quick { margin-bottom: 14px; }
.tm-quick-list { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
.tm-quick-chip {
    --rgb: 148,163,184;
    padding: 5px 10px; border-radius: 9999px; cursor: pointer; color: rgb(var(--rgb));
    background: rgba(var(--rgb), 0.12); border: 1px solid rgba(var(--rgb), 0.4);
    font: 600 11.5px 'Inter', sans-serif; transition: transform 0.15s ease, background 0.2s ease;
}
.tm-quick-chip:hover { transform: translateY(-1px); background: rgba(var(--rgb), 0.24); }

.tm-fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.tm-field { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.tm-wide { grid-column: 1 / -1; }
.tm-label { display: inline-flex; align-items: center; gap: 5px; color: #8b8fa3; font: 11px 'JetBrains Mono', ui-monospace, monospace; text-transform: lowercase; }
.tm-label::before { content: "> "; color: #7c3aed; }

.tm-input {
    width: 100%; padding: 10px 12px; border-radius: 10px; outline: none;
    background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.09);
    color: #f1f1f3; font: 13.5px 'Inter', sans-serif; color-scheme: dark;
    transition: border-color 0.2s ease, box-shadow 0.2s ease, background 0.2s ease;
}
.tm-input::placeholder { color: rgba(255,255,255,0.28); }
.tm-input:focus { border-color: #7c3aed; background: rgba(124,58,237,0.06); box-shadow: 0 0 0 3px rgba(124,58,237,0.18); }
.tm-input.is-bad { border-color: rgba(248,113,113,0.6); background: rgba(248,113,113,0.06); }
.tm-select { cursor: pointer; }
.tm-select option { background: #111421; color: #f1f1f3; }

.tm-hint { margin: 12px 0 0; color: #fca5a5; font-size: 12px; }
.tm-hint-warn { color: #fcd34d; }

.tm-editor-foot { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-top: 18px; }
.tm-editor-btns { display: flex; gap: 10px; margin-left: auto; }
.tm-remove {
    display: inline-flex; align-items: center; gap: 6px; padding: 9px 13px; border-radius: 10px; cursor: pointer;
    color: rgba(253,164,175,0.9); background: transparent; border: 1px solid rgba(251,113,133,0.3);
    font: 500 12.5px 'Inter', sans-serif; transition: background 0.2s ease, color 0.2s ease;
}
.tm-remove:hover { color: #fff; background: rgba(251,113,133,0.22); }

/* ---------- responsive ---------- */
@media (max-width: 760px) {
    .tm-overlay { padding: 0; align-items: flex-end; }
    .tm-modal { width: 100%; height: 94vh; border-radius: 20px 20px 0 0; }
    .tm-header, .tm-toolbar { padding-left: 16px; padding-right: 16px; }
    .tm-slotform, .tm-error { margin-left: 16px; margin-right: 16px; }
    .tm-body { padding: 4px 16px 14px; }
    .tm-footer { padding: 12px 16px 16px; }
    .tm-title { font-size: 19px; }
    .tm-header-icon { display: none; }
    .tm-fields { grid-template-columns: 1fr; }
    .tm-editor-backdrop { align-items: flex-end; padding: 0; }
    .tm-editor { border-radius: 16px 16px 0 0; }
    .tm-undo { bottom: 76px; max-width: calc(100% - 24px); }
}

@media (max-width: 420px) {
    .tm-footer > button { flex: 1; }
}

@media (prefers-reduced-motion: reduce) {
    .tm-overlay, .tm-modal, .tm-class, .tm-error, .tm-spinner, .tm-editor, .tm-editor-backdrop, .tm-undo, .tm-slotform { animation: none; }
    .tm-close:hover:not(:disabled), .tm-add:hover:not(:disabled), .tm-save:hover:not(:disabled), .tm-class:hover { transform: none; }
}
`;

export default TimetableReviewModal;
