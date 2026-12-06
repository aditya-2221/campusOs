import express from "express";
import {
    getMyProfile,
    updateMyProfile,
    getPublicProfile,
    updateProfileVisibility,
    discoverStudents,
    uploadProfilePicture
} from "../controllers/profile.controller.js";


import profilePictureUpload from "../middleware/profilePictureUpload.middleware.js";

import { protect } from "../middleware/auth.middleware.js";

const router = express.Router();

router.get("/me", protect, getMyProfile);
router.patch("/me", protect, updateMyProfile);
router.patch("/visibility", protect, updateProfileVisibility);
router.get("/discover", protect, discoverStudents);
router.post(
    "/picture",
    protect,
    profilePictureUpload.single("image"),
    uploadProfilePicture
);
router.get("/:publicProfileId", getPublicProfile);

export default router;