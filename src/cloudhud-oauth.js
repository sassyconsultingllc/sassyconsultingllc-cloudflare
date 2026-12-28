// Copyright (c) 2026 Shane Smith / Sassy Consulting LLC. All rights reserved.
// Proprietary source. This notice is Copyright Management Information (17 U.S.C. 1202); removal or alteration prohibited.
//
// Return address for "Connect with Cloudflare" in the CloudHUD app. Cloudflare
// only redirects OAuth sign-ins to https URLs, so this page opens the app and
// passes the response along.
//
// Nothing is stored or logged here. The one-time code is useless without the
// PKCE verifier, which never leaves the phone, and the app checks `state`.
//
// A page rather than a bare 302: Chrome on Android can refuse to open an app
// from a redirect that no tap led to, and a blocked 302 leaves a blank screen.
import { makeNonce } from "./security.js";

export const CLOUDHUD_CALLBACK_PATH = "/cloudhud/oauth/callback";
const APP_URL = "cfadmin://oauth/callback";

// Only the parameters an OAuth response can carry (RFC 6749, RFC 9207).
const PASS_THROUGH = ["code", "state", "iss", "error", "error_description"];
const MAX_VALUE_LENGTH = 4096;

const escapeHtml = (s) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/** The app link for a callback, or null if this is not an OAuth response. */
export function appLink(searchParams) {
  const out = new URLSearchParams();
  for (const name of PASS_THROUGH) {
    const values = searchParams.getAll(name);
    if (values.length > 1 || (values[0]?.length ?? 0) > MAX_VALUE_LENGTH) return null;
    if (values[0]) out.set(name, values[0]);
  }
  if (!out.has("state") || !(out.has("code") || out.has("error"))) return null;
  return `${APP_URL}?${out}`;
}

export function handleCloudHudCallback(url, method) {
  const link = appLink(url.searchParams);
  const nonce = makeNonce();
  // URLSearchParams percent-encodes the values; escaping covers the "&"s.
  const body = link
    ? `<h1>Return to CloudHUD</h1>
<p>If the app does not open by itself, tap the button.</p>
<a id="open" href="${escapeHtml(link)}">Open CloudHUD</a>
<script nonce="${nonce}">location.replace(document.getElementById("open").href)</script>`
    : `<h1>Nothing to finish here</h1>
<p>This page completes a sign-in started in the CloudHUD app. Open the app and choose Connect with Cloudflare.</p>`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>CloudHUD sign-in</title>
<style nonce="${nonce}">
:root{color-scheme:light dark}
body{margin:0;min-height:100vh;display:grid;place-content:center;justify-items:center;padding:24px;box-sizing:border-box;text-align:center;font:16px/1.5 system-ui,sans-serif;background:#f7f8fa;color:#11181c}
h1{font-size:24px;margin:0 0 8px}
p{margin:0 0 24px;max-width:32ch;color:#4b5563}
a{display:inline-block;padding:14px 28px;border-radius:12px;background:#0b1530;color:#fff;text-decoration:none;font-weight:600}
@media (prefers-color-scheme:dark){body{background:#0b1530;color:#f3f6fb}p{color:#b6c2d6}a{background:#34d399;color:#0b1530}}
</style>
</head>
<body>
${body}
</body>
</html>`;

  return new Response(method === "HEAD" ? null : html, {
    status: link ? 200 : 400,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
      "X-Robots-Tag": "noindex",
      "Content-Security-Policy": [
        "default-src 'none'",
        `script-src 'nonce-${nonce}'`,
        `style-src 'nonce-${nonce}'`,
        "base-uri 'none'",
        "form-action 'none'",
        "frame-ancestors 'none'",
      ].join("; "),
    },
  });
}
