/**
 * In-Place PDF Text Editing Utilities
 * Character-level caret calculation, word range selection, and canvas background sampling.
 */

/**
 * Samples the background color from the canvas surrounding a text item.
 * Samples pixels from the 4 corners outside the text glyph bounding box.
 */
export function sampleCanvasBackground(
  ctx: any,
  x: number,
  y: number,
  width: number,
  height: number,
  canvasWidth: number,
  canvasHeight: number
): string {
  const samplePoints = [
    { x: Math.max(0, Math.round(x - 2)), y: Math.max(0, Math.round(y - 2)) },
    { x: Math.min(canvasWidth - 1, Math.round(x + width + 2)), y: Math.max(0, Math.round(y - 2)) },
    { x: Math.max(0, Math.round(x - 2)), y: Math.min(canvasHeight - 1, Math.round(y + height + 2)) },
    { x: Math.min(canvasWidth - 1, Math.round(x + width + 2)), y: Math.min(canvasHeight - 1, Math.round(y + height + 2)) },
  ];

  let rTotal = 0, gTotal = 0, bTotal = 0, count = 0;
  for (const pt of samplePoints) {
    try {
      const pixel = ctx.getImageData(pt.x, pt.y, 1, 1).data;
      if (pixel[3] > 10) {
        rTotal += pixel[0];
        gTotal += pixel[1];
        bTotal += pixel[2];
        count++;
      }
    } catch {}
  }

  if (count > 0) {
    const r = Math.round(rTotal / count);
    const g = Math.round(gTotal / count);
    const b = Math.round(bTotal / count);
    return `rgb(${r}, ${g}, ${b})`;
  }
  return "#ffffff";
}

/**
 * Calculates character index from horizontal mouse click offset.
 * Enables character-level cursor positioning within existing PDF text (Word-like).
 */
export function getCaretIndexAtOffset(
  text: string,
  fontFamily: string,
  fontSizePx: number,
  isBold: boolean,
  isItalic: boolean,
  offsetX: number
): number {
  if (offsetX <= 0) return 0;
  if (!text) return 0;

  try {
    if (typeof document !== "undefined") {
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");
      if (ctx) {
        const fontStyle = isItalic ? "italic" : "normal";
        const fontWeight = isBold ? "bold" : "normal";
        ctx.font = `${fontStyle} ${fontWeight} ${fontSizePx}px ${fontFamily}`;

        let accumulatedWidth = 0;
        for (let i = 0; i < text.length; i++) {
          const charWidth = ctx.measureText(text[i]).width;
          if (offsetX < accumulatedWidth + charWidth / 2) {
            return i;
          }
          accumulatedWidth += charWidth;
        }
        return text.length;
      }
    }
  } catch {}

  const avgCharWidth = fontSizePx * 0.55;
  return Math.min(text.length, Math.max(0, Math.round(offsetX / avgCharWidth)));
}

/**
 * Finds word boundaries [start, end] at given character index for word selection.
 */
export function getWordRangeAt(text: string, index: number): [number, number] {
  if (!text) return [0, 0];
  const safeIdx = Math.max(0, Math.min(index, text.length));
  let start = safeIdx;
  let end = safeIdx;
  while (start > 0 && /\w/.test(text[start - 1])) {
    start--;
  }
  while (end < text.length && /\w/.test(text[end])) {
    end++;
  }
  return [start, end];
}
