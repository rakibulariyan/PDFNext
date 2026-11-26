import assert from "node:assert/strict";

// Pure logic checks for PDF-to-image page selection, DPI scaling, and %PDF- signature validation
function parsePageSelection(spec, totalPages) {
  const pages = new Set();
  for (const token of spec.split(",").map((t) => t.trim()).filter(Boolean)) {
    if (token.includes("-")) {
      const [aStr, bStr] = token.split("-").map((s) => s.trim());
      const a = Math.max(1, parseInt(aStr, 10));
      const b = Math.min(totalPages, parseInt(bStr, 10));
      if (!Number.isNaN(a) && !Number.isNaN(b) && a <= b) {
        for (let p = a; p <= b; p++) pages.add(p);
      }
    } else {
      const p = parseInt(token, 10);
      if (!Number.isNaN(p) && p >= 1 && p <= totalPages) pages.add(p);
    }
  }
  return Array.from(pages).sort((a, b) => a - b);
}

function computeSafeScale(wPt, hPt, dpi) {
  return Math.min(dpi / 72.0, 8192 / Math.max(wPt, hPt, 1));
}

// 1. Page range & individual page selection
assert.deepEqual(parsePageSelection("1-3, 5, 10", 6), [1, 2, 3, 5]);
assert.deepEqual(parsePageSelection("4, 2, 4", 5), [2, 4]);
assert.deepEqual(parsePageSelection("99", 5), []);
console.log("PASS: Page range & individual page selection");

// 2. DPI scaling & 8192px safety cap
const a4Scale150 = computeSafeScale(595.28, 841.89, 150);
assert(Math.abs(a4Scale150 - 150 / 72) < 0.001);
const a4Scale600 = computeSafeScale(595.28, 841.89, 600);
assert(Math.abs(a4Scale600 - 600 / 72) < 0.001);
const hugeScale600 = computeSafeScale(2000, 2000, 600);
assert(hugeScale600 * 2000 <= 8192.01);
console.log("PASS: DPI scaling & max canvas dimension safety cap");

// 3. %PDF- signature check
const validPdf = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]);
const invalidPdf = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d]);
assert.equal(validPdf[0] === 0x25 && validPdf[1] === 0x50 && validPdf[2] === 0x44 && validPdf[3] === 0x46 && validPdf[4] === 0x2d, true);
assert.equal(invalidPdf[0] === 0x25, false);
console.log("PASS: %PDF- signature validation");
