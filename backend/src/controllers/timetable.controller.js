
import Timetable from "../models/Timetable.js";
import cloudinary from "../config/cloudinary.js";
import { extractTimetable } from "../services/timetableExtraction.service.js";
const DAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday"
];

const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

// Upload timetable file

export const uploadTimetable = async (req, res) => {
  let uploadedAsset = null;

  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Please upload a timetable file"
      });
    }

    const userId = req.user._id;
    const isPdf = req.file.mimetype === "application/pdf";

    // 1. Extract timetable using Gemini
    const extraction = await extractTimetable(
      req.file.buffer,
      req.file.mimetype
    );

    // 2. Upload original file to Cloudinary
    const uploadResult = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: "campusos/timetables",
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

    // 3. Save new file reference without replacing confirmed entries
    const existingTimetable = await Timetable.findOne({
      user: userId
    });

    const oldFile = existingTimetable?.originalFile;

    const timetable = await Timetable.findOneAndUpdate(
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

    // 4. Delete old Cloudinary file after successful DB update
    if (
      oldFile?.publicId &&
      oldFile.publicId !== uploadedAsset.publicId
    ) {
      const oldResourceType =
        oldFile.fileType === "pdf" ? "raw" : "image";

      cloudinary.uploader.destroy(
        oldFile.publicId,
        { resource_type: oldResourceType }
      ).catch((error) => {
        console.error("Old timetable deletion failed:", error);
      });
    }

    // 5. Return extracted entries for frontend review
    return res.status(200).json({
      success: true,
      message: "Timetable extracted successfully. Please review before saving.",
      preview: extraction.entries,
      totalExtracted: extraction.totalExtracted,
      originalFile: timetable.originalFile
    });

  } catch (error) {
    console.error("Upload timetable error:", error);

    // Clean up newly uploaded file if the database operation failed
    if (uploadedAsset?.publicId) {
      const resourceType =
        uploadedAsset.fileType === "pdf" ? "raw" : "image";

      cloudinary.uploader.destroy(
        uploadedAsset.publicId,
        { resource_type: resourceType }
      ).catch((cleanupError) => {
        console.error("Cloudinary cleanup failed:", cleanupError);
      });
    }

    return res.status(500).json({
      success: false,
      message: error.message || "Failed to process timetable"
    });
  }
};

// Save or replace timetable entries
export const saveTimetableEntries = async (req, res) => {
  try {
    const { entries } = req.body;

    if (!Array.isArray(entries)) {
      return res.status(400).json({
        success: false,
        message: "Entries must be an array"
      });
    }

    for (const entry of entries) {
      if (
        !DAYS.includes(entry.day) ||
        !entry.subject?.trim() ||
        !TIME_REGEX.test(entry.startTime) ||
        !TIME_REGEX.test(entry.endTime) ||
        entry.startTime >= entry.endTime
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid timetable entry",
          invalidEntry: entry
        });
      }
    }

    const timetable = await Timetable.findOneAndUpdate(
      { user: req.user._id },
      {
        $set: {
          entries
        }
      },
      {
        returnDocument: 'after',
        runValidators: true
      }
    );

    if (!timetable) {
      return res.status(404).json({
        success: false,
        message: "Upload a timetable file first"
      });
    }

    return res.status(200).json({
      success: true,
      message: "Timetable entries saved successfully",
      entries: timetable.entries
    });
  } catch (error) {
    console.error("Save timetable entries error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to save timetable entries"
    });
  }
};

// Get student's complete timetable
export const getMyTimetable = async (req, res) => {
  try {
    const timetable = await Timetable.findOne({
      user: req.user._id
    });

    return res.status(200).json({
      success: true,
      timetable
    });
  } catch (error) {
    console.error("Get timetable error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch timetable"
    });
  }
};

// Get today's classes
export const getTodayClasses = async (req, res) => {
  try {
    const today = new Intl.DateTimeFormat("en-US", {
      weekday: "long",
      timeZone: "Asia/Kolkata"
    }).format(new Date());

    const timetable = await Timetable.findOne({
      user: req.user._id
    }).select("entries");

    if (!timetable) {
      return res.status(200).json({
        success: true,
        day: today,
        classes: []
      });
    }

    const classes = timetable.entries
      .filter((entry) => entry.day === today)
      .sort((a, b) => a.startTime.localeCompare(b.startTime));

    return res.status(200).json({
      success: true,
      day: today,
      classes
    });
  } catch (error) {
    console.error("Get today's classes error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch today's classes"
    });
  }
};

// Delete timetable
export const deleteTimetable = async (req, res) => {
  try {
    const timetable = await Timetable.findOneAndDelete({
      user: req.user._id
    });

    if (!timetable) {
      return res.status(404).json({
        success: false,
        message: "Timetable not found"
      });
    }

    if (timetable.originalFile?.publicId) {
      const resourceType =
        timetable.originalFile.fileType === "pdf" ? "raw" : "image";

      cloudinary.uploader.destroy(
        timetable.originalFile.publicId,
        { resource_type: resourceType }
      ).catch((error) => {
        console.error("Timetable file deletion failed:", error);
      });
    }

    return res.status(200).json({
      success: true,
      message: "Timetable deleted successfully"
    });
  } catch (error) {
    console.error("Delete timetable error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to delete timetable"
    });
  }
};
