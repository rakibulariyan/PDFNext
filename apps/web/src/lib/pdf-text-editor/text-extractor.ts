import { DetectedTextItem } from "./types";

/**
 * Cleans and formats raw font names into human-readable typography labels.
 * Guarantees that internal PDF.js resource identifiers (e.g. g_d1_f11) are never displayed to the user.
 * Preserves actual font characteristics (Liberation Sans, Inter, Verdana, Arial, Times New Roman, bold, italic).
 */
export function cleanFontFamilyName(
  rawFontName: string,
  styleFontFamily?: string,
  fontObj?: any
): { displayName: string; cssFontFamily: string; isBold: boolean; isItalic: boolean } {
  // If fontObj has a real PostScript font name, prefer it
  let name =
    fontObj?.name ||
    (rawFontName && !/^g_d\d+_f\d+$/i.test(rawFontName) && !/^[FT]\d+$/i.test(rawFontName)
      ? rawFontName
      : "") ||
    (styleFontFamily &&
    styleFontFamily !== "sans-serif" &&
    styleFontFamily !== "serif" &&
    styleFontFamily !== "monospace"
      ? styleFontFamily
      : "") ||
    "";

  // 1. Strip PDF font subset hash (e.g., "ABCDEF+Arial-BoldMT" -> "Arial-BoldMT")
  if (name.includes("+")) {
    name = name.split("+")[1];
  }

  // 2. If name is empty or raw internal token, check fallbackName or sanitize
  if (!name || /^g_d\d+_f\d+$/i.test(name) || /^[FT]\d+$/i.test(name)) {
    const fallback = (fontObj?.fallbackName || styleFontFamily || "").toLowerCase();
    const isSerifFallback = fallback.includes("serif") && !fallback.includes("sans");
    const isMonoFallback = fallback.includes("mono");
    return {
      displayName: isSerifFallback
        ? "Times New Roman"
        : isMonoFallback
        ? "Courier New"
        : "Original Font",
      cssFontFamily: isSerifFallback
        ? "'Times New Roman', Times, serif"
        : isMonoFallback
        ? "'Courier New', Courier, monospace"
        : "Helvetica, Arial, sans-serif",
      isBold: false,
      isItalic: false,
    };
  }

  // 3. Extract bold and italic characteristics
  const lower = name.toLowerCase();
  const rawLower = (rawFontName || "").toLowerCase();
  const fontObjNameLower = (fontObj?.name || "").toLowerCase();

  const isBold =
    lower.includes("bold") ||
    lower.includes("heavy") ||
    lower.includes("black") ||
    lower.includes("semibold") ||
    rawLower.includes("bold") ||
    fontObjNameLower.includes("bold") ||
    fontObj?.bold === true;

  const isItalic =
    lower.includes("italic") ||
    lower.includes("oblique") ||
    rawLower.includes("italic") ||
    fontObjNameLower.includes("italic") ||
    fontObj?.italic === true;

  // 4. Remove PostScript technical suffixes
  const stripped = name
    .replace(/-(Bold|Italic|BoldItalic|Regular|Roman|MT|PSMT|PS|SemiBold)$/i, "")
    .replace(/,(Bold|Italic|BoldItalic|Regular)$/i, "")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .trim();

  const baseLower = stripped.toLowerCase();
  const fallbackLower = (fontObj?.fallbackName || styleFontFamily || "").toLowerCase();

  // Crucial: check sans-serif explicitly to prevent "sans-serif".includes("serif") false-positives
  const isSans =
    baseLower.includes("sans") ||
    baseLower.includes("arial") ||
    baseLower.includes("helvetica") ||
    baseLower.includes("liberation") ||
    baseLower.includes("inter") ||
    baseLower.includes("verdana") ||
    baseLower.includes("calibri") ||
    baseLower.includes("tahoma") ||
    baseLower.includes("trebuchet") ||
    fallbackLower.includes("sans");

  let displayName = stripped;
  let cssFontFamily = "Helvetica, Arial, sans-serif";

  if (
    baseLower.includes("times") ||
    baseLower.includes("roman") ||
    (baseLower.includes("serif") && !isSans) ||
    (fallbackLower.includes("serif") && !isSans)
  ) {
    displayName = "Times New Roman";
    cssFontFamily = "'Times New Roman', Times, serif";
  } else if (baseLower.includes("courier") || baseLower.includes("mono") || fallbackLower.includes("mono")) {
    displayName = "Courier New";
    cssFontFamily = "'Courier New', Courier, monospace";
  } else if (baseLower.includes("georgia")) {
    displayName = "Georgia";
    cssFontFamily = "Georgia, serif";
  } else if (baseLower.includes("calibri")) {
    displayName = "Calibri";
    cssFontFamily = "Calibri, sans-serif";
  } else if (baseLower.includes("inter")) {
    displayName = "Inter";
    cssFontFamily = "Inter, Arial, sans-serif";
  } else if (baseLower.includes("verdana")) {
    displayName = "Verdana";
    cssFontFamily = "Verdana, sans-serif";
  } else if (baseLower.includes("liberation")) {
    displayName = "Liberation Sans";
    cssFontFamily = "Arial, Helvetica, sans-serif";
  } else if (baseLower.includes("arial") || baseLower.includes("helvetica") || isSans) {
    displayName = "Helvetica / Arial";
    cssFontFamily = "Helvetica, Arial, sans-serif";
  } else {
    displayName = stripped || "Standard Sans";
    cssFontFamily = "Helvetica, Arial, sans-serif";
  }

  return { displayName, cssFontFamily, isBold, isItalic };
}

export async function extractTextFromPage(
  page: any,
  viewport: any
): Promise<{ items: DetectedTextItem[]; isScanned: boolean }> {
  try {
    // Ensure page font dictionaries and commonObjs are loaded
    if (page?.commonObjs && typeof page.getOperatorList === "function") {
      try {
        await page.getOperatorList();
      } catch {}
    }

    const textContent = await page.getTextContent();
    const rawItems = textContent.items || [];
    const styles = textContent.styles || {};

    if (rawItems.length === 0) {
      return { items: [], isScanned: true };
    }

    // Pre-resolve all font objects from PDF.js commonObjs
    const fontPromises = Object.keys(styles).map(
      (fontId) =>
        new Promise<[string, any]>((resolve) => {
          if (page?.commonObjs?.has?.(fontId)) {
            try {
              page.commonObjs.get(fontId, (font: any) => resolve([fontId, font]));
            } catch {
              resolve([fontId, null]);
            }
          } else {
            resolve([fontId, null]);
          }
        })
    );
    const fontEntries = await Promise.all(fontPromises);
    const fontsMap = new Map<string, any>(fontEntries);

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
      const fontObj = fontsMap.get(rawFontName) || null;

      const {
        displayName,
        cssFontFamily,
        isBold: resolvedBold,
        isItalic: resolvedItalic,
      } = cleanFontFamilyName(rawFontName, styleObj?.fontFamily, fontObj);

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
        resolvedBold ||
        fontLower.includes("bold") ||
        fontLower.includes("black") ||
        fontLower.includes("heavy") ||
        (styleObj?.bold ?? false);
      const isItalic =
        resolvedItalic ||
        fontLower.includes("italic") ||
        fontLower.includes("oblique") ||
        (styleObj?.italic ?? false);

      items.push({
        id: `txt_${page.pageNumber}_${i}_${Math.random().toString(36).substring(2, 7)}`,
        text: item.str,
        originalText: item.str,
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
      // Merge items on the same baseline with normal word spacing (up to 1.5x font size or 24px).
      // Prevents separate table columns or wide form fields from being accidentally merged.
      const maxWordGap = Math.min(24 * scale, Math.max(10 * scale, prev.fontSize * scale * 1.5));
      const isContiguous =
        sameBaseline &&
        reasonableFontSize &&
        xDistance >= -8 &&
        xDistance <= maxWordGap;

      if (isContiguous) {
        const needsSpace =
          xDistance > 1 && !prev.text.endsWith(" ") && !curr.text.startsWith(" ");
        prev.text = needsSpace ? `${prev.text} ${curr.text}` : `${prev.text}${curr.text}`;
        prev.originalText = prev.text;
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
