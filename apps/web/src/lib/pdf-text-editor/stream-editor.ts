import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { TextReplacementRequest, TextReplacementResult } from "./types";
import { inflateStreamBytes, deflateStreamBytes } from "./stream-utils";
import { calculateTextOverflow } from "./detector";
import { exciseTextFromStreamStr, reflowTextIntoLines } from "./tj-parser";

export async function exciseAndReplaceContentStreamText(
  pdfBytes: ArrayBuffer,
  replacements: TextReplacementRequest[]
): Promise<{ modifiedBytes: Uint8Array; results: TextReplacementResult[] }> {
  const doc = await PDFDocument.load(pdfBytes);
  const fallbackFont = await doc.embedFont(StandardFonts.HelveticaBold);
  const pages = doc.getPages();
  const results: TextReplacementResult[] = [];

  for (const req of replacements) {
    if (req.page < 1 || req.page > pages.length) continue;
    const pageIndex = req.page - 1;
    const page = pages[pageIndex];
    const { width: pageWidth, height: pageHeight } = page.getSize();

    // 1. Content Stream Operator Excision (ISO 32000-1 string delimiters, hex, & TJ arrays)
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

        let isCompressed = false;
        let inflated: Uint8Array;
        try {
          inflated = await inflateStreamBytes(stream.contents);
          isCompressed = true;
        } catch {
          inflated = stream.contents;
        }

        const streamStr = new TextDecoder("latin1").decode(inflated);
        const surgeryResult = exciseTextFromStreamStr(
          streamStr,
          req.targetText,
          req.originalParts
        );

        if (surgeryResult.excised) {
          excised = true;
          const updatedBytes = new TextEncoder().encode(surgeryResult.updatedStr);
          stream.contents = isCompressed
            ? await deflateStreamBytes(updatedBytes)
            : updatedBytes;
        }
      }
    }

    // 2. Layout & Overflow Calculation
    const estimatedOriginalWidth = req.originalWidth ?? req.targetText.length * 9;
    const baseFontSize = req.fontSize ?? 14;
    const overflow = calculateTextOverflow(
      estimatedOriginalWidth,
      req.targetText,
      req.replacementText,
      baseFontSize
    );

    // 3. In-place Replacement Injection preserving original font size
    const exportFontSize = req.fontSize ?? 14;
    let r = 0, g = 0, b = 0;
    if (req.textColor && req.textColor.startsWith("#") && req.textColor.length === 7) {
      r = parseInt(req.textColor.substring(1, 3), 16) / 255;
      g = parseInt(req.textColor.substring(3, 5), 16) / 255;
      b = parseInt(req.textColor.substring(5, 7), 16) / 255;
    }

    const x = req.x ?? 50;
    const y = req.y ?? pageHeight - 150;

    // Calculate total visual coverage bounds for knockout
    const approxCharWidth = exportFontSize * 0.65;
    const replacementWidth = Math.max(
      estimatedOriginalWidth,
      (req.replacementText?.length || 0) * approxCharWidth
    );
    const knockoutWidth = Math.max(estimatedOriginalWidth, replacementWidth) + 8;
    const knockoutHeight = Math.max(exportFontSize * 1.35, 16);
    const knockoutY = Math.max(0, y - exportFontSize * 0.28);

    // When replacing text with new content (non-empty), draw a clean visual knockout rectangle
    // spanning both original bounding box and new replacement width to guarantee zero ghosting or character overlap.
    if (req.replacementText && req.replacementText.trim()) {
      page.drawRectangle({
        x: Math.max(0, x - 2),
        y: knockoutY,
        width: knockoutWidth,
        height: knockoutHeight,
        color: rgb(1, 1, 1),
      });

      const lines = reflowTextIntoLines(
        req.replacementText,
        Math.max(estimatedOriginalWidth * 2, 400),
        exportFontSize
      );
      const lineHeight = exportFontSize * 1.25;

      for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
        if (lines[lineIdx] && lines[lineIdx].trim()) {
          page.drawText(lines[lineIdx], {
            x,
            y: y - lineIdx * lineHeight,
            size: exportFontSize,
            font: fallbackFont,
            color: rgb(r, g, b),
          });
        }
      }
    }

    results.push({
      success: excised || (req.replacementText.trim().length > 0),
      page: req.page,
      originalText: req.targetText,
      replacementText: req.replacementText,
      originalBbox: { x, y, width: estimatedOriginalWidth, height: req.fontSize ?? 16 },
      replacementBbox: {
        width: estimatedOriginalWidth * overflow.scaleFactor,
        height: req.fontSize ?? 16,
      },
      overflowDetected: overflow.overflowDetected,
      scaleFactor: overflow.scaleFactor,
      adjustedFontSize: overflow.adjustedFontSize,
      fontSubstituted: true,
      fallbackFontUsed: "Helvetica-Bold",
    });
  }

  const modifiedBytes = await doc.save();
  return { modifiedBytes, results };
}
