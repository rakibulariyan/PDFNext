import fs from "fs";
import path from "path";
import assert from "assert";
import { PDFDocument, StandardFonts, rgb, degrees } from "pdf-lib";

async function runTests() {
  const fixturesDir = path.resolve(process.cwd(), "tests/fixtures");
  console.log("Running PDF engine validation tests on fixtures...\n");

  // Test 1: Load valid 1-page PDF
  const f1Bytes = fs.readFileSync(path.join(fixturesDir, "valid_1page.pdf"));
  const doc1 = await PDFDocument.load(f1Bytes);
  assert.strictEqual(doc1.getPageCount(), 1, "Expected valid_1page to have 1 page");
  console.log("✓ Test 1: Valid 1-page PDF parsed successfully");

  // Test 2: Load multi-page PDF & verify page count & rotation
  const f2Bytes = fs.readFileSync(path.join(fixturesDir, "valid_multipage.pdf"));
  const doc2 = await PDFDocument.load(f2Bytes);
  assert.strictEqual(doc2.getPageCount(), 5, "Expected valid_multipage to have 5 pages");
  assert.strictEqual(doc2.getPage(2).getRotation().angle, 90, "Expected page 3 to have 90 deg rotation");
  assert.strictEqual(doc2.getTitle(), "Test Multipage Report");
  console.log("✓ Test 2: Multi-page document with rotation & metadata verified");

  // Test 3: Merge doc1 and doc2
  const mergedDoc = await PDFDocument.create();
  const pages1 = await mergedDoc.copyPages(doc1, doc1.getPageIndices());
  const pages2 = await mergedDoc.copyPages(doc2, doc2.getPageIndices());
  pages1.forEach((p) => mergedDoc.addPage(p));
  pages2.forEach((p) => mergedDoc.addPage(p));
  assert.strictEqual(mergedDoc.getPageCount(), 6, "Expected 1 + 5 = 6 merged pages");
  console.log("✓ Test 3: PDF merge logic verified (6 total pages)");

  // Test 4: Split / Extract pages (pages 1 and 3)
  const splitDoc = await PDFDocument.create();
  const extracted = await splitDoc.copyPages(doc2, [0, 2]);
  extracted.forEach((p) => splitDoc.addPage(p));
  assert.strictEqual(splitDoc.getPageCount(), 2, "Expected 2 extracted pages");
  console.log("✓ Test 4: PDF split/extract logic verified (pages 1 and 3 extracted)");

  // Test 5: Watermark application
  const wmDoc = await PDFDocument.load(f1Bytes);
  const font = await wmDoc.embedFont(StandardFonts.HelveticaBold);
  const p = wmDoc.getPage(0);
  p.drawText("CONFIDENTIAL", {
    x: 100,
    y: 200,
    size: 36,
    font,
    color: rgb(0.5, 0.5, 0.5),
    opacity: 0.25,
    rotate: degrees(45),
  });
  const wmBytes = await wmDoc.save();
  assert(wmBytes.length > f1Bytes.length, "Watermarked document should contain additional text stream");
  console.log("✓ Test 5: Watermark stamping logic verified");

  // Test 6: Page numbers
  const numDoc = await PDFDocument.load(f2Bytes);
  const numFont = await numDoc.embedFont(StandardFonts.Helvetica);
  const pages = numDoc.getPages();
  for (let i = 0; i < pages.length; i++) {
    pages[i].drawText(`Page ${i + 1} of ${pages.length}`, {
      x: 250,
      y: 20,
      size: 10,
      font: numFont,
    });
  }
  const numBytes = await numDoc.save();
  assert(numBytes.length > f2Bytes.length, "Numbered document should contain additional footer stream");
  console.log("✓ Test 6: Page numbering logic verified");

  // Test 7: Metadata updating
  const metaDoc = await PDFDocument.load(f1Bytes);
  metaDoc.setTitle("Updated Title");
  metaDoc.setAuthor("PDFFlow Author");
  metaDoc.setSubject("Financial Statements");
  metaDoc.setKeywords(["pdf", "flow", "test"]);
  const metaBytes = await metaDoc.save();
  const reloadedMeta = await PDFDocument.load(metaBytes);
  assert.strictEqual(reloadedMeta.getTitle(), "Updated Title");
  assert.strictEqual(reloadedMeta.getAuthor(), "PDFFlow Author");
  assert.strictEqual(reloadedMeta.getSubject(), "Financial Statements");
  console.log("✓ Test 7: Metadata inspection and update verified");

  // Test 8: Malformed / truncated PDF rejection
  const badBytes = fs.readFileSync(path.join(fixturesDir, "malformed_truncated.pdf"));
  let caughtMalformed = false;
  try {
    await PDFDocument.load(badBytes);
  } catch {
    caughtMalformed = true;
  }
  assert.strictEqual(caughtMalformed, true, "Expected malformed PDF to throw parse error");
  console.log("✓ Test 8: Malformed PDF safely rejected");

  // Test 9: Non-PDF masquerading as PDF rejection
  const fakeBytes = fs.readFileSync(path.join(fixturesDir, "wrong_extension.pdf"));
  let caughtFake = false;
  try {
    await PDFDocument.load(fakeBytes);
  } catch {
    caughtFake = true;
  }
  assert.strictEqual(caughtFake, true, "Expected non-PDF file to throw parse error");
  console.log("✓ Test 9: Non-PDF content with .pdf extension safely rejected");

  // Test 10: V1 PDF Annotation & Overlay Editor (text overlays and visual stamping)
  const editDoc = await PDFDocument.load(f1Bytes);
  const editFont = await editDoc.embedFont(StandardFonts.HelveticaBold);
  const editPage = editDoc.getPage(0);
  editPage.drawText("Approved Revision Overlay", {
    x: 50,
    y: 400,
    size: 24,
    font: editFont,
    color: rgb(0.85, 0.15, 0.15),
  });
  const editedBytes = await editDoc.save();
  assert(editedBytes.length > f1Bytes.length, "Edited PDF must contain embedded text overlay stream");
  const reloadEdited = await PDFDocument.load(editedBytes);
  assert.strictEqual(reloadEdited.getPageCount(), 1, "Page count must be preserved after annotation editing");
  console.log("✓ Test 10: V1 PDF Annotation & Overlay editing logic verified");

  console.log("\n==========================================");
  console.log("All 10 PDF Engine acceptance tests PASSED!");
  console.log("==========================================");
}

runTests().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
