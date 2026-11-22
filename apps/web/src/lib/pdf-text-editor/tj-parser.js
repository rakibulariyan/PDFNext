/**
 * Advanced PDF Content Stream TJ Operator Parser & Reflow Utilities (ESM)
 */

export function tokenizeTjArray(content) {
  const tokens = [];
  const regex = /\((?:[^()\\]|\\.)*\)|<[0-9a-fA-F]+>|[-+]?\d*\.?\d+(?:[eE][-+]?\d+)?/g;
  let match;

  while ((match = regex.exec(content)) !== null) {
    const raw = match[0];
    if (raw.startsWith("(")) {
      const value = raw.slice(1, -1).replace(/\\([\\()])/g, "$1");
      tokens.push({ type: "string", value, raw });
    } else if (raw.startsWith("<")) {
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

export function findTjArrays(streamStr) {
  const results = [];
  const tjRegex = /\[([\s\S]*?)\]\s*TJ/g;
  let match;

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

export function exciseTextFromTjArrays(streamStr, targetText) {
  let excised = false;
  let updatedStr = streamStr;

  const tjArrays = findTjArrays(streamStr);
  const normTarget = targetText.replace(/\s+/g, "");
  for (const item of tjArrays) {
    const normFull = item.fullText.replace(/\s+/g, "");
    if (item.fullText.includes(targetText) || (normTarget.length > 2 && normFull.includes(normTarget))) {
      let modifiedArrayBody = item.fullMatch;

      const escapedTarget = targetText.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const literalTokenRegex = new RegExp(`\\(${escapedTarget}\\)`, "g");
      if (literalTokenRegex.test(modifiedArrayBody)) {
        modifiedArrayBody = modifiedArrayBody.replace(literalTokenRegex, "()");
        excised = true;
      } else {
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

export function reflowTextIntoLines(text, maxWidth, fontSize, approxCharWidth) {
  if (text.includes("\n")) {
    return text.split("\n");
  }

  const charWidth = approxCharWidth ?? fontSize * 0.55;
  const maxCharsPerLine = Math.max(10, Math.floor(maxWidth / charWidth));

  if (text.length <= maxCharsPerLine) {
    return [text];
  }

  const words = text.split(" ");
  const lines = [];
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
