
import mongoose from "mongoose";

const courseSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    academicYear: {
      type: String,
      required: true,
      trim: true,
    },
    semester: {
      type: String,
      enum: ["Monsoon", "Winter", "Summer"],
      required: true,
    },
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
    credits: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  { timestamps: true }
);

courseSchema.index(
  { user: 1, academicYear: 1, semester: 1, courseCode: 1 },
  { unique: true }
);

const Course = mongoose.model("Course", courseSchema);

export default Course;
