// Copyright (c) 2026 Shane Smith / Sassy Consulting LLC. All rights reserved.
// Proprietary source. This notice is Copyright Management Information (17 U.S.C. 1202); removal or alteration prohibited.
//
// node --test scripts/test/browser-release.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FILES, stampSoftware } from "../../src/browser-release.js";

const page = (name) => readFileSync(new URL(`../../public/${name}`, import.meta.url), "utf8");

/** An R2 bucket of name -> text; equal text has an equal etag, as in R2. */
function bucket(files) {
  const obj = (key) => key in files ? {
    key, size: files[key].length, etag: `e-${files[key]}`, uploaded: new Date("2026-12-28T00:00:00Z"),
    text: async () => files[key], arrayBuffer: async () => new TextEncoder().encode(files[key]).buffer,
  } : null;
  return {
    head: async (k) => obj(k), get: async (k) => obj(k),
    list: async () => ({ objects: Object.keys(files).map(obj), truncated: false }),
  };
}
const upload = (names, v, sums = true) => {
  const files = {};
  for (const n of names) { files[FILES[n].key] = `${n} ${v}`; files[FILES[n].named(v)] = `${n} ${v}`; }
  if (sums) files["sassy-browser-SHA256SUMS.txt"] = names.map((n) => `00  ${FILES[n].named(v)}`).join("\n");
  return bucket(files);
};
// The module remembers its answer, so each case gets a module of its own.
let fresh = 0;
const release = async (b) => (await import(`../../src/browser-release.js?${++fresh}`)).getBrowserRelease({ DOWNLOADS: b }, null);

test("every file is found with its version", async () => {
  const d = await release(upload(Object.keys(FILES), "0.17.0"));
  for (const n of Object.keys(FILES)) {
    assert.equal(d[n].available, true, n);
    assert.equal(d[n].version, "0.17.0", n);
    assert.match(d[n].href, /^https:\/\/sassycreates\.sassyconsultingllc\.com\/sassy-browser/);
  }
  assert.equal(d.version, "0.17.0");
  assert.deepEqual(d.drift, []);
});

test("no macOS build: it is not offered, and that is no drift", async () => {
  const d = await release(upload(["windows", "linux"], "0.17.0"));
  assert.equal(d.macos.available, false);
  assert.equal(d.macos.href, undefined);
  assert.deepEqual(d.drift, []);
});

test("an installer is not taken for the program", async () => {
  const d = await release(bucket({ "sassy-browser-setup.exe": "same", "sassy-browser-0.17.0-windows-x86_64.exe": "same" }));
  assert.equal(d.windows_installer.version, null);
});

test("a file missing from the checksums is reported", async () => {
  const files = upload(["windows", "macos"], "0.17.0", false);
  const get = files.get;
  files.get = async (k) => k.endsWith("SUMS.txt") ? { size: 9, uploaded: new Date(), text: async () => `00  ${FILES.windows.named("0.17.0")}` } : get(k);
  const d = await release(files);
  assert.deepEqual(d.checksums.missing, ["macos"]);
});

test("the structured data names what can be downloaded", async () => {
  const node = () => ({ softwareRequirements: "Windows 10", operatingSystem: "Windows 10, Windows 11, Linux" });
  const two = node(), three = node();
  stampSoftware(two, await release(upload(["windows", "linux"], "0.17.0")));
  stampSoftware(three, await release(upload(Object.keys(FILES), "0.17.0")));
  assert.equal(two.downloadUrl.length, 2);
  assert.doesNotMatch(JSON.stringify(two), /macOS/);
  assert.equal(three.downloadUrl.length, 5);
  assert.match(three.operatingSystem, /macOS/);
});

test("pages name only files that exist, and hide what may be missing", () => {
  for (const name of ["browser.html", "coming-soon.html", "index.html"]) {
    const html = page(name);
    for (const [, n] of html.matchAll(/data-sb-(?:href|size|if|unless)="([^"]+)"/g)) assert.ok(FILES[n], `${name}: ${n}`);
    // Without R2 a link to a file that may not exist must stay hidden.
    for (const [tag] of html.matchAll(/<[^>]*data-sb-if=[^>]*>/g)) assert.match(tag, /\bhidden\b/, `${name}: ${tag}`);
    if (html.includes("data-sb-if")) assert.match(html, /\[hidden\]\s*\{\s*display:\s*none\s*!important/, name);
  }
});
