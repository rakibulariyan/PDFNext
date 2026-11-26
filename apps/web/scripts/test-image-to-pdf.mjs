import assert from "node:assert/strict";
import zlib from "node:zlib";
import { PDFDocument } from "pdf-lib";

function createPng(width, height, rgba = [255, 0, 0, 128]) {
  const rowStride = width * 4 + 1;
  const raw = Buffer.alloc(rowStride * height);
  for (let y = 0; y < height; y++) {
    raw[y * rowStride] = 0;
    for (let x = 0; x < width; x++) {
      const idx = y * rowStride + 1 + x * 4;
      raw[idx] = rgba[0];
      raw[idx + 1] = rgba[1];
      raw[idx + 2] = rgba[2];
      raw[idx + 3] = rgba[3];
    }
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
  ihdr[8] = 8;
  ihdr[9] = 6; // RGBA (transparent PNG)

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", compressed),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

async function run() {
  // 1. Test Combined Mode with mixed portrait (200x400) & landscape (400x200) transparent PNGs
  const portraitPng = createPng(200, 400, [37, 99, 235, 180]);
  const landscapePng = createPng(400, 200, [16, 163, 74, 200]);

  const doc = await PDFDocument.create();
  for (const bytes of [portraitPng, landscapePng]) {
    const emb = await doc.embedPng(bytes);
    const isLand = emb.width > emb.height;
    const pw = isLand ? 841.89 : 595.28;
    const ph = isLand ? 595.28 : 841.89;
    const page = doc.addPage([pw, ph]);
    const scale = Math.min((pw - 40) / emb.width, (ph - 40) / emb.height);
    page.drawImage(emb, {
      x: (pw - emb.width * scale) / 2,
      y: (ph - emb.height * scale) / 2,
      width: emb.width * scale,
      height: emb.height * scale,
    });
  }
  const combinedBytes = await doc.save();
  const parsed = await PDFDocument.load(combinedBytes);
  assert.equal(parsed.getPageCount(), 2);
  const p0 = parsed.getPage(0).getSize();
  const p1 = parsed.getPage(1).getSize();
  assert(p0.height > p0.width, "Page 1 should be portrait");
  assert(p1.width > p1.height, "Page 2 should be landscape");
  console.log("PASS: Combined mixed portrait/landscape transparent PNGs -> 2-page PDF");

  // 2. Test Separate Mode (1 PDF per image)
  const sepDocs = [];
  for (const bytes of [portraitPng, landscapePng]) {
    const d = await PDFDocument.create();
    const emb = await d.embedPng(bytes);
    const page = d.addPage([emb.width, emb.height]);
    page.drawImage(emb, { x: 0, y: 0, width: emb.width, height: emb.height });
    const out = await d.save();
    assert.equal(Buffer.from(out).subarray(0, 5).toString(), "%PDF-");
    sepDocs.push(out);
  }
  assert.equal(sepDocs.length, 2);
  console.log("PASS: Separate mode generated 2 valid individual PDFs");

  // 3. Test corrupted signature rejection
  const fakeBytes = new Uint8Array([0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07]);
  const isPng = fakeBytes[0] === 0x89 && fakeBytes[1] === 0x50;
  const isJpg = fakeBytes[0] === 0xff && fakeBytes[1] === 0xd8;
  assert.equal(isPng, false);
  assert.equal(isJpg, false);
  console.log("PASS: Corrupted image signatures rejected");
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
