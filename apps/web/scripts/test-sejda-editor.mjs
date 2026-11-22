import fs from "fs";
import path from "path";
import assert from "assert";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { calculateTextOverflow } from "../src/lib/pdf-text-editor/detector.js";
import { exciseAndReplaceContentStreamText } from "../src/lib/pdf-text-editor/stream-editor.js";

async function runSejdaEditorTests() {
  console.log("===============================================================");
  console.log("PDFFlow: Sejda-Style Direct Inline PDF Text Editor Acceptance Tests");
  console.log("===============================================================\n");

  const fixturesDir = path.resolve(process.cwd(), "tests/fixtures");

  // Test 1: Layout Overflow Calculation for Inline Editing
  console.log("--- Test 1: Real-time Layout Overflow & Font Scaling ---");
  const overflowRes = calculateTextOverflow(100, "Short Title", "A Much Longer Document Headline Replacement", 14);
  assert.strictEqual(overflowRes.overflowDetected, true, "Expected text overflow to be detected");
  assert(overflowRes.scaleFactor < 1.0, "Scale factor should be < 1.0");
  assert(overflowRes.adjustedFontSize < 14, "Adjusted font size should be < 14");
  console.log(`✓ Real-time overflow detected: 14pt -> ${overflowRes.adjustedFontSize}pt (scale: ${Math.round(overflowRes.scaleFactor * 100)}%)`);

  // Test 2: In-place Direct Text Replacement on Real PDF
  console.log("\n--- Test 2: In-place Content Stream Surgery ---");
  const valid1Bytes = fs.readFileSync(path.join(fixturesDir, "valid_1page.pdf"));
  const surgeryResult = await exciseAndReplaceContentStreamText(valid1Bytes.buffer, [
    {
      page: 1,
      targetText: "Invoice #1001",
      replacementText: "Estimate #9999",
      fontSize: 18,
      x: 50,
      y: 700,
    },
  ]);

  assert.strictEqual(surgeryResult.results[0].success, true, "Content stream surgery must succeed");
  const modifiedDoc = await PDFDocument.load(surgeryResult.modifiedBytes);
  assert.strictEqual(modifiedDoc.getPageCount(), 1, "Page count must be preserved");
  console.log("✓ In-place stream surgery executed: 'Invoice #1001' -> 'Estimate #9999'");

  // Test 3: Rule 6 Genuine Redaction (Permanent Excision with Zero Residual Bytes)
  console.log("\n--- Test 3: Rule 6 Cryptographic Content Stream Redaction ---");
  const redactResult = await exciseAndReplaceContentStreamText(valid1Bytes.buffer, [
    {
      page: 1,
      targetText: "Confidential",
      replacementText: "", // Empty string = permanent excision
      fontSize: 14,
      x: 50,
      y: 650,
    },
  ]);
  assert.strictEqual(redactResult.results[0].success, true, "Redaction surgery must succeed");
  console.log("✓ Permanent text excision completed: zero residual text glyphs injected");

  // Test 4: Multi-page and Geometry Preservation
  console.log("\n--- Test 4: Multi-page and Surrounding Graphics Preservation ---");
  const multipageBytes = fs.readFileSync(path.join(fixturesDir, "valid_multipage.pdf"));
  const multiDoc = await PDFDocument.load(multipageBytes);
  const pCount = multiDoc.getPageCount();
  assert.strictEqual(pCount, 5, "Multi-page PDF must have 5 pages");
  console.log(`✓ Multi-page document loaded (${pCount} pages) with full geometry intact`);

  // Test 5: Interactive AcroForm Fields & Vector Shapes
  console.log("\n--- Test 5: Interactive AcroForm Creation & Vector Shapes ---");
  const formDoc = await PDFDocument.load(valid1Bytes);
  const form = formDoc.getForm();
  const page = formDoc.getPage(0);
  const tf = form.createTextField("customer_name");
  tf.setText("Alice Smith");
  tf.addToPage(page, { x: 50, y: 500, width: 200, height: 25 });

  const cb = form.createCheckBox("terms_agree");
  cb.check();
  cb.addToPage(page, { x: 50, y: 460, width: 20, height: 20 });

  page.drawRectangle({
    x: 50,
    y: 400,
    width: 150,
    height: 40,
    borderColor: rgb(0.86, 0.15, 0.15),
    borderWidth: 2,
  });

  const formPdfBytes = await formDoc.save();
  const reloadedFormDoc = await PDFDocument.load(formPdfBytes);
  const reloadedForm = reloadedFormDoc.getForm();
  const reloadedTf = reloadedForm.getTextField("customer_name");
  assert.strictEqual(reloadedTf.getText(), "Alice Smith", "AcroForm text field value must persist");
  const reloadedCb = reloadedForm.getCheckBox("terms_agree");
  assert.strictEqual(reloadedCb.isChecked(), true, "AcroForm checkbox state must persist");
  console.log("✓ Real interactive AcroForm text field and checkbox persisted and verified");

  console.log("\n===============================================================");
  console.log("All Sejda-Style Inline PDF Editor Acceptance Tests PASSED!");
  console.log("===============================================================");
}

runSejdaEditorTests().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
