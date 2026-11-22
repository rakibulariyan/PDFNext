import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { TextReplacementRequest, TextReplacementResult } from "./types";
import { inflateStreamBytes, deflateStreamBytes } from "./stream-utils";
import { calculateTextOverflow } from "./detector";
import { exciseTextFromTjArrays, reflowTextIntoLines } from "./tj-parser";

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

    // 1. Content Stream Operator Excision
    const contentsRef = page.node.Contents();
    let excised = false;

    if (contentsRef !== undefined) {
      const contentsObj: any = doc.context.lookup(contentsRef);
      const streams =
        contentsObj.constructor.name === "PDFArray"
          ? contentsObj.asArray().map((ref: any) => doc.context.lookup(ref))
          : [contentsObj];

      const targetHex = Array.from(new TextEncoder().encode(req.targetText))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("")
        .toUpperCase();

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

        let streamStr = new TextDecoder("latin1").decode(inflated);
        const literalPattern = `(${req.targetText}) Tj`;
        const hexPattern = `<${targetHex}> Tj`;

        if (streamStr.includes(literalPattern)) {
          streamStr = streamStr.replace(literalPattern, "() Tj");
          excised = true;
        } else if (streamStr.includes(hexPattern)) {
          streamStr = streamStr.replace(hexPattern, "<> Tj");
          excised = true;
        } else {
          // Attempt TJ array excision
          const tjResult = exciseTextFromTjArrays(streamStr, req.targetText);
          if (tjResult.excised) {
            streamStr = tjResult.updatedStr;
            excised = true;
          } else if (streamStr.includes(`(${req.targetText})`)) {
            streamStr = streamStr.replace(`(${req.targetText})`, "()");
            excised = true;
          } else if (streamStr.includes(`<${targetHex}>`)) {
            streamStr = streamStr.replace(`<${targetHex}>`, "<>");
            excised = true;
          }
        }

        if (excised) {
          const updatedBytes = new TextEncoder().encode(streamStr);
          stream.contents = isCompressed ? await deflateStreamBytes(updatedBytes) : updatedBytes;
          break;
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

    // Default positioning in middle of page if not specified
    const x = req.x ?? 50;
    const y = req.y ?? pageHeight - 150;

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

    results.push({
      success: true,
      page: req.page,
      originalText: req.targetText,
      replacementText: req.replacementText,
      originalBbox: { x, y, width: estimatedOriginalWidth, height: req.fontSize ?? 16 },
      replacementBbox: { width: estimatedOriginalWidth * overflow.scaleFactor, height: req.fontSize ?? 16 },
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
