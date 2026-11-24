import fs from "fs";
import path from "path";
import assert from "assert";
import { createRequire } from "module";
import { fileURLToPath } from "url";
const __filename = fileURLToPath(import.meta.url);
const require = createRequire(import.meta.url);
const pdfjs = require("../node_modules/pdfjs-dist/legacy/build/pdf.js");
const jiti = require("../node_modules/jiti")(__filename);

const { extractTextFromPage, cleanFontFamilyName } = jiti("../src/lib/pdf-text-editor/text-extractor.ts");
const { exciseAndReplaceContentStreamText } = jiti("../src/lib/pdf-text-editor/stream-editor.ts");

async function testThyrocareReport() {
  console.log("================================================================================");
  console.log("PDFFlow: Thyrocare Medical Report Regression Verification");
  console.log("================================================================================\n");

  const pdfPath = "apps/web/tests/fixtures/thyrocare_report.pdf";
  assert(fs.existsSync(pdfPath), `Thyrocare report fixture must exist at ${pdfPath}`);
  const pdfBytes = fs.readFileSync(pdfPath);

  // 1. Load document with PDF.js
  const doc = await pdfjs.getDocument({ data: new Uint8Array(pdfBytes) }).promise;
  const page1 = await doc.getPage(1);
  const viewport = { width: 595, height: 842, scale: 1.0 };

  // 2. Extract text with enhanced font detection
  const { items, isScanned } = await extractTextFromPage(page1, viewport);
  assert(!isScanned, "Page 1 must contain vector text");
  assert(items.length > 0, "Must extract text items from page 1");

  // 3. Find patient name item (MANJUWARA KHATUN or NURJAHAN)
  const patientItem = items.find((it) => it.text.includes("MANJUWARA") || it.text.includes("NURJAHAN"));
  assert(patientItem, "Must detect patient item in Thyrocare report");
  console.log("✓ Detected patient text item in Thyrocare report:", {
    text: patientItem.text,
    fontName: patientItem.fontName,
    fontDisplayName: patientItem.fontDisplayName,
    fontFamily: patientItem.fontFamily,
    fontSize: patientItem.fontSize,
    isBold: patientItem.isBold,
    isItalic: patientItem.isItalic,
  });

  // Target MANJUWARA KHATUN item in Stream 20
  const manjuItem = items.find((it) => it.text.includes("MANJUWARA")) || patientItem;
  console.log("\n✓ Performing surgical content stream replacement on Thyrocare report...");
  const targetString = manjuItem.text;
  const replacementString = targetString.includes("MANJUWARA")
    ? targetString.replace("MANJUWARA KHATUN", "NURJAHAN BEGUM")
    : targetString.replace("NURJAHAN", "NURJAHAN BEGUM");

  const surgeryResult = await exciseAndReplaceContentStreamText(pdfBytes.buffer, [
    {
      page: 1,
      targetText: targetString,
      originalParts: manjuItem.originalParts || [targetString],
      replacementText: replacementString,
      fontFamily: manjuItem.fontFamily,
      textColor: manjuItem.color || "#000000",
      x: manjuItem.pdfX,
      y: manjuItem.pdfY,
      fontSize: manjuItem.fontSize,
      originalWidth: manjuItem.pdfWidth,
      isBold: manjuItem.isBold,
      isItalic: manjuItem.isItalic,
    },
  ]);

  console.log("Surgery result detail:", JSON.stringify(surgeryResult.results, null, 2));
  assert(surgeryResult.results.length === 1, "Must have exactly 1 surgery result");
  assert(surgeryResult.results[0].success, "Surgery must succeed on Thyrocare report");
  console.log("✓ Content stream surgery succeeded:", surgeryResult.results[0]);

  // 5. Verify exported PDF with PDF.js
  const modifiedDoc = await pdfjs.getDocument({ data: new Uint8Array(surgeryResult.modifiedBytes) }).promise;
  const modPage1 = await modifiedDoc.getPage(1);
  const modTc = await modPage1.getTextContent();
  const allText = modTc.items.map((i) => i.str).join(" ");

  assert(allText.includes("NURJAHAN BEGUM"), "Modified PDF must contain 'NURJAHAN BEGUM'");
  assert(!allText.includes("MANJUWARA KHATUN"), "Modified PDF must NOT contain old text 'MANJUWARA KHATUN'");
  assert(allText.includes("(24Y/F)"), "Modified PDF must preserve suffix '(24Y/F)' intact");
  assert(allText.includes("BLOOD GROUPING"), "Surrounding medical report test names must remain intact");
  assert(allText.includes("POSITIVE"), "Surrounding test values must remain intact");

  const occurrences = (allText.match(/NURJAHAN BEGUM/g) || []).length;
  assert.strictEqual(occurrences, 1, "Replacement text must appear exactly once in exported PDF");

  console.log("\n================================================================================");
  console.log("THYROCARE REPORT TEST COMPLETED AND VERIFIED 100%!");
  console.log("================================================================================\n");
}

testThyrocareReport().catch((err) => {
  console.error("Thyrocare test failed:", err);
  process.exit(1);
});
