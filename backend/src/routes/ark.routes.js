
import express from "express";
import { verifyArkIdentity } from "../controllers/ark.controller.js";
import { protect } from "../middleware/auth.middleware.js";

const router = express.Router();

router.post("/verify", protect, verifyArkIdentity);

export default router;
