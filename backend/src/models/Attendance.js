
import mongoose from "mongoose";

const courseSchema = new mongoose.Schema(
    {
        courseCode: {
            type: String,
            required: true,
            trim: true
        },
        courseName: {
            type: String,
            required: true,
            trim: true
        },
        totalClasses: {
            type: Number,
            default: 0,
            min: 0
        },
        present: {
            type: Number,
            default: 0,
            min: 0
        },
        absent: {
            type: Number,
            default: 0,
            min: 0
        },
        percentage: {
            type: Number,
            default: 0,
            min: 0,
            max: 100
        },
        requiredFor75: {
            type: Number,
            default: 0,
            min: 0
        }
    },
    { _id: false }
);

const attendanceSchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        academicYear: {
            type: String,
            required: true
        },
        semester: {
            type: String,
            enum: ["Monsoon", "Winter", "Summer"],
            required: true
        },
        status: {
            type: String,
            enum: [
                "attendance_available",
                "registered_not_started",
                "no_courses"
            ],
            required: true
        },
        courses: {
            type: [courseSchema],
            default: []
        },
        syncedAt: {
            type: Date,
            default: Date.now
        }
    },
    { timestamps: true }
);

attendanceSchema.index(
    { user: 1, academicYear: 1, semester: 1 },
    { unique: true }
);

const Attendance = mongoose.model("Attendance", attendanceSchema);

export default Attendance;
