(() => {
  const STORAGE_KEY = "campusOS_grade_fetch";
  const FETCH_TIMEOUT_MS = 30000;

  const save = (state) =>
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));

  async function fetchGradeSheet() {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    try {
      const form = [...document.forms].find(
        (f) => f.action.includes("/view-grade-pdf")
      );

      if (!form) {
        const result = {
          success: false,
          phase: "no_records",
          noRecords: true,
          error: "No grade records found."
        };
        save(result);
        return result;
      }

      const formData = new FormData(form);
      const body = new URLSearchParams();

      for (const [key, value] of formData.entries()) {
        body.append(key, value);
      }

      const response = await fetch(form.action, {
        method: "POST",
        credentials: "same-origin",
        signal: controller.signal,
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

      // ARK answered with something other than a PDF.
      if (!contentType.includes("application/pdf")) {
        let html = "";

        try {
          html = await response.text();
        } catch (_) {
          // ignore, treated as empty body below
        }

        const looksLikeLogin =
          /login/i.test(response.url || "") ||
          /type=["']password["']/i.test(html);

        const result = looksLikeLogin
          ? {
              success: false,
              phase: "failed",
              noRecords: false,
              error: "ARK session expired. Please log in again."
            }
          : {
              success: false,
              phase: "no_records",
              noRecords: true,
              error: "No grade records found."
            };

        save(result);
        return result;
      }

      const blob = await response.blob();

      // An empty PDF body means nothing to show.
      if (!blob.size) {
        const result = {
          success: false,
          phase: "no_records",
          noRecords: true,
          error: "No grade records found."
        };
        save(result);
        return result;
      }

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

      save(result);

      return {
        success: true,
        size: blob.size,
        phase: "completed"
      };
    } catch (error) {
      const message =
        error.name === "AbortError"
          ? "ARK took too long to respond. Please try again."
          : error.message;

      const result = {
        success: false,
        phase: "failed",
        noRecords: false,
        error: message
      };

      save(result);

      return result;
    } finally {
      clearTimeout(timer);
    }
  }

  window.campusOSFetchGradeSheet = fetchGradeSheet;
})();