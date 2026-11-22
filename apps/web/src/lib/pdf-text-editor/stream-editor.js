import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import zlib from "zlib";
import { calculateTextOverflow } from "./detector.js";
import { exciseTextFromTjArrays, reflowTextIntoLines } from "./tj-parser.js";

function inflateStreamBytes(bytes) {
  try {
    return zlib.inflateSync(Buffer.from(bytes));
  } catch {
    return zlib.inflateRawSync(Buffer.from(bytes));
  }
}

function deflateStreamBytes(bytes) {
  return zlib.deflateSync(Buffer.from(bytes));
}

export async function exciseAndReplaceContentStreamText(pdfBytes, replacements) {
  const doc = await PDFDocument.load(pdfBytes);
  const fallbackFont = await doc.embedFont(StandardFonts.HelveticaBold);
  const pages = doc.getPages();
  const results = [];

  for (const req of replacements) {
    if (req.page < 1 || req.page > pages.length) continue;
    const pageIndex = req.page - 1;
    const page = pages[pageIndex];
    const { width: pageWidth, height: pageHeight } = page.getSize();

    // 1. Content Stream Operator Excision
    const contentsRef = page.node.Contents();
    let excised = false;

    if (contentsRef !== undefined) {
      const contentsObj = doc.context.lookup(contentsRef);
      const streams =
        contentsObj.constructor && contentsObj.constructor.name === "PDFArray"
          ? contentsObj.asArray().map((ref) => doc.context.lookup(ref))
          : [contentsObj];

      const targetHex = Array.from(new TextEncoder().encode(req.targetText))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("")
        .toUpperCase();

      for (const stream of streams) {
        if (!stream.contents) continue;

        let isCompressed = false;
        let inflated;
        try {
          inflated = inflateStreamBytes(stream.contents);
          isCompressed = true;
        } catch {
          inflated = stream.contents;
        }

        let streamStr = Buffer.from(inflated).toString("latin1");
        const literalPattern = `(${req.targetText}) Tj`;
        const hexPattern = `<${targetHex}> Tj`;

        if (streamStr.includes(literalPattern)) {
          streamStr = streamStr.replace(literalPattern, "() Tj");
          excised = true;
        } else if (streamStr.includes(hexPattern)) {
          streamStr = streamStr.replace(hexPattern, "<> Tj");
          excised = true;
        } else {
          const tjResult = exciseTextFromTjArrays(streamStr, req.targetText);
          if (tjResult.excised) {
            streamStr = tjResult.modifiedStream;
            excised = true;
          }
        }

        if (excised) {
          const newBytes = Buffer.from(streamStr, "latin1");
          stream.contents = isCompressed ? deflateStreamBytes(newBytes) : newBytes;
          if (stream.dict) {
            stream.dict.set(doc.context.obj("Length"), doc.context.obj(stream.contents.length));
          }
        }
      }
    }

    // 2. Layout Preservation & Overflow Check
    const targetWidth = req.originalWidth || 120;
    const overflowInfo = calculateTextOverflow(
      targetWidth,
      req.targetText,
      req.replacementText,
      req.fontSize || 12
    );

    // 3. Replacement Text Injection preserving original font size
    if (req.replacementText && req.replacementText.trim() !== "") {
      const targetX = req.x !== undefined ? req.x : 50;
      const targetY = req.y !== undefined ? req.y : pageHeight - 100;
      const targetSize = req.fontSize || 12;

      let r = 0, g = 0, b = 0;
      if (req.textColor && req.textColor.startsWith("#") && req.textColor.length === 7) {
        r = parseInt(req.textColor.substring(1, 3), 16) / 255;
        g = parseInt(req.textColor.substring(3, 5), 16) / 255;
        b = parseInt(req.textColor.substring(5, 7), 16) / 255;
      }

      const lines = reflowTextIntoLines(req.replacementText, Math.max(targetWidth * 2, 400), targetSize);
      let currentY = targetY;
      for (const line of lines) {
        page.drawText(line, {
          x: Math.max(0, targetX),
          y: Math.max(0, currentY),
          size: targetSize,
          font: fallbackFont,
          color: rgb(r, g, b),
        });
        currentY -= targetSize * 1.2;
      }
    }

    results.push({
      success: true,
      page: req.page,
      originalText: req.targetText,
      replacementText: req.replacementText,
      originalBbox: { x: req.x || 0, y: req.y || 0, width: targetWidth, height: req.fontSize || 12 },
      replacementBbox: { width: targetWidth, height: req.fontSize || 12 },
      overflowDetected: overflowInfo.overflowDetected,
      scaleFactor: overflowInfo.scaleFactor,
      adjustedFontSize: overflowInfo.adjustedFontSize,
      fontSubstituted: true,
      fallbackFontUsed: "Helvetica-Bold",
    });
  }

  const modifiedBytes = await doc.save();
  return { modifiedBytes, results };
}
