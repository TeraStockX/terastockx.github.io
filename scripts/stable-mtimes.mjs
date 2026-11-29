// Gives every file of the site a modification time worked out from its content, before it is published.
// GitHub Pages names a file's version (its ETag) after its modification time and size; the files of every
// run are new, so without this a browser downloads even an unchanged file again after each update (every
// five minutes during the US session). With it an unchanged file keeps its ETag and the browser's copy stays
// valid: code, styles and the company list come from the browser's cache until they change.
// Usage: node scripts/stable-mtimes.mjs [dir]
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, utimesSync, statSync } from "node:fs";
import { join } from "node:path";

const root = process.argv[2] || ".";
const SKIP = new Set([".git", "node_modules", ".github"]);
let n = 0;
function walk(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(e.name)) continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.isFile()) {
      const h = createHash("sha1").update(readFileSync(p)).digest();
      // A moment between 2001 and 2017, from the content: in the past, and the same for the same content.
      const t = 1e9 + (h.readUInt32BE(0) % 5e8);
      utimesSync(p, t, t);
      n++;
    }
  }
}
walk(root);
console.log(`stable modification times: ${n} files`);
