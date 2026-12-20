// node --test   (from profile/). Checks the maths and that the published output is consistent.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { streaks, personality } from "../src/stats/derive.mjs";
import { validate } from "../src/stats/validate.mjs";
import { onColor, C } from "../src/render/theme.mjs";
import { Svg } from "../src/render/svg.mjs";

const days = (counts) => counts.map((n, i) => [`2026-01-${String(i + 1).padStart(2, "0")}`, n]);

test("streaks: current ignores an empty today, longest spans the whole history", () => {
  assert.deepEqual(streaks(days([1, 1, 1, 0, 2, 3, 0])), { current: 2, longest: 3 });
  assert.deepEqual(streaks(days([0, 0])), { current: 0, longest: 0 });
  assert.deepEqual(streaks(days([4, 4, 4])), { current: 3, longest: 3 });
});

test("personality follows activity share", () => {
  assert.equal(personality(300, [1, 1, 1, 1, 1, 1, 1]), "Always Shipping");
  assert.equal(personality(30, [10, 1, 1, 1, 1, 1, 10]), "Weekend Hacker");
});

test("validate rejects glitchy snapshots", () => {
  const ok = { years: [{ total: 100, days: [["2026-01-01", 1]] }], user: { repos: [{}] } };
  assert.equal(validate(ok, null), ok);
  assert.throws(() => validate({ ...ok, years: [{ total: 0, days: [["2026-01-01", 0]] }] }, null));
  assert.throws(() => validate({ ...ok, years: [{ total: 10, days: [["2026-01-01", 1]] }] }, ok));
});

test("text colour picks the readable side", () => {
  assert.equal(onColor(C.lime), C.ink);
  assert.equal(onColor(C.violet), C.paper);
});

test("fit and wrap keep text inside the width", () => {
  const s = new Svg(100, 100, "t");
  const long = "An unusually long project description that will not fit on a single small card line";
  assert.ok(s.width("sans", s.fit("sans", long, 12, 200), 12) <= 200);
  const lines = s.wrap("sans", long, 12, 200, 2);
  assert.equal(lines.length, 2);
  for (const l of lines) assert.ok(s.width("sans", l, 12) <= 200);
});

test("published cards: README images exist, no gradients", { skip: !existsSync(new URL("../../README.md", import.meta.url)) }, () => {
  const readme = readFileSync(new URL("../../README.md", import.meta.url), "utf8");
  for (const [, path] of readme.matchAll(/(?:srcset|src)="(profile\/dist\/cards\/[^"]+)"/g))
    assert.ok(existsSync(new URL(`../../${path}`, import.meta.url)), `missing ${path}`);
  const dir = new URL("../dist/cards/", import.meta.url);
  for (const f of readdirSync(dir)) assert.ok(!/Gradient/.test(readFileSync(new URL(f, dir), "utf8")), `${f} has a gradient`);
});
