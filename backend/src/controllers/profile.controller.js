import User from "../models/User.js";
import cloudinary from "../config/cloudinary.js";
// GET /profile/me
export const getMyProfile = async (req, res) => {
    try {
        const user = await User.findById(req.user._id).select(
            "fullName email admissionNumber branch currentSemester profilePicture socialLinks publicProfileId isProfilePublic"
        );

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found"
            });
        }

        return res.status(200).json({
            success: true,
            profile: user
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "Failed to fetch profile",
            error: error.message
        });
    }
};


// PATCH /profile/me
export const updateMyProfile = async (req, res) => {
    try {
        const { fullName, profilePicture, socialLinks } = req.body;

        const updates = {};

        if (fullName !== undefined) {
            if (typeof fullName !== "string" || !fullName.trim()) {
                return res.status(400).json({
                    success: false,
                    message: "Full name cannot be empty"
                });
            }

            updates.fullName = fullName.trim();
        }

        if (profilePicture !== undefined) {
            if (typeof profilePicture !== "string") {
                return res.status(400).json({
                    success: false,
                    message: "Invalid profile picture URL"
                });
            }

            updates.profilePicture = profilePicture.trim();
        }

        if (socialLinks !== undefined) {
            if (
                !socialLinks ||
                typeof socialLinks !== "object" ||
                Array.isArray(socialLinks)
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid social links"
                });
            }

            const allowedLinks = ["github", "linkedin", "portfolio"];
            const updatedLinks = {};

            for (const key of allowedLinks) {
                if (socialLinks[key] !== undefined) {
                    if (typeof socialLinks[key] !== "string") {
                        return res.status(400).json({
                            success: false,
                            message: `Invalid ${key} URL`
                        });
                    }

                    const value = socialLinks[key].trim();

                    if (value) {
                        try {
                            const url = new URL(value);

                            if (!["http:", "https:"].includes(url.protocol)) {
                                throw new Error();
                            }
                        } catch {
                            return res.status(400).json({
                                success: false,
                                message: `Please provide a valid ${key} URL`
                            });
                        }
                    }

                    updatedLinks[key] = value;
                }
            }

            updates.socialLinks = updatedLinks;
        }

        const user = await User.findByIdAndUpdate(
            req.user._id,
            { $set: updates },
            { returnDocument: 'after', runValidators: true }
        ).select(
            "fullName email admissionNumber branch currentSemester profilePicture socialLinks publicProfileId isProfilePublic"
        );

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found"
            });
        }

        return res.status(200).json({
            success: true,
            message: "Profile updated successfully",
            profile: user
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "Failed to update profile",
            error: error.message
        });
    }
};


// GET /profile/:publicProfileId
export const getPublicProfile = async (req, res) => {
    try {
        const { publicProfileId } = req.params;

        const user = await User.findOne({
            publicProfileId,
            isProfilePublic: true
        }).select(
            "fullName admissionNumber branch currentSemester profilePicture socialLinks publicProfileId"
        );

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "Public profile not found"
            });
        }

        return res.status(200).json({
            success: true,
            profile: user
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "Failed to fetch public profile",
            error: error.message
        });
    }
};


// PATCH /profile/visibility
export const updateProfileVisibility = async (req, res) => {
    try {
        const { isProfilePublic } = req.body;

        if (typeof isProfilePublic !== "boolean") {
            return res.status(400).json({
                success: false,
                message: "isProfilePublic must be a boolean"
            });
        }

        const user = await User.findByIdAndUpdate(
            req.user._id,
            { $set: { isProfilePublic } },
            { returnDocument: 'after' }
        ).select("isProfilePublic");

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found"
            });
        }

        return res.status(200).json({
            success: true,
            message: `Profile is now ${isProfilePublic ? "public" : "private"}`,
            isProfilePublic: user.isProfilePublic
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "Failed to update profile visibility",
            error: error.message
        });
    }
};

// GET /profile/discover
export const discoverStudents = async (req, res) => {
    try {
        const {
            search = "",
            branch,
            semester,
            page = 1,
            limit = 12
        } = req.query;

        const currentPage = Math.max(1, Number(page) || 1);
        const pageLimit = Math.min(50, Math.max(1, Number(limit) || 12));

        const filter = {
            isProfilePublic: true,
            role: "student"
        };

        if (search.trim()) {
            const escapedSearch = search.trim().replace(
                /[.*+?^${}()|[\]\\]/g,
                "\\$&"
            );

            filter.$or = [
                { fullName: { $regex: escapedSearch, $options: "i" } },
                { admissionNumber: { $regex: escapedSearch, $options: "i" } }
            ];
        }

        if (branch) {
            filter.branch = branch;
        }

        if (semester) {
            const semesterNumber = Number(semester);

            if (
                !Number.isInteger(semesterNumber) ||
                semesterNumber < 1 ||
                semesterNumber > 8
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid semester"
                });
            }

            filter.currentSemester = semesterNumber;
        }

        const skip = (currentPage - 1) * pageLimit;

        const [students, totalStudents] = await Promise.all([
            User.find(filter)
                .select(
                    "fullName admissionNumber branch currentSemester profilePicture socialLinks publicProfileId"
                )
                .sort({ fullName: 1 })
                .skip(skip)
                .limit(pageLimit)
                .lean(),

            User.countDocuments(filter)
        ]);

        return res.status(200).json({
            success: true,
            students,
            pagination: {
                totalStudents,
                currentPage,
                totalPages: Math.ceil(totalStudents / pageLimit),
                hasNextPage: currentPage * pageLimit < totalStudents,
                hasPrevPage: currentPage > 1
            }
        });

    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "Failed to discover students",
            error: error.message
        });
    }
};



export const uploadProfilePicture = async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({
                success: false,
                message: "Please select an image"
            });
        }

        const user = await User.findById(req.user._id);

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found"
            });
        }

        // Keep the old Cloudinary ID until the new image is saved.
        const oldPublicId = user.profilePicturePublicId;

        // Upload new image
        const uploadResult = await new Promise((resolve, reject) => {
            const stream = cloudinary.uploader.upload_stream(
                {
                    folder: "campusos/profile-pictures",
                    resource_type: "image",
                    transformation: [
                        {
                            width: 500,
                            height: 500,
                            crop: "fill",
                            gravity: "face"
                        }
                    ]
                },
                (error, result) => {
                    if (error) reject(error);
                    else resolve(result);
                }
            );

            stream.end(req.file.buffer);
        });

        // Save new image details in MongoDB
        user.profilePicture = uploadResult.secure_url;
        user.profilePicturePublicId = uploadResult.public_id;

        await user.save();

        // Delete old image only after successful database update
        if (oldPublicId && oldPublicId !== uploadResult.public_id) {
            try {
                await cloudinary.uploader.destroy(oldPublicId, {
                    resource_type: "image"
                });
            } catch (deleteError) {
                console.error(
                    "Old profile picture deletion failed:",
                    deleteError
                );
            }
        }

        return res.status(200).json({
            success: true,
            message: "Profile picture updated successfully",
            profilePicture: user.profilePicture,
            publicId: user.profilePicturePublicId
        });

    } catch (error) {
        console.error("Profile picture upload error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to update profile picture"
        });
    }
};

