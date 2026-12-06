export const getAcademicYear = (semester) => {
    const currentSemester = Number(semester);

    if (
        !Number.isInteger(currentSemester) ||
        currentSemester < 1 ||
        currentSemester > 8
    ) {
        return null;
    }

    return Math.ceil(currentSemester / 2);
};
