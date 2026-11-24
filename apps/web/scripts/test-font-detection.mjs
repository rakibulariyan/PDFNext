import assert from "assert";

export function cleanFontFamilyName(
  rawFontName,
  styleFontFamily,
  fontObj
) {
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

// Tests
console.log("Running font detection unit assertions...");

const r1 = cleanFontFamilyName("g_d1_f11");
assert.strictEqual(r1.displayName, "Original Font");
assert.strictEqual(r1.cssFontFamily, "Helvetica, Arial, sans-serif");
assert.strictEqual(r1.isBold, false);
console.log("✓ g_d1_f11 -> Original Font");

const r2 = cleanFontFamilyName("BAAAAA+ArialMT");
assert.strictEqual(r2.displayName, "Helvetica / Arial");
assert.strictEqual(r2.isBold, false);
console.log("✓ BAAAAA+ArialMT -> Helvetica / Arial");

const r3 = cleanFontFamilyName("TimesNewRomanPSMT");
assert.strictEqual(r3.displayName, "Times New Roman");
assert.strictEqual(r3.cssFontFamily, "'Times New Roman', Times, serif");
assert.strictEqual(r3.isBold, false);
console.log("✓ TimesNewRomanPSMT -> Times New Roman");

const r4 = cleanFontFamilyName("g_d0_f10", "sans-serif", { name: "AAADLF+LiberationSans-Bold" });
assert.strictEqual(r4.displayName, "Liberation Sans");
assert.strictEqual(r4.cssFontFamily, "Arial, Helvetica, sans-serif");
assert.strictEqual(r4.isBold, true);
assert.strictEqual(r4.isItalic, false);
console.log("✓ g_d0_f10 + AAADLF+LiberationSans-Bold -> Liberation Sans (Bold)");

const r5 = cleanFontFamilyName("g_d0_f1", "sans-serif", { name: "AAAAAB+Inter18ptSemiBold,Bold" });
assert.strictEqual(r5.displayName, "Inter");
assert.strictEqual(r5.isBold, true);
console.log("✓ g_d0_f1 + Inter18ptSemiBold,Bold -> Inter (Bold)");

const r6 = cleanFontFamilyName("g_d0_f3", "sans-serif", { name: "AAAAAF+Verdana,Bold" });
assert.strictEqual(r6.displayName, "Verdana");
assert.strictEqual(r6.isBold, true);
console.log("✓ g_d0_f3 + Verdana,Bold -> Verdana (Bold)");

const r7 = cleanFontFamilyName("g_d0_f2", "sans-serif");
assert.strictEqual(r7.displayName, "Original Font");
assert.strictEqual(r7.cssFontFamily, "Helvetica, Arial, sans-serif");
assert.strictEqual(r7.isBold, false);
console.log("✓ g_d0_f2 + sans-serif without fontObj -> Original Font (Sans-serif, NOT Times!)");

console.log("\nALL FONT DETECTION TESTS PASSED 100%!");
