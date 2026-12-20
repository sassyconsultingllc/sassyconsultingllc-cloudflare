// Copyright (c) 2026 Shane Smith / Sassy Consulting LLC. All rights reserved.
// Proprietary source. This notice is Copyright Management Information (17 U.S.C. 1202); removal or alteration prohibited.
// Pure licensing helpers for the store webhook (unit-tested in scripts/test).

/** A MINTING-<ref>@<ms> claim older than this belongs to a dead isolate. */
export const MINTING_STALE_MS = 10 * 60 * 1000;

export function mintingClaimIsStale(licenseKey, nowMs) {
  const m = /^MINTING-.+@(\d{10,16})$/.exec(licenseKey || "");
  // Legacy claims without a timestamp predate this fix and are all stale.
  if (!m) return /^MINTING-[0-9a-f-]{36}$/.test(licenseKey || "");
  return nowMs - Number(m[1]) > MINTING_STALE_MS;
}

/** Products whose app activates only against a key minted by its own service. */
export function productNeedsIssuedKey(product) {
  return product === "sassy-talk" ||
    product === "winforensics" || product === "winforensics-tech" ||
    product.startsWith("mcp-") || product === "sector-scope";
}

