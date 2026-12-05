
import express from "express";
import { protect } from "../middleware/auth.middleware.js";
import { getRegisteredCourses } from "../controllers/course.controller.js";
import { syncGradeSheet,getGradeSheets } from "../controllers/gradeSheet.controller.js";
import {
  getMarks,
  syncMarks,
} from "../controllers/marks.controller.js";

import {
  getMarksTargets,
  updateMarksTarget,
} from "../controllers/marksTarget.controller.js";

const router = express.Router();

router.get("/", protect, getMarks);
router.post("/sync", protect, syncMarks);

router.get("/targets", protect, getMarksTargets);
router.put("/targets", protect, updateMarksTarget);
router.get("/courses", protect, getRegisteredCourses);
router.post("/gradesheet/sync", protect, syncGradeSheet);
router.get("/gradesheet", protect, getGradeSheets);

export default router;
