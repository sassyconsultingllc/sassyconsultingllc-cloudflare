// Copyright (c) 2026 Shane Smith / Sassy Consulting LLC. All rights reserved.
// Proprietary source. This notice is Copyright Management Information (17 U.S.C. 1202); removal or alteration prohibited.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { clip, limitFor, NDA_DOC_HASH } from "../../src/forms.js";

const at = (p) => new URL(`../../${p}`, import.meta.url);

test("a signed NDA records the hash of the document that is served", () => {
  const served = createHash("sha256").update(readFileSync(at("public/nda-document.pdf"))).digest("hex");
  assert.equal(NDA_DOC_HASH, served, "public/nda-document.pdf changed: update NDA_DOC_HASH in src/forms.js");
});

test("every endpoint that writes, mails or pays is limited", () => {
  const worker = readFileSync(at("src/worker.js"), "utf8");
  // Limited in their own handlers, or signed by the caller.
  const elsewhere = new Set(["/api/csp-report", "/api/webhook", "/api/validate"]);
  const posts = [...worker.matchAll(/path === "(\/api\/[^"]+)" && method === "POST"/g)].map((m) => m[1]);
  assert.ok(posts.length >= 8, `found ${posts.length}`);
  for (const p of posts) assert.ok(limitFor(p) || elsewhere.has(p), `${p} has no limit`);
  assert.equal(limitFor("/api/webhook"), null, "Lemon Squeezy retries must get through");
  assert.equal(limitFor("constructor"), null);
});

test("what visitors send is cut to size, and only text counts", () => {
  assert.equal(clip("x".repeat(10), 4), "xxxx");
  for (const v of [null, undefined, 5, {}, ["a"]]) assert.equal(clip(v, 4), "");
});
