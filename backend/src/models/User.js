import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
    {
        fullName: {
            type: String,
            required: true,
            trim: true
        },

        email: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true
        },

        password: {
            type: String,
            required: true,
            select: false
        },

        admissionNumber: {
            type: String,
            required: true,
            unique: true,
            uppercase: true,
            trim: true
        },

        branch: {
            type: String,
            required: true,
            trim: true
        },

        currentSemester: {
            type: Number,
            min: 1,
            max: 8
        },

        role: {
            type: String,
            enum: ["student", "admin"],
            default: "student"
        },

        isArkVerified: {
            type: Boolean,
            default: false
        },

        arkVerifiedAt: {
            type: Date,
            default: null
        },
        refreshTokenHash: {
            type: String,
            select: false,
            default: null
        }
    },
    {
        timestamps: true
    }
);

const User = mongoose.model("User", userSchema);

export default User;
