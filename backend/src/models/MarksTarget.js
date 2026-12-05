
import mongoose from "mongoose";

const marksTargetSchema = new mongoose.Schema(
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
    courseCode: {
      type: String,
      required: true,
      trim: true,
    },
    targetMarks: {
      type: Number,
      required: true,
      default: 100,
      min: 0,
      max: 100,
    },
  },
  { timestamps: true }
);

marksTargetSchema.index(
  {
    user: 1,
    academicYear: 1,
    semester: 1,
    courseCode: 1,
  },
  { unique: true }
);

const MarksTarget = mongoose.model(
  "MarksTarget",
  marksTargetSchema
);

export default MarksTarget;
