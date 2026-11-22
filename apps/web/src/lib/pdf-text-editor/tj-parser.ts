/**
 * Advanced PDF Content Stream TJ Operator Parser & Reflow Utilities
 */

export interface TjToken {
  type: "string" | "hex" | "number";
  value: string;
  raw: string;
}

export interface ParsedTjArray {
  fullMatch: string;
  tokens: TjToken[];
  fullText: string;
}

/**
 * Tokenize a TJ array contents inside [ ... ]
 */
export function tokenizeTjArray(content: string): TjToken[] {
  const tokens: TjToken[] = [];
  const regex = /\((?:[^()\\]|\\.)*\)|<[0-9a-fA-F]+>|[-+]?\d*\.?\d+(?:[eE][-+]?\d+)?/g;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(content)) !== null) {
    const raw = match[0];
    if (raw.startsWith("(")) {
      // Literal string: unescape \), \(, \\
      const value = raw.slice(1, -1).replace(/\\([\\()])/g, "$1");
      tokens.push({ type: "string", value, raw });
    } else if (raw.startsWith("<")) {
      // Hex string
      const hex = raw.slice(1, -1);
      let value = "";
      for (let i = 0; i < hex.length; i += 2) {
        value += String.fromCharCode(parseInt(hex.substring(i, i + 2), 16) || 0);
      }
      tokens.push({ type: "hex", value, raw });
    } else {
      tokens.push({ type: "number", value: raw, raw });
    }
  }

  return tokens;
}

/**
 * Locate all `[ ... ] TJ` operators in a content stream string
 */
export function findTjArrays(streamStr: string): ParsedTjArray[] {
  const results: ParsedTjArray[] = [];
  const tjRegex = /\[([\s\S]*?)\]\s*TJ/g;
  let match: RegExpExecArray | null;

  while ((match = tjRegex.exec(streamStr)) !== null) {
    const fullMatch = match[0];
    const arrayBody = match[1];
    const tokens = tokenizeTjArray(arrayBody);
    const fullText = tokens
      .filter((t) => t.type === "string" || t.type === "hex")
      .map((t) => t.value)
      .join("");

    results.push({
      fullMatch,
      tokens,
      fullText,
    });
  }

  return results;
}

/**
 * Excise a target text string from [ ... ] TJ operators in content stream
 */
export function exciseTextFromTjArrays(
  streamStr: string,
  targetText: string
): { updatedStr: string; excised: boolean } {
  let excised = false;
  let updatedStr = streamStr;

  const tjArrays = findTjArrays(streamStr);
  const normTarget = targetText.replace(/\s+/g, "");
  for (const item of tjArrays) {
    const normFull = item.fullText.replace(/\s+/g, "");
    if (item.fullText.includes(targetText) || (normTarget.length > 2 && normFull.includes(normTarget))) {
      let modifiedArrayBody = item.fullMatch;

      // Case 1: Simple token replacement inside array
      const escapedTarget = targetText.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const literalTokenRegex = new RegExp(`\\(${escapedTarget}\\)`, "g");
      if (literalTokenRegex.test(modifiedArrayBody)) {
        modifiedArrayBody = modifiedArrayBody.replace(literalTokenRegex, "()");
        excised = true;
      } else {
        // Case 2: Multi-token array match - replace operator with empty array [()] TJ
        modifiedArrayBody = "[()] TJ";
        excised = true;
      }

      if (excised) {
        updatedStr = updatedStr.replace(item.fullMatch, modifiedArrayBody);
        break;
      }
    }
  }

  return { updatedStr, excised };
}

/**
 * Multi-line reflow helper: wrap text based on max width and estimated character width
 */
export function reflowTextIntoLines(
  text: string,
  maxWidth: number,
  fontSize: number,
  approxCharWidth?: number
): string[] {
  // If user provided explicit newlines, respect them first
  if (text.includes("\n")) {
    return text.split("\n");
  }

  const charWidth = approxCharWidth ?? fontSize * 0.55;
  const maxCharsPerLine = Math.max(10, Math.floor(maxWidth / charWidth));

  if (text.length <= maxCharsPerLine) {
    return [text];
  }

  const words = text.split(" ");
  const lines: string[] = [];
  let currentLine = "";

  for (const word of words) {
    if (!currentLine) {
      currentLine = word;
    } else if ((currentLine + " " + word).length <= maxCharsPerLine) {
      currentLine += " " + word;
    } else {
      lines.push(currentLine);
      currentLine = word;
    }
  }

  if (currentLine) {
    lines.push(currentLine);
  }

  return lines;
}
