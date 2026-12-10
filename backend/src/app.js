import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";

import authRoutes from "./routes/auth.routes.js";
import attendanceRoutes from "./routes/attendance.routes.js";
import arkRoutes from "./routes/ark.routes.js";
import marksRoutes from "./routes/marks.routes.js";
import studyDriveRoutes from "./routes/studyDrive.routes.js";
import aiRoutes from "./routes/ai.routes.js";
import quizRoutes from "./routes/quiz.routes.js";
import profileRoutes from "./routes/profile.routes.js";
import timetableRoutes from "./routes/timetable.routes.js";
import examScheduleRoutes from "./routes/examSchedule.routes.js";

const app = express();

const allowedOrigins = [
    "http://localhost:5173",
    process.env.CLIENT_URL
].filter(Boolean);

app.use(cors({
    origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
            callback(null, true);
        } else {
            callback(new Error("Not allowed by CORS"));
        }
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"]
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

app.get("/api/v1/health", (req, res) => {
    res.status(200).json({
        success: true,
        message: "CampusOS API is running"
    });
});

app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/attendance", attendanceRoutes);
app.use("/api/v1/ark", arkRoutes);
app.use("/api/v1/marks", marksRoutes);
app.use("/api/v1/study-drive", studyDriveRoutes);
app.use("/api/v1/ai", aiRoutes);
app.use("/api/v1/quiz", quizRoutes);
app.use("/api/v1/profile", profileRoutes);
app.use("/api/v1/timetable", timetableRoutes);
app.use("/api/v1/exam-schedule", examScheduleRoutes);
export default app;

