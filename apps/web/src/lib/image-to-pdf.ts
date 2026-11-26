import { PDFDocument, rgb } from "pdf-lib";

export type ImageFormatVariant = "png" | "jpg";
export type PageSizeOption = "a4" | "letter" | "original" | "custom";
export type OrientationOption = "auto" | "portrait" | "landscape";
export type PlacementOption = "fit" | "fill" | "original";
export type MarginOption = "none" | "small" | "custom";
export type PngBackgroundOption = "transparent" | "white" | "light_gray";

export interface ImagePdfSettings {
  pageSize: PageSizeOption;
  customWidthMm: number;
  customHeightMm: number;
  orientation: OrientationOption;
  placement: PlacementOption;
  margin: MarginOption;
  customMarginPt: number;
  pngBackground: PngBackgroundOption;
}

const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

export function validateImageSignature(
  bytes: Uint8Array,
  variant: ImageFormatVariant
): boolean {
  if (bytes.length < 8) return false;
  if (variant === "png") {
    return PNG_SIG.every((b, idx) => bytes[idx] === b);
  }
  return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

const MM_TO_PT = 72 / 25.4;

export function resolvePageDimensions(
  imgWidth: number,
  imgHeight: number,
  settings: ImagePdfSettings
): { pageWidth: number; pageHeight: number } {
  let baseW: number;
  let baseH: number;

  if (settings.pageSize === "original") {
    baseW = imgWidth;
    baseH = imgHeight;
  } else if (settings.pageSize === "letter") {
    baseW = 612;
    baseH = 792;
  } else if (settings.pageSize === "custom") {
    baseW = Math.max(72, settings.customWidthMm * MM_TO_PT);
    baseH = Math.max(72, settings.customHeightMm * MM_TO_PT);
  } else {
    // A4
    baseW = 595.28;
    baseH = 841.89;
  }

  const isImgLandscape = imgWidth > imgHeight;
  let wantLandscape = false;
  if (settings.orientation === "landscape") {
    wantLandscape = true;
  } else if (settings.orientation === "portrait") {
    wantLandscape = false;
  } else {
    wantLandscape = isImgLandscape;
  }

  if (wantLandscape && baseW < baseH) {
    return { pageWidth: baseH, pageHeight: baseW };
  }
  if (!wantLandscape && baseW > baseH) {
    return { pageWidth: baseH, pageHeight: baseW };
  }
  return { pageWidth: baseW, pageHeight: baseH };
}

export function resolveMarginPt(settings: ImagePdfSettings): number {
  if (settings.pageSize === "original" && settings.margin === "none") return 0;
  if (settings.margin === "none") return 0;
  if (settings.margin === "small") return 20;
  return Math.max(0, Math.min(120, settings.customMarginPt));
}

export async function appendImagePageToPdf(
  doc: PDFDocument,
  bytes: Uint8Array,
  variant: ImageFormatVariant,
  settings: ImagePdfSettings
): Promise<void> {
  if (!validateImageSignature(bytes, variant)) {
    throw new Error(
      `Invalid or corrupted ${variant.toUpperCase()} image signature.`
    );
  }

  const embedded =
    variant === "png"
      ? await doc.embedPng(bytes)
      : await doc.embedJpg(bytes);

  const imgW = embedded.width;
  const imgH = embedded.height;
  if (imgW <= 0 || imgH <= 0) {
    throw new Error("Image has invalid zero dimensions.");
  }

  const { pageWidth, pageHeight } = resolvePageDimensions(imgW, imgH, settings);
  const margin = resolveMarginPt(settings);
  const availW = Math.max(10, pageWidth - margin * 2);
  const availH = Math.max(10, pageHeight - margin * 2);

  const page = doc.addPage([pageWidth, pageHeight]);

  // Optional background fill for transparent PNGs
  if (variant === "png" && settings.pngBackground !== "transparent") {
    const bgColor =
      settings.pngBackground === "light_gray"
        ? rgb(0.95, 0.96, 0.98)
        : rgb(1, 1, 1);
    page.drawRectangle({
      x: 0,
      y: 0,
      width: pageWidth,
      height: pageHeight,
      color: bgColor,
    });
  }

  let drawW = imgW;
  let drawH = imgH;

  if (settings.placement === "fit") {
    const scale = Math.min(availW / imgW, availH / imgH);
    drawW = imgW * scale;
    drawH = imgH * scale;
  } else if (settings.placement === "fill") {
    const scale = Math.max(availW / imgW, availH / imgH);
    drawW = imgW * scale;
    drawH = imgH * scale;
  } else {
    // Original dimensions (clamped only if overflowing page bounds)
    if (drawW > availW || drawH > availH) {
      const scale = Math.min(availW / drawW, availH / drawH);
      drawW *= scale;
      drawH *= scale;
    }
  }

  const x = (pageWidth - drawW) / 2;
  const y = (pageHeight - drawH) / 2;

  page.drawImage(embedded, {
    x,
    y,
    width: drawW,
    height: drawH,
  });
}

export async function buildSingleImagePdf(
  bytes: Uint8Array,
  variant: ImageFormatVariant,
  settings: ImagePdfSettings
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  await appendImagePageToPdf(doc, bytes, variant, settings);
  return doc.save();
}
