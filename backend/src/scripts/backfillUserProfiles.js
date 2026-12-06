import mongoose from "mongoose";
import { randomUUID } from "crypto";
import dotenv from "dotenv";
import User from "../models/User.js"

dotenv.config();

const backfillUserProfiles = async () => {
    try {
        await mongoose.connect(process.env.MONGO_URI);

        const users = await User.find({
            $or: [
                { publicProfileId: { $exists: false } },
                { publicProfileId: null }
            ]
        }).select("_id");

        console.log(`Found ${users.length} users to migrate`);

        for (const user of users) {
            await User.updateOne(
                { _id: user._id },
                {
                    $set: {
                        publicProfileId: randomUUID(),
                        profilePicture: "",
                        socialLinks: {
                            github: "",
                            linkedin: "",
                            portfolio: ""
                        },
                        isProfilePublic: true
                    }
                }
            );
        }

        console.log("User profile migration completed!");
    } catch (error) {
        console.error("Migration failed:", error);
    } finally {
        await mongoose.disconnect();
    }
};

backfillUserProfiles();