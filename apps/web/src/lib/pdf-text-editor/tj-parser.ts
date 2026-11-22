/**
 * Advanced PDF Content Stream TJ Operator Parser & Reflow Utilities
 * Fully compliant with ISO 32000-1 string delimiters, hex encodings, and multi-token excision.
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
 * Escape special PDF literal string delimiters: (, ), and \
 */
export function escapePdfLiteral(str: string): string {
  return str.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

/**
 * Unescape PDF literal string delimiters: \(, \), and \\
 */
export function unescapePdfLiteral(str: string): string {
  return str.replace(/\\([\\()])/g, "$1");
}

/**
 * Convert hex string (e.g. "4E55524A") into decoded ASCII/Latin1 string
 */
export function hexToString(hex: string): string {
  const clean = hex.replace(/\s+/g, "");
  let str = "";
  for (let i = 0; i < clean.length; i += 2) {
    str += String.fromCharCode(parseInt(clean.substring(i, i + 2), 16) || 0);
  }
  return str;
}

/**
 * Convert string into uppercase hex pairs
 */
export function stringToHex(str: string): string {
  return Array.from(new TextEncoder().encode(str))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
}

/**
 * Tokenize a TJ array contents inside [ ... ]
 */
export function tokenizeTjArray(content: string): TjToken[] {
  const tokens: TjToken[] = [];
  const regex = /\((?:[^()\\]|\\.)*\)|<[0-9a-fA-F\s]+>|[-+]?\d*\.?\d+(?:[eE][-+]?\d+)?/g;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(content)) !== null) {
    const raw = match[0];
    if (raw.startsWith("(")) {
      const value = unescapePdfLiteral(raw.slice(1, -1));
      tokens.push({ type: "string", value, raw });
    } else if (raw.startsWith("<")) {
      const value = hexToString(raw.slice(1, -1));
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
  if (!targetText || !targetText.trim()) return { updatedStr: streamStr, excised: false };
  let excised = false;
  const tjRegex = /\[([\s\S]*?)\]\s*TJ/g;

  const updatedStr = streamStr.replace(tjRegex, (fullMatch, arrayBody) => {
    const tokens = tokenizeTjArray(arrayBody);
    const textTokens = tokens.filter((t) => t.type === "string" || t.type === "hex");
    const fullText = textTokens.map((t) => t.value).join("");
    const normFull = fullText.replace(/\s+/g, "");
    const normTarget = targetText.replace(/\s+/g, "");

    if (!fullText.includes(targetText) && !normFull.includes(normTarget)) {
      return fullMatch;
    }

    excised = true;

    // Case 1: The entire array's text matches the target
    if (normFull === normTarget || fullText.trim() === targetText.trim()) {
      return "[()] TJ";
    }

    // Case 2: Individual token contains the target or substring
    let anyTokenModified = false;
    const newTokens = tokens.map((t) => {
      if (t.type === "string") {
        if (t.value === targetText) {
          anyTokenModified = true;
          return "()";
        }
        if (t.value.includes(targetText)) {
          anyTokenModified = true;
          const remaining = t.value.replace(targetText, "");
          return `(${escapePdfLiteral(remaining)})`;
        }
      } else if (t.type === "hex") {
        if (t.value === targetText) {
          anyTokenModified = true;
          return "<>";
        }
        if (t.value.includes(targetText)) {
          anyTokenModified = true;
          const remaining = t.value.replace(targetText, "");
          return `<${stringToHex(remaining)}>`;
        }
      }
      return t.raw;
    });

    if (anyTokenModified) {
      return `[${newTokens.join(" ")}] TJ`;
    }

    // Case 3: Target spanned across multiple tokens
    const filteredTokens = tokens.filter((t) => {
      if (t.type === "number") return true;
      const val = t.value.trim();
      if (val.length > 0 && targetText.includes(val)) {
        return false;
      }
      return true;
    });

    return `[${filteredTokens.map((t) => t.raw).join(" ")}] TJ`;
  });

  return { updatedStr, excised };
}

/**
 * Universal surgical text excision from PDF content stream string.
 * Handles literal Tj/Quote operators with escaped delimiters, hex Tj operators,
 * TJ array operators, and substring / multi-token components.
 */
export function exciseTextFromStreamStr(
  streamStr: string,
  targetText: string,
  originalParts?: string[]
): { updatedStr: string; excised: boolean } {
  if (!targetText || !targetText.trim()) return { updatedStr: streamStr, excised: false };
  let modified = streamStr;
  let excised = false;

  const targetsToExcise = [targetText];
  if (originalParts && originalParts.length > 0) {
    for (const part of originalParts) {
      if (part && part.trim() && !targetsToExcise.includes(part)) {
        targetsToExcise.push(part);
      }
    }
  }

  for (const currentTarget of targetsToExcise) {
    const targetHex = stringToHex(currentTarget);

    // 1. Literal Tj, ', " operators: (STRING) Tj
    const literalTjRegex = /\(((?:[^()\\]|\\.)*)\)\s*(Tj|'|")/g;
    modified = modified.replace(literalTjRegex, (match, literalContent, op) => {
      const unescaped = unescapePdfLiteral(literalContent);
      if (unescaped === currentTarget) {
        excised = true;
        return `() ${op}`;
      }
      if (unescaped.includes(currentTarget)) {
        excised = true;
        const updatedText = unescaped.replace(currentTarget, "");
        const newLiteral = escapePdfLiteral(updatedText);
        return `(${newLiteral}) ${op}`;
      }
      return match;
    });

    // 2. Hex Tj, ', " operators: <HEX> Tj
    const hexTjRegex = /<([0-9a-fA-F\s]+)>\s*(Tj|'|")/g;
    modified = modified.replace(hexTjRegex, (match, hexContent, op) => {
      const decoded = hexToString(hexContent);
      if (decoded === currentTarget) {
        excised = true;
        return `<> ${op}`;
      }
      if (decoded.includes(currentTarget)) {
        excised = true;
        const updatedText = decoded.replace(currentTarget, "");
        const newHex = stringToHex(updatedText);
        return `<${newHex}> ${op}`;
      }
      return match;
    });

    // 3. TJ array operators: [ ... ] TJ
    const tjResult = exciseTextFromTjArrays(modified, currentTarget);
    if (tjResult.excised) {
      modified = tjResult.updatedStr;
      excised = true;
    }

    // 4. Raw string/hex replacement fallback for standalone tokens
    const escapedTargetLiteral = escapePdfLiteral(currentTarget);
    if (modified.includes(`(${escapedTargetLiteral})`)) {
      modified = modified.replace(new RegExp(`\\(${escapedTargetLiteral.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\)`, "g"), "()");
      excised = true;
    } else if (modified.includes(`(${currentTarget})`)) {
      modified = modified.replace(new RegExp(`\\(${currentTarget.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\)`, "g"), "()");
      excised = true;
    }

    if (modified.includes(`<${targetHex}>`)) {
      modified = modified.replace(new RegExp(`<${targetHex}>`, "gi"), "<>");
      excised = true;
    }
  }

  // 5. If still not excised and target has multiple words, attempt word-by-word excision
  if (!excised && targetText.includes(" ")) {
    const words = targetText.split(/\s+/).filter((w) => w.length > 1);
    let anyWordExcised = false;
    for (const word of words) {
      const wordRes = exciseTextFromStreamStr(modified, word);
      if (wordRes.excised) {
        modified = wordRes.updatedStr;
        anyWordExcised = true;
      }
    }
    if (anyWordExcised) {
      excised = true;
    }
  }

  return { updatedStr: modified, excised };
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
