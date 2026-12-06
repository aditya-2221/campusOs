
import mongoose from "mongoose";

const timetableEntrySchema = new mongoose.Schema(
  {
    day: {
      type: String,
      enum: [
        "Monday",
        "Tuesday",
        "Wednesday",
        "Thursday",
        "Friday",
        "Saturday",
        "Sunday"
      ],
      required: true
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

    endTime: {
      type: String,
      required: true
    },

    room: {
      type: String,
      trim: true,
      default: ""
    },

    faculty: {
      type: String,
      trim: true,
      default: ""
    }
  },
  { _id: true }
);

const timetableSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true
    },

    entries: {
      type: [timetableEntrySchema],
      default: []
    },

    originalFile: {
      url: {
        type: String,
        default: ""
      },
      publicId: {
        type: String,
        default: ""
      },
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

const Timetable = mongoose.model("Timetable", timetableSchema);

export default Timetable;
