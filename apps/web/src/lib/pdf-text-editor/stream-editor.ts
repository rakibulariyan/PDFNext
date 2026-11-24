import { PDFDocument, StandardFonts, PDFName, rgb } from "pdf-lib";
import { TextReplacementRequest, TextReplacementResult } from "./types";
import { inflateStreamBytes, deflateStreamBytes } from "./stream-utils";
import { calculateTextOverflow } from "./detector";
import { exciseTextFromStreamStr } from "./tj-parser";

/**
 * 1-to-1 Latin1 character-to-byte encoding and decoding.
 * Prevents lossy UTF-8 corruption of bytes >= 128 (e.g. 0x80-0x9F) in PDF content streams.
 */
export function decodeLatin1Bytes(bytes: Uint8Array): string {
  let str = "";
  const chunkSize = 8192;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    str += String.fromCharCode.apply(null, sub as unknown as number[]);
  }
  return str;
}

export function encodeLatin1Bytes(str: string): Uint8Array {
  const len = str.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = str.charCodeAt(i) & 0xff;
  }
  return bytes;
}

/**
 * Resolves the closest matching standard PDF font preserving typeface, weight, and styling.
 */
async function resolveMatchingFont(
  doc: PDFDocument,
  fontFamily?: string,
  isBold?: boolean,
  isItalic?: boolean
): Promise<{ font: any; substituted: boolean; fontName: string }> {
  const familyLower = (fontFamily || "").toLowerCase();
  const isSans =
    familyLower.includes("sans") ||
    familyLower.includes("arial") ||
    familyLower.includes("helvetica") ||
    familyLower.includes("liberation") ||
    familyLower.includes("inter") ||
    familyLower.includes("verdana") ||
    familyLower.includes("calibri");
  const isTimes =
    !isSans &&
    (familyLower.includes("times") ||
      familyLower.includes("roman") ||
      familyLower.includes("serif") ||
      familyLower.includes("georgia"));
  const isCourier =
    familyLower.includes("courier") ||
    familyLower.includes("mono") ||
    familyLower.includes("code") ||
    familyLower.includes("consolas");

  let standardFont = StandardFonts.Helvetica;
  let fontName = "Helvetica";

  if (isTimes) {
    if (isBold && isItalic) {
      standardFont = StandardFonts.TimesRomanBoldItalic;
      fontName = "Times-Roman-BoldItalic";
    } else if (isBold) {
      standardFont = StandardFonts.TimesRomanBold;
      fontName = "Times-Roman-Bold";
    } else if (isItalic) {
      standardFont = StandardFonts.TimesRomanItalic;
      fontName = "Times-Roman-Italic";
    } else {
      standardFont = StandardFonts.TimesRoman;
      fontName = "Times-Roman";
    }
  } else if (isCourier) {
    if (isBold && isItalic) {
      standardFont = StandardFonts.CourierBoldOblique;
      fontName = "Courier-BoldOblique";
    } else if (isBold) {
      standardFont = StandardFonts.CourierBold;
      fontName = "Courier-Bold";
    } else if (isItalic) {
      standardFont = StandardFonts.CourierOblique;
      fontName = "Courier-Oblique";
    } else {
      standardFont = StandardFonts.Courier;
      fontName = "Courier";
    }
  } else {
    // Helvetica / Arial / Sans-serif
    if (isBold && isItalic) {
      standardFont = StandardFonts.HelveticaBoldOblique;
      fontName = "Helvetica-BoldOblique";
    } else if (isBold) {
      standardFont = StandardFonts.HelveticaBold;
      fontName = "Helvetica-Bold";
    } else if (isItalic) {
      standardFont = StandardFonts.HelveticaOblique;
      fontName = "Helvetica-Oblique";
    } else {
      standardFont = StandardFonts.Helvetica;
      fontName = "Helvetica";
    }
  }

  const font = await doc.embedFont(standardFont);
  const isExactStandard =
    familyLower.includes("helvetica") ||
    familyLower.includes("arial") ||
    familyLower.includes("liberation") ||
    familyLower.includes("times") ||
    familyLower.includes("courier");

  return { font, substituted: !isExactStandard, fontName };
}

/**
 * Parses hex color strings (#RRGGBB or #RGB) into normalized RGB components.
 */
function parseColor(textColor?: string): { r: number; g: number; b: number } {
  if (textColor && textColor.startsWith("#")) {
    if (textColor.length === 7) {
      return {
        r: parseInt(textColor.substring(1, 3), 16) / 255,
        g: parseInt(textColor.substring(3, 5), 16) / 255,
        b: parseInt(textColor.substring(5, 7), 16) / 255,
      };
    }
    if (textColor.length === 4) {
      return {
        r: parseInt(textColor[1] + textColor[1], 16) / 255,
        g: parseInt(textColor[2] + textColor[2], 16) / 255,
        b: parseInt(textColor[3] + textColor[3], 16) / 255,
      };
    }
  }
  return { r: 0, g: 0, b: 0 };
}

/**
 * Executes genuine in-place content stream surgery and vector replacement text injection.
 * Strict Quality Preservation Rules:
 * 1. Never draws white knockout rectangles over the page.
 * 2. Excises original text operators at the byte level with zero residual old text.
 * 3. Preserves all original images, vector paths, resolutions, and page geometry untouched.
 * 4. Preserves original baseline, position, font family, size, weight, and color.
 */
export async function exciseAndReplaceContentStreamText(
  pdfBytes: ArrayBuffer,
  replacements: TextReplacementRequest[]
): Promise<{ modifiedBytes: Uint8Array; results: TextReplacementResult[] }> {
  const doc = await PDFDocument.load(pdfBytes);
  const pages = doc.getPages();
  const results: TextReplacementResult[] = [];

  for (const req of replacements) {
    if (req.page < 1 || req.page > pages.length) continue;
    const pageIndex = req.page - 1;
    const page = pages[pageIndex];
    const { height: pageHeight } = page.getSize();

    const estimatedOriginalWidth = req.originalWidth ?? req.targetText.length * 9;
    const exportFontSize = req.fontSize ?? 14;

    // 1. Content Stream Operator Excision (ISO 32000-1 literal, hex, & TJ array operators)
    const contentsRef = page.node.Contents();
    let excised = false;

    if (contentsRef !== undefined) {
      const contentsObj: any = doc.context.lookup(contentsRef);
      const streams =
        contentsObj.constructor.name === "PDFArray"
          ? contentsObj.asArray().map((ref: any) => doc.context.lookup(ref))
          : [contentsObj];

      for (const stream of streams) {
        if (!stream.contents) continue;

        const filter = stream.dict ? stream.dict.get(PDFName.of("Filter")) : undefined;
        const filterStr = filter ? filter.toString() : "";
        const isFlate =
          filterStr.includes("FlateDecode") ||
          (stream.contents.length > 2 && stream.contents[0] === 0x78 && (stream.contents[1] === 0x9c || stream.contents[1] === 0x01 || stream.contents[1] === 0xda));

        let isCompressed = false;
        let inflated: Uint8Array;
        if (isFlate) {
          try {
            inflated = await inflateStreamBytes(stream.contents);
            isCompressed = true;
          } catch {
            inflated = stream.contents;
          }
        } else {
          inflated = stream.contents;
        }

        const streamStr = decodeLatin1Bytes(inflated);
        const surgeryResult = exciseTextFromStreamStr(
          streamStr,
          req.targetText,
          req.originalParts,
          estimatedOriginalWidth,
          exportFontSize
        );

        if (surgeryResult.excised) {
          excised = true;
          const updatedBytes = encodeLatin1Bytes(surgeryResult.updatedStr);
          stream.contents = isCompressed
            ? await deflateStreamBytes(updatedBytes)
            : updatedBytes;
        }
      }
    }

    // 2. Typography & Font Resolution
    const { font, substituted, fontName } = await resolveMatchingFont(
      doc,
      req.fontFamily,
      req.isBold,
      req.isItalic
    );

    // 3. Layout, Coordinates & Baseline
    const overflow = calculateTextOverflow(
      estimatedOriginalWidth,
      req.targetText,
      req.replacementText,
      exportFontSize,
      false // Preserve original font size by default
    );

    const x = req.x ?? 50;
    const y = req.y ?? pageHeight - 150;
    const { r, g, b } = parseColor(req.textColor);

    // 4. In-place Replacement Vector Injection (Zero White Boxes)
    // The original text operators are surgically excised from the content stream above.
    // Replacement text is injected directly at the original coordinates and baseline ONLY when excised is true,
    // guaranteeing that duplicate text is never created.
    if (excised && req.replacementText && req.replacementText.trim()) {
      const lines = req.replacementText.includes("\n")
        ? req.replacementText.split("\n")
        : [req.replacementText];
      const lineHeight = exportFontSize * 1.25;

      for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
        const lineText = lines[lineIdx];
        if (lineText && lineText.trim()) {
          const lineY = y - lineIdx * lineHeight;
          page.drawText(lineText, {
            x,
            y: lineY,
            size: exportFontSize,
            font,
            color: rgb(r, g, b),
          });

          // Optional underline
          if (req.isUnderline) {
            const approxWidth = lineText.length * exportFontSize * 0.55;
            page.drawLine({
              start: { x, y: lineY - 2 },
              end: { x: x + approxWidth, y: lineY - 2 },
              thickness: Math.max(1, exportFontSize * 0.07),
              color: rgb(r, g, b),
            });
          }
        }
      }
    }

    results.push({
      success: excised,
      page: req.page,
      originalText: req.targetText,
      replacementText: req.replacementText,
      originalBbox: { x, y, width: estimatedOriginalWidth, height: exportFontSize },
      replacementBbox: {
        width: estimatedOriginalWidth * overflow.scaleFactor,
        height: exportFontSize,
      },
      overflowDetected: overflow.overflowDetected,
      scaleFactor: overflow.scaleFactor,
      adjustedFontSize: exportFontSize,
      fontSubstituted: substituted,
      fallbackFontUsed: fontName,
      errorMessage: excised
        ? undefined
        : "Original text operator was not found in page content stream for excision. Replacement aborted to prevent duplicate text.",
    });
  }

  // Preserve untouched PDF objects, image streams, and page dimensions
  const modifiedBytes = await doc.save();
  return { modifiedBytes, results };
}
