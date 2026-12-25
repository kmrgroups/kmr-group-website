// Speed guard. Runs before every build of the website (package.json "build"); when it finds something that would make the KMR apps slow, the update stops
// and the version that is live now stays live.
//   node scripts/speed-guard.mjs            check only
//   node scripts/speed-guard.mjs --stamp    check, then give every app file its own version (?v=<fingerprint>) so browsers keep it and never ask again until it changes (build servers only)
//   node scripts/speed-guard.mjs --budget   accept the sizes as they are now (after a wanted bigger page)
import { readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), ".."), IT = join(ROOT, "public/it"), APPS = join(IT, "apps"), BUDGET = join(ROOT, "scripts/speed-budget.json");
const read = (f) => readFileSync(f, "utf8"), pages = readdirSync(IT).filter((f) => f.endsWith(".html")), files = readdirSync(APPS).filter((f) => f.endsWith(".js"));
const bad = [], REF = /(["'`])(\/it\/apps\/([a-z0-9-]+\.js))(\?v=[^"'`]*)?\1/g;
const src = Object.fromEntries(files.map((f) => [f, read(join(APPS, f))])), html = Object.fromEntries(pages.map((f) => [f, read(join(IT, f))]));

// 1. how much a page makes the browser read before it can work
const size = (f) => { const own = new Set([...html[f].matchAll(/<script[^>]+src="\/it\/apps\/([a-z0-9-]+\.js)/g)].map((m) => m[1])); return Math.round((Buffer.byteLength(html[f]) + [...own].reduce((s, x) => s + (src[x] ? Buffer.byteLength(src[x]) : 0), 0)) / 1024); };
const now = Object.fromEntries(pages.map((f) => [f, size(f)]));
if (process.argv.includes("--budget")) { writeFileSync(BUDGET, JSON.stringify(now, null, 1) + "\n"); console.log("speed budget written for", pages.length, "pages"); process.exit(0); }
const budget = existsSync(BUDGET) ? JSON.parse(read(BUDGET)) : {};
for (const f of pages) { const b = budget[f]; const max = b === undefined ? 400 : Math.max(b * 1.15, b + 40); if (now[f] > max) bad.push(`${f} grew to ${now[f]} KB (allowed ${Math.round(max)} KB). Load the new part only when its screen opens, or accept it with: node scripts/speed-guard.mjs --budget`); }

// 2. files that are asked for but do not exist, and scripts from other sites that hold up the page
for (const [f, t] of [...Object.entries(html), ...Object.entries(src)]) for (const m of t.matchAll(REF)) if (!src[m[3]]) bad.push(`${f} asks for ${m[2]}, which does not exist`);

// 3. background helpers (service workers): only the notification one may sit on all pages, and it must not touch page loading
for (const [f, t] of [...Object.entries(html), ...Object.entries(src)]) for (const m of t.matchAll(/serviceWorker\.register\(\s*["']([^"']+)["']\s*(?:,\s*\{\s*scope:\s*["']([^"']+)["'])?/g)) if ((m[2] === "/it/" || m[2] === "/" || (!m[2] && /^\/it\/[^/]+$/.test(m[1]))) && m[1] !== "/it/tsk-sw.js") bad.push(`${f} puts the helper ${m[1]} on every KMR page. Give it the scope of its own page`);
if (/addEventListener\(["']fetch/.test(read(join(IT, "tsk-sw.js")))) bad.push("tsk-sw.js must not handle page loading (fetch)");

// 4. the shared store that keeps a screen's data for one minute: it must be there and hold only functions that read
const keep = (src["qp-core.js"].match(/const KEEP = new Set\("([^"]+)"/) || [])[1];
if (!keep) bad.push("qp-core.js: the one-minute store (KEEP) is missing, so every tab click would download everything again");
else for (const k of keep.split(" ")) if (/(save|set|push|flush|delete|status|cancel|close|issue|import|sample|mail|send|_v$)/.test(k)) bad.push(`qp-core.js keeps kmr_${k}, which looks like it saves something`);

// 5. server place: next to the database (Singapore)
const vj = join(ROOT, "vercel.json"); if (!existsSync(vj) || !/"sin1"/.test(read(vj))) bad.push("vercel.json must keep the servers next to the database (region sin1)");

if (bad.length) { console.error("\nSPEED GUARD: this update would make the apps slower or break them:\n - " + bad.join("\n - ") + "\n"); process.exit(1); }
console.log("speed guard: ok,", pages.length, "pages checked");

if (process.argv.includes("--stamp")) {
  if (!process.env.VERCEL && !process.env.CI && !process.argv.includes("--force")) { console.log("not a build server: files left as they are"); process.exit(0); }
  // the fingerprint of a file includes the files it loads itself, so a change deep inside also gives a new version
  const memo = {}; const fp = (f, seen = []) => { if (memo[f]) return memo[f]; if (seen.includes(f)) return ""; const h = createHash("sha256").update(src[f]); for (const x of [...new Set([...src[f].matchAll(REF)].map((m) => m[3]))].sort()) if (x !== f && src[x]) h.update(fp(x, [...seen, f])); const v = h.digest("hex").slice(0, 10); if (!seen.length) memo[f] = v; return v; };
  const v = Object.fromEntries(files.map((f) => [f, fp(f)])), stamp = (t) => t.replace(REF, (_, q, p, f) => q + p + "?v=" + v[f] + q); let n = 0;
  for (const f of files) { const t = stamp(src[f]); if (t !== src[f]) { writeFileSync(join(APPS, f), t); n++; } }
  const DB = "https://dehlcusptkzfhqvpfyjh.supabase.co", pre = `<link rel="preconnect" href="${DB}" crossorigin><link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>`;
  for (const f of pages) { let t = stamp(html[f]); if (/\/it\/apps\/(qp-core|portal|sso)\.js/.test(t) && !t.includes('rel="preconnect" href="' + DB)) t = t.replace(/<head>/i, (m) => m + '<meta charset="utf-8">' + pre); if (t !== html[f]) { writeFileSync(join(IT, f), t); n++; } }
  console.log("versions given:", n, "files");
}
