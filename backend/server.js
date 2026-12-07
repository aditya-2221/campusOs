import "dotenv/config";
import { startStudyFileCleanupJob } from "./src/jobs/studyFileCleanup.job.js";
import app from "./src/app.js";
import connectDB from "./src/config/db.js";

const PORT = process.env.PORT || 5000;

const startServer = async () => {
    await connectDB();
    startStudyFileCleanupJob();
    console.log("CLIENT_URL:", process.env.CLIENT_URL);

    app.get("/api/v1/diagnostics/outbound-ip", async (req, res) => {
        try {
            const token = process.env.DIAGNOSTIC_TOKEN;

            if (!token || req.headers["x-diagnostic-token"] !== token) {
                return res.status(401).json({
                    success: false,
                    message: "Unauthorized"
                });
            }

            const response = await fetch("https://ipinfo.io/json");
            const data = await response.json();

            return res.json({
                success: true,
                ip: data.ip,
                country: data.country,
                region: data.region,
                city: data.city,
                org: data.org
            });
        } catch (error) {
            return res.status(500).json({
                success: false,
                message: error.message
            });
        }
    });

    app.listen(PORT, () => {
        console.log(`CampusOS server running on port ${PORT}`);
    });
};

startServer();