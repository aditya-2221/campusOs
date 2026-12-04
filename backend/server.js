import "dotenv/config";

import app from "./src/app.js";
import connectDB from "./src/config/db.js";

const PORT = process.env.PORT || 5000;

const startServer = async () => {
    await connectDB();

    console.log("CLIENT_URL:", process.env.CLIENT_URL);

    app.listen(PORT, () => {
        console.log(`CampusOS server running on port ${PORT}`);
    });
};

startServer();