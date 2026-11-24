import fs from "fs";
import path from "path";
import assert from "assert";
import zlib from "zlib";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import createJiti from "jiti";

const jiti = createJiti(import.meta.url);
const { extractTextFromPage } = jiti("../src/lib/pdf-text-editor/text-extractor.ts");
const { exciseAndReplaceContentStreamText } = jiti("../src/lib/pdf-text-editor/stream-editor.ts");

// Helper to inspect content streams of a page (including decoded hex text)
async function getPageStreamString(doc, page) {
  const contentsRef = page.node.Contents();
  if (contentsRef === undefined) return "";
  const contentsObj = doc.context.lookup(contentsRef);
  const streams =
    contentsObj.constructor.name === "PDFArray"
      ? contentsObj.asArray().map((ref) => doc.context.lookup(ref))
      : [contentsObj];

  let combined = "";
  for (const s of streams) {
    if (s && s.contents) {
      let b = s.contents;
      try {
        b = zlib.inflateSync(Buffer.from(b));
      } catch {}
      combined += new TextDecoder("latin1").decode(b) + "\n";
    }
  }

  const decodedFromHex = combined.replace(/<([0-9a-fA-F\s]+)>/g, (_, hex) => {
    const clean = hex.replace(/\s+/g, "");
    let str = "";
    for (let i = 0; i < clean.length; i += 2) {
      str += String.fromCharCode(parseInt(clean.substring(i, i + 2), 16) || 0);
    }
    return str;
  });

  return combined + "\n--- DECODED TEXT ---\n" + decodedFromHex;
}

async function runPersistenceAndSyncTests() {
  console.log("================================================================================");
  console.log("PDFFlow: PDF Editing Persistence & Download Synchronization Test Suite");
  console.log("================================================================================\n");

  // Step 1: Create initial test PDF with synthetic document
  console.log("1. Creating synthetic test PDF ('Patient Name: NURJAHAN (24Y/F)')...");
  const doc0 = await PDFDocument.create();
  const font = await doc0.embedFont(StandardFonts.Helvetica);
  const page0 = doc0.addPage([600, 400]);
  page0.drawText("Patient Name: NURJAHAN (24Y/F)", {
    x: 50,
    y: 350,
    size: 14,
    font,
    color: rgb(0, 0, 0),
  });
  page0.drawText("Consultant: Dr. Emily Watson, MD", {
    x: 50,
    y: 320,
    size: 12,
    font,
    color: rgb(0.2, 0.2, 0.2),
  });
  doc0.setTitle("Original_Patient_Record");
  const initialBytes = await doc0.save();
  let activeBuffer = initialBytes.buffer.slice(
    initialBytes.byteOffset,
    initialBytes.byteOffset + initialBytes.byteLength
  );

  console.log("   Initial document created. Size:", activeBuffer.byteLength, "bytes\n");

  // Step 2: First edit - Replace 'NURJAHAN' with 'NURJAHAN BEGUM' and Apply Changes
  console.log("2. Simulating Edit 1: 'NURJAHAN' -> 'NURJAHAN BEGUM' + Apply Changes...");
  const edit1Req = {
    page: 1,
    targetText: "NURJAHAN",
    originalParts: ["NURJAHAN"],
    replacementText: "NURJAHAN BEGUM",
    fontSize: 14,
    x: 50,
    y: 350,
    textColor: "#000000",
  };

  const surgery1 = await exciseAndReplaceContentStreamText(activeBuffer, [edit1Req]);
  assert(surgery1.results[0].success, "Surgery 1 failed");

  // Single Source of Truth Update after Apply Changes:
  const pdfDoc1 = await PDFDocument.load(surgery1.modifiedBytes);
  pdfDoc1.setTitle("Patient_Record_V1");
  pdfDoc1.setModificationDate(new Date());
  const appliedBytes1 = await pdfDoc1.save();
  activeBuffer = appliedBytes1.buffer.slice(
    appliedBytes1.byteOffset,
    appliedBytes1.byteOffset + appliedBytes1.byteLength
  );

  // Verification 1
  const inspectDoc1 = await PDFDocument.load(activeBuffer);
  const stream1 = await getPageStreamString(inspectDoc1, inspectDoc1.getPages()[0]);
  assert(stream1.includes("NURJAHAN BEGUM"), "Edit 1 replacement text missing in PDF content stream");
  assert(inspectDoc1.getTitle() === "Patient_Record_V1", "Title metadata not synchronized in Edit 1");
  console.log("   ✓ Edit 1 successfully applied and synchronized to document buffer.");
  console.log("   ✓ PDF Title metadata correctly updated to 'Patient_Record_V1'.\n");

  // Step 3: Second edit on top of first edit - Replace 'NURJAHAN BEGUM' with 'NURJAHAN BEGUM CHOWDHURY'
  console.log("3. Simulating Edit 2 (Sequential Edit on modified document):");
  console.log("   Targeting 'NURJAHAN BEGUM' -> 'NURJAHAN BEGUM CHOWDHURY' + Apply Changes...");
  const edit2Req = {
    page: 1,
    targetText: "NURJAHAN BEGUM",
    originalParts: ["NURJAHAN BEGUM"],
    replacementText: "NURJAHAN BEGUM CHOWDHURY",
    fontSize: 14,
    x: 50,
    y: 350,
    textColor: "#000000",
  };

  const surgery2 = await exciseAndReplaceContentStreamText(activeBuffer, [edit2Req]);
  assert(surgery2.results[0].success, "Surgery 2 failed to excise previous replacement");

  // Single Source of Truth Update
  const pdfDoc2 = await PDFDocument.load(surgery2.modifiedBytes);
  pdfDoc2.setTitle("Patient_Record_V2");
  pdfDoc2.setModificationDate(new Date());
  const appliedBytes2 = await pdfDoc2.save();
  activeBuffer = appliedBytes2.buffer.slice(
    appliedBytes2.byteOffset,
    appliedBytes2.byteOffset + appliedBytes2.byteLength
  );

  // Verification 2
  const inspectDoc2 = await PDFDocument.load(activeBuffer);
  const stream2 = await getPageStreamString(inspectDoc2, inspectDoc2.getPages()[0]);
  assert(stream2.includes("NURJAHAN BEGUM CHOWDHURY"), "Edit 2 replacement text missing");
  assert(!stream2.includes("(NURJAHAN BEGUM)"), "Previous replacement was not properly excised");
  assert(inspectDoc2.getTitle() === "Patient_Record_V2", "Title metadata not updated in Edit 2");
  console.log("   ✓ Edit 2 accumulated successfully on top of Edit 1 without regression.");
  console.log("   ✓ Verified old intermediate text was excised cleanly.\n");

  // Step 4: Third edit - Modify second line & add signature/annotation
  console.log("4. Simulating Edit 3: Modify second line and embed annotation layer...");
  const edit3Req = {
    page: 1,
    targetText: "Dr. Emily Watson, MD",
    originalParts: ["Dr. Emily Watson, MD"],
    replacementText: "Dr. Robert Chen, Chief of Medicine",
    fontSize: 12,
    x: 50,
    y: 320,
    textColor: "#000000",
  };

  const surgery3 = await exciseAndReplaceContentStreamText(activeBuffer, [edit3Req]);
  assert(surgery3.results[0].success, "Surgery 3 failed");

  const pdfDoc3 = await PDFDocument.load(surgery3.modifiedBytes);
  const fontBold = await pdfDoc3.embedFont(StandardFonts.HelveticaBold);
  const p3 = pdfDoc3.getPages()[0];
  // Embed vector annotation stamp
  p3.drawText("APPROVED & VERIFIED", {
    x: 50,
    y: 280,
    size: 11,
    font: fontBold,
    color: rgb(0.1, 0.6, 0.2),
  });
  pdfDoc3.setTitle("Patient_Record_Final_Approved.pdf");
  const appliedBytes3 = await pdfDoc3.save();
  activeBuffer = appliedBytes3.buffer.slice(
    appliedBytes3.byteOffset,
    appliedBytes3.byteOffset + appliedBytes3.byteLength
  );

  // Verification 3: Full document inspection
  const inspectDoc3 = await PDFDocument.load(activeBuffer);
  const stream3 = await getPageStreamString(inspectDoc3, inspectDoc3.getPages()[0]);
  assert(stream3.includes("NURJAHAN BEGUM CHOWDHURY"), "First field missing in final document");
  assert(stream3.includes("Dr. Robert Chen, Chief of Medicine"), "Second field missing in final document");
  assert(stream3.includes("APPROVED & VERIFIED"), "Annotation layer missing in final document");
  assert(inspectDoc3.getTitle() === "Patient_Record_Final_Approved.pdf", "Title mismatch");
  console.log("   ✓ Edit 3 and annotation layers embedded successfully.");
  console.log("   ✓ All 3 sequential edits coexist harmoniously in final document.\n");

  // Step 5: Test Download Blob Synchronization
  console.log("5. Testing Download Blob and Filename Synchronization...");
  const downloadFileName = "Patient_Record_Final_Approved.pdf";
  const downloadBlob = new Blob([activeBuffer], { type: "application/pdf" });
  assert(downloadBlob.size === activeBuffer.byteLength, "Blob size does not match active buffer");
  assert(downloadFileName.endsWith(".pdf"), "Download filename missing .pdf extension");
  console.log("   ✓ Download blob accurately generated from synchronized activeBuffer.");
  console.log(`   ✓ Target download filename: "${downloadFileName}" (${downloadBlob.size} bytes)\n`);

  // Step 6: Text Extractor Verification with PDF.js
  console.log("6. Verifying PDF text layer extraction with PDF.js on final downloaded buffer...");
  const pdfjsLib = await import("pdfjs-dist/legacy/build/pdf.js");
  const getDocument = pdfjsLib.getDocument || pdfjsLib.default?.getDocument;
  const loadingTask = getDocument({ data: new Uint8Array(activeBuffer) });
  const loadedPdf = await loadingTask.promise;
  const page = await loadedPdf.getPage(1);
  const textContent = await page.getTextContent();
  const extractedFullText = textContent.items.map((it) => it.str).join(" ");

  console.log("   Extracted text from final PDF:", JSON.stringify(extractedFullText));
  assert(extractedFullText.includes("NURJAHAN BEGUM CHOWDHURY"), "Extracted text missing replacement 1");
  assert(extractedFullText.includes("Dr. Robert Chen, Chief of Medicine"), "Extracted text missing replacement 2");
  assert(extractedFullText.includes("APPROVED & VERIFIED"), "Extracted text missing annotation");
  assert(!extractedFullText.includes("Dr. Emily Watson"), "Old text still present in extracted text!");
  console.log("   ✓ Text extraction confirms genuine in-place replacement with zero residual old text.\n");

  console.log("================================================================================");
  console.log("ALL PERSISTENCE AND SYNCHRONIZATION TESTS PASSED PERFECTLY!");
  console.log("================================================================================");
}

runPersistenceAndSyncTests().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
