/**
 * Client-side PDF Thumbnail Generator
 * High-performance progressive first-page renderer using pdfjs-dist
 */

const thumbnailCache = new Map<string, string>();

export async function generatePdfThumbnail(
  file: File,
  pageNumber = 1,
  scale = 0.5
): Promise<string> {
  const cacheKey = `${file.name}-${file.size}-${file.lastModified}-p${pageNumber}-s${scale}`;
  if (thumbnailCache.has(cacheKey)) {
    return thumbnailCache.get(cacheKey)!;
  }

  try {
    const pdfjsLib = await import("pdfjs-dist");
    if (!pdfjsLib.GlobalWorkerOptions.workerSrc) {
      pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.js`;
    }

    const buffer = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({
      data: new Uint8Array(buffer.slice(0)),
    });

    const doc = await loadingTask.promise;
    const targetPage = Math.min(Math.max(1, pageNumber), doc.numPages);
    const page = await doc.getPage(targetPage);

    // Compute viewport with devicePixelRatio awareness for crisp rendering
    const pixelRatio = typeof window !== "undefined" ? Math.min(window.devicePixelRatio || 1, 2) : 1;
    const viewport = page.getViewport({ scale: scale * pixelRatio });

    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) {
      throw new Error("Unable to obtain 2D canvas context");
    }

    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);

    // White background to avoid dark transparent page rendering
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({
      canvasContext: ctx,
      viewport,
    }).promise;

    const dataUrl = canvas.toDataURL("image/jpeg", 0.88);
    thumbnailCache.set(cacheKey, dataUrl);
    return dataUrl;
  } catch (err) {
    console.warn("Failed to generate PDF thumbnail:", err);
    throw err;
  }
}
