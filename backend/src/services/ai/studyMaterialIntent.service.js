
const STUDY_MATERIAL_KEYWORDS = [
    "in my notes",
    "from my notes",
    "in the pdf",
    "from the pdf",
    "in this pdf",
    "from this pdf",
    "study material",
    "uploaded notes",
    "uploaded pdf",
    "lecture notes",
    "course material",
    "summarize my notes",
    "summarise my notes",
    "according to my notes",
    "according to the pdf",
    "explain this document",
    "summarize this document",
    "summarise this document"
];

export const isStudyMaterialQuery = (message) => {
    if (typeof message !== "string") return false;

    const normalized = message.toLowerCase();

    return STUDY_MATERIAL_KEYWORDS.some((keyword) =>
        normalized.includes(keyword)
    );
};
