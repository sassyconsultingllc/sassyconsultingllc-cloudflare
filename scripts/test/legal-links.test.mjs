// Copyright (c) 2026 Shane Smith / Sassy Consulting LLC. All rights reserved.
// Proprietary source. This notice is Copyright Management Information (17 U.S.C. 1202); removal or alteration prohibited.
//
// Every product's agreement and privacy policy has to be reachable from every
// page, and no link on the site may lead nowhere. Links to the company page
// once pointed at "/#products", which stopped existing when the site root
// became the browser page; nothing noticed.
//
// node --test scripts/test/legal-links.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const PUBLIC = fileURLToPath(new URL("../../public/", import.meta.url));

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (name === "_DELETE_" || name === "vendor") continue;
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else if (name.endsWith(".html")) out.push(full);
  }
  return out;
}

const pages = walk(PUBLIC).map((file) => ({
  rel: relative(PUBLIC, file).split(sep).join("/"),
  html: readFileSync(file, "utf8"),
}));
const page = (rel) => pages.find((p) => p.rel === rel);

// Paths the Worker answers itself (src/worker.js), and the file behind each
// where there is one. The site root is browser.html; index.html is /company.
const WORKER = new Map([
  ["/", "browser.html"],
  ["/company", "index.html"],
  ["/donate", null],
  ["/.well-known/security.txt", null],
  ["/sassymcp", null],
  // Kept in R2 (bucket PRIVACY), not in this repository.
  ["/privacy/tuner/", null],
  ["/privacy/tuner/terms.html", null],
]);

// A site path -> the public/ file that serves it, null for a Worker-only
// path, undefined when nothing serves it.
function resolve(path) {
  if (WORKER.has(path)) return WORKER.get(path);
  const clean = path.replace(/^\//, "");
  const tries = path.endsWith("/")
    ? [`${clean}index.html`]
    : [clean, `${clean}.html`, `${clean}/index.html`];
  for (const t of tries) {
    if (t && existsSync(join(PUBLIC, t)) && statSync(join(PUBLIC, t)).isFile()) return t;
  }
  return undefined;
}

const hrefs = (html) => [...html.matchAll(/<a\b[^>]*\bhref="([^"]*)"/g)].map((m) => m[1]);
const hasId = (html, id) => new RegExp(`\\bid="${id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`).test(html);

test("every link inside the site leads to a page, and every #part exists", () => {
  const broken = [];
  for (const p of pages) {
    for (const href of hrefs(p.html)) {
      if (!href.startsWith("/") || href.startsWith("//")) continue;
      if (href.startsWith("/api/") || href.startsWith("/download/")) continue;
      const [pathAndQuery, hash] = href.split("#");
      const path = pathAndQuery.split("?")[0];
      const target = resolve(path);
      if (target === undefined) { broken.push(`${p.rel}: ${href}`); continue; }
      if (hash && target && target.endsWith(".html") && !hasId(page(target)?.html ?? readFileSync(join(PUBLIC, target), "utf8"), hash)) {
        broken.push(`${p.rel}: ${href} (no id="${hash}" in ${target})`);
      }
    }
  }
  assert.deepEqual(broken, []);
});

test("a link on the same page to a #part finds it", () => {
  const broken = [];
  for (const p of pages) {
    for (const href of hrefs(p.html)) {
      if (!href.startsWith("#") || href.length < 2) continue;
      if (!hasId(p.html, href.slice(1))) broken.push(`${p.rel}: ${href}`);
    }
  }
  assert.deepEqual(broken, []);
});

test("every page links to the privacy policies or the agreements", () => {
  const STUBS = new Set(["browser-info.html", "privacy-policy.html"]); // redirects
  const without = pages
    .filter((p) => !STUBS.has(p.rel))
    .filter((p) => !hrefs(p.html).some((h) => /^\/(privacy|terms|eula|browser-eula)\b/.test(h)))
    .map((p) => p.rel);
  assert.deepEqual(without, []);
});

test("the Terms Center names an agreement and a privacy policy for every product", () => {
  const PRODUCTS = [
    "Sassy Browser", "SassyMCP", "WinForensics-Pro", "SectorScope", "Sassy-Talk",
    "Foodie Finder", "Rebel Tuner", "Cloudflare Admin", "Website Creator", "My Best Sites",
  ];
  const html = page("terms.html").html;
  const rows = [...html.matchAll(/<tr><th scope="row">([^<]+)<\/th><td>(.*?)<\/td><td>(.*?)<\/td><\/tr>/g)];
  const byName = new Map(rows.map((m) => [m[1], { agreement: m[2], privacy: m[3] }]));
  for (const name of PRODUCTS) {
    const row = byName.get(name);
    assert.ok(row, `${name} is not in the table`);
    assert.ok(row.agreement.trim() && row.privacy.trim(), `${name} has an empty cell`);
  }
  // A product that is on sale or can be downloaded needs links, not words.
  for (const name of PRODUCTS.filter((n) => n !== "Website Creator")) {
    const row = byName.get(name);
    assert.match(row.agreement, /<a href=/, `${name}: agreement`);
    assert.match(row.privacy, /<a href=/, `${name}: privacy`);
  }
});

test("the Privacy Center links every privacy policy the site has", () => {
  const html = page("privacy.html").html;
  const own = pages.filter((p) => /^privacy\/[^/]+\/index\.html$/.test(p.rel)).map((p) => `/${p.rel.replace(/index\.html$/, "")}`);
  for (const path of [...own, "/privacy/tuner/"]) assert.ok(hrefs(html).includes(path), `${path} is not linked`);
});
