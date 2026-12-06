
import express from "express";

import {
    createFolder,
    getFolders,
    deleteFolder,
    getDriveLocations
} from "../controllers/studyFolder.controller.js";

import { protect } from "../middleware/auth.middleware.js";

import upload from "../middleware/upload.middleware.js";

import {
    uploadStudyFile,
    getStudyFiles,
    deleteStudyFile,
    downloadStudyFile
} from "../controllers/studyFile.controller.js";

import {
    reportStudyFile
} from "../controllers/studyReport.controller.js";


const router = express.Router();

// All Study Drive routes require authentication
router.use(protect);

// Folder routes
router.post("/folders", createFolder);
router.get("/folders", getFolders);
router.delete("/folders/:folderId", deleteFolder);
router.post("/files", upload.single("file"), uploadStudyFile);
router.get("/files", getStudyFiles);
router.delete("/files/:fileId", deleteStudyFile);
router.post("/files/:fileId/report", reportStudyFile);
router.get("/locations", getDriveLocations);
router.get("/files/:fileId/download", downloadStudyFile);
export default router;
