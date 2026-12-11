import GradeReport from "../models/GradeReport.js";
import GradeSheet from "../models/GradeSheet.js";
import Marks from "../models/Marks.js";

const ORDER = ["A+", "A", "B+", "B", "C+", "C", "D", "F"];
const MIN_REPORTS = 1; // hide tiny samples so nobody's score is exposed

// Courses this student has a grade for, with the synced total if complete
const myCourses = async (userId) => {
  const [sheets, marks] = await Promise.all([
    GradeSheet.find({ user: userId }).lean(),
    Marks.find({ user: userId }).lean(),
  ]);
  return sheets.flatMap((sheet) =>
    sheet.semesters.flatMap((sem) =>
      sem.courses.map((c) => {
        const record = marks.find(
          (m) => m.academicYear === sheet.academicYear && m.semester === sem.semester
        );
        const parts = record?.courses.find((x) => x.courseCode === c.courseCode)?.components || [];
        const complete =
          parts.every((p) => p.status === "published") &&
          Math.abs(parts.reduce((s, p) => s + p.fullMarks, 0) - 100) < 0.01;
        return {
          courseCode: c.courseCode.toUpperCase(),
          courseName: c.courseName,
          grade: c.grade,
          academicYear: sheet.academicYear,
          semester: sem.semester,
          syncedTotal: complete ? parts.reduce((s, p) => s + p.obtainedMarks, 0) : null,
        };
      })
    )
  );
};

const fail = (res, error) => {
  console.error("Grade report error:", error);
  return res.status(500).json({ success: false, message: "Something went wrong" });
};

export const getEligible = async (req, res) => {
  try {
    return res.json({ success: true, data: await myCourses(req.user._id) });
  } catch (error) {
    return fail(res, error);
  }
};

export const saveReport = async (req, res) => {
  try {
    const { courseCode, academicYear, semester, marks } = req.body;
    // Grade comes from the synced grade sheet, never from the request
    const course = (await myCourses(req.user._id)).find(
      (c) => c.courseCode === courseCode && c.academicYear === academicYear && c.semester === semester
    );
    if (!course) {
      return res.status(400).json({ success: false, message: "Sync this course's grade first" });
    }
    const total = course.syncedTotal ?? marks;
    if (typeof total !== "number" || !(total >= 0 && total <= 100)) {
      return res.status(400).json({ success: false, message: "Enter marks from 0 to 100" });
    }
    const { syncedTotal, ...details } = course;
    await GradeReport.findOneAndUpdate(
      { user: req.user._id, courseCode, academicYear, semester },
      { $set: { ...details, marks: total } },
      { upsert: true, runValidators: true }
    );
    return res.json({ success: true });
  } catch (error) {
    return fail(res, error);
  }
};

export const getCutoffs = async (req, res) => {
  try {
    const code = String(req.query.courseCode || "").trim().toUpperCase();
    const reports = await GradeReport.find({ courseCode: code }).select("-user").lean();
    const terms = {};
    for (const r of reports) (terms[`${r.academicYear} ${r.semester}`] ||= []).push(r);

    const data = Object.entries(terms)
      .filter(([, list]) => list.length >= MIN_REPORTS)
      .map(([term, list]) => ({
        term,
        count: list.length,
        grades: ORDER.slice(0, -1).flatMap((grade, i) => {
          const got = list.filter((r) => r.grade === grade).map((r) => r.marks);
          if (!got.length) return [];
          const missed = list.filter((r) => ORDER.indexOf(r.grade) > i).map((r) => r.marks);
          const lowest = Math.min(...got);
          const safe = Math.min(100, Math.max(lowest, missed.length ? Math.floor(Math.max(...missed)) + 1 : 0));
          return [{ grade, lowest, safe, students: got.length }];
        }),
      }))
      .sort((a, b) => b.term.localeCompare(a.term));

    return res.json({ success: true, data });
  } catch (error) {
    return fail(res, error);
  }
};

// Courses that have reports, for search suggestions
export const getReportedCourses = async (req, res) => {
  try {
    const data = await GradeReport.aggregate([
      { $group: { _id: "$courseCode", name: { $first: "$courseName" } } },
      { $sort: { _id: 1 } },
    ]);
    return res.json({ success: true, data });
  } catch (error) {
    return fail(res, error);
  }
};