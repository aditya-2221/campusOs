
import express from "express";

import { protect } from "../middleware/auth.middleware.js";

import {
    getAttendance,
    syncAttendance
} from "../controllers/attendance.controller.js";

import {
    getAttendanceTargets,
    updateAttendanceTarget
} from "../controllers/attendanceTarget.controller.js";

const router = express.Router();

router.get("/", protect, getAttendance);
router.post("/sync", protect, syncAttendance);

router.get("/targets", protect, getAttendanceTargets);
router.put("/targets", protect, updateAttendanceTarget);

export default router;
