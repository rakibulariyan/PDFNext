export function cleanFontFamilyName(rawFontName, styleFontFamily) {
  let name = styleFontFamily || rawFontName || "Helvetica";

  if (name.includes("+")) {
    name = name.split("+")[1];
  }

  if (/^g_d\d+_f\d+$/i.test(name) || /^[FT]\d+$/i.test(name)) {
    return {
      displayName: "Original Font",
      cssFontFamily: "Helvetica, Arial, sans-serif",
    };
  }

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
