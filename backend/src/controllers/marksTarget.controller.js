
import Marks from "../models/Marks.js";
import MarksTarget from "../models/MarksTarget.js";

const validSemesters = ["Monsoon", "Winter", "Summer"];

// @desc    Get marks targets for all theory courses
// @route   GET /api/v1/marks/targets
// @access  Private
export const getMarksTargets = async (req, res) => {
  try {
    const { academicYear } = req.query;

    if (!academicYear) {
      return res.status(400).json({
        success: false,
        message: "Academic year is required",
      });
    }

    const [marksRecords, savedTargets] = await Promise.all([
      Marks.find({
        user: req.user._id,
        academicYear,
      }),
      MarksTarget.find({
        user: req.user._id,
        academicYear,
      }),
    ]);

    const targets = {};

    // Build default targets for theory courses.
    marksRecords.forEach((record) => {
      targets[record.semester] = {};

      record.courses.forEach((course) => {
        if (course.courseType?.trim().toLowerCase() === "theory") {
          targets[record.semester][course.courseCode] = 100;
        }
      });
    });

    // Override defaults with saved user targets.
    savedTargets.forEach((target) => {
      if (targets[target.semester]?.[target.courseCode] !== undefined) {
        targets[target.semester][target.courseCode] =
          target.targetMarks;
      }
    });

    return res.status(200).json({
      success: true,
      academicYear,
      data: targets,
    });
  } catch (error) {
    console.error("Get Marks Targets Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch marks targets",
      error: error.message,
    });
  }
};

// @desc    Update target for a theory course
// @route   PUT /api/v1/marks/targets
// @access  Private
export const updateMarksTarget = async (req, res) => {
  try {
    const {
      academicYear,
      semester,
      courseCode,
      targetMarks,
    } = req.body;

    if (
      !academicYear ||
      typeof academicYear !== "string" ||
      !validSemesters.includes(semester) ||
      !courseCode ||
      typeof courseCode !== "string"
    ) {
      return res.status(400).json({
        success: false,
        message: "Academic year, semester and course code are required",
      });
    }

    if (
      typeof targetMarks !== "number" ||
      !Number.isFinite(targetMarks) ||
      targetMarks < 0 ||
      targetMarks > 100
    ) {
      return res.status(400).json({
        success: false,
        message: "Target marks must be a number between 0 and 100",
      });
    }

    // Ensure the course belongs to this user's synced ARK data.
    const marksRecord = await Marks.findOne({
      user: req.user._id,
      academicYear,
      semester,
    });

    if (!marksRecord) {
      return res.status(404).json({
        success: false,
        message: "No marks data found for this semester",
      });
    }

    const course = marksRecord.courses.find(
      (item) =>
        item.courseCode.toLowerCase() === courseCode.trim().toLowerCase()
    );

    if (!course) {
      return res.status(404).json({
        success: false,
        message: "Course not found in your synced marks",
      });
    }

    if (course.courseType?.trim().toLowerCase() !== "theory") {
      return res.status(400).json({
        success: false,
        message: "Marks targets are only available for theory courses",
      });
    }

    const updatedTarget = await MarksTarget.findOneAndUpdate(
      {
        user: req.user._id,
        academicYear,
        semester,
        courseCode: course.courseCode,
      },
      {
        $set: { targetMarks },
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
      message: "Marks target updated successfully",
      data: {
        academicYear: updatedTarget.academicYear,
        semester: updatedTarget.semester,
        courseCode: updatedTarget.courseCode,
        targetMarks: updatedTarget.targetMarks,
      },
    });
  } catch (error) {
    console.error("Update Marks Target Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update marks target",
      error: error.message,
    });
  }
};
