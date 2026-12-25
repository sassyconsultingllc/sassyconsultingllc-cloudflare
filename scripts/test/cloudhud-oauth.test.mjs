// Copyright (c) 2026 Shane Smith / Sassy Consulting LLC. All rights reserved.
// Proprietary source. This notice is Copyright Management Information (17 U.S.C. 1202); removal or alteration prohibited.
//
// node --test scripts/test/cloudhud-oauth.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { appLink, CLOUDHUD_CALLBACK_PATH, handleCloudHudCallback } from "../../src/cloudhud-oauth.js";

const at = (query) => new URL(`https://sassyconsultingllc.com${CLOUDHUD_CALLBACK_PATH}?${query}`);

test("passes the OAuth response to the app unchanged, and nothing else", () => {
  const link = appLink(at("code=a%2Bb%2F%3D&state=s-_1&iss=https%3A%2F%2Fdash.cloudflare.com&next=https://evil.example").searchParams);
  assert.ok(link.startsWith("cfadmin://oauth/callback?"));
  assert.deepEqual(Object.fromEntries(new URL(link).searchParams), {
    code: "a+b/=", state: "s-_1", iss: "https://dash.cloudflare.com",
  });
});

test("passes a refusal on, so the app can say so", () => {
  assert.match(appLink(at("error=access_denied&state=s").searchParams), /error=access_denied/);
});

test("refuses anything that is not an OAuth response", () => {
  for (const q of ["", "code=c", "state=s", "code=c&code=d&state=s", `code=${"x".repeat(5000)}&state=s`]) {
    assert.equal(appLink(at(q).searchParams), null, q.slice(0, 30));
    assert.equal(handleCloudHudCallback(at(q), "GET").status, 400);
  }
});

test("cannot be used to inject markup", async () => {
  const evil = encodeURIComponent(`"><script>alert(1)</script><a href='javascript:alert(1)`);
  const html = await handleCloudHudCallback(at(`code=${evil}&state=${evil}`), "GET").text();
  assert.equal(html.match(/<script/g).length, 1);
  assert.equal(html.match(/<a /g).length, 1);
  assert.doesNotMatch(html, /alert\(1\)<\/script>|href='javascript:/);
});

test("is never cached, never leaks the code by referrer, and runs one nonced script", async () => {
  const a = handleCloudHudCallback(at("code=c&state=s"), "GET");
  const b = handleCloudHudCallback(at("code=c&state=s"), "GET");
  assert.equal(a.headers.get("Cache-Control"), "no-store");
  assert.equal(a.headers.get("Referrer-Policy"), "no-referrer");
  const csp = a.headers.get("Content-Security-Policy");
  assert.match(csp, /default-src 'none'/);
  assert.doesNotMatch(csp, /unsafe/);
  assert.notEqual(csp, b.headers.get("Content-Security-Policy"));
  const nonce = csp.match(/script-src 'nonce-([^']+)'/)[1];
  assert.ok((await a.text()).includes(`<script nonce="${nonce}">`));
  assert.equal(await handleCloudHudCallback(at("code=c&state=s"), "HEAD").text(), "");
});
