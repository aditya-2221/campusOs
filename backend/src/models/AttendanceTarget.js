
import mongoose from "mongoose";

const attendanceTargetSchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        academicYear: {
            type: String,
            required: true,
            match: /^\d{4}-\d{4}$/
        },
        semester: {
            type: String,
            enum: ["Monsoon", "Winter", "Summer"],
            required: true
        },
        courseCode: {
            type: String,
            required: true,
            trim: true,
            uppercase: true
        },
        targetPercentage: {
            type: Number,
            required: true,
            min: 0,
            max: 100,
            default: 100
        }
    },
    { timestamps: true }
);

attendanceTargetSchema.index(
    {
        user: 1,
        academicYear: 1,
        semester: 1,
        courseCode: 1
    },
    { unique: true }
);

const AttendanceTarget = mongoose.model(
    "AttendanceTarget",
    attendanceTargetSchema
);

export default AttendanceTarget;
