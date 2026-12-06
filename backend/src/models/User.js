import mongoose from "mongoose";
import { randomUUID } from "crypto";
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
        profilePicture: {
            type: String,
            default: ""
        },

        publicProfileId: {
            type: String,
            unique: true,
            sparse: true
        },

        socialLinks: {
            github: { type: String, default: "" },
            linkedin: { type: String, default: "" },
            portfolio: { type: String, default: "" }
        },

        isProfilePublic: {
            type: Boolean,
            default: true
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


userSchema.pre("validate", function () {
    if (this.isNew && !this.publicProfileId) {
        this.publicProfileId = randomUUID();
    }
});
    
const User = mongoose.model("User", userSchema);

export default User;
