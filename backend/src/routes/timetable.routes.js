import express from "express";
import { protect } from "../middleware/auth.middleware.js";
import timetableUpload from "../middleware/timetableUpload.middleware.js";

import {
  uploadTimetable,
  saveTimetableEntries,
  getMyTimetable,
  getTodayClasses,
  deleteTimetable
} from "../controllers/timetable.controller.js";

const router = express.Router();

router.use(protect);

router.get("/", getMyTimetable);
router.get("/today", getTodayClasses);
router.post("/upload", timetableUpload.single("timetable"), uploadTimetable);
router.put("/entries", saveTimetableEntries);
router.delete("/", deleteTimetable);

export default router;