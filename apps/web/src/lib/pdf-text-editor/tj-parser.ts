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
 * Robust ISO 32000-1 PDF literal string parser supporting balanced parentheses
 */
export function parsePdfLiteralString(
  content: string,
  startIndex: number
): { raw: string; value: string; endIndex: number } | null {
  if (content[startIndex] !== "(") return null;
  let depth = 0;
  let escaped = false;
  let raw = "";
  let value = "";

  for (let i = startIndex; i < content.length; i++) {
    const ch = content[i];
    raw += ch;

    if (escaped) {
      if (ch === "n") value += "\n";
      else if (ch === "r") value += "\r";
      else if (ch === "t") value += "\t";
      else if (ch === "b") value += "\b";
      else if (ch === "f") value += "\f";
      else if (ch === "(" || ch === ")" || ch === "\\") value += ch;
      else value += ch;
      escaped = false;
      continue;
    }

    if (ch === "\\") {
      escaped = true;
      continue;
    }

    if (ch === "(") {
      depth++;
      if (depth > 1) {
        value += ch;
      }
    } else if (ch === ")") {
      depth--;
      if (depth === 0) {
        return { raw, value, endIndex: i + 1 };
      }
      value += ch;
    } else {
      value += ch;
    }
  }

  return null;
}

/**
 * Convert hex string into decoded string supporting ASCII and UTF-16BE (with/without BOM)
 */
export function hexToString(hex: string): string {
  const clean = hex.replace(/\s+/g, "");
  if (!clean) return "";

  // UTF-16BE BOM: FEFF
  if (clean.toUpperCase().startsWith("FEFF")) {
    let str = "";
    for (let i = 4; i < clean.length; i += 4) {
      str += String.fromCharCode(parseInt(clean.substring(i, i + 4), 16) || 0);
    }
    return str;
  }

  // UTF-16BE without BOM (common in subset fonts where every first byte of pair is 00)
  if (clean.length >= 4 && clean.length % 4 === 0) {
    let isUtf16 = true;
    for (let i = 0; i < clean.length; i += 4) {
      const highByte = parseInt(clean.substring(i, i + 2), 16);
      if (highByte !== 0) {
        isUtf16 = false;
        break;
      }
    }
    if (isUtf16) {
      let str = "";
      for (let i = 0; i < clean.length; i += 4) {
        str += String.fromCharCode(parseInt(clean.substring(i, i + 4), 16) || 0);
      }
      return str;
    }
  }

  // Standard 1-byte Latin1/ASCII
  let str = "";
  for (let i = 0; i < clean.length; i += 2) {
    str += String.fromCharCode(parseInt(clean.substring(i, i + 2), 16) || 0);
  }
  return str;
}

/**
 * Convert string into uppercase hex pairs (1-byte ASCII)
 */
export function stringToHex(str: string): string {
  return Array.from(new TextEncoder().encode(str))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
}

/**
 * Generate all plausible hex representations for a string (1-byte ASCII, 2-byte UTF-16BE)
 */
export function stringToHexVariants(str: string): string[] {
  const asciiHex = stringToHex(str);
  let utf16Hex = "";
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    utf16Hex += code.toString(16).padStart(4, "0").toUpperCase();
  }
  return [asciiHex, utf16Hex, "FEFF" + utf16Hex];
}

/**
 * Tokenize a TJ array contents inside [ ... ] using ISO 32000-1 literal & hex parsing
 */
export function tokenizeTjArray(content: string): TjToken[] {
  const tokens: TjToken[] = [];
  let i = 0;

  while (i < content.length) {
    const ch = content[i];

    // Whitespace
    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    // Literal String: ( ... )
    if (ch === "(") {
      const parsed = parsePdfLiteralString(content, i);
      if (parsed) {
        tokens.push({ type: "string", value: parsed.value, raw: parsed.raw });
        i = parsed.endIndex;
        continue;
      }
    }

    // Hex String: < ... >
    if (ch === "<") {
      const closeIdx = content.indexOf(">", i);
      if (closeIdx !== -1) {
        const raw = content.slice(i, closeIdx + 1);
        const hexBody = raw.slice(1, -1);
        const value = hexToString(hexBody);
        tokens.push({ type: "hex", value, raw });
        i = closeIdx + 1;
        continue;
      }
    }

    // Number (kerning offset or displacement)
    const numMatch = content.slice(i).match(/^[-+]?\d*\.?\d+(?:[eE][-+]?\d+)?/);
    if (numMatch && numMatch[0].length > 0) {
      const raw = numMatch[0];
      tokens.push({ type: "number", value: raw, raw });
      i += raw.length;
      continue;
    }

    // Skip unknown token character
    i++;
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
      if (val.length > 0 && (targetText.includes(val) || normTarget.includes(val.replace(/\s+/g, "")))) {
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
    const hexVariants = stringToHexVariants(currentTarget);

    // 1. Literal Tj, ', " operators: (STRING) Tj with balanced parentheses support
    // Scan for `(` followed by Tj / ' / "
    let i = 0;
    while (i < modified.length) {
      if (modified[i] === "(") {
        const parsed = parsePdfLiteralString(modified, i);
        if (parsed) {
          const afterLiteral = modified.slice(parsed.endIndex).match(/^\s*(Tj|'|")/);
          if (afterLiteral) {
            const op = afterLiteral[1];
            const opLen = afterLiteral[0].length;
            const matchFull = modified.slice(i, parsed.endIndex + opLen);

            if (parsed.value === currentTarget) {
              excised = true;
              const rep = `() ${op}`;
              modified = modified.slice(0, i) + rep + modified.slice(parsed.endIndex + opLen);
              i += rep.length;
              continue;
            } else if (parsed.value.includes(currentTarget)) {
              excised = true;
              const updatedVal = parsed.value.replace(currentTarget, "");
              const rep = `(${escapePdfLiteral(updatedVal)}) ${op}`;
              modified = modified.slice(0, i) + rep + modified.slice(parsed.endIndex + opLen);
              i += rep.length;
              continue;
            }
          }
          i = parsed.endIndex;
          continue;
        }
      }
      i++;
    }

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

    for (const hVar of hexVariants) {
      if (modified.includes(`<${hVar}>`)) {
        modified = modified.replace(new RegExp(`<${hVar}>`, "gi"), "<>");
        excised = true;
      }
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
    const testLine = currentLine ? `${currentLine} ${word}` : word;
    if (testLine.length <= maxCharsPerLine) {
      currentLine = testLine;
    } else {
      if (currentLine) lines.push(currentLine);
      currentLine = word;
    }
  }

  if (currentLine) {
    lines.push(currentLine);
  }

  return lines.length > 0 ? lines : [text];
}
