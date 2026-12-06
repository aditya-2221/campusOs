
const DEFAULT_CHUNK_SIZE = 1200;
const DEFAULT_OVERLAP = 200;

const findSplitPosition = (text, targetPosition) => {
    const minimumPosition = Math.floor(targetPosition * 0.7);

    const separators = [
        ". ",
        "? ",
        "! ",
        "; ",
        ", ",
        " "
    ];

    for (const separator of separators) {
        const position = text.lastIndexOf(
            separator,
            targetPosition
        );

        if (position >= minimumPosition) {
            return position + separator.length;
        }
    }

    return targetPosition;
};

export const chunkPdfPages = (
    pages,
    chunkSize = DEFAULT_CHUNK_SIZE,
    overlap = DEFAULT_OVERLAP
) => {
    if (!Array.isArray(pages)) {
        throw new Error("Pages must be an array");
    }

    if (
        !Number.isInteger(chunkSize) ||
        !Number.isInteger(overlap) ||
        chunkSize <= 0 ||
        overlap < 0 ||
        overlap >= chunkSize
    ) {
        throw new Error("Invalid chunk size or overlap");
    }

    const chunks = [];

    for (const page of pages) {
        const text = page.text?.trim();

        if (!text) continue;

        let start = 0;
        let chunkIndex = 0;

        while (start < text.length) {
            const remainingText = text.slice(start);

            let end;

            if (remainingText.length <= chunkSize) {
                end = text.length;
            } else {
                end = start + findSplitPosition(
                    remainingText,
                    chunkSize
                );
            }

            const chunkText = text.slice(start, end).trim();

            if (chunkText) {
                chunks.push({
                    pageNumber: page.pageNumber,
                    chunkIndex,
                    text: chunkText,
                    characterCount: chunkText.length
                });

                chunkIndex++;
            }

            if (end >= text.length) break;

            start = Math.max(0, end - overlap);
        }
    }

    return chunks;
};
