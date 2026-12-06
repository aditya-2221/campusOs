
import Attendance from "../../models/Attendance.js";
import AttendanceTarget from "../../models/AttendanceTarget.js";

import Marks from "../../models/Marks.js";
import MarksTarget from "../../models/MarksTarget.js";

import GradeSheet from "../../models/GradeSheet.js";
import Course from "../../models/Course.js";

const SEMESTER_ORDER = {
    Monsoon: 1,
    Winter: 2,
    Summer: 3,
};

const DEFAULT_ATTENDANCE_TARGET = 75;

const matchesCourseName = (course, courseName) =>
    !courseName ||
    course.courseName?.toLowerCase().includes(courseName.trim().toLowerCase());

// Sort academic records consistently.
const sortAttendance = (records) => {
    return records.sort((a, b) => {
        if (a.academicYear !== b.academicYear) {
            return a.academicYear.localeCompare(b.academicYear);
        }

        return SEMESTER_ORDER[a.semester] - SEMESTER_ORDER[b.semester];
    });
};

// Fetch attendance and saved targets for one student.
const fetchAttendanceData = async (userId) => {
    const [records, targets] = await Promise.all([
        Attendance.find({ user: userId }).lean(),
        AttendanceTarget.find({ user: userId }).lean(),
    ]);

    const targetMap = new Map();

    targets.forEach((target) => {
        targetMap.set(
            `${target.academicYear}_${target.semester}_${target.courseCode}`,
            target.targetPercentage
        );
    });

    return { records, targetMap };
};

// Apply optional academic filters.
const filterRecords = (records, filters = {}) => {
    const { academicYear, semester, courseCode, courseName } = filters;

    return records
        .filter((record) => {
            if (academicYear && record.academicYear !== academicYear) {
                return false;
            }

            if (semester && record.semester !== semester) {
                return false;
            }

            return true;
        })
        .map((record) => ({
            academicYear: record.academicYear,
            semester: record.semester,
            status: record.status,
            syncedAt: record.syncedAt,
            courses: record.courses
                .filter((course) => {
                    if (courseCode && course.courseCode.toUpperCase() !==
                        courseCode.trim().toUpperCase()) return false;

                    return matchesCourseName(course, courseName);
                })
                .map((course) => ({
                    courseCode: course.courseCode,
                    courseName: course.courseName,
                    totalClasses: course.totalClasses,
                    present: course.present,
                    absent: course.absent,
                    percentage: course.percentage,
                    requiredFor75: course.requiredFor75,
                })),
        }));
};

/**
 * TOOL 1: Get attendance
 *
 * Supports filtering by academic year, semester and course.
 */
export const getAttendance = async (userId, filters = {}) => {
    const { records, targetMap } =
        await fetchAttendanceData(userId);

    const filteredRecords = sortAttendance(
        filterRecords(records, filters)
    );

    const data = filteredRecords.map((record) => ({
        ...record,
        courses: record.courses.map((course) => ({
            ...course,
            targetPercentage:
                targetMap.get(
                    `${record.academicYear}_${record.semester}_${course.courseCode}`
                ) ?? DEFAULT_ATTENDANCE_TARGET,
        })),
    }));

    return {
        available: data.length > 0,
        totalSemesters: data.length,
        data,
    };
};

/**
 * TOOL 2: Get attendance risks
 *
 * Identifies courses below their saved attendance target.
 * Uses 75% when no custom target exists.
 */
export const getAttendanceRisks = async (
    userId,
    filters = {}
) => {
    const { records, targetMap } =
        await fetchAttendanceData(userId);

    const filteredRecords = filterRecords(records, filters);

    const risks = [];

    for (const record of filteredRecords) {
        if (record.status !== "attendance_available") {
            continue;
        }

        for (const course of record.courses) {
            if (course.totalClasses === 0) continue;

            const targetPercentage =
                targetMap.get(
                    `${record.academicYear}_${record.semester}_${course.courseCode}`
                ) ?? DEFAULT_ATTENDANCE_TARGET;

            if (course.percentage < targetPercentage) {
                risks.push({
                    academicYear: record.academicYear,
                    semester: record.semester,
                    courseCode: course.courseCode,
                    courseName: course.courseName,
                    percentage: course.percentage,
                    targetPercentage,
                    present: course.present,
                    absent: course.absent,
                    totalClasses: course.totalClasses,
                    requiredFor75: course.requiredFor75,
                    shortfall: Number(
                        (targetPercentage - course.percentage).toFixed(2)
                    ),
                });
            }
        }
    }

    return {
        totalRisks: risks.length,
        risks,
    };
};

/**
 * TOOL 3: Get attendance requirements
 *
 * Calculates how many consecutive classes must be attended
 * to reach a specified attendance percentage.
 */
const calculateRequiredClasses = (
    totalClasses,
    present,
    targetPercentage
) => {
    if (
        totalClasses === 0 ||
        present / totalClasses * 100 >= targetPercentage
    ) {
        return 0;
    }

    if (targetPercentage === 100) {
        return null;
    }

    const target = targetPercentage / 100;

    return Math.ceil(
        (target * totalClasses - present) / (1 - target)
    );
};

export const getAttendanceRequirements = async (
    userId,
    filters = {}
) => {
    const { records, targetMap } =
        await fetchAttendanceData(userId);

    const filteredRecords = filterRecords(records, filters);

    const requirements = [];

    for (const record of filteredRecords) {
        if (record.status !== "attendance_available") {
            continue;
        }

        for (const course of record.courses) {
            if (course.totalClasses === 0) continue;

            const savedTarget = targetMap.get(
                `${record.academicYear}_${record.semester}_${course.courseCode}`
            );

            const targetPercentage =
                filters.targetPercentage ??
                savedTarget ??
                DEFAULT_ATTENDANCE_TARGET;

            const requiredClasses = calculateRequiredClasses(
                course.totalClasses,
                course.present,
                targetPercentage
            );

            requirements.push({
                academicYear: record.academicYear,
                semester: record.semester,
                courseCode: course.courseCode,
                courseName: course.courseName,
                currentPercentage: course.percentage,
                targetPercentage,
                requiredClasses,
                achievable: requiredClasses !== null,
            });
        }
    }

    return {
        totalCourses: requirements.length,
        requirements,
    };
};



const isValidNumber = (value) =>
    typeof value === "number" && Number.isFinite(value);

// Mirrors calculateCourseProgress() from marks.controller.js.
const calculateCourseProgress = (course) => {
    if (course.courseType?.trim().toLowerCase() !== "theory") {
        return {
            applicable: false,
            reason: "Targets are only applicable to theory courses",
        };
    }

    if (course.error) {
        return {
            applicable: true,
            status: "extraction_error",
            reason: course.error,
        };
    }

    if (!course.components?.length) {
        return {
            applicable: true,
            status: "awaiting_marks",
            reason: "No marks components are available",
        };
    }

    const componentsValid = course.components.every(
        (component) =>
            isValidNumber(component.fullMarks) &&
            component.fullMarks >= 0 &&
            (
                component.status === "pending"
                    ? component.obtainedMarks === null
                    : component.status === "published" &&
                      isValidNumber(component.obtainedMarks) &&
                      component.obtainedMarks >= 0 &&
                      component.obtainedMarks <= component.fullMarks
            )
    );

    if (!componentsValid) {
        return {
            applicable: true,
            status: "invalid_data",
            reason: "One or more marks components contain invalid data",
        };
    }

    const totalWeightage = course.components.reduce(
        (sum, component) => sum + component.fullMarks,
        0
    );

    if (Math.abs(totalWeightage - 100) > 0.01) {
        return {
            applicable: true,
            status: "incomplete_weightage",
            totalWeightage,
            reason: "Component weightage must total 100 for target calculations",
        };
    }

    const published = course.components.filter(
        (component) => component.status === "published"
    );

    const pending = course.components.filter(
        (component) => component.status === "pending"
    );

    const securedMarks = published.reduce(
        (sum, component) => sum + component.obtainedMarks,
        0
    );

    const evaluatedMaxMarks = published.reduce(
        (sum, component) => sum + component.fullMarks,
        0
    );

    const pendingMaxMarks = pending.reduce(
        (sum, component) => sum + component.fullMarks,
        0
    );

    return {
        applicable: true,
        status: pendingMaxMarks === 0 ? "finalized" : "in_progress",
        totalWeightage,
        securedMarks,
        evaluatedMaxMarks,
        pendingMaxMarks,
        publishedComponents: published.length,
        pendingComponents: pending.length,
    };
};

const fetchMarksData = async (userId, filters = {}) => {
    const query = { user: userId };

    if (filters.academicYear) {
        query.academicYear = filters.academicYear;
    }

    if (filters.semester) {
        query.semester = filters.semester;
    }

    const [records, savedTargets] = await Promise.all([
        Marks.find(query).lean(),
        MarksTarget.find(query).lean(),
    ]);

    const targetMap = new Map();

    savedTargets.forEach((target) => {
        targetMap.set(
            `${target.academicYear}_${target.semester}_${target.courseCode}`,
            target.targetMarks
        );
    });

    return { records, targetMap };
};

export const getMarks = async (userId, filters = {}) => {
    const { records, targetMap } =
        await fetchMarksData(userId, filters);

    const data = records.map((record) => {
        const courses = record.courses
            .filter((course) => {
                if (filters.courseCode && course.courseCode.toUpperCase() !==
                    filters.courseCode.trim().toUpperCase()) return false;

                return matchesCourseName(course, filters.courseName);
            })
            .map((course) => {
                const progress = calculateCourseProgress(course);

                const components = course.components?.map((component) => ({
                    name: component.name,
                    fullMarks: component.fullMarks,
                    obtainedMarks: component.obtainedMarks,
                    status: component.status,
                })) ?? [];

                if (!progress.applicable) {
                    return {
                        courseCode: course.courseCode,
                        courseName: course.courseName,
                        courseType: course.courseType,
                        components,
                        progress,
                        target: null,
                    };
                }

                const targetMarks =
                    targetMap.get(
                        `${record.academicYear}_${record.semester}_${course.courseCode}`
                    ) ?? 100;

                if (!["in_progress", "finalized"].includes(progress.status)) {
                    return {
                        courseCode: course.courseCode,
                        courseName: course.courseName,
                        courseType: course.courseType,
                        components,
                        progress,
                        target: {
                            targetMarks,
                            status: "calculation_unavailable",
                            reason: progress.reason,
                        },
                    };
                }

                const {
                    securedMarks,
                    evaluatedMaxMarks,
                    pendingMaxMarks,
                } = progress;

                const remainingRequired = targetMarks - securedMarks;

                let target;

                if (progress.status === "finalized") {
                    target = {
                        targetMarks,
                        remainingRequired: 0,
                        finalMarks: securedMarks,
                        achieved: securedMarks >= targetMarks,
                        status: securedMarks >= targetMarks
                            ? "target_achieved"
                            : "target_missed",
                    };
                } else if (remainingRequired <= 0) {
                    target = {
                        targetMarks,
                        remainingRequired: 0,
                        requiredPendingPercentage: 0,
                        status: "target_achieved_so_far",
                    };
                } else if (remainingRequired > pendingMaxMarks) {
                    target = {
                        targetMarks,
                        remainingRequired,
                        requiredPendingPercentage: null,
                        status: "target_unreachable",
                    };
                } else {
                    target = {
                        targetMarks,
                        securedMarks,
                        evaluatedMaxMarks,
                        pendingMaxMarks,
                        remainingRequired,
                        requiredPendingPercentage: Number(
                            ((remainingRequired / pendingMaxMarks) * 100).toFixed(2)
                        ),
                        status: "target_possible",
                    };
                }

                return {
                    courseCode: course.courseCode,
                    courseName: course.courseName,
                    courseType: course.courseType,
                    components,
                    progress,
                    target,
                };
            });

        return {
            academicYear: record.academicYear,
            semester: record.semester,
            syncedAt: record.syncedAt,
            courses,
        };
    });

    return {
        available: data.length > 0,
        totalSemesters: data.length,
        data,
    };
};

export const getMarksTargetAnalysis = async (
    userId,
    filters = {}
) => {
    const result = await getMarks(userId, filters);

    const courses = result.data.flatMap((record) =>
        record.courses
            .filter((course) =>
                course.courseType?.trim().toLowerCase() === "theory"
            )
            .map((course) => ({
                academicYear: record.academicYear,
                semester: record.semester,
                courseCode: course.courseCode,
                courseName: course.courseName,
                progress: course.progress,
                target: course.target,
            }))
    );

    return {
        totalCourses: courses.length,
        courses,
    };
};
export const getGradeHistory = async (userId, filters = {}) => {
    const query = { user: userId };

    if (filters.academicYear) {
        query.academicYear = filters.academicYear;
    }

    const gradeSheets = await GradeSheet.find(query)
        .sort({ academicYear: 1 })
        .lean();

    const data = [];

    for (const sheet of gradeSheets) {
        for (const semester of sheet.semesters || []) {
            if (
                filters.semester &&
                semester.semester !== filters.semester
            ) {
                continue;
            }

            let courses = semester.courses || [];

            if (filters.courseCode) {
                courses = courses.filter(
                    course => course.courseCode.toLowerCase() ===
                        filters.courseCode.toLowerCase()
                );
            }

            if (filters.courseName) {
                courses = courses.filter(course =>
                    matchesCourseName(course, filters.courseName)
                );
            }

            data.push({
                academicYear: sheet.academicYear,
                semester: semester.semester,
                sgpa: semester.sgpa,
                cgpa: semester.cgpa,
                courses: courses.map(course => ({
                    courseCode: course.courseCode,
                    courseName: course.courseName,
                    credits: course.credits,
                    grade: course.grade
                }))
            });
        }
    }

    return {
        available: data.length > 0,
        totalSemesters: data.length,
        data
    };
};
export const getRegisteredCourses = async (userId, filters = {}) => {
    const query = { user: userId };

    if (filters.academicYear) {
        query.academicYear = filters.academicYear;
    }

    if (filters.semester) {
        query.semester = filters.semester;
    }

    const courses = await Course.find(query)
        .select(
            "academicYear semester courseCode courseName courseType category ltp credits"
        )
        .sort({
            academicYear: 1,
            courseCode: 1
        })
        .lean();

    let filteredCourses = courses;

    if (filters.courseCode) {
        filteredCourses = filteredCourses.filter(course =>
            course.courseCode.toLowerCase() === filters.courseCode.toLowerCase()
        );
    }

    if (filters.courseName) {
        filteredCourses = filteredCourses.filter(course =>
            matchesCourseName(course, filters.courseName)
        );
    }

    if (filters.courseType) {
        filteredCourses = filteredCourses.filter(
            course =>
                course.courseType.toLowerCase() ===
                filters.courseType.toLowerCase()
        );
    }

    return {
        available: filteredCourses.length > 0,
        totalCourses: filteredCourses.length,
        data: filteredCourses.map(course => ({
            academicYear: course.academicYear,
            semester: course.semester,
            courseCode: course.courseCode,
            courseName: course.courseName,
            courseType: course.courseType,
            category: course.category,
            ltp: course.ltp,
            credits: course.credits
        }))
    };
};