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
 * Robust ISO 32000-1 PDF literal string parser supporting balanced parentheses and octal escapes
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
      if (ch >= "0" && ch <= "7") {
        // ISO 32000-1: 1 to 3 octal digits representing a byte
        let octal = ch;
        while (
          octal.length < 3 &&
          i + 1 < content.length &&
          content[i + 1] >= "0" &&
          content[i + 1] <= "7"
        ) {
          i++;
          octal += content[i];
          raw += content[i];
        }
        value += String.fromCharCode(parseInt(octal, 8));
      } else if (ch === "n") {
        value += "\n";
      } else if (ch === "r") {
        value += "\r";
      } else if (ch === "t") {
        value += "\t";
      } else if (ch === "b") {
        value += "\b";
      } else if (ch === "f") {
        value += "\f";
      } else if (ch === "\r" || ch === "\n") {
        // Line continuation: backslash at end of line does not add characters
        if (ch === "\r" && i + 1 < content.length && content[i + 1] === "\n") {
          i++;
          raw += content[i];
        }
      } else if (ch === "(" || ch === ")" || ch === "\\") {
        value += ch;
      } else {
        value += ch;
      }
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
 * Find all inline image ranges (BI ... ID ... EI) to prevent binary image bytes
 * from being mistaken for text operators.
 */
export function getInlineImageRanges(streamStr: string): Array<{ start: number; end: number }> {
  const ranges: Array<{ start: number; end: number }> = [];
  const regex = /(?:^|\s)BI\s[\s\S]*?\sID[\r\n\s]([\s\S]*?)\sEI(?:\s|$)/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(streamStr)) !== null) {
    ranges.push({ start: m.index, end: m.index + m[0].length });
  }
  return ranges;
}

function isInsideInlineImage(index: number, ranges: Array<{ start: number; end: number }>): boolean {
  for (const r of ranges) {
    if (index >= r.start && index < r.end) return true;
  }
  return false;
}

/**
 * Excise a target text string from [ ... ] TJ operators in content stream,
 * preserving subsequent token coordinates via compensating kerning displacement.
 */
export function exciseTextFromTjArrays(
  streamStr: string,
  targetText: string,
  targetWidthPt?: number,
  fontSize?: number,
  inlineRanges?: Array<{ start: number; end: number }>
): { updatedStr: string; excised: boolean } {
  if (!targetText || !targetText.trim()) return { updatedStr: streamStr, excised: false };
  let excised = false;
  const tjRegex = /\[([\s\S]*?)\]\s*TJ/g;

  const ranges = inlineRanges || getInlineImageRanges(streamStr);

  const dispK =
    targetWidthPt && fontSize
      ? Math.round(-(targetWidthPt / fontSize) * 1000)
      : null;

  const updatedStr = streamStr.replace(tjRegex, (fullMatch, arrayBody, offset) => {
    if (isInsideInlineImage(offset, ranges)) return fullMatch;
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

    // Case 2: Individual token contains the exact target or substring
    let anyTokenModified = false;
    const newTokens = tokens.map((t, idx) => {
      const hasSuffixText = tokens
        .slice(idx + 1)
        .some(
          (afterT) =>
            (afterT.type === "string" || afterT.type === "hex") &&
            afterT.value.trim().length > 0
        );

      if (t.type === "string") {
        if (t.value === targetText) {
          anyTokenModified = true;
          return hasSuffixText && dispK !== null ? `${dispK}` : "()";
        }
        if (t.value.includes(targetText)) {
          anyTokenModified = true;
          const matchIdx = t.value.indexOf(targetText);
          const prefix = t.value.slice(0, matchIdx);
          const suffix = t.value.slice(matchIdx + targetText.length);
          if (suffix.trim().length > 0) {
            return dispK !== null
              ? `(${escapePdfLiteral(prefix)}) ${dispK} (${escapePdfLiteral(suffix)})`
              : `(${escapePdfLiteral(prefix)}) (${escapePdfLiteral(suffix)})`;
          }
          if (hasSuffixText && dispK !== null) {
            return `(${escapePdfLiteral(prefix)}) ${dispK}`;
          }
          return `(${escapePdfLiteral(prefix)})`;
        }
      } else if (t.type === "hex") {
        if (t.value === targetText) {
          anyTokenModified = true;
          return hasSuffixText && dispK !== null ? `${dispK}` : "<>";
        }
        if (t.value.includes(targetText)) {
          anyTokenModified = true;
          const matchIdx = t.value.indexOf(targetText);
          const prefix = t.value.slice(0, matchIdx);
          const suffix = t.value.slice(matchIdx + targetText.length);
          if (suffix.trim().length > 0) {
            return dispK !== null
              ? `<${stringToHex(prefix)}> ${dispK} <${stringToHex(suffix)}>`
              : `<${stringToHex(prefix)}> <${stringToHex(suffix)}>`;
          }
          if (hasSuffixText && dispK !== null) {
            return `<${stringToHex(prefix)}> ${dispK}`;
          }
          return `<${stringToHex(prefix)}>`;
        }
      }
      return t.raw;
    });

    if (anyTokenModified) {
      return `[${newTokens.join(" ")}] TJ`;
    }

    // Case 3: Target spanned across multiple contiguous tokens in TJ array
    // Map character offsets for text tokens to excise strictly the matching range without collateral deletion
    let matchStart = fullText.indexOf(targetText);
    let matchEnd = matchStart !== -1 ? matchStart + targetText.length : -1;

    if (matchStart === -1 && normFull.includes(normTarget)) {
      // Locate match in normalized space
      const normStart = normFull.indexOf(normTarget);
      const normEnd = normStart + normTarget.length;
      let currNorm = 0;
      for (let c = 0; c < fullText.length; c++) {
        if (!/\s/.test(fullText[c])) {
          if (currNorm === normStart && matchStart === -1) matchStart = c;
          currNorm++;
          if (currNorm === normEnd && matchEnd === -1) {
            matchEnd = c + 1;
            break;
          }
        }
      }
    }

    if (matchStart !== -1 && matchEnd !== -1) {
      let charOffset = 0;
      let insertedDisplacement = false;
      const hasSuffixText = fullText.slice(matchEnd).trim().length > 0;

      const spannedTokens: string[] = [];
      for (let tokenIdx = 0; tokenIdx < tokens.length; tokenIdx++) {
        const t = tokens[tokenIdx];
        if (t.type === "number") {
          spannedTokens.push(t.raw);
          continue;
        }
        const tokenLen = t.value.length;
        const tokenStart = charOffset;
        const tokenEnd = charOffset + tokenLen;
        charOffset = tokenEnd;

        // Fully outside match
        if (tokenEnd <= matchStart || tokenStart >= matchEnd) {
          spannedTokens.push(t.raw);
          continue;
        }

        // Fully inside match
        if (tokenStart >= matchStart && tokenEnd <= matchEnd) {
          if (!insertedDisplacement && hasSuffixText && dispK !== null) {
            spannedTokens.push(`${dispK}`);
            insertedDisplacement = true;
          } else if (!insertedDisplacement && (!hasSuffixText || dispK === null)) {
            spannedTokens.push("()");
            insertedDisplacement = true;
          }
          continue;
        }

        // Partially overlapping start or end
        const beforeLen = Math.max(0, matchStart - tokenStart);
        const afterLen = Math.max(0, tokenEnd - matchEnd);
        const prefix = t.value.slice(0, beforeLen);
        const suffix = afterLen > 0 ? t.value.slice(tokenLen - afterLen) : "";

        if (prefix && suffix && hasSuffixText) {
          if (dispK !== null) {
            if (t.type === "string") {
              spannedTokens.push(`(${escapePdfLiteral(prefix)}) ${dispK} (${escapePdfLiteral(suffix)})`);
            } else {
              spannedTokens.push(`<${stringToHex(prefix)}> ${dispK} <${stringToHex(suffix)}>`);
            }
          } else {
            if (t.type === "string") {
              spannedTokens.push(`(${escapePdfLiteral(prefix)}) (${escapePdfLiteral(suffix)})`);
            } else {
              spannedTokens.push(`<${stringToHex(prefix)}> <${stringToHex(suffix)}>`);
            }
          }
        } else if (prefix) {
          if (t.type === "string") {
            spannedTokens.push(`(${escapePdfLiteral(prefix)})`);
          } else {
            spannedTokens.push(`<${stringToHex(prefix)}>`);
          }
          if (!insertedDisplacement && hasSuffixText && dispK !== null) {
            spannedTokens.push(`${dispK}`);
            insertedDisplacement = true;
          }
        } else if (suffix) {
          if (!insertedDisplacement && hasSuffixText && dispK !== null) {
            spannedTokens.push(`${dispK}`);
            insertedDisplacement = true;
          }
          if (t.type === "string") {
            spannedTokens.push(`(${escapePdfLiteral(suffix)})`);
          } else {
            spannedTokens.push(`<${stringToHex(suffix)}>`);
          }
        }
      }

      return `[${spannedTokens.join(" ")}] TJ`;
    }

    return fullMatch;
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
  originalParts?: string[],
  targetWidthPt?: number,
  fontSize?: number
): { updatedStr: string; excised: boolean } {
  if (!targetText || !targetText.trim()) return { updatedStr: streamStr, excised: false };
  let modified = streamStr;
  let excised = false;

  const inlineRanges = getInlineImageRanges(modified);

  const targetsToExcise = [targetText];
  if (originalParts && originalParts.length > 0) {
    for (const part of originalParts) {
      if (part && part.trim() && !targetsToExcise.includes(part)) {
        targetsToExcise.push(part);
      }
    }
  }

  const dispK =
    targetWidthPt && fontSize
      ? Math.round(-(targetWidthPt / fontSize) * 1000)
      : -Math.round(targetText.length * 500);

  for (const currentTarget of targetsToExcise) {
    const hexVariants = stringToHexVariants(currentTarget);

    // 1. Literal Tj, ', " operators: (STRING) Tj with balanced parentheses support
    let i = 0;
    while (i < modified.length) {
      if (isInsideInlineImage(i, inlineRanges)) {
        i++;
        continue;
      }

      if (modified[i] === "(") {
        const parsed = parsePdfLiteralString(modified, i);
        if (parsed) {
          const afterLiteral = modified.slice(parsed.endIndex).match(/^\s*(Tj|'|")/);
          if (afterLiteral) {
            const op = afterLiteral[1];
            const opLen = afterLiteral[0].length;

            if (parsed.value === currentTarget) {
              excised = true;
              const rep = `() ${op}`;
              modified = modified.slice(0, i) + rep + modified.slice(parsed.endIndex + opLen);
              i += rep.length;
              continue;
            } else if (parsed.value.includes(currentTarget)) {
              excised = true;
              const matchIdx = parsed.value.indexOf(currentTarget);
              const prefix = parsed.value.slice(0, matchIdx);
              const suffix = parsed.value.slice(matchIdx + currentTarget.length);

              let rep: string;
              if (suffix.trim().length > 0) {
                if (op === "Tj") {
                  rep = `[(${escapePdfLiteral(prefix)}) ${dispK} (${escapePdfLiteral(suffix)})] TJ`;
                } else if (op === "'") {
                  rep = `T* [(${escapePdfLiteral(prefix)}) ${dispK} (${escapePdfLiteral(suffix)})] TJ`;
                } else {
                  // " operator has aw ac parameters before string
                  rep = `[(${escapePdfLiteral(prefix)}) ${dispK} (${escapePdfLiteral(suffix)})] TJ`;
                }
              } else {
                rep = `(${escapePdfLiteral(prefix)}) ${op}`;
              }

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
    modified = modified.replace(hexTjRegex, (match, hexContent, op, offset) => {
      if (isInsideInlineImage(offset, inlineRanges)) return match;
      const decoded = hexToString(hexContent);
      if (decoded === currentTarget) {
        excised = true;
        return `<> ${op}`;
      }
      if (decoded.includes(currentTarget)) {
        excised = true;
        const matchIdx = decoded.indexOf(currentTarget);
        const prefix = decoded.slice(0, matchIdx);
        const suffix = decoded.slice(matchIdx + currentTarget.length);

        if (suffix.trim().length > 0) {
          if (op === "Tj") {
            return `[<${stringToHex(prefix)}> ${dispK} <${stringToHex(suffix)}>] TJ`;
          } else if (op === "'") {
            return `T* [<${stringToHex(prefix)}> ${dispK} <${stringToHex(suffix)}>] TJ`;
          } else {
            return `[<${stringToHex(prefix)}> ${dispK} <${stringToHex(suffix)}>] TJ`;
          }
        }
        return `<${stringToHex(prefix)}> ${op}`;
      }
      return match;
    });

    // 3. TJ array operators: [ ... ] TJ with compensating kerning
    const tjResult = exciseTextFromTjArrays(modified, currentTarget, targetWidthPt, fontSize, inlineRanges);
    if (tjResult.excised) {
      modified = tjResult.updatedStr;
      excised = true;
    }

    // 4. Standalone token fallback outside inline image ranges
    const currentInlineRanges = getInlineImageRanges(modified);
    const escapedTargetLiteral = escapePdfLiteral(currentTarget);
    const targetPatterns = [`(${escapedTargetLiteral})`, `(${currentTarget})`];

    for (const pat of targetPatterns) {
      let searchIdx = modified.indexOf(pat);
      while (searchIdx !== -1) {
        if (!isInsideInlineImage(searchIdx, currentInlineRanges)) {
          modified = modified.slice(0, searchIdx) + "()" + modified.slice(searchIdx + pat.length);
          excised = true;
          searchIdx = modified.indexOf(pat, searchIdx + 2);
        } else {
          searchIdx = modified.indexOf(pat, searchIdx + pat.length);
        }
      }
    }

    for (const hVar of hexVariants) {
      const hexPat = `<${hVar}>`;
      let searchIdx = modified.toLowerCase().indexOf(hexPat.toLowerCase());
      while (searchIdx !== -1) {
        if (!isInsideInlineImage(searchIdx, currentInlineRanges)) {
          modified = modified.slice(0, searchIdx) + "<>" + modified.slice(searchIdx + hexPat.length);
          excised = true;
          searchIdx = modified.toLowerCase().indexOf(hexPat.toLowerCase(), searchIdx + 2);
        } else {
          searchIdx = modified.toLowerCase().indexOf(hexPat.toLowerCase(), searchIdx + hexPat.length);
        }
      }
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
