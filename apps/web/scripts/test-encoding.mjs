import fs from "node:fs";
import path from "node:path";

const ROOTS = ["src", "../api/app"];
const EXTS = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".css", ".py", ".json"]);
const SKIP_DIRS = new Set(["node_modules", ".next", ".venv", "__pycache__", ".git", "storage"]);

// Common UTF-8-as-Windows-1252 mojibake sequences
const MOJIBAKE_RE =
  /â€|â‚¹|âœ|âš|â†|â‡|â–|â—|â˜|â™|â„¢|âˆ’|â‰|Ã¢|Ã—|Â·|Â°|Â©|Â®|Â¹|Â |ðŸ|ï¸|\uFFFD/;

const failures = [];

function walk(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full);
    } else if (EXTS.has(path.extname(entry.name))) {
      const content = fs.readFileSync(full, "utf8");
      const lines = content.split(/\r?\n/);
      lines.forEach((line, idx) => {
        if (MOJIBAKE_RE.test(line)) {
          failures.push(`${full}:${idx + 1}: ${line.trim().slice(0, 120)}`);
        }
      });
    }
  }
}

for (const root of ROOTS) {
  walk(path.resolve(process.cwd(), root));
}

if (failures.length > 0) {
  console.error(`Encoding check FAILED (${failures.length} issues):`);
  for (const f of failures) console.error(`  ${f}`);
  process.exit(1);
}

console.log("Encoding check PASSED: 0 mojibake sequences found.");
