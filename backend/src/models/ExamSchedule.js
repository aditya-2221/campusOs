import mongoose from "mongoose";

const examEntrySchema = new mongoose.Schema(
  {
    // Calendar date as YYYY-MM-DD (no time zone shifts).
    date: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/
    },

    subject: {
      type: String,
      required: true,
      trim: true
    },

    subjectCode: {
      type: String,
      trim: true,
      default: ""
    },

    startTime: {
      type: String,
      required: true
    },

    // Many exam schedules print only a start time or a session.
    endTime: {
      type: String,
      default: ""
    },

    venue: {
      type: String,
      trim: true,
      default: ""
    }
  },
  { _id: true }
);

const examScheduleSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true
    },

    // e.g. "Mid-Semester Examination"
    title: {
      type: String,
      trim: true,
      default: ""
    },

    entries: {
      type: [examEntrySchema],
      default: []
    },

    originalFile: {
      url: { type: String, default: "" },
      publicId: { type: String, default: "" },
      fileType: {
        type: String,
        enum: ["pdf", "image", ""],
        default: ""
      }
    },

    lastUploadedAt: {
      type: Date,
      default: null
    }
  },
  { timestamps: true }
);

const ExamSchedule = mongoose.model("ExamSchedule", examScheduleSchema);

export default ExamSchedule;
