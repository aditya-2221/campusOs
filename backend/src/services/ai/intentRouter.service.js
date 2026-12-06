const normalize = (value = "") =>
    value.toLowerCase().replace(/\s+/g, " ").trim();

const extractFilters = (message) => {
    const text = normalize(message);
    const filters = {};

    const yearMatch = message.match(/\b20\d{2}\s*-\s*(?:20)?\d{2}\b/);
    if (yearMatch) filters.academicYear = yearMatch[0].replace(/\s/g, "");

    const semesterMatch = text.match(/\b(monsoon|winter|summer)\b/);
    if (semesterMatch) {
        filters.semester = semesterMatch[0][0].toUpperCase() + semesterMatch[0].slice(1);
    }

    const courseCodeMatch = message.match(/\b[A-Z]{2,5}-?\d{2,4}\b/i);
    if (courseCodeMatch) filters.courseCode = courseCodeMatch[0].toUpperCase();

    const percentageMatch = text.match(/\b(\d{1,3}(?:\.\d+)?)\s*%/);
    if (percentageMatch) {
        const percentage = Number(percentageMatch[1]);
        if (percentage > 0 && percentage <= 100) filters.targetPercentage = percentage;
    }

    if (/\b(theory|theoretical)\b/.test(text)) filters.courseType = "Theory";
    else if (/\b(practical|practicals|lab|laboratory)\b/.test(text)) filters.courseType = "Practical";

    // Capture a named subject in short follow-ups such as "What about Maths?".
    const subjectMatch = message.match(/^(?:what|how) about\s+(.+?)[?.!]*$/i) ||
        message.match(/\b(?:in|for)\s+([A-Za-z][A-Za-z &-]+?)[?.!]*$/i);
    if (subjectMatch) {
        const candidate = subjectMatch[1].trim();
        if (!/^(this|that|the same|this course|that course|this semester|that semester|my attendance|my marks)$/i.test(candidate)) {
            filters.courseName = candidate.replace(/[?.!]+$/, "").trim();
        }
    }

    return filters;
};

const isFollowUpMessage = (message) => {
    const text = normalize(message);
    return /^(what about|how about|and\b|also\b|then\b|for\b|in\b|during\b|how many\b|can i\b|will i\b|would i\b|what if\b)/.test(text) ||
        /\b(this semester|that semester|previous semester|same semester|that course|this course)\b/.test(text);
};

const detectExplicitIntent = (message) => {
    const text = normalize(message);
    const filters = extractFilters(message);

    if (/\b(attendance|attendence|present|absent|classes attended)\b/.test(text)) {
        if (/\b(need|needed|required|how many more|reach|achieve|maintain|miss|classes do i need)\b/.test(text)) {
            return { intent: "attendance_requirements", tool: "getAttendanceRequirements", filters };
        }
        if (/\b(low|shortage|risk|below|defaulter|danger|at risk)\b/.test(text)) {
            return { intent: "attendance_risks", tool: "getAttendanceRisks", filters };
        }
        return { intent: "attendance", tool: "getAttendance", filters };
    }

    if (/\b(marks?|score|scored|weightage|components?)\b/.test(text)) {
        if (/\b(target|goal|aim|achieve|remaining|needed|possible|improve)\b/.test(text)) {
            return { intent: "marks_target_analysis", tool: "getMarksTargetAnalysis", filters };
        }
        return { intent: "marks", tool: "getMarks", filters };
    }

    if (/\b(grade|grades|gradesheet|sgpa|cgpa|gpa|grade point)\b/.test(text)) {
        return { intent: "grade_history", tool: "getGradeHistory", filters };
    }

    if (/\b(courses?|subjects?|credits?|registered|enrolled)\b/.test(text)) {
        return { intent: "registered_courses", tool: "getRegisteredCourses", filters };
    }

    return null;
};

export const routeAcademicIntent = (message, previousMessages = []) => {
    const explicit = detectExplicitIntent(message);
    if (explicit) return explicit;

    if (!isFollowUpMessage(message)) {
        return { intent: "general", tool: null, filters: {} };
    }

    // Find the latest message that established an academic tool intent.
    // Scan the history rather than recursively routing only the immediately previous turn.
    const userHistory = previousMessages.filter(item => item.role === "user");
    let intentIndex = -1;
    let priorIntent = null;

    for (let i = userHistory.length - 1; i >= 0; i--) {
        const detected = detectExplicitIntent(userHistory[i].content);
        if (detected) {
            intentIndex = i;
            priorIntent = detected;
            break;
        }
    }

    if (!priorIntent) return { intent: "general", tool: null, filters: {} };

    // Preserve filters added in intermediate follow-ups (e.g. semester -> subject).
    const inheritedFilters = userHistory
        .slice(intentIndex + 1)
        .reduce((all, item) => ({ ...all, ...extractFilters(item.content) }), { ...priorIntent.filters });
    const filters = { ...inheritedFilters, ...extractFilters(message) };
    const text = normalize(message);

    // A follow-up asking how many classes are needed implies attendance requirements.
    if (/\b(how many classes|classes do i need|how many more)\b/.test(text) &&
        priorIntent.intent.startsWith("attendance")) {
        return { intent: "attendance_requirements", tool: "getAttendanceRequirements", filters };
    }

    return { intent: priorIntent.intent, tool: priorIntent.tool, filters };
};
