export type OutputImageFormat = "jpg" | "png";
export type DpiOption = 72 | 150 | 200 | 300 | 600;
export type PageSelectionMode = "all" | "range" | "individual";

export interface PdfToImageSettings {
  dpi: DpiOption;
  jpgQuality: number; // 60..100
  pngTransparent: boolean;
  pageMode: PageSelectionMode;
  pageSpec: string;
}

export interface RenderedImageOutput {
  pageNumber: number;
  fileName: string;
  folderName: string;
  blob: Blob;
  bytes: Uint8Array;
  dataUrl: string;
  width: number;
  height: number;
}

const MAX_CANVAS_DIM = 8192;

export function validatePdfSignature(bytes: Uint8Array): boolean {
  if (bytes.length < 5) return false;
  return (
    bytes[0] === 0x25 && // %
    bytes[1] === 0x50 && // P
    bytes[2] === 0x44 && // D
    bytes[3] === 0x46 && // F
    bytes[4] === 0x2d    // -
  );
}

export function parsePageSelection(spec: string, totalPages: number): number[] {
  const pages = new Set<number>();
  const tokens = spec
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);

  for (const token of tokens) {
    if (token.includes("-")) {
      const [aStr, bStr] = token.split("-").map((s) => s.trim());
      const a = Math.max(1, parseInt(aStr, 10));
      const b = Math.min(totalPages, parseInt(bStr, 10));
      if (!Number.isNaN(a) && !Number.isNaN(b) && a <= b) {
        for (let p = a; p <= b; p++) pages.add(p);
      }
    } else {
      const p = parseInt(token, 10);
      if (!Number.isNaN(p) && p >= 1 && p <= totalPages) {
        pages.add(p);
      }
    }
  }
  return Array.from(pages).sort((a, b) => a - b);
}

export function computeSafeScale(
  pageWidthPt: number,
  pageHeightPt: number,
  dpi: DpiOption
): number {
  const desiredScale = dpi / 72.0;
  const maxDim = Math.max(pageWidthPt, pageHeightPt, 1);
  const maxAllowedScale = MAX_CANVAS_DIM / maxDim;
  return Math.min(desiredScale, maxAllowedScale);
}

export async function renderPdfFileToImages(
  file: File,
  format: OutputImageFormat,
  settings: PdfToImageSettings,
  onPageProgress?: (done: number, total: number) => void
): Promise<{ totalPages: number; outputs: RenderedImageOutput[] }> {
  const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  if (!validatePdfSignature(head)) {
    throw new Error(`"${file.name}" is not a valid PDF document.`);
  }

  const pdfjsLib = await import("pdfjs-dist");
  pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.js`;

  const buf = await file.arrayBuffer();
  const pdfDoc = await pdfjsLib.getDocument({ data: buf }).promise;
  const totalPages = pdfDoc.numPages;

  const selectedPages =
    settings.pageMode === "all"
      ? Array.from({ length: totalPages }, (_, i) => i + 1)
      : parsePageSelection(settings.pageSpec, totalPages);

  if (selectedPages.length === 0) {
    throw new Error(`No valid pages matched "${settings.pageSpec}" in "${file.name}" (${totalPages} pages).`);
  }

  const baseName = file.name.replace(/\.pdf$/i, "") || "document";
  const ext = format === "png" ? "png" : "jpg";
  const mime = format === "png" ? "image/png" : "image/jpeg";
  const quality = Math.max(0.6, Math.min(1.0, settings.jpgQuality / 100));

  const outputs: RenderedImageOutput[] = [];

  for (let i = 0; i < selectedPages.length; i++) {
    const pageNum = selectedPages[i];
    const page = await pdfDoc.getPage(pageNum);
    const baseViewport = page.getViewport({ scale: 1.0 });
    const safeScale = computeSafeScale(baseViewport.width, baseViewport.height, settings.dpi);
    const viewport = page.getViewport({ scale: safeScale });

    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { alpha: format === "png" && settings.pngTransparent });
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));

    if (!ctx) {
      throw new Error("Unable to initialize 2D rendering canvas.");
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    if (format === "jpg" || !settings.pngTransparent) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    await page.render({
      canvasContext: ctx,
      viewport,
      background: format === "png" && settings.pngTransparent ? "rgba(0,0,0,0)" : "#ffffff",
    }).promise;

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error(`Failed to encode page ${pageNum}.`))),
        mime,
        format === "jpg" ? quality : undefined
      );
    });

    const bytes = new Uint8Array(await blob.arrayBuffer());
    const dataUrl = URL.createObjectURL(blob);

    outputs.push({
      pageNumber: pageNum,
      fileName: `${baseName}_page_${pageNum}.${ext}`,
      folderName: baseName,
      blob,
      bytes,
      dataUrl,
      width: canvas.width,
      height: canvas.height,
    });

    // Free canvas backing store promptly
    canvas.width = 0;
    canvas.height = 0;

    onPageProgress?.(i + 1, selectedPages.length);
  }

  return { totalPages, outputs };
}
