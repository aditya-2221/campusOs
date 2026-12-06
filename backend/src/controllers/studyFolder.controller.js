
import StudyFolder from "../models/StudyFolder.js";
import StudyFile from "../models/StudyFile.js";
import { getAcademicYear } from "../utils/getAcademicYear.js";
import User from "../models/User.js";
// CREATE FOLDER
export const createFolder = async (req, res) => {
    try {
        const { name, parentFolder } = req.body;

        if (!name?.trim()) {
            return res.status(400).json({
                success: false,
                message: "Folder name is required"
            });
        }

        const branch = req.user.branch;
        const year = getAcademicYear(req.user.currentSemester);

        if (!branch || !year) {
            return res.status(400).json({
                success: false,
                message: "Complete your academic profile before creating folders"
            });
        }

        // Validate parent folder for nested folders
        if (parentFolder) {
            const parent = await StudyFolder.findById(parentFolder);

            if (!parent) {
                return res.status(404).json({
                    success: false,
                    message: "Parent folder not found"
                });
            }

            if (parent.branch !== branch || parent.year !== year) {
                return res.status(403).json({
                    success: false,
                    message: "You can only create folders within your own branch and year"
                });
            }
        }

        // Prevent duplicate sibling folder names
        const existingFolder = await StudyFolder.findOne({
            name: name.trim(),
            parentFolder: parentFolder || null,
            branch,
            year
        });

        if (existingFolder) {
            return res.status(409).json({
                success: false,
                message: "A folder with this name already exists here"
            });
        }

        const folder = await StudyFolder.create({
            name: name.trim(),
            parentFolder: parentFolder || null,
            branch,
            year,
            createdBy: req.user._id
        });

        return res.status(201).json({
            success: true,
            message: "Folder created successfully",
            data: folder
        });

    } catch (error) {
        console.error("Create folder error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to create folder"
        });
    }
};


// GET FOLDERS
export const getFolders = async (req, res) => {
    try {
        const { branch, year, parentFolder } = req.query;

        if (!branch || !year) {
            return res.status(400).json({
                success: false,
                message: "Branch and year are required"
            });
        }

        const parsedYear = Number(year);

        if (!Number.isInteger(parsedYear) || parsedYear < 1 || parsedYear > 4) {
            return res.status(400).json({
                success: false,
                message: "Invalid academic year"
            });
        }

        // Verify parent belongs to the requested location
        if (parentFolder) {
            const parent = await StudyFolder.findById(parentFolder);

            if (
                !parent ||
                parent.branch !== branch ||
                parent.year !== parsedYear
            ) {
                return res.status(404).json({
                    success: false,
                    message: "Folder not found"
                });
            }
        }

        const folders = await StudyFolder.find({
            branch,
            year: parsedYear,
            parentFolder: parentFolder || null
        })
            .populate("createdBy", "fullName")
            .sort({ name: 1 });

        return res.status(200).json({
            success: true,
            count: folders.length,
            data: folders
        });

    } catch (error) {
        console.error("Get folders error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch folders"
        });
    }
};


// DELETE FOLDER
export const deleteFolder = async (req, res) => {
    try {
        const { folderId } = req.params;

        const folder = await StudyFolder.findById(folderId);

        if (!folder) {
            return res.status(404).json({
                success: false,
                message: "Folder not found"
            });
        }

        // Only the creator can delete the folder
        if (folder.createdBy.toString() !== req.user._id.toString()) {
            return res.status(403).json({
                success: false,
                message: "You can only delete folders created by you"
            });
        }

        // Folder must be empty
        const [childFolders, files] = await Promise.all([
            StudyFolder.exists({ parentFolder: folder._id }),
            StudyFile.exists({ folder: folder._id })
        ]);

        if (childFolders || files) {
            return res.status(400).json({
                success: false,
                message: "Only empty folders can be deleted"
            });
        }

        await folder.deleteOne();

        return res.status(200).json({
            success: true,
            message: "Folder deleted successfully"
        });

    } catch (error) {
        console.error("Delete folder error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to delete folder"
        });
    }
};

export const getDriveLocations = async (req, res) => {
    try {
        const branches = await User.distinct("branch", {
            branch: { $nin: ["", null] }
        });

        const locations = branches
            .filter(Boolean)
            .sort()
            .map((branch) => ({
                branch,
                years: [1, 2, 3, 4].map((year) => ({
                    year,
                    label: `${year}${["st", "nd", "rd", "th"][year - 1]} Year`
                }))
            }));

        return res.status(200).json({
            success: true,
            data: locations
        });

    } catch (error) {
        console.error("Get drive locations error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch drive locations"
        });
    }
};
