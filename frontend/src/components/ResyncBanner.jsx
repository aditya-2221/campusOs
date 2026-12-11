import { useState } from "react";
import { RefreshCw, X } from "lucide-react";

const DISMISS_KEY = "campusos_resync_dismissed_at";
const DISMISS_FOR_MS = 12 * 60 * 60 * 1000; // hide for 12 hours
const DAY_MS = 24 * 60 * 60 * 1000;

const wasDismissedRecently = () => {
  try {
    const stored = Number(localStorage.getItem(DISMISS_KEY));
    return stored > 0 && Date.now() - stored < DISMISS_FOR_MS;
  } catch {
    return false;
  }
};

const ageLabel = (days) => {
  if (days <= 0) return "today";
  if (days === 1) return "1 day ago";
  return `${days} days ago`;
};

// Nudges the student to re-sync when saved attendance is getting old.
const ResyncBanner = ({
  lastSyncedAt,
  syncing = false,
  onSync,
  thresholdDays = 3,
}) => {
  const [dismissed, setDismissed] = useState(wasDismissedRecently);

  if (!lastSyncedAt || dismissed) return null;

  const syncedTime = new Date(lastSyncedAt).getTime();
  if (Number.isNaN(syncedTime)) return null;

  const ageDays = Math.floor((Date.now() - syncedTime) / DAY_MS);

  if (ageDays < thresholdDays) return null;

  const dismiss = () => {
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // Private mode: just hide it for this visit.
    }
    setDismissed(true);
  };

  return (
    <div className="rsb" role="status">
      <span className="rsb-icon">
        <RefreshCw size={16} />
      </span>

      <div className="rsb-text">
        <b>Your attendance may be out of date</b>
        <span>
          Last synced {ageLabel(ageDays)}. Open ARK in another tab, then sync
          to refresh your numbers.
        </span>
      </div>

      <button
        type="button"
        className="rsb-btn"
        onClick={onSync}
        disabled={syncing}
      >
        {syncing ? "Syncing..." : "Sync now"}
      </button>

      <button
        type="button"
        className="rsb-close"
        onClick={dismiss}
        aria-label="Dismiss"
      >
        <X size={15} />
      </button>

      <style>{styles}</style>
    </div>
  );
};

const styles = `
.rsb {
    display: flex; align-items: center; gap: 12px; margin: 0 0 16px; padding: 12px 14px; border-radius: 13px;
    background: linear-gradient(120deg, rgba(251,191,36,0.1), rgba(124,58,237,0.06)), rgba(255,255,255,0.02);
    border: 1px solid rgba(251,191,36,0.3);
    font-family: 'Inter', 'Helvetica Neue', sans-serif;
}
.rsb-icon {
    display: grid; place-items: center; width: 34px; height: 34px; flex-shrink: 0; border-radius: 10px;
    color: #fcd34d; background: rgba(251,191,36,0.12); border: 1px solid rgba(251,191,36,0.3);
}
.rsb-text { display: flex; flex-direction: column; gap: 2px; flex: 1; min-width: 0; }
.rsb-text b { color: #f5f5f7; font-size: 13.5px; font-weight: 600; }
.rsb-text span { color: rgba(226,232,240,0.6); font-size: 12.5px; line-height: 1.45; }
.rsb-btn {
    padding: 8px 16px; border-radius: 9px; cursor: pointer; white-space: nowrap;
    color: #fff; background: linear-gradient(135deg, #7c3aed, #2563eb); border: 0;
    font: 600 12.5px 'Inter', sans-serif; transition: transform 0.15s ease, opacity 0.2s ease;
}
.rsb-btn:hover:not(:disabled) { transform: translateY(-1px); }
.rsb-btn:disabled { opacity: 0.6; cursor: not-allowed; }
.rsb-close {
    display: grid; place-items: center; width: 28px; height: 28px; flex-shrink: 0; border-radius: 8px; cursor: pointer;
    color: rgba(226,232,240,0.55); background: transparent; border: 0;
}
.rsb-close:hover { color: #fff; background: rgba(255,255,255,0.08); }
@media (max-width: 640px) {
    .rsb { flex-wrap: wrap; }
    .rsb-text { flex-basis: calc(100% - 100px); }
}
`;

export default ResyncBanner;
