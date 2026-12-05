
import mongoose from "mongoose";

const marksComponentSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    fullMarks: {
      type: Number,
      required: true,
      min: 0,
    },
    obtainedMarks: {
      type: Number,
      default: null,
      min: 0,
    },
    status: {
      type: String,
      enum: ["published", "pending"],
      required: true,
    },
  },
  { _id: false }
);

const marksCourseSchema = new mongoose.Schema(
  {
    courseCode: {
      type: String,
      required: true,
      trim: true,
    },
    courseName: {
      type: String,
      required: true,
      trim: true,
    },
    courseType: {
      type: String,
      required: true,
      trim: true,
    },
    category: {
      type: String,
      default: "",
    },
    ltp: {
      type: String,
      default: "",
    },
    subId: {
      type: String,
      default: "",
    },
    components: {
      type: [marksComponentSchema],
      default: [],
    },
    error: {
      type: String,
      default: null,
    },
  },
  { _id: false }
);

const marksSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    academicYear: {
      type: String,
      required: true,
    },
    semester: {
      type: String,
      enum: ["Monsoon", "Winter", "Summer"],
      required: true,
    },
    courses: {
      type: [marksCourseSchema],
      default: [],
    },
    syncedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

marksSchema.index(
  { user: 1, academicYear: 1, semester: 1 },
  { unique: true }
);

const Marks = mongoose.model("Marks", marksSchema);

export default Marks;
