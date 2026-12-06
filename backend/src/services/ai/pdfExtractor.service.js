
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

export const extractPdfText = async (buffer) => {
    if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
        throw new Error("A valid PDF buffer is required");
    }

    let loadingTask;

    try {
        loadingTask = getDocument({
            data: new Uint8Array(buffer),
            useSystemFonts: true,
            isEvalSupported: false,
        });

        const pdf = await loadingTask.promise;
        const pages = [];

        for (
            let pageNumber = 1;
            pageNumber <= pdf.numPages;
            pageNumber++
        ) {
            const page = await pdf.getPage(pageNumber);
            const content = await page.getTextContent();

            const text = content.items
                .filter((item) => typeof item.str === "string")
                .map((item) => item.str)
                .join(" ")
                .replace(/\s+/g, " ")
                .trim();

            pages.push({
                pageNumber,
                text,
            });

            page.cleanup();
        }

        const fullText = pages
            .map((page) => page.text)
            .filter(Boolean)
            .join("\n\n");

        if (!fullText.trim()) {
            throw new Error(
                "No extractable text found. This PDF may contain scanned images."
            );
        }

        return {
            totalPages: pdf.numPages,
            pages,
            fullText,
        };

    } catch (error) {
        console.error("PDF extraction error:", error);
        throw new Error(
            error.message || "Failed to extract PDF text"
        );

    } finally {
        if (loadingTask) {
            await loadingTask.destroy();
        }
    }
};
