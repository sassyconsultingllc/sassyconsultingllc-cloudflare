// Copyright (c) 2026 Shane Smith / Sassy Consulting LLC. All rights reserved.
// Proprietary source. This notice is Copyright Management Information (17 U.S.C. 1202); removal or alteration prohibited.
//
// Response hardening for HTML pages, the RFC 9116 security.txt, and the
// violation-report sink that the CSP and Integrity-Policy headers point at.
//
// Strict CSP model (per web.dev "strict CSP" and the CSP3 spec):
//   script-src 'nonce-<per-request>' 'strict-dynamic' https: 'unsafe-inline'
// CSP3 browsers honour only the nonce (+ scripts those nonced scripts load);
// 'unsafe-inline' and https: are ignored once a nonce / strict-dynamic is
// present and exist purely as a fallback for pre-CSP3 engines. Inline event
// handlers (onclick=...) and javascript: URLs therefore do not run. Every
// page wires its handlers with addEventListener instead; see
// public/checkout.js for the [data-buy] delegate.
//
// The nonce is stamped onto every <script> by HTMLRewriter at serve time.
// That is safe here because HTML only ever comes from the static asset
// bundle or the PRIVACY R2 bucket, both written by us: no request data is
// ever reflected into markup, so an attacker has no way to get a <script>
// in front of the rewriter.

const REPORT_PATH = "/api/csp-report";
const REPORT_GROUP = "csp-endpoint";

// Pages that embed a third-party iframe which does not opt in to COEP
// (Cloudflare Turnstile on the company page). COEP would blank the widget, so
// these get COOP but not COEP. Keyed by request path.
const NO_COEP_PATHS = new Set(["/company", "/company/", "/index.html"]);

const enc = (bytes) => btoa(String.fromCharCode(...bytes));

/** 128-bit, base64, fresh per response. */
export function makeNonce() {
  return enc(crypto.getRandomValues(new Uint8Array(16)));
}

export function htmlCsp(nonce) {
  return [
    "default-src 'self'",
    `script-src 'nonce-${nonce}' 'strict-dynamic' https: 'unsafe-inline'`,
    "script-src-attr 'none'",
    // Inline style attributes and JS-built <style> elements are pervasive
    // (app.js, glossary.js, every page's markup). Style injection cannot run
    // code under this script policy, so 'unsafe-inline' stays on styles only.
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdnjs.cloudflare.com",
    "font-src 'self' https://fonts.gstatic.com https://cdnjs.cloudflare.com data:",
    "img-src 'self' data: https:",
    "media-src 'self'",
    "connect-src 'self' https://api.lemonsqueezy.com https://app.lemonsqueezy.com https://challenges.cloudflare.com https://api.github.com",
    // 'self' for the NDA page's inline PDF viewer (was blocked before: the
    // old policy listed only third-party frames). Hosted checkouts are served
    // from the store subdomain, not app.*.
    "frame-src 'self' https://sassyconsultingllc.lemonsqueezy.com https://app.lemonsqueezy.com https://challenges.cloudflare.com",
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self' https://sassyconsultingllc.lemonsqueezy.com https://app.lemonsqueezy.com",
    "frame-ancestors 'none'",
    "upgrade-insecure-requests",
    `report-uri ${REPORT_PATH}`,
    `report-to ${REPORT_GROUP}`,
  ].join("; ");
}

// Report-only probe for the next tightening step. Trusted Types would block
// the remaining innerHTML sinks; this measures how many fire in the wild
// before anything is enforced.
// Reporting API only (batched, Chromium is the only Trusted Types engine), so
// a sink that fires per element cannot turn into one POST per violation.
export const HTML_CSP_REPORT_ONLY =
  `require-trusted-types-for 'script'; report-to ${REPORT_GROUP}`;

/**
 * Headers for an HTML document. `path` is the request path, used only to
 * decide COEP. Everything here is set unconditionally (overrides whatever the
 * asset layer sent) because these are policy, not content metadata.
 */
export function htmlSecurityHeaders(headers, { nonce, path, origin }) {
  headers.set("Content-Security-Policy", htmlCsp(nonce));
  headers.set("Content-Security-Policy-Report-Only", HTML_CSP_REPORT_ONLY);
  headers.set("Reporting-Endpoints", `${REPORT_GROUP}="${origin}${REPORT_PATH}"`);
  // Integrity-Policy (Baseline 2026): report any external script loaded
  // without SRI. Report-only until every script tag carries integrity=;
  // Turnstile's api.js is versionless and cannot be pinned, so enforcing
  // would need it dropped or self-hosted first.
  headers.set("Integrity-Policy-Report-Only", `blocked-destinations=(script), endpoints=(${REPORT_GROUP})`);
  headers.set("Cross-Origin-Opener-Policy", "same-origin");
  if (!NO_COEP_PATHS.has(path)) {
    // credentialless, not require-corp: Google Fonts CSS and the Play badge
    // images load no-cors and do not send CORP. With COOP same-origin this
    // makes the page cross-origin isolated in Chromium and Firefox. Safari
    // ignores the value and keeps its default.
    headers.set("Cross-Origin-Embedder-Policy", "credentialless");
  }
  headers.set("Cross-Origin-Resource-Policy", "same-origin");
  // The nonce is per response: never let a shared cache replay one.
  headers.set("Cache-Control", "private, no-cache");
  headers.delete("ETag");
}

/**
 * Same-origin documents we frame ourselves (the NDA PDF). They must be
 * frameable by our own pages only, and carry COEP so a cross-origin-isolated
 * parent may embed them.
 */
export function frameableDocumentHeaders(headers) {
  headers.set("X-Frame-Options", "SAMEORIGIN");
  headers.set("Content-Security-Policy", "frame-ancestors 'self'");
  headers.set("Cross-Origin-Embedder-Policy", "credentialless");
  headers.set("Cross-Origin-Resource-Policy", "same-origin");
}

/** Locked policy for SVG (renders as a document when opened directly). */
export const SVG_CSP = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox";

/** Locked policy for JSON/API bodies: nothing in them may ever render. */
export const API_CSP = "default-src 'none'; frame-ancestors 'none'; sandbox";

/** Stamp the nonce onto every <script> in an HTML response. */
export function nonceScripts(response, nonce) {
  return new HTMLRewriter()
    .on("script", { element(el) { el.setAttribute("nonce", nonce); } })
    .on('link[rel="modulepreload"], link[rel="preload"][as="script"]', {
      element(el) { el.setAttribute("nonce", nonce); },
    })
    .transform(response);
}

// ---- security.txt (RFC 9116) -------------------------------------------------
// Expires must stay under a year out (RFC 9116 s2.5.5). scripts/test/
// security.test.mjs fails CI 30 days before it lapses, which is the reminder
// to review the contact and bump the date.
export const SECURITY_TXT_EXPIRES = "2027-06-15T00:00:00.000Z";

export function securityTxt(origin) {
  return [
    "# Sassy Consulting LLC vulnerability disclosure contact (RFC 9116).",
    "# Covers this site, its APIs, and our shipped software (WinForensics-Pro,",
    "# SectorScope, Sassy Browser, SassyMCP, Sassy-Talk).",
    "Contact: mailto:info@sassyconsultingllc.com",
    `Expires: ${SECURITY_TXT_EXPIRES}`,
    "Preferred-Languages: en",
    `Canonical: ${origin}/.well-known/security.txt`,
    `Policy: ${origin}/security`,
    "",
  ].join("\n");
}

// ---- Violation reports -------------------------------------------------------
// Accepts both wire formats: legacy `application/csp-report` from report-uri
// and `application/reports+json` arrays from the Reporting API (CSP,
// Integrity-Policy, COEP). Each report becomes one Analytics Engine point;
// nothing is stored that identifies the visitor (no IP, no UA, no query
// strings). Always answers 204 so a probe learns nothing.

const MAX_REPORT_BYTES = 32 * 1024;
const clip = (s, n = 160) => String(s || "").slice(0, n);

// Reduce a URL to origin + path (or a CSP keyword like "inline"/"eval").
export function scrubUrl(u) {
  if (!u) return "";
  if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) return clip(u, 64); // keyword
  try {
    const p = new URL(u);
    if (p.protocol === "data:" || p.protocol === "blob:") return p.protocol;
    return clip(p.origin + p.pathname);
  } catch { return "invalid"; }
}

export function parseReports(contentType, text) {
  let doc;
  try { doc = JSON.parse(text); } catch { return []; }
  const out = [];
  if (contentType.includes("application/csp-report") && doc && doc["csp-report"]) {
    const r = doc["csp-report"];
    out.push({
      type: "csp-violation",
      directive: r["effective-directive"] || r["violated-directive"],
      blocked: r["blocked-uri"],
      page: r["document-uri"],
      disposition: r.disposition || "enforce",
    });
  } else if (Array.isArray(doc)) {
    for (const r of doc.slice(0, 20)) {
      const b = (r && r.body) || {};
      out.push({
        type: r && r.type,
        directive: b.effectiveDirective || b.destination || b.blockedDestination,
        blocked: b.blockedURL || b.blockedUrl,
        page: b.documentURL || b.documentUrl || (r && r.url),
        disposition: b.disposition || (b.reportOnly ? "report" : "enforce"),
      });
    }
  }
  return out.map((r) => ({
    type: clip(r.type, 40),
    directive: clip(r.directive, 40),
    blocked: scrubUrl(r.blocked),
    page: scrubUrl(r.page),
    disposition: clip(r.disposition, 10),
  }));
}

export async function handleViolationReport(request, env, isRateLimited) {
  const done = new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  if (isRateLimited(`report:${ip}`, 30, 60_000)) return done;
  const ct = (request.headers.get("Content-Type") || "").toLowerCase();
  if (!ct.includes("application/csp-report") && !ct.includes("application/reports+json") && !ct.includes("application/json")) {
    return done;
  }
  const len = Number(request.headers.get("Content-Length") || 0);
  if (len > MAX_REPORT_BYTES) return done;
  let text = "";
  try {
    const reader = request.body && request.body.getReader();
    if (!reader) return done;
    const dec = new TextDecoder();
    let size = 0;
    for (;;) {
      const { done: end, value } = await reader.read();
      if (end) break;
      size += value.byteLength;
      if (size > MAX_REPORT_BYTES) { await reader.cancel(); return done; }
      text += dec.decode(value, { stream: true });
    }
  } catch { return done; }
  if (!env || !env.FUNNEL) return done;
  for (const r of parseReports(ct, text)) {
    try {
      env.FUNNEL.writeDataPoint({
        blobs: ["policy-report", r.type, r.directive, r.blocked, r.page, r.disposition],
        doubles: [1],
        indexes: ["policy-report"],
      });
    } catch { /* instrumentation never throws */ }
  }
  return done;
}
