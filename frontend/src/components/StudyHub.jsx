import { useCallback, useEffect, useRef, useState } from "react";
import { useSelector } from "react-redux";

import {
    getDriveLocations,
    getStudyFolders,
    getStudyFiles,
    createStudyFolder,
    deleteStudyFolder,
    uploadStudyFile,
    deleteStudyFile,
    reportStudyFile,
    downloadStudyFile,
} from "../services/studyDriveService";

const YEARS = [
    { value: 1, label: "1st Year" },
    { value: 2, label: "2nd Year" },
    { value: 3, label: "3rd Year" },
    { value: 4, label: "4th Year" },
];

const MAX_FILE_SIZE = 15 * 1024 * 1024;

const ALLOWED_EXTENSIONS = [
    "pdf", "doc", "docx", "ppt", "pptx",
    "xls", "xlsx", "txt", "jpg", "jpeg",
    "png", "webp",
];

const formatFileSize = (bytes) => {
    if (!bytes) return "0 KB";

    if (bytes < 1024 * 1024) {
        return `${(bytes / 1024).toFixed(1)} KB`;
    }

    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const getFileIcon = (name = "") => {
    const extension = name.split(".").pop()?.toLowerCase();

    const icons = {
        pdf: "📕",
        doc: "📘",
        docx: "📘",
        ppt: "📙",
        pptx: "📙",
        xls: "📗",
        xlsx: "📗",
        jpg: "🖼️",
        jpeg: "🖼️",
        png: "🖼️",
        webp: "🖼️",
        txt: "📄",
    };

    return icons[extension] || "📄";
};

const getFileExtension = (name = "") => {
    const parts = name.split(".");
    return parts.length > 1 ? parts.pop().toUpperCase() : "FILE";
};

// Accent colour per file type (used for glow, icon tile and extension badge).
const getFileTone = (name = "") => {
    const extension = name.split(".").pop()?.toLowerCase();

    const tones = {
        pdf: "#fb7185",
        doc: "#60a5fa",
        docx: "#60a5fa",
        ppt: "#fb923c",
        pptx: "#fb923c",
        xls: "#34d399",
        xlsx: "#34d399",
        jpg: "#c084fc",
        jpeg: "#c084fc",
        png: "#c084fc",
        webp: "#c084fc",
        txt: "#94a3b8",
    };

    return tones[extension] || "#45d5f5";
};

// Mouse-following spotlight for cards.
const trackSpotlight = (event) => {
    const rect = event.currentTarget.getBoundingClientRect();

    event.currentTarget.style.setProperty("--mx", `${event.clientX - rect.left}px`);
    event.currentTarget.style.setProperty("--my", `${event.clientY - rect.top}px`);
};

const StudyHub = () => {
    const user = useSelector((state) => state.auth.user);

    const userYear = Math.ceil(Number(user?.currentSemester) / 2);
    const userId = user?._id || user?.id;

    const fileInputRef = useRef(null);
    const requestIdRef = useRef(0);
    const newMenuRef = useRef(null);
    const dragDepthRef = useRef(0);

    // Locations
    const [locations, setLocations] = useState([]);
    const [selectedBranch, setSelectedBranch] = useState(user?.branch || "");
    const [selectedYear, setSelectedYear] = useState(userYear || 1);

    // Folder and file data
    const [folders, setFolders] = useState([]);
    const [files, setFiles] = useState([]);
    const [currentFolder, setCurrentFolder] = useState(null);
    const [folderStack, setFolderStack] = useState([]);

    // Loading and notifications
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    // Folder creation
    const [folderName, setFolderName] = useState("");
    const [showCreateFolder, setShowCreateFolder] = useState(false);
    const [creating, setCreating] = useState(false);

    // File upload
    const [uploading, setUploading] = useState(false);

    // "+ New" menu and drag-and-drop state
    const [showNewMenu, setShowNewMenu] = useState(false);
    const [dragging, setDragging] = useState(false);

    const isOwnLocation =
        Boolean(user?.branch) &&
        selectedBranch === user.branch &&
        Number(selectedYear) === userYear;

    const extractData = (response) => response?.data ?? response;

    // Automatically dismiss success messages after 3 seconds.
    useEffect(() => {
        if (!success) return;

        const timer = setTimeout(() => {
            setSuccess("");
        }, 3000);

        return () => clearTimeout(timer);
    }, [success]);

    // Close the "+ New" menu on outside click or Escape.
    useEffect(() => {
        if (!showNewMenu) return undefined;

        const handlePointer = (event) => {
            if (!newMenuRef.current?.contains(event.target)) {
                setShowNewMenu(false);
            }
        };

        const handleKey = (event) => {
            if (event.key === "Escape") setShowNewMenu(false);
        };

        document.addEventListener("mousedown", handlePointer);
        document.addEventListener("keydown", handleKey);

        return () => {
            document.removeEventListener("mousedown", handlePointer);
            document.removeEventListener("keydown", handleKey);
        };
    }, [showNewMenu]);

    // Display a success notification.
    const showSuccess = (message) => {
        setSuccess(message);
        setError("");
    };

    // Load available branches and years.
    const loadLocations = useCallback(async () => {
        try {
            const response = await getDriveLocations();
            const result = extractData(response);
            const availableLocations = Array.isArray(result) ? result : [];

            setLocations(availableLocations);

            setSelectedBranch((current) => {
                if (
                    current &&
                    availableLocations.some(
                        (item) => item.branch === current
                    )
                ) {
                    return current;
                }

                return user?.branch &&
                    availableLocations.some(
                        (item) => item.branch === user.branch
                    )
                    ? user.branch
                    : availableLocations[0]?.branch || "";
            });
        } catch (err) {
            setError(
                err.response?.data?.message ||
                "Failed to load available branches."
            );
        }
    }, [user?.branch]);

    useEffect(() => {
        loadLocations();
    }, [loadLocations]);

    // Load folders and files whenever the selected location changes
    // or the user navigates into a folder.
    // Files can now live at the branch/year root as well as inside folders.
    const loadContents = useCallback(async () => {
        if (!selectedBranch || !selectedYear) {
            setLoading(false);
            return;
        }

        const requestId = ++requestIdRef.current;

        setLoading(true);
        setError("");

        try {
            const [folderResponse, fileResponse] = await Promise.all([
                getStudyFolders(
                    selectedBranch,
                    selectedYear,
                    currentFolder?._id || null
                ),
                getStudyFiles(
                    currentFolder?._id || null,
                    selectedBranch,
                    selectedYear
                ),
            ]);

            

            // Ignore responses from older requests.
            if (requestId !== requestIdRef.current) return;

            const folderResult = extractData(folderResponse);
            const fileResult = extractData(fileResponse);

            setFolders(Array.isArray(folderResult) ? folderResult : []);
            setFiles(Array.isArray(fileResult) ? fileResult : []);
        } catch (err) {
            if (requestId !== requestIdRef.current) return;

            setError(
                err.response?.data?.message ||
                "Failed to load study resources."
            );

            setFolders([]);
            setFiles([]);
        } finally {
            if (requestId === requestIdRef.current) {
                setLoading(false);
            }
        }
    }, [selectedBranch, selectedYear, currentFolder]);

    useEffect(() => {
        loadContents();

        return () => {
            requestIdRef.current += 1;
        };
    }, [loadContents]);

    // Reset folder navigation when branch/year changes.
    const handleLocationChange = (type, value) => {
        setCurrentFolder(null);
        setFolderStack([]);

        if (type === "branch") {
            setSelectedBranch(value);
        } else {
            setSelectedYear(Number(value));
        }

        setSuccess("");
        setError("");
    };

    // Open folder.
    const openFolder = (folder) => {
        setFolderStack((previous) => [...previous, folder]);
        setCurrentFolder(folder);
        setSuccess("");
    };

    // Navigate using breadcrumbs.
    const navigateToFolder = (index) => {
        if (index === -1) {
            setCurrentFolder(null);
            setFolderStack([]);
            return;
        }

        const nextStack = folderStack.slice(0, index + 1);

        setFolderStack(nextStack);
        setCurrentFolder(nextStack[nextStack.length - 1]);
    };

    // "+ New" menu actions.
    const handleNewFolderClick = () => {
        setShowNewMenu(false);
        setShowCreateFolder(true);
    };

    const handleNewFileClick = () => {
        setShowNewMenu(false);
        fileInputRef.current?.click();
    };

    // Create folder.
    const handleCreateFolder = async (event) => {
        event.preventDefault();

        if (!folderName.trim() || !isOwnLocation) return;

        setCreating(true);
        setError("");

        try {
            await createStudyFolder(
                folderName.trim(),
                currentFolder?._id || null
            );

            setFolderName("");
            setShowCreateFolder(false);

            await loadContents();
            showSuccess("Folder created successfully.");
        } catch (err) {
            setError(
                err.response?.data?.message ||
                "Could not create folder."
            );
        } finally {
            setCreating(false);
        }
    };

    // Delete folder.
    const handleDeleteFolder = async (folder) => {
        const confirmed = window.confirm(
            `Delete folder "${folder.name}"? Only empty folders can be deleted.`
        );

        if (!confirmed) return;

        setError("");

        try {
            await deleteStudyFolder(folder._id);
            await loadContents();

            showSuccess("Folder deleted successfully.");
        } catch (err) {
            setError(
                err.response?.data?.message ||
                "Could not delete folder."
            );
        }
    };

    // Validate and upload a file (used by the file picker and drag-and-drop).
    const uploadFile = async (file) => {
        if (!file) return;

        const extension = file.name.split(".").pop()?.toLowerCase();

        if (!ALLOWED_EXTENSIONS.includes(extension)) {
            setError("This file type is not supported.");
            return;
        }

        if (file.size > MAX_FILE_SIZE) {
            setError("File size cannot exceed 15 MB.");
            return;
        }

        if (!isOwnLocation) {
            setError("You can only upload to your own branch and year.");
            return;
        }

        setUploading(true);
        setError("");
        setSuccess("");

        try {
            // folderId is null when uploading at the branch/year root.
            await uploadStudyFile(
                file,
                currentFolder?._id || null,
                selectedBranch,
                selectedYear
            );
            await loadContents();

            showSuccess("File uploaded successfully.");
        } catch (err) {
            setError(
                err.response?.data?.message ||
                "File upload failed."
            );
        } finally {
            setUploading(false);
        }
    };

    // Upload file from the picker.
    const handleUpload = async (event) => {
        const file = event.target.files?.[0];

        await uploadFile(file);

        event.target.value = "";
    };

    // Drag-and-drop upload.
    const handleDragEnter = (event) => {
        if (!isOwnLocation || !event.dataTransfer?.types?.includes("Files")) return;

        event.preventDefault();
        dragDepthRef.current += 1;
        setDragging(true);
    };

    const handleDragOver = (event) => {
        if (!isOwnLocation || !event.dataTransfer?.types?.includes("Files")) return;

        event.preventDefault();
    };

    const handleDragLeave = () => {
        dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);

        if (dragDepthRef.current === 0) setDragging(false);
    };

    const handleDrop = (event) => {
        event.preventDefault();
        dragDepthRef.current = 0;
        setDragging(false);

        if (!isOwnLocation) return;

        uploadFile(event.dataTransfer?.files?.[0]);
    };

    // Download file.
    const handleDownload = async (file) => {
        setError("");

        try {
            await downloadStudyFile(file._id, file.name);
        } catch (err) {
            console.error("Download failed:", err);

            setError(
                err.response?.data?.message ||
                "Unable to download this file."
            );
        }
    };

    // Delete own uploaded file.
    const handleDeleteFile = async (file) => {
        const confirmed = window.confirm(
            `Permanently delete "${file.name}"?`
        );

        if (!confirmed) return;

        setError("");

        try {
            await deleteStudyFile(file._id);
            await loadContents();

            showSuccess("File deleted successfully.");
        } catch (err) {
            setError(
                err.response?.data?.message ||
                "Could not delete file."
            );
        }
    };

    // Report another student's file.
    const handleReportFile = async (file) => {
        const reason = window.prompt(
            `Why are you reporting "${file.name}"?`
        );

        if (!reason?.trim()) return;

        setError("");

        try {
            const response = await reportStudyFile(
                file._id,
                reason.trim()
            );

            const result = extractData(response);

            showSuccess(
                result?.message || "Report submitted successfully."
            );

            await loadContents();
        } catch (err) {
            setError(
                err.response?.data?.message ||
                "Could not report file."
            );
        }
    };

    const currentYearLabel =
        YEARS.find(
            (year) => year.value === Number(selectedYear)
        )?.label;

    const isEmpty = folders.length === 0 && files.length === 0;

    return (

        <section
            className="study-hub"
            onDragEnter={handleDragEnter}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
        >
            <style>{`
                .study-hub {
                    --sh-bg: #0d0e1b;
                    --sh-panel: rgba(20, 22, 42, .76);
                    --sh-border: rgba(148, 163, 184, .13);
                    --sh-border-strong: rgba(148, 163, 184, .24);
                    --sh-muted: #9298b2;
                    --sh-text: #f1f2fb;
                    --sh-violet: #9b7aff;
                    --sh-cyan: #45d5f5;
                    --sh-ease: cubic-bezier(.22, 1, .36, 1);
                    position: relative;
                    color: var(--sh-text);
                    width: 100%;
                    font-family: Inter, ui-sans-serif, system-ui, sans-serif;
                    -webkit-font-smoothing: antialiased;
                }

                .study-hub * {
                    box-sizing: border-box;
                }

                .study-hub button,
                .study-hub input,
                .study-hub select {
                    font: inherit;
                }

                .study-hub button:focus-visible,
                .study-hub a:focus-visible,
                .study-hub select:focus-visible {
                    outline: 2px solid rgba(167, 139, 250, .85);
                    outline-offset: 2px;
                }

                /* ---------- Keyframes ---------- */
                @keyframes sh-rise {
                    from { opacity: 0; transform: translateY(14px); }
                    to { opacity: 1; transform: translateY(0); }
                }

                @keyframes sh-fade {
                    from { opacity: 0; }
                    to { opacity: 1; }
                }

                @keyframes sh-drop {
                    from { opacity: 0; transform: translateY(-8px) scale(.98); }
                    to { opacity: 1; transform: translateY(0) scale(1); }
                }

                @keyframes sh-pop {
                    from { opacity: 0; transform: translateY(-6px) scale(.92); }
                    to { opacity: 1; transform: translateY(0) scale(1); }
                }

                @keyframes sh-spin {
                    to { transform: rotate(360deg); }
                }

                @keyframes sh-shimmer {
                    from { background-position: 200% 0; }
                    to { background-position: -200% 0; }
                }

                @keyframes sh-pulse {
                    0%, 100% { box-shadow: 0 0 0 0 rgba(167, 139, 250, .55); }
                    50% { box-shadow: 0 0 0 6px rgba(167, 139, 250, 0); }
                }

                @keyframes sh-float {
                    0%, 100% { transform: translateY(0); }
                    50% { transform: translateY(-6px); }
                }

                @keyframes sh-drift-a {
                    0%, 100% { transform: translate(0, 0) scale(1); }
                    50% { transform: translate(40px, 22px) scale(1.15); }
                }

                @keyframes sh-drift-b {
                    0%, 100% { transform: translate(0, 0) scale(1); }
                    50% { transform: translate(-46px, 18px) scale(1.2); }
                }

                @keyframes sh-border-spin {
                    to { transform: rotate(360deg); }
                }

                @keyframes sh-countdown {
                    from { transform: scaleX(1); }
                    to { transform: scaleX(0); }
                }

                @keyframes sh-sweep {
                    from { transform: translateX(-120%) skewX(-18deg); }
                    to { transform: translateX(260%) skewX(-18deg); }
                }

                /* ---------- Header with aurora ---------- */
                .sh-header {
                    position: relative;
                    display: flex;
                    justify-content: space-between;
                    align-items: flex-start;
                    flex-wrap: wrap;
                    gap: 20px;
                    margin-bottom: 22px;
                    padding: 6px 2px;
                    animation: sh-rise .55s var(--sh-ease) both;
                }

                .sh-aurora {
                    position: absolute;
                    inset: -40px -20px -30px;
                    pointer-events: none;
                    overflow: hidden;
                    z-index: 0;
                    -webkit-mask-image: radial-gradient(ellipse at 30% 40%, #000 25%, transparent 75%);
                    mask-image: radial-gradient(ellipse at 30% 40%, #000 25%, transparent 75%);
                }

                .sh-aurora span {
                    position: absolute;
                    border-radius: 50%;
                    filter: blur(52px);
                    opacity: .5;
                }

                .sh-aurora span:nth-child(1) {
                    width: 240px;
                    height: 170px;
                    left: 4%;
                    top: 12%;
                    background: rgba(118, 81, 220, .55);
                    animation: sh-drift-a 14s ease-in-out infinite;
                }

                .sh-aurora span:nth-child(2) {
                    width: 210px;
                    height: 150px;
                    left: 26%;
                    top: 30%;
                    background: rgba(69, 213, 245, .3);
                    animation: sh-drift-b 17s ease-in-out infinite;
                }

                .sh-header > div:not(.sh-aurora) {
                    position: relative;
                    z-index: 1;
                }

                .sh-eyebrow {
                    color: var(--sh-violet);
                    font: 12px "JetBrains Mono", monospace;
                    letter-spacing: 1.5px;
                    margin: 0 0 9px;
                }

                .sh-eyebrow::after {
                    content: "▍";
                    margin-left: 3px;
                    animation: sh-blink 1.1s steps(2) infinite;
                }

                @keyframes sh-blink {
                    50% { opacity: 0; }
                }

                .sh-title {
                    font-size: clamp(23px, 3vw, 30px);
                    font-weight: 750;
                    letter-spacing: -.8px;
                    margin: 0;
                }

                .sh-gradient-text {
                    background: linear-gradient(100deg, #49d6f6, #a58aff, #49d6f6);
                    background-size: 220% 100%;
                    -webkit-background-clip: text;
                    background-clip: text;
                    color: transparent;
                    animation: sh-shimmer 7s linear infinite;
                }

                .sh-description {
                    color: var(--sh-muted);
                    font-size: 13px;
                    margin: 8px 0 0;
                    line-height: 1.6;
                }

                .sh-user-location {
                    display: flex;
                    align-items: center;
                    gap: 9px;
                    padding: 10px 16px;
                    border: 1px solid rgba(139, 92, 246, .23);
                    border-radius: 999px;
                    background: rgba(139, 92, 246, .09);
                    color: #c7b7ff;
                    font-size: 12px;
                    font-weight: 600;
                    backdrop-filter: blur(10px);
                    transition: border-color .25s ease, background .25s ease, transform .25s var(--sh-ease);
                }

                .sh-user-location:hover {
                    border-color: rgba(167, 139, 250, .45);
                    background: rgba(139, 92, 246, .14);
                    transform: translateY(-1px);
                }

                .sh-location-dot {
                    width: 7px;
                    height: 7px;
                    background: #a78bfa;
                    border-radius: 50%;
                    box-shadow: 0 0 12px #a78bfa;
                    animation: sh-pulse 2.2s ease-in-out infinite;
                }

                /* ---------- Toolbar (floating pill) ---------- */
                .sh-toolbar {
                    position: relative;
                    z-index: 5;
                    display: flex;
                    flex-wrap: wrap;
                    align-items: center;
                    gap: 10px;
                    padding: 9px 10px;
                    margin-bottom: 14px;
                    border: 1px solid var(--sh-border);
                    border-radius: 999px;
                    background: var(--sh-panel);
                    backdrop-filter: blur(16px);
                    box-shadow: 0 10px 34px rgba(5, 6, 20, .35);
                    animation: sh-rise .55s .06s var(--sh-ease) both;
                }

                .sh-select-wrap {
                    position: relative;
                    display: inline-flex;
                }

                .sh-select-wrap::after {
                    content: "";
                    position: absolute;
                    right: 15px;
                    top: 50%;
                    width: 6px;
                    height: 6px;
                    border-right: 1.5px solid #8b90ab;
                    border-bottom: 1.5px solid #8b90ab;
                    transform: translateY(-70%) rotate(45deg);
                    pointer-events: none;
                    transition: border-color .2s ease;
                }

                .sh-select-wrap:hover::after {
                    border-color: #c7b7ff;
                }

                .sh-select {
                    appearance: none;
                    -webkit-appearance: none;
                    min-width: 145px;
                    padding: 9px 34px 9px 15px;
                    border: 1px solid transparent;
                    border-radius: 999px;
                    outline: none;
                    background: rgba(148, 163, 184, .08);
                    color: #e5e7f5;
                    font-size: 12px;
                    cursor: pointer;
                    transition: border-color .2s ease, box-shadow .2s ease, background .2s ease;
                }

                .sh-select option {
                    background: #17192d;
                }

                .sh-select:hover {
                    border-color: var(--sh-border-strong);
                    background: rgba(148, 163, 184, .13);
                }

                .sh-select:focus,
                .sh-input:focus {
                    border-color: rgba(167, 139, 250, .7);
                    box-shadow: 0 0 0 3px rgba(139, 92, 246, .12);
                }

                .sh-stats {
                    display: flex;
                    align-items: center;
                    gap: 8px;
                    margin: 0 4px;
                }

                .sh-stat {
                    display: inline-flex;
                    align-items: center;
                    gap: 6px;
                    padding: 6px 11px;
                    border-radius: 999px;
                    background: rgba(148, 163, 184, .07);
                    color: var(--sh-muted);
                    font: 11px "JetBrains Mono", monospace;
                }

                .sh-stat b {
                    color: #e9e9ff;
                    font-weight: 700;
                    transition: color .3s ease;
                }

                /* ---------- Buttons ---------- */
                .sh-button {
                    position: relative;
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    gap: 8px;
                    padding: 10px 16px;
                    border: 1px solid transparent;
                    border-radius: 999px;
                    font-size: 12px;
                    font-weight: 650;
                    cursor: pointer;
                    overflow: hidden;
                    transition: transform .2s var(--sh-ease), box-shadow .2s ease, background .2s ease, border-color .2s ease;
                    white-space: nowrap;
                }

                .sh-button:active:not(:disabled) {
                    transform: translateY(0) scale(.96);
                }

                .sh-button:disabled {
                    opacity: .45;
                    cursor: not-allowed;
                }

                .sh-button-primary {
                    color: white;
                    background: linear-gradient(110deg, #7651dc, #5941bb);
                    box-shadow: 0 5px 18px rgba(105, 75, 210, .22);
                }

                .sh-button-primary::after {
                    content: "";
                    position: absolute;
                    top: 0;
                    bottom: 0;
                    left: 0;
                    width: 40%;
                    background: linear-gradient(90deg, transparent, rgba(255, 255, 255, .28), transparent);
                    transform: translateX(-120%) skewX(-18deg);
                    pointer-events: none;
                }

                .sh-button-primary:hover:not(:disabled) {
                    transform: translateY(-1px);
                    box-shadow: 0 8px 26px rgba(105, 75, 210, .4);
                }

                .sh-button-primary:hover:not(:disabled)::after {
                    animation: sh-sweep .8s ease;
                }

                .sh-button-secondary {
                    background: rgba(148, 163, 184, .07);
                    border-color: var(--sh-border);
                    color: #c5c9dc;
                }

                .sh-button-secondary:hover:not(:disabled) {
                    background: rgba(148, 163, 184, .13);
                    border-color: var(--sh-border-strong);
                }

                .sh-btn-spinner {
                    width: 12px;
                    height: 12px;
                    border: 2px solid rgba(255, 255, 255, .3);
                    border-top-color: #fff;
                    border-radius: 50%;
                    animation: sh-spin .7s linear infinite;
                }

                /* ---------- "+ New" menu ---------- */
                .sh-new {
                    position: relative;
                }

                .sh-new-button {
                    padding-right: 14px;
                }

                .sh-new-plus {
                    display: inline-block;
                    font-size: 16px;
                    font-weight: 500;
                    line-height: 1;
                    transition: transform .35s var(--sh-ease);
                }

                .sh-new-button[aria-expanded="true"] .sh-new-plus {
                    transform: rotate(135deg);
                }

                .sh-menu {
                    position: absolute;
                    top: calc(100% + 10px);
                    right: 0;
                    z-index: 20;
                    width: 262px;
                    padding: 7px;
                    border: 1px solid var(--sh-border-strong);
                    border-radius: 16px;
                    background: rgba(18, 20, 40, .96);
                    backdrop-filter: blur(20px);
                    box-shadow: 0 22px 50px rgba(3, 4, 16, .6), 0 0 0 1px rgba(139, 92, 246, .08);
                    transform-origin: top right;
                    animation: sh-pop .22s var(--sh-ease) both;
                }

                .sh-menu-item {
                    display: flex;
                    align-items: center;
                    gap: 12px;
                    width: 100%;
                    padding: 10px 11px;
                    border: none;
                    border-radius: 11px;
                    background: none;
                    color: inherit;
                    text-align: left;
                    cursor: pointer;
                    transition: background .2s ease, transform .2s var(--sh-ease);
                    animation: sh-rise .3s var(--sh-ease) both;
                }

                .sh-menu-item:nth-child(2) { animation-delay: 60ms; }

                .sh-menu-item:hover:not(:disabled) {
                    background: rgba(139, 92, 246, .13);
                    transform: translateX(3px);
                }

                .sh-menu-item:disabled {
                    opacity: .4;
                    cursor: not-allowed;
                }

                .sh-menu-icon {
                    display: grid;
                    place-items: center;
                    width: 36px;
                    height: 36px;
                    flex-shrink: 0;
                    border-radius: 10px;
                    font-size: 17px;
                    transition: transform .3s var(--sh-ease);
                }

                .sh-menu-item:hover:not(:disabled) .sh-menu-icon {
                    transform: scale(1.12) rotate(-6deg);
                }

                .sh-menu-icon-folder {
                    background: rgba(139, 92, 246, .16);
                    border: 1px solid rgba(167, 139, 250, .25);
                }

                .sh-menu-icon-file {
                    background: rgba(69, 213, 245, .12);
                    border: 1px solid rgba(69, 213, 245, .25);
                }

                .sh-menu-title {
                    display: block;
                    font-size: 12px;
                    font-weight: 650;
                    color: #f0efff;
                }

                .sh-menu-sub {
                    display: block;
                    margin-top: 3px;
                    font-size: 10px;
                    color: #858ba7;
                }

                /* ---------- Notes, breadcrumbs ---------- */
                .sh-contribute-note {
                    display: flex;
                    gap: 9px;
                    align-items: flex-start;
                    padding: 11px 14px;
                    border: 1px solid rgba(251, 146, 60, .18);
                    border-radius: 14px;
                    background: rgba(251, 146, 60, .05);
                    color: #b9a898;
                    font-size: 11px;
                    line-height: 1.6;
                    margin: 0 0 14px;
                    animation: sh-drop .35s var(--sh-ease) both;
                }

                .sh-contribute-note b {
                    color: #fdba74;
                    font-weight: 650;
                }

                .sh-breadcrumbs {
                    display: flex;
                    align-items: center;
                    flex-wrap: wrap;
                    gap: 4px;
                    padding: 2px 2px;
                    margin-bottom: 22px;
                    font-size: 12px;
                    animation: sh-rise .5s .1s var(--sh-ease) both;
                }

                .sh-crumb-item {
                    display: inline-flex;
                    align-items: center;
                    gap: 4px;
                    animation: sh-pop .3s var(--sh-ease) both;
                }

                .sh-crumb {
                    padding: 5px 10px;
                    background: none;
                    border: none;
                    border-radius: 999px;
                    color: #a78bfa;
                    cursor: pointer;
                    font-size: 12px;
                    transition: background .2s ease, color .2s ease;
                }

                .sh-crumb:hover {
                    color: #d2c5ff;
                    background: rgba(139, 92, 246, .12);
                }

                .sh-crumb-current {
                    color: white;
                    font-weight: 600;
                    background: rgba(148, 163, 184, .1);
                }

                .sh-crumb-separator {
                    color: #50546e;
                    font-size: 12px;
                }

                /* ---------- Sections (no boxes, divider lines) ---------- */
                .sh-section {
                    margin-bottom: 30px;
                    animation: sh-rise .5s var(--sh-ease) both;
                }

                .sh-section-heading {
                    display: flex;
                    align-items: center;
                    gap: 12px;
                    margin-bottom: 16px;
                }

                .sh-section-title {
                    display: flex;
                    align-items: center;
                    gap: 8px;
                    margin: 0;
                    color: #ececff;
                    font: 600 11px "JetBrains Mono", monospace;
                    letter-spacing: 1.4px;
                    text-transform: uppercase;
                }

                .sh-section-line {
                    flex: 1;
                    height: 1px;
                    background: linear-gradient(90deg, rgba(148, 163, 184, .25), transparent);
                }

                .sh-count {
                    font: 11px "JetBrains Mono", monospace;
                    color: var(--sh-muted);
                    padding: 3px 9px;
                    border-radius: 999px;
                    background: rgba(148, 163, 184, .08);
                }

                /* ---------- Folders: tabbed folder shape ---------- */
                .sh-folder-grid {
                    display: grid;
                    grid-template-columns: repeat(auto-fill, minmax(min(100%, 230px), 1fr));
                    gap: 24px 16px;
                    padding-top: 12px;
                }

                .sh-folder-card {
                    --mx: 50%;
                    --my: 50%;
                    position: relative;
                    display: flex;
                    align-items: center;
                    gap: 8px;
                    min-width: 0;
                    padding: 16px 12px 16px 16px;
                    border: 1px solid var(--sh-border);
                    border-radius: 4px 16px 16px 16px;
                    background:
                        radial-gradient(180px circle at var(--mx) var(--my), rgba(139, 92, 246, .16), transparent 70%),
                        rgba(15, 17, 36, .72);
                    transition: border-color .25s ease, transform .3s var(--sh-ease), box-shadow .3s ease;
                    animation: sh-rise .5s var(--sh-ease) both;
                    animation-delay: calc(var(--i, 0) * 55ms);
                }

                /* the folder tab */
                .sh-folder-card::before {
                    content: "";
                    position: absolute;
                    left: -1px;
                    top: -11px;
                    width: 62px;
                    height: 12px;
                    border: 1px solid var(--sh-border);
                    border-bottom: none;
                    border-radius: 9px 9px 0 0;
                    background: rgba(26, 24, 56, .95);
                    transition: border-color .25s ease, background .25s ease, width .3s var(--sh-ease);
                }

                .sh-folder-card:hover {
                    border-color: rgba(139, 92, 246, .55);
                    transform: translateY(-4px);
                    box-shadow: 0 16px 34px rgba(8, 6, 28, .5), 0 0 28px rgba(118, 81, 220, .12);
                }

                .sh-folder-card:hover::before {
                    width: 84px;
                    border-color: rgba(139, 92, 246, .55);
                    background: rgba(60, 40, 120, .9);
                }

                .sh-folder-open {
                    display: flex;
                    align-items: center;
                    gap: 12px;
                    flex: 1;
                    min-width: 0;
                    padding: 0;
                    text-align: left;
                    color: inherit;
                    border: none;
                    background: none;
                    cursor: pointer;
                }

                .sh-folder-text {
                    display: block;
                    min-width: 0;
                }

                .sh-folder-icon {
                    display: grid;
                    place-items: center;
                    width: 44px;
                    height: 44px;
                    flex-shrink: 0;
                    border: 1px solid rgba(167, 139, 250, .22);
                    border-radius: 13px;
                    background: linear-gradient(145deg, rgba(139, 92, 246, .22), rgba(69, 213, 245, .08));
                    font-size: 21px;
                    transition: transform .35s var(--sh-ease);
                }

                .sh-folder-card:hover .sh-folder-icon {
                    transform: scale(1.1) rotate(-6deg);
                }

                .sh-folder-name {
                    display: block;
                    overflow: hidden;
                    color: #f0efff;
                    font-size: 13px;
                    font-weight: 650;
                    text-overflow: ellipsis;
                    white-space: nowrap;
                }

                .sh-folder-owner {
                    display: flex;
                    align-items: center;
                    gap: 6px;
                    margin-top: 6px;
                    color: #858ba7;
                    font-size: 10px;
                    overflow: hidden;
                    text-overflow: ellipsis;
                    white-space: nowrap;
                }

                .sh-avatar {
                    display: inline-grid;
                    place-items: center;
                    width: 15px;
                    height: 15px;
                    flex-shrink: 0;
                    border-radius: 50%;
                    background: linear-gradient(135deg, #7651dc, #45d5f5);
                    color: white;
                    font-size: 8px;
                    font-weight: 700;
                }

                .sh-icon-button {
                    display: grid;
                    place-items: center;
                    width: 28px;
                    height: 28px;
                    flex-shrink: 0;
                    border: 1px solid transparent;
                    border-radius: 50%;
                    background: transparent;
                    color: #7e849e;
                    font-size: 11px;
                    cursor: pointer;
                    opacity: .5;
                    transition: background .2s ease, color .2s ease, opacity .2s ease, transform .2s ease;
                }

                .sh-folder-card:hover .sh-icon-button,
                .sh-icon-button:focus-visible {
                    opacity: 1;
                }

                .sh-icon-button:hover {
                    background: rgba(239, 68, 68, .14);
                    color: #fb7185;
                    transform: rotate(90deg) scale(1.1);
                }

                /* ---------- Files: open rows with colour accents ---------- */
                .sh-file-list {
                    display: flex;
                    flex-direction: column;
                }

                .sh-file-card {
                    --tone: #45d5f5;
                    --mx: 50%;
                    --my: 50%;
                    position: relative;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    flex-wrap: wrap;
                    gap: 13px;
                    padding: 13px 14px 13px 18px;
                    border-bottom: 1px solid var(--sh-border);
                    border-radius: 14px;
                    background: radial-gradient(320px circle at var(--mx) var(--my), color-mix(in srgb, var(--tone) 11%, transparent), transparent 70%);
                    transition: transform .3s var(--sh-ease), background .3s ease;
                    animation: sh-rise .5s var(--sh-ease) both;
                    animation-delay: calc(var(--i, 0) * 55ms);
                }

                .sh-file-card::before {
                    content: "";
                    position: absolute;
                    left: 4px;
                    top: 22%;
                    bottom: 22%;
                    width: 3px;
                    border-radius: 3px;
                    background: var(--tone);
                    box-shadow: 0 0 12px var(--tone);
                    opacity: .35;
                    transform: scaleY(.55);
                    transition: opacity .3s ease, transform .35s var(--sh-ease);
                }

                .sh-file-card:hover {
                    transform: translateX(4px);
                    border-bottom-color: transparent;
                }

                .sh-file-card:hover::before {
                    opacity: 1;
                    transform: scaleY(1);
                }

                .sh-file-info {
                    display: flex;
                    align-items: center;
                    gap: 14px;
                    flex: 1;
                    min-width: 190px;
                }

                .sh-file-text {
                    min-width: 0;
                    flex: 1;
                }

                .sh-file-icon {
                    display: grid;
                    place-items: center;
                    width: 44px;
                    height: 44px;
                    flex-shrink: 0;
                    border: 1px solid color-mix(in srgb, var(--tone) 35%, transparent);
                    border-radius: 50%;
                    background: color-mix(in srgb, var(--tone) 13%, transparent);
                    font-size: 19px;
                    transition: transform .35s var(--sh-ease), box-shadow .3s ease;
                }

                .sh-file-card:hover .sh-file-icon {
                    transform: scale(1.1) rotate(8deg);
                    box-shadow: 0 0 20px color-mix(in srgb, var(--tone) 40%, transparent);
                }

                .sh-file-name {
                    overflow: hidden;
                    color: #eeeefe;
                    font-size: 13px;
                    font-weight: 650;
                    text-overflow: ellipsis;
                    white-space: nowrap;
                    margin: 0;
                }

                .sh-file-meta {
                    display: flex;
                    align-items: center;
                    flex-wrap: wrap;
                    gap: 8px;
                    margin-top: 6px;
                    color: #858ba7;
                    font-size: 10px;
                }

                .sh-file-ext {
                    padding: 2px 7px;
                    border-radius: 999px;
                    background: color-mix(in srgb, var(--tone) 16%, transparent);
                    color: var(--tone);
                    font: 700 9px "JetBrains Mono", monospace;
                    letter-spacing: .6px;
                }

                .sh-file-actions {
                    display: flex;
                    align-items: center;
                    flex-wrap: wrap;
                    gap: 4px;
                }

                .sh-action {
                    display: inline-flex;
                    align-items: center;
                    padding: 6px 12px;
                    border: 1px solid transparent;
                    border-radius: 999px;
                    background: none;
                    font-size: 11px;
                    font-weight: 600;
                    text-decoration: none;
                    cursor: pointer;
                    transition: background .2s ease, color .2s ease, border-color .2s ease, transform .2s ease;
                }

                .sh-action:hover {
                    transform: translateY(-1px);
                }

                .sh-action:active {
                    transform: scale(.94);
                }

                .sh-action-open { color: #a78bfa; }
                .sh-action-open:hover {
                    color: #d0c2ff;
                    background: rgba(139, 92, 246, .13);
                    border-color: rgba(139, 92, 246, .28);
                }

                .sh-action-download { color: #45d5f5; }
                .sh-action-download:hover {
                    color: #a0efff;
                    background: rgba(69, 213, 245, .11);
                    border-color: rgba(69, 213, 245, .28);
                }

                .sh-action-delete { color: #fb7185; }
                .sh-action-delete:hover {
                    color: #fecdd3;
                    background: rgba(239, 68, 68, .11);
                    border-color: rgba(239, 68, 68, .28);
                }

                .sh-action-report { color: #fb923c; }
                .sh-action-report:hover {
                    color: #fed7aa;
                    background: rgba(251, 146, 60, .11);
                    border-color: rgba(251, 146, 60, .28);
                }

                /* ---------- Empty state ---------- */
                .sh-empty {
                    position: relative;
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                    min-height: 240px;
                    padding: 34px 25px;
                    border: 1px dashed rgba(148, 163, 184, .2);
                    border-radius: 24px;
                    background: radial-gradient(ellipse at 50% 30%, rgba(139, 92, 246, .09), transparent 65%);
                    text-align: center;
                    animation: sh-fade .6s ease both;
                }

                .sh-empty-orbit {
                    position: relative;
                    display: grid;
                    place-items: center;
                    width: 84px;
                    height: 84px;
                    margin-bottom: 16px;
                }

                .sh-empty-orbit::before,
                .sh-empty-orbit::after {
                    content: "";
                    position: absolute;
                    inset: 0;
                    border-radius: 50%;
                    border: 1px dashed rgba(167, 139, 250, .35);
                    animation: sh-border-spin 14s linear infinite;
                }

                .sh-empty-orbit::after {
                    inset: 10px;
                    border-color: rgba(69, 213, 245, .3);
                    animation-direction: reverse;
                    animation-duration: 9s;
                }

                .sh-empty-icon {
                    display: grid;
                    place-items: center;
                    width: 46px;
                    height: 46px;
                    border-radius: 50%;
                    background: rgba(139, 92, 246, .14);
                    font-size: 22px;
                    animation: sh-float 3.2s ease-in-out infinite;
                }

                .sh-empty-title {
                    color: #dde0f2;
                    font-size: 13px;
                    font-weight: 650;
                    margin: 0;
                }

                .sh-empty-description {
                    color: #7e849e;
                    font-size: 11px;
                    margin: 6px 0 0;
                    line-height: 1.6;
                    max-width: 330px;
                }

                /* ---------- Create folder form ---------- */
                .sh-form {
                    display: flex;
                    align-items: center;
                    flex-wrap: wrap;
                    gap: 10px;
                    padding: 12px;
                    border: 1px solid rgba(139, 92, 246, .28);
                    border-radius: 20px;
                    background: rgba(139, 92, 246, .06);
                    margin-bottom: 20px;
                    animation: sh-drop .35s var(--sh-ease) both;
                }

                .sh-input {
                    flex: 1;
                    min-width: 170px;
                    padding: 11px 15px;
                    border: 1px solid var(--sh-border);
                    border-radius: 999px;
                    outline: none;
                    background: #101225;
                    color: white;
                    font-size: 12px;
                    transition: border-color .2s ease, box-shadow .2s ease;
                }

                .sh-input::placeholder {
                    color: #777e99;
                }

                /* ---------- Alerts ---------- */
                .sh-alert {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 12px;
                    padding: 12px 16px;
                    margin-bottom: 16px;
                    border-radius: 999px;
                    font-size: 12px;
                    line-height: 1.5;
                    animation: sh-drop .35s var(--sh-ease) both;
                }

                .sh-alert-error {
                    border: 1px solid rgba(248, 113, 113, .2);
                    background: rgba(239, 68, 68, .08);
                    color: #fca5a5;
                }

                .sh-alert-success {
                    position: relative;
                    overflow: hidden;
                    border: 1px solid rgba(52, 211, 153, .2);
                    background: rgba(16, 185, 129, .08);
                    color: #6ee7b7;
                }

                .sh-alert-success::after {
                    content: "";
                    position: absolute;
                    left: 0;
                    bottom: 0;
                    height: 2px;
                    width: 100%;
                    background: linear-gradient(90deg, #34d399, #45d5f5);
                    transform-origin: left;
                    animation: sh-countdown 3s linear forwards;
                }

                .sh-alert-close {
                    display: grid;
                    place-items: center;
                    width: 24px;
                    height: 24px;
                    border: none;
                    border-radius: 50%;
                    background: none;
                    color: inherit;
                    cursor: pointer;
                    font-size: 16px;
                    transition: background .2s ease, transform .25s ease;
                }

                .sh-alert-close:hover {
                    background: rgba(255, 255, 255, .1);
                    transform: rotate(90deg);
                }

                /* ---------- Uploading bar ---------- */
                .sh-uploading {
                    position: relative;
                    height: 3px;
                    margin-bottom: 18px;
                    border-radius: 3px;
                    background: rgba(148, 163, 184, .1);
                    overflow: hidden;
                    animation: sh-fade .25s ease both;
                }

                .sh-uploading::after {
                    content: "";
                    position: absolute;
                    inset: 0;
                    width: 40%;
                    border-radius: 3px;
                    background: linear-gradient(90deg, #7651dc, #45d5f5);
                    animation: sh-slide 1.1s var(--sh-ease) infinite;
                }

                @keyframes sh-slide {
                    from { transform: translateX(-100%); }
                    to { transform: translateX(260%); }
                }

                /* ---------- Loading skeleton ---------- */
                .sh-loading {
                    animation: sh-fade .3s ease both;
                }

                .sh-loading-label {
                    display: flex;
                    align-items: center;
                    gap: 10px;
                    margin-bottom: 18px;
                    color: var(--sh-muted);
                    font-size: 12px;
                }

                .sh-spinner {
                    width: 18px;
                    height: 18px;
                    border: 2px solid rgba(167, 139, 250, .2);
                    border-top-color: #a78bfa;
                    border-radius: 50%;
                    animation: sh-spin .8s linear infinite;
                }

                .sh-skeleton-grid {
                    display: grid;
                    grid-template-columns: repeat(auto-fill, minmax(min(100%, 230px), 1fr));
                    gap: 24px 16px;
                    padding-top: 12px;
                }

                .sh-skeleton {
                    height: 76px;
                    border: 1px solid var(--sh-border);
                    border-radius: 4px 16px 16px 16px;
                    background: linear-gradient(
                        100deg,
                        rgba(148, 163, 184, .04) 30%,
                        rgba(148, 163, 184, .11) 50%,
                        rgba(148, 163, 184, .04) 70%
                    );
                    background-size: 200% 100%;
                    animation: sh-shimmer 1.6s linear infinite;
                }

                /* ---------- Drag overlay ---------- */
                .sh-drop-overlay {
                    position: fixed;
                    inset: 0;
                    z-index: 60;
                    display: grid;
                    place-items: center;
                    background: rgba(9, 10, 24, .72);
                    backdrop-filter: blur(6px);
                    pointer-events: none;
                    animation: sh-fade .2s ease both;
                }

                .sh-drop-box {
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    gap: 8px;
                    padding: 46px 62px;
                    border: 2px dashed rgba(167, 139, 250, .65);
                    border-radius: 28px;
                    background: rgba(139, 92, 246, .1);
                    text-align: center;
                    box-shadow: 0 0 60px rgba(118, 81, 220, .3);
                    animation: sh-pop .3s var(--sh-ease) both;
                }

                .sh-drop-arrow {
                    font-size: 34px;
                    animation: sh-float 1.4s ease-in-out infinite;
                }

                .sh-drop-title {
                    margin: 0;
                    font-size: 15px;
                    font-weight: 700;
                    color: #f1f2fb;
                }

                .sh-drop-sub {
                    margin: 0;
                    font-size: 11px;
                    color: #a8aec8;
                }

                @media (max-width: 720px) {
                    .sh-toolbar {
                        border-radius: 22px;
                        align-items: stretch;
                    }

                    .sh-select-wrap {
                        flex: 1;
                    }

                    .sh-select {
                        flex: 1;
                        min-width: 0;
                        width: 100%;
                    }

                    .sh-stats {
                        order: 3;
                        width: 100%;
                        margin: 0;
                    }

                    .sh-new {
                        width: 100%;
                    }

                    .sh-new .sh-button {
                        width: 100%;
                    }

                    .sh-menu {
                        width: 100%;
                    }

                    .sh-user-location {
                        width: 100%;
                    }

                    .sh-file-card {
                        align-items: flex-start;
                    }

                    .sh-file-card:hover {
                        transform: none;
                    }

                    .sh-file-actions {
                        width: 100%;
                        padding-left: 58px;
                    }

                    .sh-icon-button {
                        opacity: 1;
                    }
                }

                @media (prefers-reduced-motion: reduce) {
                    .study-hub *,
                    .study-hub *::before,
                    .study-hub *::after {
                        animation-duration: .01ms !important;
                        animation-delay: 0ms !important;
                        transition-duration: .01ms !important;
                    }
                }
            `}</style>

            {/* DRAG-AND-DROP OVERLAY */}
            {dragging && isOwnLocation && (
                <div className="sh-drop-overlay" aria-hidden="true">
                    <div className="sh-drop-box">
                        <span className="sh-drop-arrow">⬆️</span>
                        <p className="sh-drop-title">Drop to upload</p>
                        <p className="sh-drop-sub">
                            Into {currentFolder ? currentFolder.name : `${selectedBranch} · ${currentYearLabel}`}
                        </p>
                    </div>
                </div>
            )}

            {/* HIDDEN FILE INPUT (shared by "+ New → File" and drag-drop) */}
            <input
                ref={fileInputRef}
                type="file"
                accept={ALLOWED_EXTENSIONS.map((ext) => `.${ext}`).join(",")}
                style={{ display: "none" }}
                onChange={handleUpload}
            />

            {/* HEADER */}
            <div className="sh-header">
                <div className="sh-aurora" aria-hidden="true">
                    <span />
                    <span />
                </div>

                <div>
                    <p className="sh-eyebrow">// collaborative resources</p>

                    <h2 className="sh-title">
                        Study <span className="sh-gradient-text">Hub</span>
                    </h2>

                    <p className="sh-description">
                        Explore, organize and share academic resources across branches.
                    </p>
                </div>

                <div className="sh-user-location">
                    <span className="sh-location-dot" />
                    {user?.branch || "Your Branch"} ·{" "}
                    {YEARS[userYear - 1]?.label || "Year"}
                </div>
            </div>

            {/* TOOLBAR */}
            <div className="sh-toolbar">
                <div className="sh-select-wrap">
                    <select
                        value={selectedBranch}
                        onChange={(e) =>
                            handleLocationChange("branch", e.target.value)
                        }
                        className="sh-select"
                        aria-label="Select branch"
                    >
                        {locations.map((location) => (
                            <option key={location.branch} value={location.branch}>
                                {location.branch}
                            </option>
                        ))}
                    </select>
                </div>

                <div className="sh-select-wrap">
                    <select
                        value={selectedYear}
                        onChange={(e) =>
                            handleLocationChange("year", e.target.value)
                        }
                        className="sh-select"
                        aria-label="Select academic year"
                    >
                        {YEARS.map((year) => (
                            <option key={year.value} value={year.value}>
                                {year.label}
                            </option>
                        ))}
                    </select>
                </div>

                <div style={{ flex: 1 }} />

                {!loading && (
                    <div className="sh-stats">
                        <span className="sh-stat">
                            📁 <b>{folders.length}</b>
                        </span>
                        <span className="sh-stat">
                            📄 <b>{files.length}</b>
                        </span>
                    </div>
                )}

                <div className="sh-new" ref={newMenuRef}>
                    <button
                        type="button"
                        onClick={() => setShowNewMenu((open) => !open)}
                        disabled={!isOwnLocation || uploading}
                        aria-haspopup="menu"
                        aria-expanded={showNewMenu}
                        className="sh-button sh-button-primary sh-new-button"
                    >
                        {uploading ? (
                            <>
                                <span className="sh-btn-spinner" />
                                Uploading...
                            </>
                        ) : (
                            <>
                                <span className="sh-new-plus">+</span>
                                New
                            </>
                        )}
                    </button>

                    {showNewMenu && (
                        <div className="sh-menu" role="menu">
                            <button
                                type="button"
                                role="menuitem"
                                onClick={handleNewFolderClick}
                                className="sh-menu-item"
                            >
                                <span className="sh-menu-icon sh-menu-icon-folder">📁</span>
                                <span>
                                    <span className="sh-menu-title">New folder</span>
                                    <span className="sh-menu-sub">
                                        Organise resources, nest as deep as you like
                                    </span>
                                </span>
                            </button>

                            <button
                                type="button"
                                role="menuitem"
                                onClick={handleNewFileClick}
                                className="sh-menu-item"
                            >
                                <span className="sh-menu-icon sh-menu-icon-file">📄</span>
                                <span>
                                    <span className="sh-menu-title">Upload file</span>
                                    <span className="sh-menu-sub">
                                        PDF, docs, slides, images · Max 15 MB
                                    </span>
                                </span>
                            </button>
                        </div>
                    )}
                </div>
            </div>

            {!isOwnLocation && (
                <p className="sh-contribute-note">
                    <span aria-hidden="true">🔒</span>
                    <span>
                        You are browsing <b>{selectedBranch} · {currentYearLabel}</b>.
                        You can view and download resources, but contributions are
                        restricted to your own branch and academic year.
                    </span>
                </p>
            )}

            {/* BREADCRUMBS */}
            <nav className="sh-breadcrumbs" aria-label="Folder path">
                <button
                    type="button"
                    onClick={() => navigateToFolder(-1)}
                    className={`sh-crumb ${!currentFolder ? "sh-crumb-current" : ""}`}
                >
                    {selectedBranch || "Branch"}
                </button>

                <span className="sh-crumb-separator">›</span>

                <button
                    type="button"
                    onClick={() => navigateToFolder(-1)}
                    className="sh-crumb"
                >
                    {currentYearLabel}
                </button>

                {folderStack.map((folder, index) => (
                    <span key={folder._id} className="sh-crumb-item">
                        <span className="sh-crumb-separator">›</span>

                        <button
                            type="button"
                            onClick={() => navigateToFolder(index)}
                            className={`sh-crumb ${index === folderStack.length - 1
                                    ? "sh-crumb-current"
                                    : ""
                                }`}
                        >
                            {folder.name}
                        </button>
                    </span>
                ))}
            </nav>

            {/* SUCCESS MESSAGE */}
            {success && (
                <div className="sh-alert sh-alert-success" role="status">
                    <span>✓ {success}</span>
                    <button
                        type="button"
                        onClick={() => setSuccess("")}
                        className="sh-alert-close"
                        aria-label="Dismiss message"
                    >
                        ×
                    </button>
                </div>
            )}

            {/* ERROR MESSAGE */}
            {error && (
                <div className="sh-alert sh-alert-error" role="alert">
                    <span>⚠ {error}</span>
                    <button
                        type="button"
                        onClick={() => setError("")}
                        className="sh-alert-close"
                        aria-label="Dismiss error"
                    >
                        ×
                    </button>
                </div>
            )}

            {/* UPLOAD PROGRESS */}
            {uploading && <div className="sh-uploading" aria-hidden="true" />}

            {/* CREATE FOLDER FORM */}
            {showCreateFolder && (
                <form onSubmit={handleCreateFolder} className="sh-form">
                    <input
                        value={folderName}
                        onChange={(e) => setFolderName(e.target.value)}
                        placeholder="Enter folder name..."
                        maxLength={80}
                        autoFocus
                        className="sh-input"
                    />

                    <button
                        type="submit"
                        disabled={creating || !folderName.trim()}
                        className="sh-button sh-button-primary"
                    >
                        {creating && <span className="sh-btn-spinner" />}
                        {creating ? "Creating..." : "Create folder"}
                    </button>

                    <button
                        type="button"
                        onClick={() => {
                            setShowCreateFolder(false);
                            setFolderName("");
                        }}
                        className="sh-button sh-button-secondary"
                    >
                        Cancel
                    </button>
                </form>
            )}

            {/* MAIN CONTENT */}
            {loading ? (
                <div className="sh-loading" aria-busy="true">
                    <div className="sh-loading-label">
                        <div className="sh-spinner" />
                        Loading academic resources...
                    </div>

                    <div className="sh-skeleton-grid">
                        {[0, 1, 2, 3, 4, 5].map((item) => (
                            <div
                                key={item}
                                className="sh-skeleton"
                                style={{ animationDelay: `${item * 80}ms` }}
                            />
                        ))}
                    </div>
                </div>
            ) : isEmpty ? (
                <div className="sh-empty">
                    <div className="sh-empty-orbit">
                        <div className="sh-empty-icon">📂</div>
                    </div>

                    <p className="sh-empty-title">
                        {currentFolder ? "This folder is empty" : "Nothing here yet"}
                    </p>

                    <p className="sh-empty-description">
                        {isOwnLocation
                            ? "Use + New to add a folder or upload a file — or just drag a file anywhere on this page."
                            : "No resources have been shared in this location yet."}
                    </p>
                </div>
            ) : (
                <>
                    {/* FOLDERS */}
                    {folders.length > 0 && (
                        <div className="sh-section">
                            <div className="sh-section-heading">
                                <h3 className="sh-section-title">
                                    <span>📁</span>
                                    Folders
                                </h3>

                                <span className="sh-section-line" />

                                <span className="sh-count">
                                    {folders.length} {folders.length === 1 ? "folder" : "folders"}
                                </span>
                            </div>

                            <div className="sh-folder-grid">
                                {folders.map((folder, index) => {
                                    const isFolderOwner =
                                        String(folder.createdBy?._id || folder.createdBy) ===
                                        String(userId);

                                    const ownerName =
                                        folder.createdBy?.fullName || "Student";

                                    return (
                                        <div
                                            key={folder._id}
                                            className="sh-folder-card"
                                            style={{ "--i": Math.min(index, 12) }}
                                            onMouseMove={trackSpotlight}
                                        >
                                            <button
                                                type="button"
                                                onClick={() => openFolder(folder)}
                                                className="sh-folder-open"
                                            >
                                                <span className="sh-folder-icon">
                                                    📁
                                                </span>

                                                <span className="sh-folder-text">
                                                    <span className="sh-folder-name">
                                                        {folder.name}
                                                    </span>

                                                    <span className="sh-folder-owner">
                                                        <span className="sh-avatar">
                                                            {ownerName.charAt(0).toUpperCase()}
                                                        </span>
                                                        {ownerName}
                                                    </span>
                                                </span>
                                            </button>

                                            {isFolderOwner && (
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        handleDeleteFolder(folder)
                                                    }
                                                    title="Delete folder"
                                                    aria-label={`Delete folder ${folder.name}`}
                                                    className="sh-icon-button"
                                                >
                                                    ✕
                                                </button>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    {/* FILES */}
                    {files.length > 0 && (
                        <div className="sh-section">
                            <div className="sh-section-heading">
                                <h3 className="sh-section-title">
                                    <span>📄</span>
                                    Files
                                </h3>

                                <span className="sh-section-line" />

                                <span className="sh-count">
                                    {files.length} {files.length === 1 ? "file" : "files"}
                                </span>
                            </div>

                            <div className="sh-file-list">
                                {files.map((file, index) => {
                                    const isOwner =
                                        String(
                                            file.uploadedBy?._id ||
                                            file.uploadedBy
                                        ) === String(userId);

                                    const canReport =
                                        !isOwner && isOwnLocation;

                                    return (
                                        <div
                                            key={file._id}
                                            className="sh-file-card"
                                            style={{
                                                "--i": Math.min(index, 12),
                                                "--tone": getFileTone(file.name),
                                            }}
                                            onMouseMove={trackSpotlight}
                                        >
                                            <div className="sh-file-info">
                                                <div className="sh-file-icon">
                                                    {getFileIcon(file.name)}
                                                </div>

                                                <div className="sh-file-text">
                                                    <p className="sh-file-name" title={file.name}>
                                                        {file.name}
                                                    </p>

                                                    <div className="sh-file-meta">
                                                        <span className="sh-file-ext">
                                                            {getFileExtension(file.name)}
                                                        </span>

                                                        <span>
                                                            {file.uploadedBy?.fullName || "Student"}
                                                        </span>

                                                        <span>·</span>

                                                        <span>
                                                            {formatFileSize(file.fileSize)}
                                                        </span>
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="sh-file-actions">
                                                <a
                                                    href={file.fileUrl}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    className="sh-action sh-action-open"
                                                >
                                                    Open ↗
                                                </a>

                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        handleDownload(file)
                                                    }
                                                    className="sh-action sh-action-download"
                                                >
                                                    Download ↓
                                                </button>

                                                {isOwner && (
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            handleDeleteFile(file)
                                                        }
                                                        className="sh-action sh-action-delete"
                                                    >
                                                        Delete
                                                    </button>
                                                )}

                                                {canReport && (
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            handleReportFile(file)
                                                        }
                                                        className="sh-action sh-action-report"
                                                    >
                                                        Report
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}
                </>
            )}
        </section>
    );
};

export default StudyHub;
