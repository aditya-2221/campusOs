
import Attendance from "../models/Attendance.js";

const SEMESTERS = ["Monsoon", "Winter", "Summer"];

const calculateRequiredFor75 = (totalClasses, present) => {
    if (totalClasses === 0 || present / totalClasses >= 0.75) {
        return 0;
    }

    return Math.ceil((0.75 * totalClasses - present) / 0.25);
};

export const syncAttendance = async (req, res) => {
    try {
        const { academicYear, semesters } = req.body;

        // ARK identity verification is required before syncing.
        if (!req.user.isArkVerified) {
            return res.status(403).json({
                success: false,
                message: "Verify your ARK identity before syncing attendance."
            });
        }

        if (
            !/^\d{4}-\d{4}$/.test(academicYear || "") ||
            !Array.isArray(semesters) ||
            semesters.length === 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid academic year or semester data."
            });
        }

        const seenSemesters = new Set();
        const operations = [];

        for (const semesterData of semesters) {
            const { semester, status, courses } = semesterData;

            if (
                !SEMESTERS.includes(semester) ||
                seenSemesters.has(semester) ||
                ![
                    "attendance_available",
                    "registered_not_started",
                    "no_courses"
                ].includes(status) ||
                !Array.isArray(courses)
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid or duplicate semester data."
                });
            }

            seenSemesters.add(semester);

            if (status === "no_courses" && courses.length !== 0) {
                return res.status(400).json({
                    success: false,
                    message: `${semester} must have no courses.`
                });
            }

            if (status !== "no_courses" && courses.length === 0) {
                return res.status(400).json({
                    success: false,
                    message: `${semester} must contain registered courses.`
                });
            }

            const normalizedCourses = [];

            for (const course of courses) {
                const {
                    courseCode,
                    courseName,
                    totalClasses,
                    present,
                    absent
                } = course;

                const validCounts = [totalClasses, present, absent].every(
                    (value) =>
                        Number.isInteger(value) && value >= 0
                );

                if (
                    !courseCode?.trim() ||
                    !courseName?.trim() ||
                    !validCounts ||
                    present + absent !== totalClasses
                ) {
                    return res.status(400).json({
                        success: false,
                        message: `Invalid attendance data for ${courseCode || "a course"}.`
                    });
                }

                const percentage = totalClasses > 0
                    ? Number(((present / totalClasses) * 100).toFixed(2))
                    : 0;

                normalizedCourses.push({
                    courseCode: courseCode.trim(),
                    courseName: courseName.trim(),
                    totalClasses,
                    present,
                    absent,
                    percentage,
                    requiredFor75: calculateRequiredFor75(
                        totalClasses,
                        present
                    )
                });
            }

            const hasAttendance = normalizedCourses.some(
                (course) => course.totalClasses > 0
            );

            if (
                status === "attendance_available" &&
                !hasAttendance
            ) {
                return res.status(400).json({
                    success: false,
                    message: `${semester} has no actual attendance data.`
                });
            }

            if (
                status === "registered_not_started" &&
                normalizedCourses.some(
                    (course) =>
                        course.totalClasses > 0 ||
                        course.present > 0 ||
                        course.absent > 0
                )
            ) {
                return res.status(400).json({
                    success: false,
                    message: `${semester} contains attendance data but is marked not started.`
                });
            }

            operations.push({
                updateOne: {
                    filter: {
                        user: req.user._id,
                        academicYear,
                        semester
                    },
                    update: {
                        $set: {
                            user: req.user._id,
                            academicYear,
                            semester,
                            status,
                            courses: normalizedCourses,
                            syncedAt: new Date()
                        }
                    },
                    upsert: true
                }
            });
        }

        const result = await Attendance.bulkWrite(operations);

        return res.status(200).json({
            success: true,
            message: "Attendance synced successfully.",
            summary: {
                semestersProcessed: operations.length,
                inserted: result.upsertedCount,
                updated: result.modifiedCount
            }
        });

    } catch (error) {
        console.error("Attendance Sync Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to sync attendance."
        });
    }
};

export const getAttendance = async (req, res) => {
    try {
        const { academicYear } = req.query;

        if (!academicYear || !/^\d{4}-\d{4}$/.test(academicYear)) {
            return res.status(400).json({
                success: false,
                message: "A valid academicYear query parameter is required."
            });
        }

        const attendance = await Attendance.find({
            user: req.user._id,
            academicYear
        }).lean();

        const semesterOrder = {
            Monsoon: 1,
            Winter: 2,
            Summer: 3
        };

        attendance.sort(
            (a, b) => semesterOrder[a.semester] - semesterOrder[b.semester]
        );

        return res.status(200).json({
            success: true,
            academicYear,
            semesters: attendance,
            count: attendance.length
        });

    } catch (error) {
        console.error("Get Attendance Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to retrieve attendance."
        });
    }
};
