// Copyright (c) 2026 Shane Smith / Sassy Consulting LLC. All rights reserved.
// Proprietary source. This notice is Copyright Management Information (17 U.S.C. 1202); removal or alteration prohibited.
//
// node --test scripts/test/security.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  htmlCsp, makeNonce, parseReports, scrubUrl, securityTxt, SECURITY_TXT_EXPIRES,
} from "../../src/security.js";

const PUBLIC = fileURLToPath(new URL("../../public", import.meta.url));

function htmlFiles(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (name === "dataroom") continue; // never served (.assetsignore)
    if (statSync(p).isDirectory()) htmlFiles(p, out);
    else if (name.endsWith(".html")) out.push(p);
  }
  return out;
}

test("nonce is 128-bit base64 and unique", () => {
  const a = makeNonce(), b = makeNonce();
  assert.match(a, /^[A-Za-z0-9+/]{22}==$/);
  assert.notEqual(a, b);
});

test("CSP is strict: nonce + strict-dynamic, no unsafe-eval, locked framing", () => {
  const csp = htmlCsp("abc");
  assert.match(csp, /script-src 'nonce-abc' 'strict-dynamic'/);
  assert.match(csp, /script-src-attr 'none'/);
  assert.match(csp, /object-src 'none'/);
  assert.match(csp, /base-uri 'none'/);
  assert.match(csp, /frame-ancestors 'none'/);
  assert.doesNotMatch(csp, /unsafe-eval/);
});

test("no served page relies on inline handlers or javascript: URLs", () => {
  const offenders = [];
  // Attribute position only: whitespace then on<event>= inside a tag.
  const handler = /<[a-z][^>]*\son[a-z]+\s*=/i;
  for (const f of htmlFiles(PUBLIC)) {
    const html = readFileSync(f, "utf8");
    if (handler.test(html) || /=\s*\\?["']?\s*javascript:/i.test(html)) offenders.push(f.slice(PUBLIC.length));
  }
  assert.deepEqual(offenders, [], "these pages would break under the nonce CSP");
});

test("security.txt is RFC 9116 shaped and not about to lapse", () => {
  const txt = securityTxt("https://sassyconsultingllc.com");
  assert.match(txt, /^Contact: mailto:/m);
  assert.match(txt, /^Expires: \d{4}-\d{2}-\d{2}T/m);
  assert.match(txt, /^Canonical: https:\/\/sassyconsultingllc\.com\/\.well-known\/security\.txt$/m);
  const exp = Date.parse(SECURITY_TXT_EXPIRES);
  const day = 86_400_000;
  assert.ok(exp - Date.now() > 30 * day, "security.txt Expires is within 30 days: review the contact and bump SECURITY_TXT_EXPIRES");
  assert.ok(exp - Date.now() < 366 * day, "RFC 9116: Expires should be less than a year out");
});

test("legacy csp-report is parsed and scrubbed", () => {
  const body = JSON.stringify({ "csp-report": {
    "document-uri": "https://sassyconsultingllc.com/store?email=a@b.c",
    "effective-directive": "script-src-elem",
    "blocked-uri": "https://evil.example/x.js?token=secret",
  } });
  const [r] = parseReports("application/csp-report", body);
  assert.equal(r.directive, "script-src-elem");
  assert.equal(r.blocked, "https://evil.example/x.js");
  assert.equal(r.page, "https://sassyconsultingllc.com/store");
});

test("reports+json batches are parsed, capped, and keywords kept", () => {
  const one = { type: "csp-violation", url: "https://sassyconsultingllc.com/", body: { effectiveDirective: "script-src-elem", blockedURL: "inline", documentURL: "https://sassyconsultingllc.com/", disposition: "enforce" } };
  const out = parseReports("application/reports+json", JSON.stringify(Array(50).fill(one)));
  assert.equal(out.length, 20);
  assert.equal(out[0].blocked, "inline");
  assert.deepEqual(parseReports("application/reports+json", "{not json"), []);
});

test("scrubUrl drops query, fragment, and data payloads", () => {
  assert.equal(scrubUrl("https://a.example/p?q=1#f"), "https://a.example/p");
  assert.equal(scrubUrl("data:text/javascript,alert(1)"), "data:");
  assert.equal(scrubUrl("eval"), "eval");
});
