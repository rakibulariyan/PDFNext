import fs from "fs";
import path from "path";
import assert from "assert";
import { PDFDocument } from "pdf-lib";
import createJiti from "jiti";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const pdfjs = require("../node_modules/pdfjs-dist/legacy/build/pdf.js");
const jiti = createJiti(import.meta.url);

const { extractTextFromPage } = jiti("../src/lib/pdf-text-editor/text-extractor.ts");
const { exciseAndReplaceContentStreamText } = jiti("../src/lib/pdf-text-editor/stream-editor.ts");

async function runExhaustiveExportSyncVerification() {
  console.log("================================================================================");
  console.log("PDFFlow: Exhaustive Apply Changes & Download Export Sync Verification");
  console.log("================================================================================\n");

  const testFiles = ["nurjahan_test.pdf", "thyrocare_report.pdf"];

  for (const fileName of testFiles) {
    console.log(`\n>>> Testing File: ${fileName}`);
    const filePath = path.join("apps/web/tests/fixtures", fileName);
    assert(fs.existsSync(filePath), `File must exist: ${filePath}`);
    const originalBytes = fs.readFileSync(filePath);

    let activeBuffer = originalBytes.buffer.slice(
      originalBytes.byteOffset,
      originalBytes.byteOffset + originalBytes.byteLength
    );

    // Step 1: Initial load with PDF.js
    let doc = await pdfjs.getDocument({ data: new Uint8Array(activeBuffer.slice(0)) }).promise;
    let page1 = await doc.getPage(1);
    let { items } = await extractTextFromPage(page1, { width: 600, height: 800, scale: 1 });
    assert(items.length > 0, "Must extract text items");

    const targetItem = items.find((it) => it.text.includes("NURJAHAN") || it.text.includes("Medical") || it.text.includes("MANJUWARA"));
    assert(targetItem, "Must locate target editable item");
    const originalText = targetItem.text;
    console.log(`  1. Found initial target text item: "${originalText}"`);

    // Step 2: Simulate Live Inline Edit -> User types replacement
    const replacementText = originalText.includes("NURJAHAN")
      ? originalText.replace("NURJAHAN", "PROF. AYESHA SIDDIQUA")
      : originalText.includes("MANJUWARA")
      ? originalText.replace("MANJUWARA KHATUN", "PROF. AYESHA SIDDIQUA")
      : "PDFFlow Official Certified Medical Report";

    console.log(`  2. Live draft replacement typed: "${replacementText}"`);

    // Step 3: User clicks "Apply Changes"
    console.log("  3. User clicks 'Apply Changes' -> Executing stream surgery & permanent commit...");
    const surgery1 = await exciseAndReplaceContentStreamText(activeBuffer, [
      {
        page: 1,
        targetText: targetItem.originalText || targetItem.text,
        originalParts: targetItem.originalParts,
        replacementText: replacementText,
        fontFamily: targetItem.fontFamily,
        textColor: targetItem.color || "#000000",
        x: targetItem.pdfX,
        y: targetItem.pdfY,
        fontSize: targetItem.fontSize,
        originalWidth: targetItem.pdfWidth,
        isBold: targetItem.isBold,
        isItalic: targetItem.isItalic,
      },
    ]);

    assert(surgery1.results[0].success, "Surgery must succeed");
    console.log("     ✓ Surgery results:", surgery1.results[0]);

    // Single source of truth update (exactly as handleApplyAndSave does)
    const cleanBuffer1 = surgery1.modifiedBytes.buffer.slice(
      surgery1.modifiedBytes.byteOffset,
      surgery1.modifiedBytes.byteOffset + surgery1.modifiedBytes.byteLength
    );
    activeBuffer = cleanBuffer1.slice(0);

    // Step 4: Preview reloads from cleanBuffer (PDF.js)
    console.log("  4. Live preview reloads from cleanBuffer with PDF.js...");
    doc = await pdfjs.getDocument({ data: new Uint8Array(activeBuffer.slice(0)) }).promise;
    page1 = await doc.getPage(1);
    const reloadedExtract1 = await extractTextFromPage(page1, { width: 600, height: 800, scale: 1 });
    const tc1 = await page1.getTextContent();
    const fullText1 = tc1.items.map((i) => i.str).join(" ");
    console.log("fullText1 excerpt:", fullText1.slice(0, 300));
    console.log("fullText1 has AYESHA:", fullText1.includes("AYESHA SIDDIQUA"));
    console.log("fullText1 has NURJAHAN:", fullText1.includes("NURJAHAN"));

    assert(
      fullText1.includes("AYESHA SIDDIQUA") || fullText1.includes("PDFFlow Official"),
      "Live preview MUST display the committed replacement text!"
    );
    assert(
      !fullText1.includes(originalText),
      `Live preview MUST NOT revert to old text ("${originalText}")!`
    );
    console.log("     ✓ Live preview verified: Displays edited text and does NOT revert to original!");

    // Step 5: Simulate user clicking "Download" and inspect downloaded PDF
    console.log("  5. User clicks 'Download' -> Validating downloaded PDF bytes...");
    const downloadedPdf = await PDFDocument.load(activeBuffer);
    assert(downloadedPdf.getPageCount() >= 1, "Downloaded PDF must be valid");
    console.log("     ✓ Downloaded PDF structure validated.");

    // Step 6: Sequential edit on the modified document (accumulating changes)
    console.log("  6. Sequential edit on top of modified PDF...");
    const secondItem = reloadedExtract1.items.find(
      (it) => it.text.includes("Department") || it.text.includes("Sample") || it.text.includes("Plot")
    );
    if (secondItem) {
      const secondReplacement = "Department of Advanced Genomics & Pathology";
      const surgery2 = await exciseAndReplaceContentStreamText(activeBuffer, [
        {
          page: 1,
          targetText: secondItem.originalText || secondItem.text,
          originalParts: secondItem.originalParts,
          replacementText: secondReplacement,
          fontFamily: secondItem.fontFamily,
          textColor: secondItem.color || "#000000",
          x: secondItem.pdfX,
          y: secondItem.pdfY,
          fontSize: secondItem.fontSize,
          originalWidth: secondItem.pdfWidth,
          isBold: secondItem.isBold,
        },
      ]);
      assert(surgery2.results[0].success, "Sequential surgery must succeed");

      const cleanBuffer2 = surgery2.modifiedBytes.buffer.slice(
        surgery2.modifiedBytes.byteOffset,
        surgery2.modifiedBytes.byteOffset + surgery2.modifiedBytes.byteLength
      );
      activeBuffer = cleanBuffer2.slice(0);

      // Verify second reload
      const doc2 = await pdfjs.getDocument({ data: new Uint8Array(activeBuffer.slice(0)) }).promise;
      const page2 = await doc2.getPage(1);
      const tc2 = await page2.getTextContent();
      const fullText2 = tc2.items.map((i) => i.str).join(" ");
      console.log("fullText2:", JSON.stringify(fullText2));

      assert(fullText2.includes("Advanced Genomics & Pathology"), "Second edit must persist");
      assert(
        fullText2.includes("AYESHA SIDDIQUA") || fullText2.includes("PDFFlow Official"),
        "First edit must still persist in sequential edit!"
      );
      console.log("     ✓ Sequential edits verified: All cumulative changes retained!");
    }
  }

  console.log("\n================================================================================");
  console.log("ALL APPLY CHANGES & DOWNLOAD EXPORT SYNC TESTS PASSED (100%)!");
  console.log("================================================================================\n");
}

runExhaustiveExportSyncVerification().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
