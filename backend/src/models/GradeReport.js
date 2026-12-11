import mongoose from "mongoose";

const gradeReportSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    courseCode: { type: String, required: true, uppercase: true, trim: true },
    courseName: { type: String, required: true, trim: true },
    academicYear: { type: String, required: true },
    semester: { type: String, enum: ["Monsoon", "Winter", "Summer"], required: true },
    marks: { type: Number, required: true, min: 0, max: 100 },
    grade: { type: String, enum: ["A+", "A", "B+", "B", "C+", "C", "D", "F"], required: true },
  },
  { timestamps: true }
);

// One report per student per course attempt
gradeReportSchema.index({ user: 1, courseCode: 1, academicYear: 1, semester: 1 }, { unique: true });
gradeReportSchema.index({ courseCode: 1 });

export default mongoose.model("GradeReport", gradeReportSchema);
