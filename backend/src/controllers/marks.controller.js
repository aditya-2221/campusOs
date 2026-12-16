import Marks from "../models/Marks.js";
import MarksTarget from "../models/MarksTarget.js";
import Course from "../models/Course.js";
const validSemesters = ["Monsoon", "Winter", "Summer"];

const isValidNumber = (value) =>
  typeof value === "number" && Number.isFinite(value);

const calculateCourseProgress = (course) => {
  // Targets apply only to theory courses.
  if (course.courseType?.trim().toLowerCase() !== "theory") {
    return {
      applicable: false,
      reason: "Targets are only applicable to theory courses",
    };
  }

  if (course.error) {
    return {
      applicable: true,
      status: "extraction_error",
      reason: course.error,
    };
  }

  if (!course.components?.length) {
    return {
      applicable: true,
      status: "awaiting_marks",
      reason: "No marks components are available",
    };
  }

  const componentsValid = course.components.every(
    (component) =>
      isValidNumber(component.fullMarks) &&
      component.fullMarks >= 0 &&
      (
        component.status === "pending"
          ? component.obtainedMarks === null
          : component.status === "published" &&
          isValidNumber(component.obtainedMarks) &&
          component.obtainedMarks >= 0 &&
          component.obtainedMarks <= component.fullMarks
      )
  );

  if (!componentsValid) {
    return {
      applicable: true,
      status: "invalid_data",
      reason: "One or more marks components contain invalid data",
    };
  }

  const totalWeightage = course.components.reduce(
    (sum, component) => sum + component.fullMarks,
    0
  );

  if (Math.abs(totalWeightage - 100) > 0.01) {
    return {
      applicable: true,
      status: "incomplete_weightage",
      totalWeightage,
      reason: "Component weightage must total 100 for target calculations",
    };
  }

  const publishedComponents = course.components.filter(
    (component) => component.status === "published"
  );

  const pendingComponents = course.components.filter(
    (component) => component.status === "pending"
  );

  const securedMarks = publishedComponents.reduce(
    (sum, component) => sum + component.obtainedMarks,
    0
  );

  const evaluatedMaxMarks = publishedComponents.reduce(
    (sum, component) => sum + component.fullMarks,
    0
  );

  const pendingMaxMarks = pendingComponents.reduce(
    (sum, component) => sum + component.fullMarks,
    0
  );

  return {
    applicable: true,
    status: pendingMaxMarks === 0 ? "finalized" : "in_progress",
    totalWeightage,
    securedMarks,
    evaluatedMaxMarks,
    pendingMaxMarks,
    publishedComponents: publishedComponents.length,
    pendingComponents: pendingComponents.length,
  };
};

// @desc    Sync marks received from ARK extension
// @route   POST /api/v1/marks/sync
// @access  Private
export const syncMarks = async (req, res) => {
  try {
    const { academicYear, semester, courses } = req.body;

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

    if (!validSemesters.includes(semester)) {
      return res.status(400).json({
        success: false,
        message: "Invalid semester",
      });
    }

    if (!Array.isArray(courses)) {
      return res.status(400).json({
        success: false,
        message: "Courses must be an array",
      });
    }

    const courseCodes = new Set();

    for (const course of courses) {
      if (
        !course.courseCode ||
        typeof course.courseCode !== "string" ||
        !course.courseName ||
        typeof course.courseName !== "string" ||
        !course.courseType ||
        typeof course.courseType !== "string" ||
        !Array.isArray(course.components)
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid course data received",
        });
      }

      // Validate course credits
      if (
        typeof course.credits !== "number" ||
        !Number.isFinite(course.credits) ||
        course.credits < 0
      ) {
        return res.status(400).json({
          success: false,
          message: `Invalid credits for ${course.courseCode}`,
        });
      }

      if (courseCodes.has(course.courseCode.trim())) {
        return res.status(400).json({
          success: false,
          message: `Duplicate course code: ${course.courseCode}`,
        });
      }

      courseCodes.add(course.courseCode.trim());

      if (course.error) continue;

      for (const component of course.components) {
        if (
          !component.name ||
          typeof component.name !== "string" ||
          !isValidNumber(component.fullMarks) ||
          component.fullMarks < 0
        ) {
          return res.status(400).json({
            success: false,
            message: `Invalid component data in ${course.courseCode}`,
          });
        }

        if (component.status === "pending") {
          if (component.obtainedMarks !== null) {
            return res.status(400).json({
              success: false,
              message: `Pending component must have null obtainedMarks in ${course.courseCode}`,
            });
          }
        } else if (
          component.status === "published" &&
          isValidNumber(component.obtainedMarks) &&
          component.obtainedMarks >= 0 &&
          component.obtainedMarks <= component.fullMarks
        ) {
          // Valid published component.
        } else {
          return res.status(400).json({
            success: false,
            message: `Invalid marks or status in ${course.courseCode}`,
          });
        }
      }
    }

    const normalizedCourses = courses.map((course) => {
      // Drop repeated components (same name), keeping the first occurrence.
      const seen = new Set();
      const components = [];

      for (const component of course.components) {
        const name = component.name.trim();
        if (seen.has(name)) continue;
        seen.add(name);

        components.push({
          name,
          fullMarks: component.fullMarks,
          obtainedMarks: component.obtainedMarks,
          status: component.status,
        });
      }

      if (components.length !== course.components.length) {
        console.warn(
          `Sync: removed ${course.components.length - components.length} duplicate components from ${course.courseCode}`
        );
      }

      return {
        courseCode: course.courseCode.trim(),
        courseName: course.courseName.trim(),
        courseType: course.courseType.trim(),
        category: course.category || "",
        ltp: course.ltp || "",
        subId: course.subId || "",
        components,
        error: course.error || null,
      };
    });

    const normalizedRegisteredCourses = courses.map((course) => ({
      user: req.user._id,
      academicYear,
      semester,
      courseCode: course.courseCode.trim(),
      courseName: course.courseName.trim(),
      courseType: course.courseType.trim(),
      category: course.category || "",
      ltp: course.ltp || "",
      credits: course.credits,
    }));

    const marksRecord = await Marks.findOneAndUpdate(
      {
        user: req.user._id,
        academicYear,
        semester,
      },
      {
        $set: {
          courses: normalizedCourses,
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

    await Course.bulkWrite(
      normalizedRegisteredCourses.map((course) => ({
        updateOne: {
          filter: {
            user: course.user,
            academicYear: course.academicYear,
            semester: course.semester,
            courseCode: course.courseCode,
          },
          update: { $set: course },
          upsert: true,
        },
      })),
      { ordered: true }
    );

    return res.status(200).json({
      success: true,
      message: "Marks synced successfully",
      data: marksRecord,
    });
  } catch (error) {
    console.error("Sync Marks Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to sync marks",
      error: error.message,
    });
  }
};

// @desc    Get marks for the logged-in user
// @route   GET /api/v1/marks
// @access  Private

export const getMarks = async (req, res) => {
  try {
    const { academicYear } = req.query;

    if (!academicYear) {
      return res.status(400).json({
        success: false,
        message: "Academic year is required",
      });
    }

    const [records, savedTargets] = await Promise.all([
      Marks.find({
        user: req.user._id,
        academicYear,
      }).sort({ semester: 1 }),

      MarksTarget.find({
        user: req.user._id,
        academicYear,
      }),
    ]);

    // Create a lookup for saved targets.
    const targetMap = new Map();

    savedTargets.forEach((target) => {
      targetMap.set(
        `${target.semester}_${target.courseCode}`,
        target.targetMarks
      );
    });

    const data = records.map((record) => ({
      _id: record._id,
      academicYear: record.academicYear,
      semester: record.semester,
      syncedAt: record.syncedAt,

      courses: record.courses.map((course) => {
        const progress = calculateCourseProgress(course);

        // Practical courses do not have marks targets.
        if (!progress.applicable) {
          return {
            ...course.toObject(),
            progress,
            target: null,
          };
        }

        const targetMarks =
          targetMap.get(`${record.semester}_${course.courseCode}`) ?? 100;

        // Invalid, unavailable or incomplete data cannot be calculated.
        if (
          !["in_progress", "finalized"].includes(progress.status)
        ) {
          return {
            ...course.toObject(),
            progress,
            target: {
              targetMarks,
              status: "calculation_unavailable",
              reason: progress.reason,
            },
          };
        }

        const {
          securedMarks,
          evaluatedMaxMarks,
          pendingMaxMarks,
        } = progress;

        const remainingRequired = targetMarks - securedMarks;

        // All components have been published.
        if (progress.status === "finalized") {
          return {
            ...course.toObject(),
            progress,
            target: {
              targetMarks,
              remainingRequired: 0,
              finalMarks: securedMarks,
              achieved: securedMarks >= targetMarks,
              status:
                securedMarks >= targetMarks
                  ? "target_achieved"
                  : "target_missed",
            },
          };
        }

        // Target already reached with published marks.
        if (remainingRequired <= 0) {
          return {
            ...course.toObject(),
            progress,
            target: {
              targetMarks,
              remainingRequired: 0,
              requiredPendingPercentage: 0,
              status: "target_achieved_so_far",
            },
          };
        }

        // Not enough pending marks remain to reach the target.
        if (remainingRequired > pendingMaxMarks) {
          return {
            ...course.toObject(),
            progress,
            target: {
              targetMarks,
              remainingRequired,
              requiredPendingPercentage: null,
              status: "target_unreachable",
            },
          };
        }

        // Calculate required percentage from remaining components.
        const requiredPendingPercentage =
          (remainingRequired / pendingMaxMarks) * 100;

        return {
          ...course.toObject(),
          progress,
          target: {
            targetMarks,
            securedMarks,
            evaluatedMaxMarks,
            pendingMaxMarks,
            remainingRequired,
            requiredPendingPercentage: Number(
              requiredPendingPercentage.toFixed(2)
            ),
            status: "target_possible",
          },
        };
      }),
    }));

    return res.status(200).json({
      success: true,
      count: data.length,
      data,
    });
  } catch (error) {
    console.error("Get Marks Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch marks",
      error: error.message,
    });
  }
};

