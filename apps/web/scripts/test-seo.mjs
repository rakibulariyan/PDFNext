import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.resolve(__dirname, "..");

function readSrc(relPath) {
  return fs.readFileSync(path.join(webRoot, relPath), "utf8");
}

// 1. Verify SVG logo assets exist and are valid SVG
const requiredSvgs = [
  "public/brand/pdfnext-icon.svg",
  "public/brand/pdfnext-logo-light.svg",
  "public/brand/pdfnext-logo-dark.svg",
  "public/brand/pdfnext-logo-mono.svg",
  "src/app/icon.svg",
];

for (const rel of requiredSvgs) {
  const full = path.join(webRoot, rel);
  assert.ok(fs.existsSync(full), `Missing SVG asset: ${rel}`);
  const content = fs.readFileSync(full, "utf8");
  assert.ok(content.includes("<svg") && content.includes("</svg>"), `Invalid SVG markup in ${rel}`);
}

// 2. Parse tool slugs from config/tools.ts
const toolsSrc = readSrc("src/config/tools.ts");
const toolSlugs = [...toolsSrc.matchAll(/slug:\s*"([a-z0-9-]+)"/g)].map((m) => m[1]);
assert.ok(toolSlugs.length >= 23, `Expected at least 23 tools, found ${toolSlugs.length}`);

// 3. Verify SEO profiles cover every tool and have unique titles, descriptions, H1s, and primary keywords
const seoSrc = readSrc("src/config/seo.ts");
assert.ok(!/PDFFlow/i.test(seoSrc), "seo.ts must not contain PDFFlow branding");
assert.ok(
  seoSrc.includes("https://pdfnext.barakwebsoft.com"),
  "seo.ts default SITE_URL must be https://pdfnext.barakwebsoft.com"
);

const seoTitles = [...seoSrc.matchAll(/seoTitle:\s*"([^"]+)"/g)].map((m) => m[1]);
const seoDescriptions = [...seoSrc.matchAll(/metaDescription:\s*\n?\s*"([^"]+)"/g)].map((m) => m[1]);
const seoH1s = [...seoSrc.matchAll(/h1Title:\s*"([^"]+)"/g)].map((m) => m[1]);
const seoKeywords = [...seoSrc.matchAll(/primaryKeyword:\s*"([^"]+)"/g)].map((m) => m[1]);

for (const slug of toolSlugs) {
  assert.ok(seoSrc.includes(`"${slug}": {`), `Missing TOOL_SEO_PROFILES entry for ${slug}`);
}

assert.equal(new Set(seoTitles).size, seoTitles.length, "Duplicate tool seoTitle detected");
assert.equal(new Set(seoDescriptions).size, seoDescriptions.length, "Duplicate tool metaDescription detected");
assert.equal(new Set(seoH1s).size, seoH1s.length, "Duplicate tool h1Title detected");
assert.equal(new Set(seoKeywords).size, seoKeywords.length, "Duplicate tool primaryKeyword detected");

// 4. Verify resources config has unique slugs, titles, descriptions, and valid primaryToolSlugs
const resourcesSrc = readSrc("src/config/resources.ts");
assert.ok(!/PDFFlow/i.test(resourcesSrc), "resources.ts must not contain PDFFlow branding");

const resSlugs = [...resourcesSrc.matchAll(/slug:\s*"([a-z0-9-]+)"/g)].map((m) => m[1]);
const resTitles = [...resourcesSrc.matchAll(/seoTitle:\s*"([^"]+)"/g)].map((m) => m[1]);
const resDescriptions = [...resourcesSrc.matchAll(/metaDescription:\s*\n?\s*"([^"]+)"/g)].map((m) => m[1]);
const resPrimaryTools = [...resourcesSrc.matchAll(/primaryToolSlug:\s*"([a-z0-9-]+)"/g)].map((m) => m[1]);

assert.equal(resSlugs.length, 8, `Expected 8 resource articles, found ${resSlugs.length}`);
assert.equal(new Set(resSlugs).size, resSlugs.length, "Duplicate resource slug detected");
assert.equal(new Set(resTitles).size, resTitles.length, "Duplicate resource seoTitle detected");
assert.equal(new Set(resDescriptions).size, resDescriptions.length, "Duplicate resource metaDescription detected");
for (const toolSlug of resPrimaryTools) {
  assert.ok(toolSlugs.includes(toolSlug), `Resource references unknown primaryToolSlug: ${toolSlug}`);
}

// 5. Verify Footer credit and link
const footerSrc = readSrc("src/components/layout/Footer.tsx");
assert.ok(footerSrc.includes("Developed with 🫀 by"), "Footer missing Barak Websoft credit");
assert.ok(footerSrc.includes("https://barakwebsoft.com"), "Footer missing https://barakwebsoft.com link");
assert.ok(!/PDFFlow/i.test(footerSrc), "Footer must not contain PDFFlow branding");

console.log(`SEO & Branding verification passed: ${toolSlugs.length} tools, ${resSlugs.length} articles, ${requiredSvgs.length} SVG assets.`);
