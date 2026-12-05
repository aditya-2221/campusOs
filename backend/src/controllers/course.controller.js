
import Course from "../models/Course.js";

export const getRegisteredCourses = async (req, res) => {
  try {
    const { academicYear, semester } = req.query;

    if (!academicYear || !semester) {
      return res.status(400).json({
        success: false,
        message: "Academic year and semester are required",
      });
    }

    const validSemesters = ["Monsoon", "Winter", "Summer"];

    if (!validSemesters.includes(semester)) {
      return res.status(400).json({
        success: false,
        message: "Invalid semester",
      });
    }

    const courses = await Course.find({
      user: req.user._id,
      academicYear,
      semester,
    })
      .select(
        "courseCode courseName courseType category ltp credits"
      )
      .sort({ courseCode: 1 })
      .lean();

    return res.status(200).json({
      success: true,
      count: courses.length,
      data: courses,
    });
  } catch (error) {
    console.error("Get Registered Courses Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch registered courses",
    });
  }
};
