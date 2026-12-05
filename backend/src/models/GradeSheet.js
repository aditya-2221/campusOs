
import mongoose from "mongoose";

const gradeCourseSchema = new mongoose.Schema(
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
    credits: {
      type: Number,
      required: true,
      min: 0,
    },
    grade: {
      type: String,
      required: true,
      trim: true,
    },
  },
  { _id: false }
);

const gradeSemesterSchema = new mongoose.Schema(
  {
    semester: {
      type: String,
      enum: ["Monsoon", "Winter", "Summer"],
      required: true,
    },
    courses: {
      type: [gradeCourseSchema],
      default: [],
    },
    sgpa: {
      type: Number,
      default: null,
      min: 0,
      max: 10,
    },
    cgpa: {
      type: Number,
      default: null,
      min: 0,
      max: 10,
    },
  },
  { _id: false }
);

const gradeSheetSchema = new mongoose.Schema(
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
    semesters: {
      type: [gradeSemesterSchema],
      default: [],
    },
    syncedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

gradeSheetSchema.index(
  { user: 1, academicYear: 1 },
  { unique: true }
);

const GradeSheet = mongoose.model("GradeSheet", gradeSheetSchema);

export default GradeSheet;
