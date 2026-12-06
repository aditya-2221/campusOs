
import Attendance from "../../models/Attendance.js";
import AttendanceTarget from "../../models/AttendanceTarget.js";
import Course from "../../models/Course.js";
import GradeSheet from "../../models/GradeSheet.js";
import Marks from "../../models/Marks.js";
import MarksTarget from "../../models/MarksTarget.js";

const SEMESTER_ORDER = {
    Monsoon: 1,
    Winter: 2,
    Summer: 3,
};

const isValidNumber = (value) =>
    typeof value === "number" && Number.isFinite(value);


const calculateMarksProgress = (course, targetMarks = 100) => {
    // Same calculation rules as marks.controller.js
    if (course.courseType?.trim().toLowerCase() !== "theory") {
        return {
            progress: {
                applicable: false,
                reason: "Targets are only applicable to theory courses",
            },
            target: null,
        };
    }

    let progress;

    if (course.error) {
        progress = {
            applicable: true,
            status: "extraction_error",
            reason: course.error,
        };
    } else if (!course.components?.length) {
        progress = {
            applicable: true,
            status: "awaiting_marks",
            reason: "No marks components are available",
        };
    } else {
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
            progress = {
                applicable: true,
                status: "invalid_data",
                reason: "One or more marks components contain invalid data",
            };
        } else {
            const totalWeightage = course.components.reduce(
                (sum, component) => sum + component.fullMarks,
                0
            );

            if (Math.abs(totalWeightage - 100) > 0.01) {
                progress = {
                    applicable: true,
                    status: "incomplete_weightage",
                    totalWeightage,
                    reason: "Component weightage must total 100 for target calculations",
                };
            } else {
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

                progress = {
                    applicable: true,
                    status: pendingMaxMarks === 0
                        ? "finalized"
                        : "in_progress",
                    totalWeightage,
                    securedMarks,
                    evaluatedMaxMarks,
                    pendingMaxMarks,
                    publishedComponents: published.length,
                    pendingComponents: pending.length,
                };
            }
        }
    }

    // Match getMarks controller target response.
    if (!["in_progress", "finalized"].includes(progress.status)) {
        return {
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

    if (progress.status === "finalized") {
        return {
            progress,
            target: {
                targetMarks,
                remainingRequired: 0,
                finalMarks: securedMarks,
                achieved: securedMarks >= targetMarks,
                status: securedMarks >= targetMarks
                    ? "target_achieved"
                    : "target_missed",
            },
        };
    }

    if (remainingRequired <= 0) {
        return {
            progress,
            target: {
                targetMarks,
                remainingRequired: 0,
                requiredPendingPercentage: 0,
                status: "target_achieved_so_far",
            },
        };
    }

    if (remainingRequired > pendingMaxMarks) {
        return {
            progress,
            target: {
                targetMarks,
                remainingRequired,
                requiredPendingPercentage: null,
                status: "target_unreachable",
            },
        };
    }

    return {
        progress,
        target: {
            targetMarks,
            securedMarks,
            evaluatedMaxMarks,
            pendingMaxMarks,
            remainingRequired,
            requiredPendingPercentage: Number(
                ((remainingRequired / pendingMaxMarks) * 100).toFixed(2)
            ),
            status: "target_possible",
        },
    };
};

export const buildAcademicContext = async (userId) => {
    const [
        attendanceRecords,
        attendanceTargets,
        registeredCourses,
        gradeSheets,
        marksRecords,
        marksTargets,
    ] = await Promise.all([
        Attendance.find({ user: userId }).lean(),
        AttendanceTarget.find({ user: userId }).lean(),
        Course.find({ user: userId })
            .select(
                "academicYear semester courseCode courseName courseType category ltp credits"
            )
            .lean(),
        GradeSheet.find({ user: userId }).lean(),
        Marks.find({ user: userId }).lean(),
        MarksTarget.find({ user: userId }).lean(),
    ]);

    // Attendance target lookup.
    const attendanceTargetMap = new Map();

    attendanceTargets.forEach((target) => {
        attendanceTargetMap.set(
            `${target.academicYear}_${target.semester}_${target.courseCode}`,
            target.targetPercentage
        );
    });

    const attendance = attendanceRecords
        .sort((a, b) => {
            if (a.academicYear !== b.academicYear) {
                return a.academicYear.localeCompare(b.academicYear);
            }

            return SEMESTER_ORDER[a.semester] - SEMESTER_ORDER[b.semester];
        })
        .map((record) => ({
            academicYear: record.academicYear,
            semester: record.semester,
            status: record.status,
            syncedAt: record.syncedAt,
            courses: record.courses.map((course) => ({
                courseCode: course.courseCode,
                courseName: course.courseName,
                totalClasses: course.totalClasses,
                present: course.present,
                absent: course.absent,
                percentage: course.percentage,
                requiredFor75: course.requiredFor75,
                targetPercentage:
                    attendanceTargetMap.get(
                        `${record.academicYear}_${record.semester}_${course.courseCode}`
                    ) ?? 100,
            })),
        }));

    // Marks target lookup.
    const marksTargetMap = new Map();

    marksTargets.forEach((target) => {
        marksTargetMap.set(
            `${target.academicYear}_${target.semester}_${target.courseCode}`,
            target.targetMarks
        );
    });

    const marks = marksRecords
        .sort((a, b) => {
            if (a.academicYear !== b.academicYear) {
                return a.academicYear.localeCompare(b.academicYear);
            }

            return SEMESTER_ORDER[a.semester] - SEMESTER_ORDER[b.semester];
        })
        .map((record) => ({
            academicYear: record.academicYear,
            semester: record.semester,
            syncedAt: record.syncedAt,
            courses: record.courses.map((course) => {
                const targetMarks =
                    marksTargetMap.get(
                        `${record.academicYear}_${record.semester}_${course.courseCode}`
                    ) ?? 100;

                const { progress, target } = calculateMarksProgress(
                    course,
                    targetMarks
                );

                return {
                    courseCode: course.courseCode,
                    courseName: course.courseName,
                    courseType: course.courseType,
                    category: course.category,
                    components: course.components?.map((component) => ({
                        name: component.name,
                        fullMarks: component.fullMarks,
                        obtainedMarks: component.obtainedMarks,
                        status: component.status,
                    })),
                    error: course.error,
                    progress,
                    target,
                };
            }),
        }));

    const grades = gradeSheets
        .sort((a, b) => a.academicYear.localeCompare(b.academicYear))
        .map((sheet) => ({
            academicYear: sheet.academicYear,
            syncedAt: sheet.syncedAt,
            semesters: [...sheet.semesters]
                .sort(
                    (a, b) =>
                        SEMESTER_ORDER[a.semester] -
                        SEMESTER_ORDER[b.semester]
                )
                .map((semester) => ({
                    semester: semester.semester,
                    sgpa: semester.sgpa,
                    cgpa: semester.cgpa,
                    courses: semester.courses,
                })),
        }));

    const courses = registeredCourses.sort((a, b) => {
        if (a.academicYear !== b.academicYear) {
            return a.academicYear.localeCompare(b.academicYear);
        }

        if (a.semester !== b.semester) {
            return SEMESTER_ORDER[a.semester] - SEMESTER_ORDER[b.semester];
        }

        return a.courseCode.localeCompare(b.courseCode);
    });

    return {
        attendance,
        marks,
        grades,
        registeredCourses: courses,
        dataAvailability: {
            attendance: attendanceRecords.length > 0,
            attendanceTargets: attendanceTargets.length > 0,
            marks: marksRecords.length > 0,
            marksTargets: marksTargets.length > 0,
            grades: gradeSheets.length > 0,
            registeredCourses: registeredCourses.length > 0,
        },
    };
};
