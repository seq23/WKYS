#!/usr/bin/env node
// READ GATE for paid test runs. Her ruling, 5 Dec 2026, after $19.50 went on rounds that each found one problem:
// "this is a HUGE FUCK UP ... needs to be enshrined in our rules and code". No paid run starts until a person has read
// EVERY output of the previous paid batch (each Blueprint, each failed run) and every finding is fixed in one commit
// that this checkout contains.
//
// A batch is one folder of runs on one candidate: <root>/<batch>/<run-dir>. The batch being written now is the parent
// of this run's evidence dir; the previous batch is the newest OTHER folder under <root> with any output. It must hold
// READ.md with:
//   READ <file> — findings: <n>        one line per blueprint-*.md and per failed run's .log in that batch
//   FIXED IN <sha>                     a commit this checkout contains (git merge-base --is-ancestor), or
//   NO FINDINGS                        only when every READ line says findings: 0
//   BUYER READ <id> — pages: <n> — worth $1,500: yes|no — <why, as the buyer>
//                                      one per blueprint-<id>.md, written after opening the RENDERED blueprint-<id>.pdf
//                                      beside it (the acceptance run saves it; scripts/e2e/render-blueprint-pdf.mjs makes
//                                      it for older runs). n must be the PDF's real page count and READ.md newer than the
//                                      PDF; a "no" needs a FIXED IN line. Coordinator's order 5 Dec 2026: every paid batch
//                                      passed on correctness while nobody looked at the PDF as a $1,500 buyer would.
// Usage: node scripts/e2e/read-gate.mjs <evidence-dir> [<repo>]   exit 0 = may run; exit 2 = NAMED STOP.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { execFileSync } from "node:child_process";

export function batchOutputs(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) for (const f of readdirSync(p)) { if (/^blueprint-.*\.md$/.test(f)) out.push(f); }
    else if (name.endsWith(".log") && /^(FAILED|NAMED STOP)/m.test(readFileSync(p, "utf8"))) out.push(name);
  }
  return out.sort();
}

// blueprint-<id>.md files of a batch, with the run folder each sits in.
export function batchBlueprints(dir) {
  const out = [];
  for (const name of readdirSync(dir)) { const p = join(dir, name); if (statSync(p).isDirectory()) for (const f of readdirSync(p)) if (/^blueprint-.*\.md$/.test(f)) out.push({ id: f.slice(10, -3), dir: p }); }
  return out;
}
export const pdfPageCount = (buf) => (Buffer.from(buf).toString("latin1").match(/\/Type \/Page\b(?!s)/g) || []).length;
const BUYER = /^BUYER READ (\S+) — pages: (\d+) — worth \$1,500: (yes|no) — (\S.{9,})$/gm;

export function previousBatch(root, current) {
  if (!existsSync(root)) return null;
  const dirs = readdirSync(root).map((n) => join(root, n))
    .filter((p) => p !== current && statSync(p).isDirectory() && batchOutputs(p).length)
    .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
  return dirs[0] ?? null;
}

/** Returns null when the gate passes, else the reason. isAncestor(sha) says whether this checkout holds the fix. */
export function readGate({ root, current, isAncestor }) {
  const prev = previousBatch(root, current);
  if (!prev) return null;
  const outputs = batchOutputs(prev);
  const readme = join(prev, "READ.md");
  if (!existsSync(readme)) return `${basename(prev)} has ${outputs.length} output(s) and no READ.md: read every one before paying for another run`;
  const text = readFileSync(readme, "utf8");
  const read = new Map([...text.matchAll(/^READ (\S+) — findings: (\d+)\s*$/gm)].map((m) => [m[1], Number(m[2])]));
  const unread = outputs.filter((o) => !read.has(o));
  if (unread.length) return `${basename(prev)}/READ.md does not list: ${unread.join(", ")}`;
  const total = [...read.values()].reduce((a, b) => a + b, 0);
  const fixed = /^FIXED IN ([0-9a-f]{7,40})\s*$/m.exec(text)?.[1];
  const noFindings = /^NO FINDINGS\s*$/m.test(text);
  if (!fixed && !noFindings) return `${basename(prev)}/READ.md has ${total} finding(s) and no FIXED IN <sha> line`;
  if (!fixed && total !== 0) return `${basename(prev)}/READ.md says NO FINDINGS but lists ${total}`;
  const buyer = new Map([...text.matchAll(BUYER)].map((m) => [m[1], { pages: Number(m[2]), worth: m[3] }]));
  for (const { id, dir } of batchBlueprints(prev)) {
    const pdf = join(dir, `blueprint-${id}.pdf`);
    if (!existsSync(pdf)) return `${basename(prev)}/${basename(dir)} has no rendered blueprint-${id}.pdf: run node scripts/e2e/render-blueprint-pdf.mjs ${dir}, open it, then write its BUYER READ line`;
    const line = buyer.get(id);
    if (!line) return `${basename(prev)}/READ.md has no "BUYER READ ${id} — pages: N — worth $1,500: yes|no — <why>" line: open the rendered PDF as the buyer`;
    const pages = pdfPageCount(readFileSync(pdf));
    if (line.pages !== pages) return `BUYER READ ${id} says ${line.pages} pages; the rendered PDF has ${pages}: open the PDF itself`;
    if (statSync(readme).mtimeMs < statSync(pdf).mtimeMs) return `${basename(prev)}/READ.md is older than blueprint-${id}.pdf: read the rendered PDF, then write the line`;
    if (line.worth === "no" && !fixed) return `BUYER READ ${id} says not worth $1,500 and READ.md has no FIXED IN <sha> line`;
  }
  if (fixed && !isAncestor(fixed)) return `${basename(prev)}'s fixes are in ${fixed}, which this checkout does not contain`;
  return null;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const evidence = process.argv[2];
  const repo = process.argv[3] ?? process.cwd();
  if (!evidence) { console.error("usage: read-gate.mjs <evidence-dir> [<repo>]"); process.exit(2); }
  const current = dirname(evidence);
  const isAncestor = (sha) => { try { execFileSync("git", ["-C", repo, "merge-base", "--is-ancestor", sha, "HEAD"]); return true; } catch { return false; } };
  const why = readGate({ root: dirname(current), current, isAncestor });
  if (why) { console.error(`NAMED STOP PRIOR_OUTPUT_NOT_READ: ${why}`); process.exit(2); }
  console.log("read gate: the previous paid batch was read in full and its fixes are in this checkout");
}
