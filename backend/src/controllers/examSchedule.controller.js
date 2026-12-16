import ExamSchedule from "../models/ExamSchedule.js";
import Course from "../models/Course.js";
import cloudinary from "../config/cloudinary.js";
import {
  extractExamSchedule,
  validateExamEntries
} from "../services/examExtraction.service.js";

const resourceTypeFor = (fileType) =>
  fileType === "pdf" ? "raw" : "image";

// Upload an exam schedule, extract it with Gemini and return a preview.
export const uploadExamSchedule = async (req, res) => {
  let uploadedAsset = null;

  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Please upload an exam schedule file"
      });
    }

    const userId = req.user._id;
    const isPdf = req.file.mimetype === "application/pdf";

    // The student's registered courses decide which exams are extracted.
    const registeredCourses = await Course.find({ user: userId })
      .select("courseCode courseName")
      .lean();

    // 1. Extract only the exams of those courses using Gemini
    const extraction = await extractExamSchedule(
      req.file.buffer,
      req.file.mimetype,
      registeredCourses
    );

    // 2. Upload original file to Cloudinary
    const uploadResult = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: "campusos/exam-schedules",
          resource_type: isPdf ? "raw" : "image"
        },
        (error, result) => {
          if (error) return reject(error);
          resolve(result);
        }
      );

      stream.end(req.file.buffer);
    });

    uploadedAsset = {
      url: uploadResult.secure_url,
      publicId: uploadResult.public_id,
      fileType: isPdf ? "pdf" : "image"
    };

    // 3. Store the file reference; entries stay unchanged until confirmed.
    const existing = await ExamSchedule.findOne({ user: userId });
    const oldFile = existing?.originalFile;

    const schedule = await ExamSchedule.findOneAndUpdate(
      { user: userId },
      {
        $set: {
          originalFile: uploadedAsset,
          lastUploadedAt: new Date()
        }
      },
      {
        returnDocument: 'after',
        upsert: true,
        runValidators: true,
        setDefaultsOnInsert: true
      }
    );

    // 4. Remove the previous file after a successful update.
    if (
      oldFile?.publicId &&
      oldFile.publicId !== uploadedAsset.publicId
    ) {
      cloudinary.uploader
        .destroy(oldFile.publicId, {
          resource_type: resourceTypeFor(oldFile.fileType)
        })
        .catch((error) => {
          console.error("Old exam schedule deletion failed:", error);
        });
    }

    // 5. Return extracted exams for review.
    return res.status(200).json({
      success: true,
      message: "Exam schedule extracted successfully. Please review before saving.",
      title: extraction.title,
      preview: extraction.entries,
      totalExtracted: extraction.totalExtracted,
      filtered: extraction.filtered,
      registeredCourseCount: extraction.registeredCourseCount,
      missingCourses: extraction.missingCourses,
      originalFile: schedule.originalFile
    });
  } catch (error) {
    console.error("Upload exam schedule error:", error);

    if (uploadedAsset?.publicId) {
      cloudinary.uploader
        .destroy(uploadedAsset.publicId, {
          resource_type: resourceTypeFor(uploadedAsset.fileType)
        })
        .catch((cleanupError) => {
          console.error("Cloudinary cleanup failed:", cleanupError);
        });
    }

    // File problems (wrong document, unreadable) are the user's to fix: 422.
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Failed to process exam schedule"
    });
  }
};

// Save (or create) the confirmed exam entries. Works without an uploaded
// file too, so students can also add exams manually.
export const saveExamEntries = async (req, res) => {
  try {
    const { entries, title = "" } = req.body;

    if (!Array.isArray(entries)) {
      return res.status(400).json({
        success: false,
        message: "Entries must be an array"
      });
    }

    let cleanEntries;

    try {
      cleanEntries = validateExamEntries(entries);
    } catch (validationError) {
      return res.status(400).json({
        success: false,
        message: validationError.message
      });
    }

    const schedule = await ExamSchedule.findOneAndUpdate(
      { user: req.user._id },
      {
        $set: {
          entries: cleanEntries,
          title: String(title || "").trim().slice(0, 120)
        }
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
      message: "Exam schedule saved successfully",
      title: schedule.title,
      entries: schedule.entries
    });
  } catch (error) {
    console.error("Save exam entries error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to save exam schedule"
    });
  }
};

// Get the student's saved exam schedule.
export const getMyExamSchedule = async (req, res) => {
  try {
    const schedule = await ExamSchedule.findOne({
      user: req.user._id
    });

    return res.status(200).json({
      success: true,
      schedule
    });
  } catch (error) {
    console.error("Get exam schedule error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch exam schedule"
    });
  }
};

// Delete the exam schedule and its original file.
export const deleteExamSchedule = async (req, res) => {
  try {
    const schedule = await ExamSchedule.findOneAndDelete({
      user: req.user._id
    });

    if (!schedule) {
      return res.status(404).json({
        success: false,
        message: "Exam schedule not found"
      });
    }

    if (schedule.originalFile?.publicId) {
      cloudinary.uploader
        .destroy(schedule.originalFile.publicId, {
          resource_type: resourceTypeFor(schedule.originalFile.fileType)
        })
        .catch((error) => {
          console.error("Exam schedule file deletion failed:", error);
        });
    }

    return res.status(200).json({
      success: true,
      message: "Exam schedule deleted successfully"
    });
  } catch (error) {
    console.error("Delete exam schedule error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to delete exam schedule"
    });
  }
};
