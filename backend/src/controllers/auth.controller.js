
import User from "../models/User.js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "crypto";

const isProduction = process.env.NODE_ENV === "production";

const refreshCookieOptions = {
    httpOnly: true,
    secure: true,
    sameSite: "none",
    path: "/api/v1/auth",
};


const generateAccessToken = (userId) => {
    return jwt.sign(
        { userId },
        process.env.JWT_ACCESS_SECRET,
        { expiresIn: process.env.ACCESS_TOKEN_EXPIRY || "15m" }
    );
};

const generateRefreshToken = (userId) => {
    return jwt.sign(
        { userId },
        process.env.JWT_REFRESH_SECRET,
        { expiresIn: process.env.REFRESH_TOKEN_EXPIRY || "7d" }
    );
};

const hashToken = (token) => {
    return crypto.createHash("sha256").update(token).digest("hex");
};

// Turn "30d" / "12h" / "15m" / "60s" (or plain seconds) into milliseconds,
// so the cookie lifetime always matches REFRESH_TOKEN_EXPIRY.
const durationToMs = (value, fallbackMs) => {
    const match = /^(\d+)\s*([smhd]?)$/i.exec(String(value ?? "").trim());

    if (!match) return fallbackMs;

    const units = { s: 1000, m: 60000, h: 3600000, d: 86400000 };

    return Number(match[1]) * units[(match[2] || "s").toLowerCase()];
};

const setRefreshCookie = (res, token) => {
    res.cookie("campusos_refresh", token, {
        ...refreshCookieOptions,
        maxAge: durationToMs(
            process.env.REFRESH_TOKEN_EXPIRY || "7d",
            7 * 24 * 60 * 60 * 1000
        )
    });
};

// REGISTER
export const register = async (req, res) => {
    try {
        const {
            fullName,
            email,
            password,
            admissionNumber,
            branch,
            currentSemester
        } = req.body;

        if (
            !fullName?.trim() ||
            !email?.trim() ||
            !password ||
            !admissionNumber?.trim() ||
            !branch?.trim()
        ) {
            return res.status(400).json({
                success: false,
                message: "Please provide all required fields"
            });
        }

        if (password.length < 8) {
            return res.status(400).json({
                success: false,
                message: "Password must be at least 8 characters long"
            });
        }

        const normalizedEmail = email.trim().toLowerCase();
        const normalizedAdmission = admissionNumber.trim().toUpperCase();

        const existingUser = await User.findOne({
            $or: [
                { email: normalizedEmail },
                { admissionNumber: normalizedAdmission }
            ]
        });

        if (existingUser) {
            return res.status(409).json({
                success: false,
                message: existingUser.email === normalizedEmail
                    ? "Email is already registered"
                    : "Admission number is already registered"
            });
        }

        const hashedPassword = await bcrypt.hash(password, 12);

        const user = await User.create({
            fullName: fullName.trim(),
            email: normalizedEmail,
            password: hashedPassword,
            admissionNumber: normalizedAdmission,
            branch: branch.trim(),
            currentSemester:
                currentSemester === undefined || currentSemester === ""
                    ? undefined
                    : Number(currentSemester),
            role: "student"
        });

        const accessToken = generateAccessToken(user._id.toString());
        const refreshToken = generateRefreshToken(user._id.toString());

        user.refreshTokenHash = hashToken(refreshToken);
        await user.save();

        setRefreshCookie(res, refreshToken);

        return res.status(201).json({
            success: true,
            message: "Account created successfully",
            accessToken,
            user: {
                id: user._id,
                fullName: user.fullName,
                email: user.email,
                admissionNumber: user.admissionNumber,
                branch: user.branch,
                currentSemester: user.currentSemester,
                role: user.role,
                profilePicture: user.profilePicture,
                isArkVerified: user.isArkVerified
            }
        });

    } catch (error) {
        if (error.code === 11000) {
            const field = Object.keys(error.keyPattern || {})[0];

            return res.status(409).json({
                success: false,
                message: field === "admissionNumber"
                    ? "Admission number is already registered"
                    : "Email is already registered"
            });
        }

        console.error("Registration error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};

// LOGIN
export const login = async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email?.trim() || !password) {
            return res.status(400).json({
                success: false,
                message: "Email and password are required"
            });
        }

        const user = await User.findOne({
            email: email.trim().toLowerCase()
        }).select("+password +refreshTokenHash");

        if (!user) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password"
            });
        }

        const isPasswordValid = await bcrypt.compare(
            password,
            user.password
        );

        if (!isPasswordValid) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password"
            });
        }

        const accessToken = generateAccessToken(user._id.toString());
        const refreshToken = generateRefreshToken(user._id.toString());

        user.refreshTokenHash = hashToken(refreshToken);
        await user.save();

        setRefreshCookie(res, refreshToken);

        return res.status(200).json({
            success: true,
            message: "Login successful",
            accessToken,
            user: {
                id: user._id,
                fullName: user.fullName,
                email: user.email,
                admissionNumber: user.admissionNumber,
                branch: user.branch,
                currentSemester: user.currentSemester,
                role: user.role,
                isArkVerified: user.isArkVerified,
                profilePicture: user.profilePicture
            }
        });

    } catch (error) {
        console.error("Login error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};

// REFRESH ACCESS TOKEN
export const refreshAccessToken = async (req, res) => {
    try {
        const token = req.cookies.campusos_refresh;

        if (!token) {
            return res.status(401).json({
                success: false,
                message: "Refresh token missing"
            });
        }

        let decoded;

        try {
            decoded = jwt.verify(token, process.env.JWT_REFRESH_SECRET);
        } catch {
            res.clearCookie("campusos_refresh", refreshCookieOptions);

            return res.status(401).json({
                success: false,
                message: "Invalid or expired refresh token"
            });
        }

        const user = await User.findById(decoded.userId)
            .select("+refreshTokenHash");

        if (!user || !user.refreshTokenHash ||
            user.refreshTokenHash !== hashToken(token)) {
            res.clearCookie("campusos_refresh", refreshCookieOptions);

            return res.status(401).json({
                success: false,
                message: "Refresh token is no longer valid"
            });
        }

        // Rotate the refresh token on every successful refresh.
        const newRefreshToken = generateRefreshToken(user._id.toString());
        user.refreshTokenHash = hashToken(newRefreshToken);
        await user.save();

        const accessToken = generateAccessToken(user._id.toString());

        setRefreshCookie(res, newRefreshToken);

        return res.status(200).json({
            success: true,
            accessToken
        });

    } catch (error) {
        console.error("Token refresh error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};

// LOGOUT
export const logout = async (req, res) => {
    try {
        const token = req.cookies.campusos_refresh;

        if (token) {
            try {
                const decoded = jwt.verify(
                    token,
                    process.env.JWT_REFRESH_SECRET
                );

                await User.findByIdAndUpdate(decoded.userId, {
                    $set: { refreshTokenHash: null }
                });
            } catch {

            }
        }

        res.clearCookie("campusos_refresh", refreshCookieOptions);

        return res.status(200).json({
            success: true,
            message: "Logged out successfully"
        });

    } catch (error) {
        console.error("Logout error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};


// CHANGE PASSWORD
export const changePassword = async (req, res) => {
    try {
        const { currentPassword, newPassword } = req.body;

        if (!currentPassword || !newPassword) {
            return res.status(400).json({
                success: false,
                message: "Current password and new password are required"
            });
        }

        if (newPassword.length < 8) {
            return res.status(400).json({
                success: false,
                message: "New password must be at least 8 characters long"
            });
        }

        const user = await User.findById(req.user._id)
            .select("+password +refreshTokenHash");

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found"
            });
        }

        const isPasswordValid = await bcrypt.compare(
            currentPassword,
            user.password
        );

        if (!isPasswordValid) {
            return res.status(401).json({
                success: false,
                message: "Current password is incorrect"
            });
        }

        const isSamePassword = await bcrypt.compare(
            newPassword,
            user.password
        );

        if (isSamePassword) {
            return res.status(400).json({
                success: false,
                message: "New password must be different"
            });
        }

        user.password = await bcrypt.hash(newPassword, 12);

        // Revoke existing refresh-token sessions.
        user.refreshTokenHash = null;

        await user.save();

        res.clearCookie("campusos_refresh", refreshCookieOptions);

        return res.status(200).json({
            success: true,
            message: "Password changed successfully. Please log in again."
        });

    } catch (error) {
        console.error("Change password error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};


// GET CURRENT LOGGED-IN USER
export const getMe = async (req, res) => {
  return res.status(200).json({
    success: true,
    user: {
      id: req.user._id,
      fullName: req.user.fullName,
      email: req.user.email,
      admissionNumber: req.user.admissionNumber,
      branch: req.user.branch,
      currentSemester: req.user.currentSemester,
      role: req.user.role,
      isArkVerified: req.user.isArkVerified,
      profilePicture: req.user.profilePicture
    }
  });
};