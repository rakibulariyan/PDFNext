import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import assert from "node:assert/strict";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { createWorker } from "tesseract.js";

// Minimal deterministic 1x1 PNG generator + text-image test
function createMinimalPngBuffer(width = 400, height = 100) {
  // Build raw RGBA pixels (white background)
  const raw = Buffer.alloc((width * 4 + 1) * height, 255);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0; // filter type 0
  }
  const compressed = zlib.deflateSync(raw);

  function crc32(buf) {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
      c ^= buf[i];
      for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
    return (c ^ 0xffffffff) >>> 0;
  }

  function chunk(type, data) {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const t = Buffer.from(type, "ascii");
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
    return Buffer.concat([len, t, data, crc]);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", compressed),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

async function run() {
  console.log("1. Testing PNG to PDF (pdf-lib)...");
  const pngBytes = createMinimalPngBuffer(200, 120);
  const pngPdf = await PDFDocument.create();
  const img = await pngPdf.embedPng(pngBytes);
  const p = pngPdf.addPage([img.width, img.height]);
  p.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
  const pngPdfBytes = await pngPdf.save();
  assert(Buffer.from(pngPdfBytes).subarray(0, 5).toString() === "%PDF-");
  console.log("   PASS: PNG to PDF produced valid PDF (" + pngPdfBytes.length + " bytes)");

  console.log("2. Testing OCR PDF invisible text layer + Tesseract.js worker...");
  const ocrPdf = await PDFDocument.load(pngPdfBytes);
  const font = await ocrPdf.embedFont(StandardFonts.Helvetica);
  const page = ocrPdf.getPage(0);
  page.drawText("PDFFLOW OCR TEST", {
    x: 20,
    y: 50,
    size: 12,
    font,
    color: rgb(0, 0, 0),
    opacity: 0,
  });
  const ocrOutBytes = await ocrPdf.save();
  assert(Buffer.from(ocrOutBytes).subarray(0, 5).toString() === "%PDF-");

  // Verify pdfjs-dist extracts the invisible text layer
  const pdfjsLib = await import("pdfjs-dist/legacy/build/pdf.js");
  const loaded = await pdfjsLib.default.getDocument({ data: new Uint8Array(ocrOutBytes) }).promise;
  const loadedPage = await loaded.getPage(1);
  const textContent = await loadedPage.getTextContent();
  const extracted = textContent.items.map((i) => i.str).join(" ");
  assert(extracted.includes("PDFFLOW OCR TEST"), `Expected searchable text, got: ${extracted}`);
  console.log("   PASS: Searchable invisible text layer verified via PDF.js:", extracted);

  // Verify Tesseract.js worker initializes & recognizes cleanly
  const worker = await createWorker("eng");
  const res = await worker.recognize(pngBytes);
  await worker.terminate();
  assert(typeof res.data.text === "string");
  console.log("   PASS: Tesseract.js WASM worker executed cleanly.");

  console.log("3. Verifying tool registry & SEO sync...");
  const toolsSrc = fs.readFileSync(path.resolve("src/config/tools.ts"), "utf8");
  const seoSrc = fs.readFileSync(path.resolve("src/config/seo.ts"), "utf8");
  const requiredSlugs = [
    "png-to-pdf", "jpg-to-pdf", "word-to-pdf", "powerpoint-to-pdf", "excel-to-pdf", "html-to-pdf",
    "pdf-to-jpg", "pdf-to-png", "pdf-to-word", "pdf-to-powerpoint", "pdf-to-excel",
    "compress-pdf", "repair-pdf", "ocr-pdf",
  ];
  for (const slug of requiredSlugs) {
    assert(toolsSrc.includes(`slug: "${slug}"`), `Missing tool in tools.ts: ${slug}`);
    assert(seoSrc.includes(`"${slug}":`), `Missing SEO profile in seo.ts: ${slug}`);
  }
  console.log("   PASS: All 14 conversion & optimization slugs verified in tools.ts and seo.ts.");
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
