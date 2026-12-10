import express from "express";
import { protect } from "../middleware/auth.middleware.js";
import timetableUpload from "../middleware/timetableUpload.middleware.js";

import {
  uploadExamSchedule,
  saveExamEntries,
  getMyExamSchedule,
  deleteExamSchedule
} from "../controllers/examSchedule.controller.js";

const router = express.Router();

router.use(protect);

router.get("/", getMyExamSchedule);
router.post("/upload", timetableUpload.single("examSchedule"), uploadExamSchedule);
router.put("/entries", saveExamEntries);
router.delete("/", deleteExamSchedule);

export default router;
