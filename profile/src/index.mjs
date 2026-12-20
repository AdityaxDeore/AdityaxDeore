// Entry point: collect -> validate -> derive -> render every card (dark + light) -> README.
//   node src/index.mjs            live run (needs GITHUB_TOKEN or PROFILE_TOKEN)
//   node src/index.mjs --offline  re-render from data/stats.json, no API calls
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { collect } from "./github/collect.mjs";
import { validate } from "./stats/validate.mjs";
import { derive } from "./stats/derive.mjs";
import { loadIcons } from "./icons.mjs";
import { buildCards } from "./cards/index.mjs";
import { render } from "./cards/kit.mjs";
import { buildReadme } from "./readme.mjs";

const at = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url));
const P = {
  profile: at("data/profile.json"),
  stats: at("data/stats.json"),
  icons: at("data/icons.json"),
  template: at("templates/README.md"),
  dist: at("dist/cards"),
  readme: at("../README.md"),
};

const offline = process.argv.includes("--offline");
const cfg = JSON.parse(readFileSync(P.profile, "utf8"));
const prev = existsSync(P.stats) ? JSON.parse(readFileSync(P.stats, "utf8")) : null;
if (offline && !prev) throw new Error("--offline needs data/stats.json from a previous live run");

const raw = offline ? prev : validate(await collect(cfg, process.env.PROFILE_TOKEN || process.env.GITHUB_TOKEN), prev);
const s = derive(raw, cfg);
const icons = await loadIcons([...cfg.stack, ...cfg.socials, ...cfg.footer.ctas].map((x) => x.icon), P.icons);
const cards = buildCards({ cfg, s });

// Render everything before touching disk, so a failure leaves the published cards as they were.
const files = [];
for (const card of cards)
  for (const mode of ["dark", "light"]) files.push([`${card.name}-${mode}.svg`, await render(card, mode, icons)]);
const readme = buildReadme(readFileSync(P.template, "utf8"), cards, {
  username: cfg.username,
  updated: new Date().toISOString().slice(0, 16).replace("T", " "),
});

rmSync(P.dist, { recursive: true, force: true });
mkdirSync(P.dist, { recursive: true });
for (const [name, svg] of files) writeFileSync(`${P.dist}/${name}`, svg);
writeFileSync(P.readme, readme);
if (!offline) writeFileSync(P.stats, JSON.stringify(raw) + "\n");

console.log(`${files.length} cards, README written.`, {
  total: s.total, merged: s.oss.merged, streak: s.current, longest: s.longest, picks: s.picks.length, shipped: s.shipped.length,
});
