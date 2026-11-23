import { DetectedTextItem } from "./types";

/**
 * Cleans and formats raw font names into human-readable typography labels.
 * Guarantees that internal PDF.js resource identifiers (e.g. g_d1_f11) are never displayed to the user.
 */
export function cleanFontFamilyName(
  rawFontName: string,
  styleFontFamily?: string
): { displayName: string; cssFontFamily: string } {
  let name = styleFontFamily || rawFontName || "Helvetica";

  // 1. Strip PDF font subset hash (e.g., "ABCDEF+Arial-BoldMT" -> "Arial-BoldMT")
  if (name.includes("+")) {
    name = name.split("+")[1];
  }

  // 2. Catch internal PDF.js loaded resource tokens (e.g., g_d1_f11, g_d0_f1, F1, T1)
  if (/^g_d\d+_f\d+$/i.test(name) || /^[FT]\d+$/i.test(name)) {
    return {
      displayName: "Original Font",
      cssFontFamily: "Helvetica, Arial, sans-serif",
    };
  }

  // 3. Remove PostScript technical suffixes
  const stripped = name
    .replace(/-(Bold|Italic|BoldItalic|Regular|Roman|MT|PSMT|PS)$/i, "")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .trim();

  const lower = stripped.toLowerCase();

  if (lower.includes("times") || lower.includes("roman") || lower.includes("serif")) {
    return { displayName: "Times New Roman", cssFontFamily: "'Times New Roman', Times, serif" };
  }
  if (lower.includes("courier") || lower.includes("mono")) {
    return { displayName: "Courier New", cssFontFamily: "'Courier New', Courier, monospace" };
  }
  if (lower.includes("georgia")) {
    return { displayName: "Georgia", cssFontFamily: "Georgia, serif" };
  }
  if (lower.includes("calibri")) {
    return { displayName: "Calibri", cssFontFamily: "Calibri, sans-serif" };
  }
  if (lower.includes("arial") || lower.includes("helvetica") || lower.includes("sans")) {
    return { displayName: "Helvetica / Arial", cssFontFamily: "Helvetica, Arial, sans-serif" };
  }

  return {
    displayName: stripped || "Standard Sans",
    cssFontFamily: "Helvetica, Arial, sans-serif",
  };
}

export async function extractTextFromPage(
  page: any,
  viewport: any
): Promise<{ items: DetectedTextItem[]; isScanned: boolean }> {
  try {
    const textContent = await page.getTextContent();
    const rawItems = textContent.items || [];
    const styles = textContent.styles || {};

    if (rawItems.length === 0) {
      return { items: [], isScanned: true };
    }

    const items: DetectedTextItem[] = [];
    const scale = viewport.scale || 1.0;

    for (let i = 0; i < rawItems.length; i++) {
      const item = rawItems[i];
      if (!item.str || !item.str.trim()) continue;

      const tx = item.transform[4];
      const ty = item.transform[5];
      const scaleX = item.transform[0];
      const scaleY = item.transform[3];

      const fontSize = Math.round(Math.hypot(scaleX, item.transform[1]) * 10) / 10;
      const rawFontName = item.fontName || "Helvetica";
      const styleObj = styles[rawFontName];

      const { displayName, cssFontFamily } = cleanFontFamilyName(
        rawFontName,
        styleObj?.fontFamily
      );

      // Viewport coordinates (origin top-left)
      const x = tx * scale;
      const y = viewport.height - ty * scale - (item.height || fontSize) * scale;
      const width = item.width
        ? Math.round(item.width * scale)
        : Math.round(item.str.length * fontSize * 0.6 * scale);
      const height = Math.round((item.height || fontSize) * scale);

      // Original PDF coordinate space (origin bottom-left)
      const pdfX = Math.round(tx);
      const pdfY = Math.round(ty);
      const pdfWidth = Math.round(item.width || item.str.length * fontSize * 0.6);
      const pdfHeight = Math.round(item.height || fontSize);

      const fontLower = rawFontName.toLowerCase();
      const isBold =
        fontLower.includes("bold") ||
        fontLower.includes("black") ||
        fontLower.includes("heavy") ||
        (styleObj?.bold ?? false);
      const isItalic =
        fontLower.includes("italic") ||
        fontLower.includes("oblique") ||
        (styleObj?.italic ?? false);

      items.push({
        id: `txt_${page.pageNumber}_${i}_${Math.random().toString(36).substring(2, 7)}`,
        text: item.str,
        originalParts: [item.str],
        page: page.pageNumber,
        x: Math.max(0, Math.round(x)),
        y: Math.max(0, Math.round(y)),
        width: Math.max(12, width),
        height: Math.max(12, height),
        pdfX,
        pdfY,
        pdfWidth,
        pdfHeight,
        fontName: rawFontName,
        fontDisplayName: displayName,
        fontFamily: cssFontFamily,
        fontSize,
        isBold,
        isItalic,
        color: "#000000",
        matrix: item.transform,
      });
    }

    // Sort items into natural visual reading order: top-to-bottom, then left-to-right
    items.sort((a, b) => {
      const lineDiff = Math.abs(a.pdfY - b.pdfY);
      if (lineDiff <= 3.5) {
        return a.x - b.x;
      }
      return b.pdfY - a.pdfY; // higher pdfY = higher on page (earlier in reading order)
    });

    // Merge contiguous text items on the same baseline into cohesive text lines/phrases
    const groupedItems: DetectedTextItem[] = [];
    for (const curr of items) {
      if (groupedItems.length === 0) {
        groupedItems.push(curr);
        continue;
      }
      const prev = groupedItems[groupedItems.length - 1];
      // Baseline matching: identical or near-identical PDF baseline (within 3.5pt) or bottom baseline (within 5px)
      const sameBaseline =
        Math.abs(curr.pdfY - prev.pdfY) <= 3.5 ||
        Math.abs(curr.y + curr.height - (prev.y + prev.height)) <= 5.0;

      // Allow mixed weights and font size variations on same line (e.g. 14pt name + 10pt age/gender)
      const reasonableFontSize = Math.abs(prev.fontSize - curr.fontSize) <= 6.5;
      const xDistance = curr.x - (prev.x + prev.width);

      // Cohesive phrase grouping:
      // Merge items on the same baseline with normal word/column spacing (up to 35px or 3x font size).
      // Enables unified selection and editing of lines with mixed weights (e.g. bold name + normal age/colon).
      const isContiguous =
        sameBaseline &&
        reasonableFontSize &&
        xDistance >= -8 &&
        xDistance <= Math.max(35 * scale, prev.fontSize * scale * 3.0);

      if (isContiguous) {
        const needsSpace =
          xDistance > 1 && !prev.text.endsWith(" ") && !curr.text.startsWith(" ");
        prev.text = needsSpace ? `${prev.text} ${curr.text}` : `${prev.text}${curr.text}`;
        prev.originalParts = [...(prev.originalParts || [prev.text]), curr.text];
        const newRight = Math.max(prev.x + prev.width, curr.x + curr.width);
        prev.width = Math.round(newRight - prev.x);
        const newPdfRight = Math.max(prev.pdfX + prev.pdfWidth, curr.pdfX + curr.pdfWidth);
        prev.pdfWidth = Math.round(newPdfRight - prev.pdfX);
        // Retain bold or styled attribute if any part is bold
        if (curr.isBold) prev.isBold = true;
        // Use unified vertical bounds to encompass both parts
        const newTop = Math.min(prev.y, curr.y);
        const newBottom = Math.max(prev.y + prev.height, curr.y + curr.height);
        prev.y = newTop;
        prev.height = newBottom - newTop;
      } else {
        groupedItems.push(curr);
      }
    }

    return {
      items: groupedItems,
      isScanned: groupedItems.length === 0,
    };
  } catch {
    return { items: [], isScanned: false };
  }
}
