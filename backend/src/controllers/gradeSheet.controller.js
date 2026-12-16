
import GradeSheet from "../models/GradeSheet.js";

const validSemesters = ["Monsoon", "Winter", "Summer"];

const validGrades = ["A+", "A", "B+", "B", "C+", "C", "D", "F"];

// @desc    Sync actual grades from ARK Grade Sheet
// @route   POST /api/v1/marks/gradesheet/sync
// @access  Private
export const syncGradeSheet = async (req, res) => {
  try {
    const { academicYear, semesters } = req.body;

    if (!req.user?.isArkVerified) {
      return res.status(403).json({
        success: false,
        message: "ARK account verification is required",
      });
    }

    if (!academicYear || typeof academicYear !== "string") {
      return res.status(400).json({
        success: false,
        message: "Academic year is required",
      });
    }

    if (!Array.isArray(semesters) || semesters.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Semester data is required",
      });
    }

    const semesterNames = new Set();

    for (const semester of semesters) {
      if (!validSemesters.includes(semester.semester)) {
        return res.status(400).json({
          success: false,
          message: "Invalid semester",
        });
      }

      if (semesterNames.has(semester.semester)) {
        return res.status(400).json({
          success: false,
          message: `Duplicate semester: ${semester.semester}`,
        });
      }

      semesterNames.add(semester.semester);

      if (
        !Array.isArray(semester.courses) ||
        !Number.isFinite(semester.sgpa) ||
        !Number.isFinite(semester.cgpa) ||
        semester.sgpa < 0 ||
        semester.sgpa > 10 ||
        semester.cgpa < 0 ||
        semester.cgpa > 10
      ) {
        return res.status(400).json({
          success: false,
          message: `Invalid data in ${semester.semester}`,
        });
      }

      const courseCodes = new Set();

      for (const course of semester.courses) {
        if (
          !course.courseCode ||
          typeof course.courseCode !== "string" ||
          !course.courseName ||
          typeof course.courseName !== "string" ||
          !Number.isFinite(course.credits) ||
          course.credits < 0 ||
          !validGrades.includes(course.grade)
        ) {
          return res.status(400).json({
            success: false,
            message: `Invalid course data in ${semester.semester}`,
          });
        }

        const code = course.courseCode.trim();

        if (courseCodes.has(code)) {
          return res.status(400).json({
            success: false,
            message: `Duplicate course: ${code}`,
          });
        }

        courseCodes.add(code);
      }
    }

    const normalizedSemesters = semesters.map((semester) => ({
      semester: semester.semester,
      courses: semester.courses.map((course) => ({
        courseCode: course.courseCode.trim(),
        courseName: course.courseName.trim(),
        credits: course.credits,
        grade: course.grade,
      })),
      sgpa: semester.sgpa,
      cgpa: semester.cgpa,
    }));

    const gradeSheet = await GradeSheet.findOneAndUpdate(
      {
        user: req.user._id,
        academicYear: academicYear.trim(),
      },
      {
        $set: {
          semesters: normalizedSemesters,
          syncedAt: new Date(),
        },
      },
      {
        returnDocument: 'after',
        upsert: true,
        runValidators: true,
        setDefaultsOnInsert: true,
      }
    );

    return res.status(200).json({
      success: true,
      message: "Grade sheet synced successfully",
      data: gradeSheet,
    });
  } catch (error) {
    console.error("Sync Grade Sheet Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to sync grade sheet",
    });
  }
};


export const getGradeSheets = async (req, res) => {
    try {
        const gradeSheets = await GradeSheet.find({
            user: req.user._id
        })
            .sort({ academicYear: 1 })
            .lean();

        return res.status(200).json({
            success: true,
            data: gradeSheets
        });

    } catch (error) {
        console.error("Get Grade Sheets Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch grade sheets",
            error: error.message
        });
    }
};
