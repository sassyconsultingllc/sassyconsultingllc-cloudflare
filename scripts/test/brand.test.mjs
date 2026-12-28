// Copyright (c) 2026 Shane Smith / Sassy Consulting LLC. All rights reserved.
// Proprietary source. This notice is Copyright Management Information (17 U.S.C. 1202); removal or alteration prohibited.
//
// node --test scripts/test/brand.test.mjs
// Every page carries the same icon set, and every brand asset it names exists.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const PUBLIC = fileURLToPath(new URL("../../public", import.meta.url));
const SITE = "https://sassyconsultingllc.com";
const ICON_LINKS = [
  '<link rel="icon" href="/favicon.ico" sizes="48x48">',
  '<link rel="icon" href="/favicon.svg" type="image/svg+xml">',
  '<link rel="apple-touch-icon" href="/apple-touch-icon.png">',
  '<link rel="manifest" href="/site.webmanifest">',
];

function htmlFiles(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (name === "dataroom") continue; // never served (.assetsignore)
    if (statSync(p).isDirectory()) htmlFiles(p, out);
    else if (name.endsWith(".html")) out.push(p);
  }
  return out;
}

const pages = htmlFiles(PUBLIC).map((p) => [p.slice(PUBLIC.length), readFileSync(p, "utf8")]);

function pngSize(file) {
  const b = readFileSync(file);
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}

test("every page links the one icon set", () => {
  for (const [name, html] of pages) {
    const found = html.match(/<link rel="(?:icon|apple-touch-icon|manifest)"[^>]*>/g) || [];
    assert.deepEqual(found, ICON_LINKS, name);
  }
});

test("icon, logo and share-image URLs resolve to files", () => {
  for (const [name, html] of pages) {
    const urls = [
      ...[...html.matchAll(/(?:og:image(?::secure_url)?|twitter:image)" content="([^"]+)"/g)].map((m) => m[1].replace(SITE, "")),
      ...[...html.matchAll(/(?:href|src)="(\/(?:brand\/[^"]+|favicon[^"]*|apple-touch-icon\.png|site\.webmanifest))"/g)].map((m) => m[1]),
      ...[...html.matchAll(/"(?:url|image)": "https:\/\/sassyconsultingllc\.com(\/[^"]+\.(?:png|jpg|svg))"/g)].map((m) => m[1]),
    ];
    for (const u of urls) assert.ok(existsSync(join(PUBLIC, u)), `${name}: ${u}`);
  }
});

test("share images are 1200x630 and manifest icons match their declared size", () => {
  for (const f of readdirSync(join(PUBLIC, "brand")).filter((n) => n.startsWith("og-"))) {
    assert.deepEqual(pngSize(join(PUBLIC, "brand", f)), [1200, 630], f);
  }
  const manifest = JSON.parse(readFileSync(join(PUBLIC, "site.webmanifest"), "utf8"));
  assert.ok(manifest.name);
  for (const icon of manifest.icons) {
    assert.equal(pngSize(join(PUBLIC, icon.src)).join("x"), icon.sizes, icon.src);
  }
});

test("shipped logo SVGs are inert: no script, links or embedded metadata", () => {
  for (const f of ["favicon.svg", "brand/sassy-mark-white.svg"]) {
    assert.doesNotMatch(readFileSync(join(PUBLIC, f), "utf8"), /<script|<foreignObject|<metadata|href=|\son\w+=/i, f);
  }
});
