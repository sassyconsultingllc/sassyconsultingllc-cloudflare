// Copyright (c) 2026 Shane Smith / Sassy Consulting LLC. All rights reserved.
// Proprietary source. This notice is Copyright Management Information (17 U.S.C. 1202); removal or alteration prohibited.
import { test } from "node:test";
import assert from "node:assert/strict";
import { MINTING_STALE_MS, mintingClaimIsStale, productNeedsIssuedKey } from "../../src/licensing.js";

const REF = "0b8f3c2e-1d4a-4f6b-9a7c-2e5d8f1a3b6c";

test("a live MINTING claim is not taken over", () => {
  const now = 1_766_000_000_000;
  assert.equal(mintingClaimIsStale(`MINTING-${REF}@${now - 30_000}`, now), false);
});

test("a dead MINTING claim is reclaimable (WEB-001)", () => {
  const now = 1_766_000_000_000;
  assert.equal(mintingClaimIsStale(`MINTING-${REF}@${now - MINTING_STALE_MS - 1}`, now), true);
  assert.equal(mintingClaimIsStale(`MINTING-${REF}`, now), true, "pre-fix claim");
});

test("real keys and PENDING rows are never treated as stale claims", () => {
  const now = 1_766_000_000_000;
  for (const k of [`PENDING-${REF}`, "SASSY-SASS-AAAA-BBBB-CCCC", "WFP-123", "", null, `MINTING-x@abc`]) {
    assert.equal(mintingClaimIsStale(k, now), false, String(k));
  }
});

test("apps with their own license service never get a website key (WEB-002)", () => {
  for (const p of ["sassy-talk", "winforensics", "winforensics-tech", "mcp-pro", "sector-scope"]) {
    assert.equal(productNeedsIssuedKey(p), true, p);
  }
  assert.equal(productNeedsIssuedKey("sassy-browser"), false);
});
