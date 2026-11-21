import fs from "fs";
import path from "path";
import { PDFDocument, StandardFonts, rgb, degrees } from "pdf-lib";

async function main() {
  const fixturesDir = path.resolve(process.cwd(), "tests/fixtures");
  if (!fs.existsSync(fixturesDir)) {
    fs.mkdirSync(fixturesDir, { recursive: true });
  }

  // 1. Valid 1-page PDF
  const doc1 = await PDFDocument.create();
  const font = await doc1.embedFont(StandardFonts.HelveticaBold);
  const page1 = doc1.addPage([600, 400]);
  page1.drawText("PDFFlow Valid 1-Page Document", {
    x: 50,
    y: 350,
    size: 20,
    font,
    color: rgb(0.1, 0.2, 0.7),
  });
  fs.writeFileSync(path.join(fixturesDir, "valid_1page.pdf"), await doc1.save());

  // 2. Valid multi-page PDF (5 pages) with rotation and metadata
  const doc2 = await PDFDocument.create();
  doc2.setTitle("Test Multipage Report");
  doc2.setAuthor("PDFFlow QA");
  for (let i = 1; i <= 5; i++) {
    const p = doc2.addPage([600, 400]);
    if (i === 3) p.setRotation(degrees(90));
    p.drawText(`Page ${i} of 5`, { x: 50, y: 350, size: 18, font });
  }
  fs.writeFileSync(path.join(fixturesDir, "valid_multipage.pdf"), await doc2.save());

  // 3. Malformed / truncated PDF
  const validBytes = await doc1.save();
  const truncatedBytes = validBytes.slice(0, 150); // Truncated mid-stream
  fs.writeFileSync(path.join(fixturesDir, "malformed_truncated.pdf"), truncatedBytes);

  // 4. Non-PDF with .pdf extension
  fs.writeFileSync(
    path.join(fixturesDir, "wrong_extension.pdf"),
    "This is pure plain text masquerading as a PDF file to test magic-byte detection."
  );

  console.log("Successfully generated test fixtures in tests/fixtures/");
}

main().catch(console.error);
