
(() => {
  const STORAGE_KEY = "campusOS_grade_fetch";

  async function fetchGradeSheet() {
    try {
      const form = [...document.forms].find(
        (f) => f.action.includes("/view-grade-pdf")
      );

      if (!form) {
        throw new Error("ARK Grade Sheet form not found.");
      }

      const formData = new FormData(form);
      const body = new URLSearchParams();

      for (const [key, value] of formData.entries()) {
        body.append(key, value);
      }

      const response = await fetch(form.action, {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Accept: "application/pdf",
          "X-Requested-With": "XMLHttpRequest"
        },
        body: body.toString()
      });

      if (!response.ok) {
        throw new Error(`ARK returned HTTP ${response.status}`);
      }

      const contentType = response.headers.get("content-type") || "";

      if (!contentType.includes("application/pdf")) {
        throw new Error("ARK did not return a PDF.");
      }

      const blob = await response.blob();
      const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result.split(",")[1]);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });

      const result = {
        success: true,
        phase: "completed",
        fileName:
          response.headers.get("content-disposition") || "GradeSheet.pdf",
        pdfBase64: base64,
        size: blob.size,
        fetchedAt: new Date().toISOString()
      };

      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(result));

      return {
        success: true,
        size: blob.size,
        phase: "completed"
      };
    } catch (error) {
      const result = {
        success: false,
        phase: "failed",
        error: error.message
      };

      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(result));

      return result;
    }
  }

  window.campusOSFetchGradeSheet = fetchGradeSheet;
})();
