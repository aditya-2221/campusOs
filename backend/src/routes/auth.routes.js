import express from "express";

import {
    register,
    login,
    refreshAccessToken,
    logout,
    changePassword,
    getMe
} from "../controllers/auth.controller.js";

import { protect } from "../middleware/auth.middleware.js";
const router = express.Router();

router.post("/register", register);
router.post("/login", login);
router.post("/refresh", refreshAccessToken);
router.patch("/change-password", protect, changePassword);
// Logout works from the refresh cookie alone, so it still succeeds when the
// access token has already expired.
router.post("/logout", logout);
router.get("/me", protect, getMe);
export default router;
