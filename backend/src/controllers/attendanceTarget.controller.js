import Attendance from "../models/Attendance.js";
import AttendanceTarget from "../models/AttendanceTarget.js";

const validAcademicYear = /^\d{4}-\d{4}$/;
const validSemesters = ["Monsoon", "Winter", "Summer"];

// GET /api/v1/attendance/targets?academicYear=2026-2027
export const getAttendanceTargets = async (req, res) => {
    try {
        const { academicYear } = req.query;

        if (!validAcademicYear.test(academicYear || "")) {
            return res.status(400).json({
                success: false,
                message: "Invalid academic year."
            });
        }

        const targets = await AttendanceTarget.find({
            user: req.user._id,
            academicYear
        }).lean();

        // Return a convenient semester -> courseCode -> target map.
        const result = {};

        for (const target of targets) {
            if (!result[target.semester]) {
                result[target.semester] = {};
            }

            result[target.semester][target.courseCode] =
                target.targetPercentage;
        }

        return res.status(200).json({
            success: true,
            academicYear,
            targets: result
        });
    } catch (error) {
        console.error("Get attendance targets error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to fetch attendance targets."
        });
    }
};

// PUT /api/v1/attendance/targets
export const updateAttendanceTarget = async (req, res) => {
    try {
        const {
            academicYear,
            semester,
            courseCode,
            targetPercentage
        } = req.body;

        if (!validAcademicYear.test(academicYear || "")) {
            return res.status(400).json({
                success: false,
                message: "Invalid academic year."
            });
        }

        if (!validSemesters.includes(semester)) {
            return res.status(400).json({
                success: false,
                message: "Invalid semester."
            });
        }

        if (
            typeof courseCode !== "string" ||
            !courseCode.trim()
        ) {
            return res.status(400).json({
                success: false,
                message: "Course code is required."
            });
        }

        if (
            typeof targetPercentage !== "number" ||
            !Number.isFinite(targetPercentage) ||
            targetPercentage < 0 ||
            targetPercentage > 100
        ) {
            return res.status(400).json({
                success: false,
                message: "Target must be a number between 0 and 100."
            });
        }

        const normalizedCourseCode = courseCode.trim().toUpperCase();

        // Only allow targets for courses belonging to this user's
        // saved attendance record.
        const attendance = await Attendance.findOne({
            user: req.user._id,
            academicYear,
            semester,
            "courses.courseCode": normalizedCourseCode
        }).select("_id");

        if (!attendance) {
            return res.status(404).json({
                success: false,
                message: "Course not found in your attendance records."
            });
        }

        const target = await AttendanceTarget.findOneAndUpdate(
            {
                user: req.user._id,
                academicYear,
                semester,
                courseCode: normalizedCourseCode
            },
            {
                $set: { targetPercentage }
            },
            {
                returnDocument: 'after',
                upsert: true,
                runValidators: true,
                setDefaultsOnInsert: true
            }
        );

        return res.status(200).json({
            success: true,
            message: "Attendance target saved.",
            target: {
                academicYear: target.academicYear,
                semester: target.semester,
                courseCode: target.courseCode,
                targetPercentage: target.targetPercentage
            }
        });
    } catch (error) {
        console.error("Update attendance target error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to save attendance target."
        });
    }
};
