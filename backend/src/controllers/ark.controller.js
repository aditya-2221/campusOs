
import User from "../models/User.js";

export const verifyArkIdentity = async (req, res) => {
    try {
        const { admissionNumber } = req.body;

        if (!admissionNumber || typeof admissionNumber !== "string") {
            return res.status(400).json({
                success: false,
                message: "ARK admission number is required."
            });
        }

        const normalizedAdmissionNumber = admissionNumber
            .trim()
            .toUpperCase();

        if (
            normalizedAdmissionNumber !==
            req.user.admissionNumber.toUpperCase()
        ) {
            return res.status(403).json({
                success: false,
                verified: false,
                message: "ARK admission number does not match your CampusOS account."
            });
        }

        await User.findByIdAndUpdate(req.user._id, {
            $set: {
                isArkVerified: true,
                arkVerifiedAt: new Date()
            }
        });

        return res.status(200).json({
            success: true,
            verified: true,
            message: "ARK admission number matched successfully."
        });

    } catch (error) {
        console.error("ARK Verification Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to verify ARK identity."
        });
    }
};
