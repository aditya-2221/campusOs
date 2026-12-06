
import api from "./api";

// Get all available branches and academic years
export const getDriveLocations = async () => {
    const { data } = await api.get("/study-drive/locations");
    return data;
};

// Get folders for a specific branch and year
export const getStudyFolders = async (branch, year, parentFolder = null) => {
    const { data } = await api.get("/study-drive/folders", {
        params: {
            branch,
            year,
            parentFolder,
        },
    });

    return data;
};

// Create a folder
export const createStudyFolder = async (name, parentFolder = null) => {
    const { data } = await api.post("/study-drive/folders", {
        name,
        parentFolder,
    });

    return data;
};

// Delete a folder
export const deleteStudyFolder = async (folderId) => {
    const { data } = await api.delete(`/study-drive/folders/${folderId}`);
    return data;
};

// Get files at the root or inside a folder.
export const getStudyFiles = async (
    folderId = null,
    branch,
    year
) => {
    const { data } = await api.get("/study-drive/files", {
        params: {
            folderId: folderId || undefined,
            branch,
            year
        },
    });

    return data;
};

// Upload a file at the root or inside a folder.
export const uploadStudyFile = async (file, folderId = null) => {
    const formData = new FormData();

    formData.append("file", file);

    if (folderId) {
        formData.append("folderId", folderId);
    }

    const { data } = await api.post(
        "/study-drive/files",
        formData
    );

    return data;
};

// Delete your own uploaded file
export const deleteStudyFile = async (fileId) => {
    const { data } = await api.delete(`/study-drive/files/${fileId}`);
    return data;
};

// Report a file
export const reportStudyFile = async (fileId, reason) => {
    const { data } = await api.post(
        `/study-drive/files/${fileId}/report`,
        { reason }
    );

    return data;
};


export const downloadStudyFile = async (fileId, fileName) => {
    const response = await api.get(
        `/study-drive/files/${fileId}/download`,
        {
            responseType: "blob",
            withCredentials: false,
        }
    );

    const blobUrl = window.URL.createObjectURL(response.data);
    const link = document.createElement("a");

    link.href = blobUrl;
    link.download = fileName;

    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => {
        window.URL.revokeObjectURL(blobUrl);
    }, 30000);
};
