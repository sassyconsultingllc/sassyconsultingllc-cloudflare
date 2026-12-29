// Copyright (c) 2026 Shane Smith / Sassy Consulting LLC. All rights reserved.
// Proprietary source. This notice is Copyright Management Information (17 U.S.C. 1202); removal or alteration prohibited.
//
// Sassy Browser release state, resolved from what is actually uploaded.
//
// The version a visitor sees must be the version of the file they download, so
// it is read from the R2 objects behind sassycreates.sassyconsultingllc.com
// (the DOWNLOADS bucket), never typed into HTML. A file that is not there is
// not offered: upload the macOS image and its links appear within CACHE_TTL.
// Per file, first hit wins:
//
//   1. customMetadata.version on the object (set it at upload time to be explicit)
//   2. a versioned sibling with the same ETag, e.g. sassy-browser-0.16.1-linux-x86_64.tar.gz
//   3. .exe only: ProductVersion from the exe's own VERSIONINFO resource
//      (PE headers + .rsrc section via ranged reads; never the whole binary)
//
// The GitHub probe (optional, needs the GITHUB_TOKEN secret: fine-grained,
// read-only Contents + Metadata on the ACE2.0 repo) adds the latest release tag,
// main HEAD and Cargo.toml version on main, so drift between "what is uploaded"
// and "what is released" shows up in /api/browser/release.
//
// Results are memoised per isolate and in the edge cache for CACHE_TTL seconds.
// Everything fails soft: a failed lookup yields null, and the static HTML keeps
// its last-known values.

// What scripts/build-release-linux.sh and BUILD-MACOS.sh in the ACE2.0 repo make.
// `key` always holds the newest version; `named` is the copy that says which.
export const FILES = {
  windows: { label: "Windows", key: "sassy-browser.exe", named: (v) => `sassy-browser-${v}-windows-x86_64.exe` },
  windows_installer: { label: "Windows installer", key: "sassy-browser-setup.exe", named: (v) => `sassy-browser-${v}-windows-x86_64-setup.exe` },
  macos: { label: "macOS", key: "sassy-browser-macos-universal.dmg", named: (v) => `sassy-browser-${v}-macos-universal.dmg` },
  linux: { label: "Linux", key: "sassy-browser-linux-x86_64.tar.gz", named: (v) => `sassy-browser-${v}-linux-x86_64.tar.gz` },
  linux_deb: { label: "Linux .deb", key: "sassy-browser-linux-amd64.deb", named: (v) => `sassy-browser-${v}-linux-amd64.deb` },
};
const NAMES = Object.keys(FILES);
const CHECKSUMS_KEY = "sassy-browser-SHA256SUMS.txt";
const PUBLIC_BASE = "https://sassycreates.sassyconsultingllc.com/";
const DEFAULT_REPO = "sassyconsultingllc/ACE2.0";
const CACHE_TTL = 300;
const FAIL_TTL = 60;          // back-off after a failed lookup
const GITHUB_TIMEOUT_MS = 4000;
const CACHE_KEY = "https://sassyconsultingllc.com/__internal/browser-release/v4";
const SEMVER = /^\d+\.\d+\.\d+$/;

const memo = {}; // variant -> { at, data }

export function cmpSemver(a, b) {
  const pa = String(a).split(".").map(Number), pb = String(b).split(".").map(Number);
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  return 0;
}
const bare = (tag) => (tag || "").replace(/^v/i, "");
const mb = (bytes) => (bytes ? Math.round(bytes / 1e6) : null);

// ---- PE VERSIONINFO ---------------------------------------------------------

async function rangeBytes(bucket, key, offset, length) {
  const obj = await bucket.get(key, { range: { offset, length } });
  return obj ? new Uint8Array(await obj.arrayBuffer()) : null;
}

// Locate .rsrc via the PE section table, then read ProductVersion out of it.
async function peProductVersion(bucket, key, size) {
  const head = await rangeBytes(bucket, key, 0, 4096);
  if (!head || head[0] !== 0x4d || head[1] !== 0x5a) return null; // "MZ"
  const dv = new DataView(head.buffer, head.byteOffset, head.byteLength);
  const pe = dv.getUint32(0x3c, true);
  if (pe + 24 > head.length || dv.getUint32(pe, true) !== 0x00004550) return null; // "PE\0\0"
  const sections = dv.getUint16(pe + 6, true);
  const optSize = dv.getUint16(pe + 20, true);
  let off = pe + 24 + optSize;
  for (let i = 0; i < sections && off + 40 <= head.length; i++, off += 40) {
    const name = String.fromCharCode(...head.subarray(off, off + 8)).replace(/\0+$/, "");
    if (name !== ".rsrc") continue;
    const rawSize = dv.getUint32(off + 16, true), rawPtr = dv.getUint32(off + 20, true);
    if (!rawSize || rawPtr + rawSize > size || rawSize > 32 * 1024 * 1024) return null;
    const rsrc = await rangeBytes(bucket, key, rawPtr, rawSize);
    return rsrc ? findVersionString(rsrc, "ProductVersion") || findVersionString(rsrc, "FileVersion") : null;
  }
  return null;
}

// VERSIONINFO strings are UTF-16LE: key, NUL padding to a 4-byte boundary, value.
export function findVersionString(bytes, keyName) {
  const needle = new Uint8Array(keyName.length * 2 + 2); // key + UTF-16 NUL terminator
  for (let k = 0; k < keyName.length; k++) needle[k * 2] = keyName.charCodeAt(k);
  let at = -1;
  outer: for (let i = 0; i + needle.length <= bytes.length; i++) {
    if (bytes[i] !== needle[0]) continue;
    for (let j = 1; j < needle.length; j++) if (bytes[i + j] !== needle[j]) continue outer;
    at = i;
    break;
  }
  if (at < 0) return null;
  let i = at + needle.length;
  while (i + 1 < bytes.length && bytes[i] === 0 && bytes[i + 1] === 0) i += 2; // alignment padding
  let out = "";
  for (; i + 1 < bytes.length && out.length < 40; i += 2) {
    const c = bytes[i] | (bytes[i + 1] << 8);
    if (!c) break;
    out += String.fromCharCode(c);
  }
  const m = out.match(/\d+\.\d+\.\d+/);
  return m ? m[0] : null;
}

// ---- R2 resolution ----------------------------------------------------------

async function listVersioned(bucket) {
  const out = [];
  let cursor;
  for (let page = 0; page < 5; page++) {
    const res = await bucket.list({ prefix: "sassy-browser-", cursor, limit: 1000 });
    out.push(...res.objects);
    if (!res.truncated) break;
    cursor = res.cursor;
  }
  return out;
}

async function resolveFile(bucket, spec, siblings) {
  const obj = await bucket.head(spec.key);
  if (!obj) return { available: false, version: null };
  const base = {
    available: true,
    filename: spec.key,
    href: PUBLIC_BASE + spec.key,
    size_bytes: obj.size,
    size_mb: mb(obj.size),
    uploaded_at: obj.uploaded ? obj.uploaded.toISOString() : null,
  };
  const meta = obj.customMetadata && obj.customMetadata.version;
  if (meta && SEMVER.test(bare(meta))) return { ...base, version: bare(meta), source: "r2-metadata" };

  for (const o of siblings) {
    if (o.etag !== obj.etag || o.size !== obj.size) continue;
    const v = (o.key.match(/^sassy-browser-(\d+\.\d+\.\d+)-/) || [])[1];
    if (v && o.key === spec.named(v)) return { ...base, version: v, source: "r2-versioned-copy" };
  }

  if (spec.key.endsWith(".exe")) {
    try {
      const v = await peProductVersion(bucket, spec.key, obj.size);
      if (v) return { ...base, version: v, source: "pe-versioninfo" };
    } catch (e) { /* fall through */ }
  }
  return { ...base, version: null, source: null };
}

// ---- GitHub probe -----------------------------------------------------------

async function gh(env, path, accept = "application/vnd.github+json") {
  const res = await fetch(`https://api.github.com${path}`, {
    headers: {
      "Authorization": `Bearer ${env.GITHUB_TOKEN}`,
      "Accept": accept,
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "sassyconsultingllc-worker",
    },
    cf: { cacheTtl: 0 },
    signal: AbortSignal.timeout(GITHUB_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`GitHub ${path.split("?")[0]} -> ${res.status}`);
  return accept.endsWith("raw") ? res.text() : res.json();
}

// Each call stands alone: a repo with no published release (404 on
// releases/latest) still reports its main HEAD and Cargo version.
async function probeRepo(env) {
  if (!env.GITHUB_TOKEN) return { available: false, reason: "GITHUB_TOKEN secret not set" };
  const repo = env.BROWSER_REPO || DEFAULT_REPO;
  const [rel, head, cargo] = await Promise.allSettled([
    gh(env, `/repos/${repo}/releases/latest`),
    gh(env, `/repos/${repo}/commits/main`),
    gh(env, `/repos/${repo}/contents/Cargo.toml?ref=main`, "application/vnd.github.raw"),
  ]);
  const ok = (r) => (r.status === "fulfilled" ? r.value : null);
  const failures = [rel, head, cargo].filter((r) => r.status === "rejected").map((r) => String((r.reason && r.reason.message) || r.reason));
  const R = ok(rel), H = ok(head), C = ok(cargo);
  const out = {
    available: !!(R || H || C),
    latest_release: R ? bare(R.tag_name) : null,
    released_at: R ? R.published_at || null : null,
    main_sha: H && H.sha ? H.sha.slice(0, 8) : null,
    main_committed_at: H && H.commit && H.commit.committer ? H.commit.committer.date : null,
    main_cargo_version: C ? ((C.match(/^\s*version\s*=\s*"([^"]+)"/m) || [])[1]) || null : null,
  };
  if (failures.length) out.reason = failures.join("; ");
  return out;
}

// ---- Assembly ---------------------------------------------------------------

export function computeDrift(d) {
  const drift = [];
  const r = d.repo;
  const there = NAMES.filter((n) => d[n].available);
  if (new Set(there.map((n) => d[n].version).filter(Boolean)).size > 1) {
    drift.push({ code: "platform_mismatch", detail: there.map((n) => `${FILES[n].label} is ${d[n].version || "unknown"}`).join(", ") });
  }
  for (const name of there) {
    const p = d[name];
    if (!p.version) drift.push({ code: "version_unknown", detail: `${name} build version could not be determined; set customMetadata.version on the upload` });
    if (r.available && p.version && r.latest_release) {
      const c = cmpSemver(p.version, r.latest_release);
      if (c > 0) drift.push({ code: "build_ahead_of_release", detail: `${name} build ${p.version} is newer than the latest release v${r.latest_release}` });
      if (c < 0) drift.push({ code: "build_behind_release", detail: `${name} build ${p.version} is older than the latest release v${r.latest_release}` });
    }
  }
  if (r.available && r.main_cargo_version && r.latest_release && cmpSemver(r.main_cargo_version, r.latest_release) > 0) {
    drift.push({ code: "unreleased_version_on_main", detail: `main is at ${r.main_cargo_version}, latest release is v${r.latest_release}` });
  }
  for (const name of d.checksums.missing || []) {
    drift.push({ code: "checksums_stale", detail: `${CHECKSUMS_KEY} has no entry for the current ${name} build (${d[name].version}); regenerate it` });
  }
  return drift;
}

// The SUMS file lists versioned names (sassy-browser-0.16.1-linux-x86_64.tar.gz).
// A current build whose versioned name is absent was uploaded without a fresh
// checksum. Comparing upload times instead misfires: one release batch writes
// the SUMS file seconds before the binaries.
async function checksumState(bucket, builds) {
  const obj = await bucket.get(CHECKSUMS_KEY);
  if (!obj) return { href: null, uploaded_at: null, missing: [] };
  const text = obj.size <= 64 * 1024 ? await obj.text() : "";
  const listed = new Set(text.split(/\r?\n/).map((ln) => ln.trim().split(/\s+/).pop()).filter(Boolean));
  const missing = NAMES.filter((n) => builds[n].version && !listed.has(FILES[n].named(builds[n].version)));
  return { href: PUBLIC_BASE + CHECKSUMS_KEY, uploaded_at: obj.uploaded ? obj.uploaded.toISOString() : null, missing };
}

// withRepo=false is the page-rendering path: it never waits on GitHub, so a
// slow or failing API can't hold up HTML. Only /api/browser/release probes it.
async function build(env, withRepo) {
  const bucket = env.DOWNLOADS;
  if (!bucket) return null;
  const siblings = await listVersioned(bucket);
  const [repo, ...files] = await Promise.all([
    withRepo ? probeRepo(env) : Promise.resolve({ available: false, reason: "not probed on the page path" }),
    ...NAMES.map((n) => resolveFile(bucket, FILES[n], siblings)),
  ]);
  const builds = Object.fromEntries(NAMES.map((n, i) => [n, files[i]]));
  let checksums = { href: null, uploaded_at: null, missing: [] };
  try { checksums = await checksumState(bucket, builds); } catch (e) { /* soft */ }
  const versions = files.map((f) => f.version).filter(Boolean).sort(cmpSemver);
  const data = {
    version: versions.length ? versions[versions.length - 1] : null,
    ...builds,
    checksums,
    repo,
    checked_at: new Date().toISOString(),
  };
  data.drift = computeDrift(data);
  return data;
}

// Cached release state. Never throws; returns null if nothing could be read.
// Two cache entries: builds only (pages) and builds + repo (the API). A failed
// lookup is remembered for FAIL_TTL so an R2 outage doesn't re-run the whole
// probe on every page view.
export async function getBrowserRelease(env, ctx, { withRepo = false } = {}) {
  const variant = withRepo ? "full" : "builds";
  const now = Date.now();
  const m = memo[variant];
  if (m && now - m.at < (m.data ? CACHE_TTL : FAIL_TTL) * 1000) return m.data;
  const key = `${CACHE_KEY}/${variant}`;
  const cache = typeof caches !== "undefined" ? caches.default : null;
  if (cache) {
    try {
      const hit = await cache.match(key);
      if (hit) { const data = await hit.json(); memo[variant] = { at: now, data }; return data; }
    } catch (e) { /* cache miss */ }
  }
  let data = null;
  try { data = await build(env, withRepo); } catch (e) { data = null; }
  memo[variant] = { at: now, data };
  if (data && cache) {
    const put = cache.put(key, new Response(JSON.stringify(data), {
      headers: { "Content-Type": "application/json", "Cache-Control": `public, max-age=${CACHE_TTL}` },
    })).catch(() => {});
    if (ctx && ctx.waitUntil) ctx.waitUntil(put);
  }
  return data;
}

// ---- HTML injection ---------------------------------------------------------
//
// Markup contract (server-rendered, so crawlers and people read the same value):
// <name> is a key of FILES.
//   <span data-sb-version="latest|<name>">0.17.0</span>         version text
//   <span data-sb-size="<name>">86</span>                        size in MB
//   <a data-sb-href="<name>">                                    download link
//   <x data-sb-if="<name>" hidden>      shown only if that file is there
//   <x data-sb-unless="<name>">         taken out if that file is there
//   <span data-sb-os>Windows and Linux</span>, <meta data-sb-os content="...">
//       "Windows and Linux" becomes "Windows, macOS and Linux" once there is
//       a build for macOS
//   <script type="application/ld+json" data-sb-jsonld>           softwareVersion,
//       fileSize, downloadUrl, operatingSystem and dateModified of the
//       SoftwareApplication node are refreshed
// The static text is the fallback when R2 cannot be read.

const TWO = "Windows and Linux", THREE = "Windows, macOS and Linux";

/** The SoftwareApplication node of a page, brought up to what can be downloaded. */
export function stampSoftware(app, d) {
  if (!d.version) return;
  app.softwareVersion = d.version;
  const main = ["windows", "macos", "linux"].filter((n) => d[n].available);
  const sizes = main.filter((n) => d[n].size_mb).map((n) => `${d[n].size_mb}MB (${FILES[n].label})`);
  if (sizes.length) app.fileSize = sizes.join(", ");
  const links = NAMES.filter((n) => d[n].available).map((n) => d[n].href);
  if (links.length) app.downloadUrl = links;
  if (d.macos.available) {
    app.operatingSystem = "Windows 10, Windows 11, macOS 11 or later, Linux";
    if (app.softwareRequirements && !app.softwareRequirements.includes("macOS")) app.softwareRequirements += "; or macOS 11 or later (Intel or Apple Silicon)";
  }
  const dates = main.map((n) => d[n].uploaded_at).filter(Boolean).sort();
  if (dates.length) app.dateModified = dates[dates.length - 1].slice(0, 10);
}

export function rewriteBrowserRelease(response, env, ctx) {
  let pending = null;
  const release = () => (pending ||= getBrowserRelease(env, ctx));
  const pick = (d, which) => (which === "latest" ? d && d.version : d && d[which] && d[which].version);

  let ld = "";
  return new HTMLRewriter()
    .on("[data-sb-version]", {
      async element(el) {
        const v = pick(await release(), el.getAttribute("data-sb-version"));
        if (v) el.setInnerContent(v);
      },
    })
    .on("[data-sb-size]", {
      async element(el) {
        const d = await release();
        const p = d && d[el.getAttribute("data-sb-size")];
        if (p && p.size_mb) el.setInnerContent(String(p.size_mb));
      },
    })
    .on("[data-sb-href]", {
      async element(el) {
        const d = await release();
        const p = d && d[el.getAttribute("data-sb-href")];
        if (p && p.href) el.setAttribute("href", p.href);
      },
    })
    .on("[data-sb-if]", {
      async element(el) {
        const d = await release();
        const p = d && d[el.getAttribute("data-sb-if")];
        if (p && p.available) el.removeAttribute("hidden");
      },
    })
    .on("[data-sb-unless]", {
      async element(el) {
        const d = await release();
        const p = d && d[el.getAttribute("data-sb-unless")];
        if (p && p.available) el.remove();
      },
    })
    .on("[data-sb-os]", {
      async element(el) {
        const d = await release();
        if (!d || !d.macos.available) return;
        if (el.tagName === "meta") el.setAttribute("content", (el.getAttribute("content") || "").replace(TWO, THREE));
        else el.setInnerContent(THREE);
      },
    })
    .on("script[data-sb-jsonld]", {
      async text(chunk) {
        ld += chunk.text;
        if (!chunk.lastInTextNode) { chunk.remove(); return; }
        const d = await release();
        let out = ld;
        ld = "";
        try {
          const doc = JSON.parse(out);
          const nodes = Array.isArray(doc["@graph"]) ? doc["@graph"] : [doc];
          const app = nodes.find((n) => n["@type"] === "SoftwareApplication");
          if (app && d) stampSoftware(app, d);
          if (d && d.macos.available) {
            for (const n of nodes) if (typeof n.description === "string") n.description = n.description.replace(TWO, THREE);
          }
          // Re-serialise with </ escaped so no value can close the script tag.
          out = JSON.stringify(doc, null, 2).replace(/<\//g, "<\\/");
        } catch (e) { /* leave the static block untouched */ }
        chunk.replace(out, { html: true });
      },
    })
    .transform(response);
}

// Public and cache-backed: at most one R2 + GitHub probe per CACHE_TTL per
// colo, whatever the request rate. There is deliberately no public bypass.
export async function handleBrowserRelease(request, env, ctx, headers) {
  const data = await getBrowserRelease(env, ctx, { withRepo: true });
  return new Response(JSON.stringify(data || { error: "release state unavailable" }, null, 2), {
    status: data ? 200 : 503,
    headers: { ...headers, "Content-Type": "application/json", "Cache-Control": `public, max-age=${data ? 60 : 0}` },
  });
}
