// Copyright (c) 2026 Shane Smith / Sassy Consulting LLC. All rights reserved.
// Proprietary source. This notice is Copyright Management Information (17 U.S.C. 1202); removal or alteration prohibited.
//
// /coming-soon went stale once because its typed numbers and its data were
// changed apart. This holds them to each other.
//
// node --test scripts/test/status-page.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (name) => readFileSync(new URL(`../../public/${name}`, import.meta.url), "utf8");
const html = read("coming-soon.html");
const script = read("js/pages/coming-soon.js");
const status = JSON.parse(read("status/product-status.json"));
const smoke = JSON.parse(read("status/smoke-scoreboard.json"));
const items = status.feature_matrix.flatMap((g) => g.items);

const shown = (id) => {
  const m = html.match(new RegExp(`id="${id}"[^>]*>([^<]*)<`));
  assert.ok(m, `coming-soon.html has no #${id}`);
  return m[1];
};
const num = (n) => n.toLocaleString("en-US");
const day = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
const count = (list, key, value) => list.filter((x) => x[key] === value).length;

test("the numbers typed into the page are those of the data", () => {
  const m = status.metrics, checked = status.feature_matrix_checked;
  const want = {
    "stat-counted": status.version,
    "stat-lines": num(m.loc_rust_src),
    "stat-files": num(m.source_files_rs),
    "stat-tests": num(m.test_attributes),
    "stat-wpt": num(m.wpt_subset_tests),
    "stat-test262": `${m.test262_pass_percent}%`,
    "stat-test262-files": num(m.test262_files),
    "matrix-version": checked.version,
    "matrix-date": day(checked.as_of),
    "sum-done": String(count(items, "status", "done")),
    "sum-wip": String(count(items, "status", "partial")),
    "smoke-version": smoke.version,
    "smoke-date": day(smoke.as_of),
    "smoke-pass": String(count(smoke.sites, "result", "pass")),
    "smoke-partial": String(count(smoke.sites, "result", "partial")),
    "smoke-fail": String(count(smoke.sites, "result", "fail")),
  };
  for (const [id, text] of Object.entries(want)) assert.equal(shown(id), text, `#${id}`);
});

test("the scoreboard adds up", () => {
  const { pass, partial, fail, total } = smoke.summary;
  assert.deepEqual([pass, partial, fail], ["pass", "partial", "fail"].map((r) => count(smoke.sites, "result", r)));
  assert.equal(total, smoke.sites.length);
  assert.equal(pass + partial + fail, total, "a site has a result the page doesn't know");
});

test("every feature has a known status, a detail and a name of its own", () => {
  for (const it of items) {
    assert.ok(["done", "partial", "planned"].includes(it.status), `${it.name}: ${it.status}`);
    assert.ok(it.detail, `${it.name} has no detail`);
  }
  assert.equal(new Set(items.map((it) => it.name)).size, items.length);
});

test("every element the script fills is on the page", () => {
  const ids = [...script.matchAll(/(?:set|getElementById)\('([\w-]+)'/g)].map((m) => m[1]);
  assert.ok(ids.length > 15);
  for (const id of ids) assert.match(html, new RegExp(`id="${id}"`), id);
});
