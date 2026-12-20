// Regenerates README.md and every SVG card from profile.config.json + live GitHub data.
// Run: GITHUB_TOKEN=... node profile/src/generate.mjs   (Actions provides the token)
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const cfg = JSON.parse(readFileSync(join(root, "profile", "profile.config.json"), "utf8"));
const token = process.env.PROFILE_TOKEN || process.env.GITHUB_TOKEN;
if (!token) throw new Error("Set GITHUB_TOKEN (or PROFILE_TOKEN)");
const U = cfg.username;
const lower = (a) => new Set((a || []).map((s) => s.toLowerCase()));

// ================================================================ data
async function gql(query, variables = {}) {
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json();
  if (json.errors) throw new Error(JSON.stringify(json.errors));
  return json.data;
}
async function rest(path) {
  const res = await fetch(`https://api.github.com${path}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json" },
  });
  if (!res.ok) throw new Error(`${path} -> ${res.status}`);
  return res.json();
}

const base = (await gql(
  `query($login:String!){ user(login:$login){
    createdAt followers{totalCount}
    repositories(ownerAffiliations:OWNER,isFork:false,privacy:PUBLIC,first:100,orderBy:{field:PUSHED_AT,direction:DESC}){
      totalCount
      nodes{ name description url homepageUrl stargazerCount pushedAt primaryLanguage{name color}
             languages(first:10){edges{size node{name color}}} }
    } } }`,
  { login: U },
)).user;

// Contributions for every year since the account was created.
const firstYear = new Date(base.createdAt).getUTCFullYear();
const thisYear = new Date().getUTCFullYear();
const years = [];
let days = [];
for (let y = firstYear; y <= thisYear; y++) {
  const from = `${y}-01-01T00:00:00Z`;
  const to = y === thisYear ? new Date().toISOString() : `${y}-12-31T23:59:59Z`;
  const cal = (await gql(
    `query($login:String!,$from:DateTime!,$to:DateTime!){ user(login:$login){ contributionsCollection(from:$from,to:$to){
      contributionCalendar{ totalContributions weeks{contributionDays{date contributionCount}} } } } }`,
    { login: U, from, to },
  )).user.contributionsCollection.contributionCalendar;
  years.push({ year: y, total: cal.totalContributions });
  days = days.concat(cal.weeks.flatMap((w) => w.contributionDays));
}
const today = new Date().toISOString().slice(0, 10);
days = days.filter((d) => d.date <= today).sort((a, b) => a.date.localeCompare(b.date));

let longest = 0, run = 0;
for (const d of days) { run = d.contributionCount > 0 ? run + 1 : 0; longest = Math.max(longest, run); }
let current = 0;
for (let i = days.length - 1; i >= 0; i--) {
  if (days[i].contributionCount > 0) current++;
  else if (i !== days.length - 1) break; // today may still be empty
}
const activeThisYear = days.filter((d) => d.date.startsWith(String(thisYear)) && d.contributionCount > 0).length;

// Merged PRs into other people's repos: count, per-repo totals, and the latest ones.
const q = encodeURIComponent(`author:${U} type:pr is:merged -user:${U}`);
const prRepos = {};
let mergedPRs = 0;
for (let page = 1; page <= 3; page++) {
  const r = await rest(`/search/issues?q=${q}&per_page=100&page=${page}`);
  mergedPRs = r.total_count;
  for (const it of r.items) {
    const name = it.repository_url.split("/repos/")[1];
    prRepos[name] = (prRepos[name] || 0) + 1;
  }
  if (r.items.length < 100) break;
}
const topPrRepos = Object.entries(prRepos).sort((a, b) => b[1] - a[1]);
const latest = (await rest(`/search/issues?q=${q}&sort=updated&order=desc&per_page=20`)).items
  .map((it) => ({ title: it.title, number: it.number, repo: it.repository_url.split("/repos/")[1], at: it.closed_at }))
  .sort((a, b) => b.at.localeCompare(a.at))
  .slice(0, 5);

// Languages by bytes, skipping repos listed in excludeFromLanguages.
const langSkip = lower(cfg.excludeFromLanguages);
const langBytes = {}, langColor = {};
for (const r of base.repositories.nodes.filter((r) => !langSkip.has(r.name.toLowerCase())))
  for (const e of r.languages.edges) {
    langBytes[e.node.name] = (langBytes[e.node.name] || 0) + e.size;
    langColor[e.node.name] = e.node.color;
  }
const langTotal = Object.values(langBytes).reduce((a, b) => a + b, 0) || 1;
const langs = Object.entries(langBytes).sort((a, b) => b[1] - a[1]).slice(0, 6)
  .map(([name, b]) => ({ name, pct: (b / langTotal) * 100, color: langColor[name] || "#888888" }));

const stars = base.repositories.nodes.reduce((a, r) => a + r.stargazerCount, 0);
const total = years.reduce((a, y) => a + y.total, 0);
const fmt = (n) => Number(n).toLocaleString("en-US");

const repoByName = Object.fromEntries(base.repositories.nodes.map((r) => [r.name.toLowerCase(), r]));
for (const p of cfg.projects) {
  const r = p.repo && repoByName[p.repo.toLowerCase()];
  p.href = p.url || r?.homepageUrl || r?.url || `https://github.com/${U}/${p.repo}`;
  p.stars = r?.stargazerCount ?? null;
  p.language = r?.primaryLanguage?.name ?? "";
}

const featured = lower(cfg.projects.map((p) => p.repo || ""));
const shipSkip = lower(cfg.excludeFromShipped);
const shipped = base.repositories.nodes
  .filter((r) => { const n = r.name.toLowerCase(); return !featured.has(n) && !shipSkip.has(n) && n !== U.toLowerCase(); })
  .slice(0, 6);

// ================================================================ icons (Iconify, cached in profile/data/icons.json)
const iconFile = join(root, "profile", "data", "icons.json");
const icons = existsSync(iconFile) ? JSON.parse(readFileSync(iconFile, "utf8")) : {};
const wanted = [...new Set([...cfg.stack, ...cfg.socials, ...cfg.footer.ctas, ...cfg.projects].map((x) => x.icon).filter(Boolean))];
const missing = wanted.filter((n) => !icons[n]);
for (const prefix of new Set(missing.map((n) => n.split(":")[0]))) {
  const names = missing.filter((n) => n.startsWith(prefix + ":")).map((n) => n.split(":")[1]);
  try {
    const res = await fetch(`https://api.iconify.design/${prefix}.json?icons=${names.join(",")}`);
    const json = await res.json();
    for (const [k, v] of Object.entries(json.icons || {})) icons[`${prefix}:${k}`] = v.body;
  } catch (e) {
    console.warn("icon fetch failed, continuing without:", prefix, e.message); // cards still render, just without that logo
  }
}
if (missing.length) { mkdirSync(dirname(iconFile), { recursive: true }); writeFileSync(iconFile, JSON.stringify(icons, null, 1)); }

// ================================================================ design
// Sticker board: solid fills, bold outline, solid offset shadow. No gradients.
// Colour carries meaning: blue = you, green = activity, violet = open source, amber = learning / in progress.
const C = cfg.colors;
const palette = {
  dark: { page: "#0d1117", bg: "#17171c", edge: "#3a3a44", fg: "#f4f2ec", muted: "#a9a6a0", dim: "#75726c", cell0: "#24242b", ink: "#0d0d10", chip: "#24242b" },
  light: { page: "#ffffff", bg: "#fffdf8", edge: "#17171a", fg: "#17171a", muted: "#55524c", dim: "#8a867e", cell0: "#efeadf", ink: "#17171a", chip: "#f3efe6" },
};
const SANS = "'Segoe UI',Inter,Helvetica,Arial,sans-serif";
const MONO = "'Cascadia Code','JetBrains Mono',Consolas,monospace";
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const lum = (hex) => {
  const h = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const onColor = (hex) => (lum(hex) > 0.55 ? "#141417" : "#ffffff");
// Pure-black brand colours disappear on the dark theme: lift them to a dark grey there.
const brand = (hex, c) => (c === palette.dark && lum(hex) < 0.06 ? "#2c2c33" : hex);

const css = `<style>
.up{animation:up .6s cubic-bezier(.2,.8,.2,1) both}
.in{animation:in .5s ease-out both}
.pop{transform-box:fill-box;transform-origin:center;animation:pop .55s cubic-bezier(.3,1.6,.5,1) both}
.drop{transform-box:fill-box;transform-origin:center;animation:drop .7s cubic-bezier(.3,1.4,.5,1) both}
.grow{transform-box:fill-box;transform-origin:bottom;animation:grow .7s cubic-bezier(.2,.8,.2,1) both}
.sweep{transform-box:fill-box;transform-origin:left;animation:sweep .9s cubic-bezier(.2,.8,.2,1) both}
.roll{animation:roll 1.4s cubic-bezier(.16,1,.3,1) both}
.ping{transform-box:fill-box;transform-origin:center;animation:ping 2s ease-out infinite}
.flick{transform-box:fill-box;transform-origin:bottom;animation:flick 1.6s ease-in-out infinite alternate}
.march{animation:march 1.2s linear infinite}
.bob{animation:bob 3.2s ease-in-out infinite alternate}
.wig{transform-box:fill-box;transform-origin:center;animation:wig 4s ease-in-out infinite}
@keyframes up{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}
@keyframes in{from{opacity:0}to{opacity:1}}
@keyframes pop{from{opacity:0;transform:scale(.3)}to{opacity:1;transform:none}}
@keyframes drop{from{opacity:0;transform:translate(-8px,-14px) rotate(-6deg)}to{opacity:1;transform:none}}
@keyframes grow{from{transform:scaleY(0)}to{transform:none}}
@keyframes sweep{from{transform:scaleX(0)}to{transform:none}}
@keyframes roll{from{transform:translateY(var(--from))}to{transform:none}}
@keyframes ping{0%{opacity:.7;transform:scale(1)}80%,100%{opacity:0;transform:scale(2.8)}}
@keyframes flick{0%{transform:scale(1,1) skewX(0)}50%{transform:scale(.92,1.06) skewX(-3deg)}100%{transform:scale(1.04,.95) skewX(2deg)}}
@keyframes march{from{transform:translateX(0)}to{transform:translateX(-16px)}}
@keyframes bob{from{transform:translateY(0)}to{transform:translateY(-5px)}}
@keyframes wig{0%,86%,100%{transform:rotate(0)}90%{transform:rotate(-9deg)}95%{transform:rotate(7deg)}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}
</style>`;

let delay = 0, uid = 0;
const T = (x, y, s, o = {}) => {
  const d = o.delay ?? (delay += 0.05);
  return `<text class="${o.cls || "up"}" style="animation-delay:${d.toFixed(2)}s" x="${x}" y="${y}" font-family="${o.mono ? MONO : SANS}" font-size="${o.size || 14}"${o.weight ? ` font-weight="${o.weight}"` : ""}${o.ls != null ? ` letter-spacing="${o.ls}"` : ""} fill="${o.fill}"${o.anchor ? ` text-anchor="${o.anchor}"` : ""}>${esc(s)}</text>`;
};
const icon = (name, x, y, size, color, cls = "", d = 0) =>
  icons[name] ? `<g${cls ? ` class="${cls}" style="animation-delay:${d.toFixed(2)}s"` : ""}><svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 24 24" style="color:${color}">${icons[name]}</svg></g>` : "";

// Odometer: every digit rolls up from 0 to its value.
function roll(x, y, value, o) {
  const s = String(value), size = o.size, lh = size * 1.05, cw = size * 0.6;
  const id = `r${uid++}`;
  let out = `<clipPath id="${id}"><rect x="${x - 2}" y="${y - size * 0.9}" width="${s.length * cw + 8}" height="${size * 1.12}"/></clipPath><g clip-path="url(#${id})">`;
  let cx = x;
  [...s].forEach((ch, i) => {
    if (!/\d/.test(ch)) { out += `<text x="${cx}" y="${y}" font-family="${SANS}" font-size="${size}" font-weight="${o.weight || 800}" fill="${o.fill}">${esc(ch)}</text>`; cx += size * 0.33; return; }
    const d = Number(ch);
    let col = "";
    for (let k = 0; k <= d; k++) col += `<text x="${cx}" y="${y - (d - k) * lh}" font-family="${SANS}" font-size="${size}" font-weight="${o.weight || 800}" fill="${o.fill}">${k}</text>`;
    out += `<g class="roll" style="--from:${(d * lh).toFixed(1)}px;animation-delay:${(0.1 + i * 0.07).toFixed(2)}s">${col}</g>`;
    cx += cw;
  });
  return out + `</g>`;
}
const rollWidth = (value, size) => [...String(value)].reduce((a, ch) => a + (/\d/.test(ch) ? size * 0.6 : size * 0.33), 0);

function wrap(text, max, lines) {
  const out = [];
  let cur = "";
  for (const w of String(text).split(/\s+/).filter(Boolean)) {
    if (cur && (cur + " " + w).length > max) { out.push(cur); cur = w; } else cur = (cur + " " + w).trim();
  }
  if (cur) out.push(cur);
  if (out.length > lines) { out.length = lines; out[lines - 1] = out[lines - 1].replace(/\s*\S*$/, "") + "…"; }
  return out.map((l) => (l.length > max ? l.slice(0, max - 1) + "…" : l));
}
const ago = (iso) => {
  const d = Math.max(0, Math.round((Date.now() - new Date(iso)) / 86400000));
  return d === 0 ? "today" : d === 1 ? "yesterday" : d < 30 ? `${d} days ago` : d < 365 ? `${Math.round(d / 30)} mo ago` : `${Math.round(d / 365)} yr ago`;
};
const heat = (n, max, c) => (n === 0 ? c.cell0 : [`${C.green}55`, `${C.green}99`, `${C.green}cc`, C.green][Math.min(3, Math.floor((n / Math.max(1, max)) * 4))]);

// Sticker: offset solid shadow in `accent`, outlined body in `fill` (defaults to the theme surface).
function card(theme, w, h, title, body, o = {}) {
  const c = palette[theme];
  const r = o.r ?? 18, off = o.off ?? 6, sw = 2;
  const accent = o.accent ? brand(o.accent, c) : c.edge;
  const fill = o.fill ? brand(o.fill, c) : c.bg;
  delay = 0; uid = 0;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(title)}">
<title>${esc(title)}</title>
${css}
<g class="drop">
<rect x="${4 + off}" y="${4 + off}" width="${w - 8 - off - sw}" height="${h - 8 - off - sw}" rx="${r}" fill="${accent}"/>
<rect x="${4 + sw / 2}" y="${4 + sw / 2}" width="${w - 8 - off - sw}" height="${h - 8 - off - sw}" rx="${r}" fill="${fill}" stroke="${c.edge}" stroke-width="${sw}"/>
</g>
${body(c, w - off, h - off, fill)}
</svg>
`;
}

// ================================================================ cards
const cards = {}; // name -> { alt, href?, render(theme) }
const linkedin = cfg.socials.find((s) => s.name === "LinkedIn")?.url;
const gh = `https://github.com/${U}`;

cards.hero = { alt: `${cfg.name}, ${cfg.title}`, href: cfg.blog, render: (t) => card(t, 900, 330, `${cfg.name}, ${cfg.title}`, (c, w, h) => {
  const weeks = 22, cell = 13, gap = 3;
  const recent = days.slice(-(weeks * 7));
  const max = Math.max(...recent.map((d) => d.contributionCount));
  const gx = w - 36 - weeks * (cell + gap) + gap, gy = 52;
  const grid = recent.map((d, i) => {
    const col = Math.floor(i / 7), row = i % 7;
    return `<rect class="pop" style="animation-delay:${(0.25 + (col + row) * 0.022).toFixed(3)}s" x="${gx + col * (cell + gap)}" y="${gy + row * (cell + gap)}" width="${cell}" height="${cell}" rx="3.5" fill="${heat(d.contributionCount, max, c)}"/>`;
  }).join("");
  const sum = recent.reduce((a, d) => a + d.contributionCount, 0);
  const pills = [[`${fmt(mergedPRs)} merged PRs`, C.violet], [`${current}-day streak`, C.green]];
  let px = 40;
  const pillSvg = pills.map(([label, col], i) => {
    const pw = label.length * 7.6 + 28;
    const s = `<g class="pop" style="animation-delay:${(0.35 + i * 0.1).toFixed(2)}s"><rect x="${px + 3}" y="${222 + 3}" width="${pw}" height="30" rx="15" fill="${c.edge}"/><rect x="${px}" y="222" width="${pw}" height="30" rx="15" fill="${col}" stroke="${c.edge}" stroke-width="2"/><text x="${px + pw / 2}" y="242" font-family="${SANS}" font-size="13" font-weight="700" fill="${onColor(col)}" text-anchor="middle">${esc(label)}</text></g>`;
    px += pw + 12;
    return s;
  }).join("");
  return T(40, 98, cfg.name, { size: 58, weight: 800, ls: -2.2, fill: c.fg }) +
    `<rect class="sweep" style="animation-delay:.3s" x="42" y="110" width="${cfg.name.length * 31}" height="7" rx="3.5" fill="${C.amber}"/>` +
    pillSvg +
    T(42, 150, cfg.title, { size: 21, weight: 700, fill: C.blue }) +
    wrap(cfg.tagline, 46, 2).map((l, i) => T(42, 184 + i * 22, l, { size: 15.5, fill: c.muted })).join("") +
    `<circle cx="48" cy="${h - 30}" r="5" fill="${C.green}"/><circle class="ping" cx="48" cy="${h - 30}" r="5" fill="${C.green}"/>` +
    T(62, h - 25, cfg.location, { size: 13, weight: 600, fill: c.fg, delay: 0.5 }) +
    grid +
    T(gx, gy + 7 * (cell + gap) + 24, `${fmt(sum)} contributions in the last ${weeks} weeks`, { size: 12, fill: c.dim, delay: 0.9 });
}, { accent: C.blue, r: 24, off: 8 }) };

cards.stats = { alt: `${fmt(total)} contributions since ${firstYear}`, href: gh, render: (t) => card(t, 450, 290, `${fmt(total)} contributions since ${firstYear}`, (c) => {
  const tiles = [[fmt(mergedPRs), "merged PRs", C.violet], [fmt(base.repositories.totalCount), "public repos", C.blue], [fmt(stars), "stars earned", C.amber], [fmt(base.followers.totalCount), "followers", C.green]];
  return roll(30, 86, fmt(total), { size: 54, fill: c.fg }) +
    T(32, 112, `contributions since ${firstYear}`, { size: 14, fill: c.muted }) +
    tiles.map(([v, l, col], i) => {
      const x = 30 + (i % 2) * 196, y = 134 + Math.floor(i / 2) * 64;
      return `<g class="pop" style="animation-delay:${(0.3 + i * 0.08).toFixed(2)}s"><rect x="${x}" y="${y}" width="182" height="54" rx="12" fill="${col}" stroke="${c.edge}" stroke-width="2"/>` +
        `<text x="${x + 14}" y="${y + 27}" font-family="${SANS}" font-size="20" font-weight="800" fill="${onColor(col)}">${esc(v)}</text>` +
        `<text x="${x + 14}" y="${y + 44}" font-family="${SANS}" font-size="12" font-weight="600" fill="${onColor(col)}" opacity=".85">${esc(l)}</text></g>`;
    }).join("");
}, { accent: C.violet }) };

cards.activity = { alt: `${current}-day current streak, ${longest}-day longest`, href: gh, render: (t) => card(t, 450, 290, `${current}-day current streak, ${longest}-day longest`, (c, w, h) => {
  const last = days.slice(-84);
  const max = Math.max(1, ...last.map((d) => d.contributionCount));
  const bw = (w - 60) / last.length;
  const bars = last.map((d, i) => {
    const bh = Math.max(2, (d.contributionCount / max) * 70);
    return `<rect class="grow" style="animation-delay:${(0.3 + i * 0.006).toFixed(3)}s" x="${(30 + i * bw).toFixed(2)}" y="${(h - 38 - bh).toFixed(2)}" width="${(bw - 1.3).toFixed(2)}" height="${bh.toFixed(2)}" rx="1" fill="${heat(d.contributionCount, max, c)}"/>`;
  }).join("");
  const nw = rollWidth(current, 54);
  const flame = current > 0
    ? `<g transform="translate(${30 + nw + 12} 44)"><g class="flick"><path d="M14 0C16 10 26 14 26 26a12 12 0 0 1-24 0c0-6 3-9 6-12 0 5 2 7 4 7 0-8-2-14 2-21z" fill="${C.amber}" stroke="${c.edge}" stroke-width="2" stroke-linejoin="round"/><path d="M14 14c1 6 6 8 6 13a6 6 0 0 1-12 0c0-3 2-5 3-6 0 3 1 4 2 4 0-4-1-7 1-11z" fill="#fff3c4"/></g></g>`
    : "";
  const badge = (x, y, v, l, col) => `<g class="pop" style="animation-delay:.4s"><rect x="${x}" y="${y}" width="130" height="50" rx="12" fill="${col}" stroke="${c.edge}" stroke-width="2"/><text x="${x + 14}" y="${y + 24}" font-family="${SANS}" font-size="19" font-weight="800" fill="${onColor(col)}">${esc(v)}</text><text x="${x + 14}" y="${y + 41}" font-family="${SANS}" font-size="11.5" font-weight="600" fill="${onColor(col)}" opacity=".85">${esc(l)}</text></g>`;
  return roll(30, 86, current, { size: 54, fill: c.fg }) + flame +
    T(32, 112, current > 0 ? "day streak, still going" : "day streak", { size: 14, fill: c.muted }) +
    badge(w - 30 - 130, 30, `${longest} days`, "longest streak", C.green) +
    badge(w - 30 - 130, 92, `${activeThisYear} days`, `active in ${thisYear}`, C.amber) +
    bars + T(30, h - 18, "last 12 weeks", { size: 11.5, fill: c.dim, delay: 0.8 });
}, { accent: C.green }) };

const fresh = (iso) => Date.now() - new Date(iso) < 7 * 86400000;
cards.oss = { alt: `${fmt(mergedPRs)} pull requests merged into ${topPrRepos.length} upstream repos; latest: ${latest[0]?.title ?? ""}`, href: `https://github.com/pulls?q=is%3Apr+author%3A${U}+-user%3A${U}+is%3Amerged`, render: (t) => card(t, 900, 310, `${fmt(mergedPRs)} merged pull requests`, (c, w) => {
  const fx = 296;
  const feed = latest.map((p, i) => {
    const y = 64 + i * 48;
    const d = 0.35 + i * 0.12;
    return `<g class="up" style="animation-delay:${d.toFixed(2)}s">` +
      `<circle cx="${fx + 7}" cy="${y - 5}" r="7" fill="${C.violet}" stroke="${c.edge}" stroke-width="2"/>` + (i === 0 && fresh(p.at) ? `<circle class="ping" cx="${fx + 7}" cy="${y - 5}" r="7" fill="${C.violet}"/>` : "") +
      `<path d="M${fx + 4} ${y - 5}l2 2 4-4" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>` +
      `<text x="${fx + 26}" y="${y}" font-family="${SANS}" font-size="14.5" font-weight="600" fill="${c.fg}">${esc(wrap(p.title, 60, 1)[0])}</text>` +
      `<text x="${fx + 26}" y="${y + 18}" font-family="${MONO}" font-size="11" fill="${c.muted}"><tspan fill="${C.violet}" font-weight="700">${esc(p.repo)}</tspan>  #${p.number} · merged ${esc(ago(p.at))}</text></g>` +
      (i < latest.length - 1 ? `<line class="in" style="animation-delay:${d.toFixed(2)}s" x1="${fx + 7}" x2="${fx + 7}" y1="${y + 4}" y2="${y + 37}" stroke="${c.edge}" stroke-width="2" stroke-dasharray="3 4"/>` : "");
  }).join("");
  const chips = topPrRepos.slice(0, 4).map(([n, k], i) => {
    const label = `${n.split("/")[1]}`;
    return `<g class="pop" style="animation-delay:${(0.5 + i * 0.07).toFixed(2)}s"><rect x="30" y="${178 + i * 26}" width="${Math.min(230, label.length * 7.4 + 50)}" height="21" rx="10.5" fill="${c.chip}" stroke="${c.edge}" stroke-width="1.5"/><text x="40" y="${193 + i * 26}" font-family="${MONO}" font-size="11" fill="${c.fg}"><tspan fill="${C.violet}" font-weight="700">${k}×</tspan> ${esc(label)}</text></g>`;
  }).join("");
  return roll(30, 92, fmt(mergedPRs), { size: 64, fill: C.violet }) +
    T(32, 122, "pull requests merged", { size: 15, weight: 700, fill: c.fg }) +
    T(32, 142, `into ${topPrRepos.length} repos I don't own`, { size: 13, fill: c.muted }) +
    chips + feed;
}, { accent: C.violet }) };

cards.languages = { alt: `Languages: ${langs.map((l) => `${l.name} ${l.pct.toFixed(0)}%`).join(", ")}`, href: `${gh}?tab=repositories`, render: (t) => card(t, 900, 170, "Languages by code size", (c, w) => {
  let x = 30;
  const bw = w - 60;
  const segs = langs.map((l, i) => {
    const sw = (l.pct / 100) * bw;
    const s = `<rect class="sweep" style="animation-delay:${(0.1 + i * 0.1).toFixed(2)}s" x="${x.toFixed(1)}" y="30" width="${Math.max(sw - 5, 4).toFixed(1)}" height="28" rx="8" fill="${l.color}" stroke="${c.edge}" stroke-width="2"/>`;
    x += sw;
    return s;
  }).join("");
  const legend = langs.map((l, i) => {
    const lx = 32 + (i % 3) * 280, ly = 98 + Math.floor(i / 3) * 28;
    return `<rect x="${lx}" y="${ly - 12}" width="14" height="14" rx="4" fill="${l.color}" stroke="${c.edge}" stroke-width="1.5"/>` +
      T(lx + 22, ly, l.name, { size: 14, weight: 700, fill: c.fg }) + T(lx + 30 + l.name.length * 9, ly, `${l.pct.toFixed(1)}%`, { size: 13, fill: c.muted });
  }).join("");
  return segs + legend;
}, { accent: C.amber }) };

cards.history = { alt: `Contributions per year: ${years.map((y) => `${y.year} ${y.total}`).join(", ")}`, href: gh, render: (t) => card(t, 900, 220, "Contributions per year", (c, w, h) => {
  const max = Math.max(1, ...years.map((y) => y.total));
  const slot = (w - 60) / years.length;
  const bw = Math.min(150, slot - 40);
  const cols = [C.blue, C.violet, C.amber, C.green];
  return years.map((y, i) => {
    const bh = Math.max(6, (y.total / max) * 112);
    const x = 30 + i * slot + (slot - bw) / 2;
    const col = y.year === thisYear ? C.green : cols[i % 3];
    return `<rect class="grow" style="animation-delay:${(0.1 + i * 0.12).toFixed(2)}s" x="${x.toFixed(1)}" y="${(h - 46 - bh).toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" rx="10" fill="${col}" stroke="${c.edge}" stroke-width="2"/>` +
      T(x + bw / 2, h - 54 - bh, fmt(y.total), { size: 16, weight: 800, fill: c.fg, anchor: "middle", delay: 0.5 + i * 0.12 }) +
      T(x + bw / 2, h - 24, y.year === thisYear ? `${y.year} so far` : String(y.year), { size: 13, weight: 600, fill: c.muted, anchor: "middle" });
  }).join("");
}, { accent: C.blue }) };

cards.now = { alt: `Now: ${cfg.now.join("; ")}`, href: cfg.blog, render: (t) => card(t, 900, 74 + cfg.now.length * 36, "What I'm doing now", (c) => {
  const head = `<g class="pop"><rect x="30" y="26" width="108" height="26" rx="13" fill="${C.blue}" stroke="${c.edge}" stroke-width="2"/><text x="84" y="44" font-family="${SANS}" font-size="12.5" font-weight="800" fill="#fff" text-anchor="middle">RIGHT NOW</text></g>`;
  return head + cfg.now.map((s, i) => {
    const y = 88 + i * 36, open = /open to/i.test(s);
    const col = open ? C.amber : C.green;
    return `<rect class="pop" style="animation-delay:${(0.15 + i * 0.1).toFixed(2)}s" x="32" y="${y - 15}" width="20" height="20" rx="6" fill="${col}" stroke="${c.edge}" stroke-width="2"/>` +
      (open ? `<circle class="ping" cx="42" cy="${y - 5}" r="4" fill="${C.amber}"/>` : `<path class="in" style="animation-delay:${(0.35 + i * 0.1).toFixed(2)}s" d="M37 ${y - 5}l3.5 3.5 6.5-7" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`) +
      T(66, y, s, { size: 16, weight: open ? 700 : 500, fill: c.fg });
  }).join("");
}, { accent: C.green }) };

const expH = 96 + cfg.experience.length * 64;
cards.experience = { alt: `Experience: ${cfg.experience.map((e) => `${e.role}, ${e.org}`).join("; ")}`, href: linkedin, render: (t) => card(t, 450, expH, "Experience", (c, w, h) => {
  const tag = `<g class="pop"><rect x="28" y="26" width="112" height="26" rx="13" fill="${C.violet}" stroke="${c.edge}" stroke-width="2"/><text x="84" y="44" font-family="${SANS}" font-size="12.5" font-weight="800" fill="#fff" text-anchor="middle">EXPERIENCE</text></g>`;
  return tag + `<line class="in" x1="40" x2="40" y1="80" y2="${h - 44}" stroke="${c.edge}" stroke-width="2" stroke-dasharray="3 5"/>` +
    cfg.experience.map((e, i) => {
      const y = 90 + i * 64, nowRole = /present/i.test(e.dates);
      return `<circle cx="40" cy="${y - 5}" r="7" fill="${nowRole ? C.green : c.bg}" stroke="${c.edge}" stroke-width="2"/>` +
        (nowRole ? `<circle class="ping" cx="40" cy="${y - 5}" r="7" fill="${C.green}"/>` : "") +
        T(60, y, e.role, { size: 15, weight: 800, fill: c.fg }) +
        T(60, y + 19, `${e.org} · ${e.dates}`, { size: 12.5, weight: 600, fill: nowRole ? C.green : c.muted }) +
        (e.note ? T(60, y + 36, wrap(e.note, 50, 1)[0], { size: 12, fill: c.dim }) : "");
    }).join("");
}, { accent: C.violet }) };

cards.education = { alt: `${cfg.education.degree}, ${cfg.education.school}; ${cfg.certifications.featured.length + cfg.certifications.more} certifications`, href: linkedin, render: (t) => card(t, 450, expH, "Education", (c, w) => {
  const [g, of] = cfg.education.cgpa.split("/");
  const tag = `<g class="pop"><rect x="28" y="26" width="104" height="26" rx="13" fill="${C.amber}" stroke="${c.edge}" stroke-width="2"/><text x="80" y="44" font-family="${SANS}" font-size="12.5" font-weight="800" fill="#141417" text-anchor="middle">EDUCATION</text></g>`;
  return tag +
    T(30, 86, cfg.education.degree, { size: 16, weight: 800, fill: c.fg }) +
    T(30, 106, `${cfg.education.school} · ${cfg.education.years}`, { size: 13, fill: c.muted }) +
    `<g class="pop" style="animation-delay:.25s"><rect x="30" y="122" width="150" height="58" rx="14" fill="${C.amber}" stroke="${c.edge}" stroke-width="2"/></g>` +
    roll(44, 164, g, { size: 34, fill: "#141417" }) +
    T(44 + rollWidth(g, 34) + 6, 164, `/ ${of || 10} CGPA`, { size: 13, weight: 700, fill: "#141417" }) +
    T(30, 214, "Certifications", { size: 14, weight: 800, fill: c.fg }) +
    cfg.certifications.featured.map((s, i) => `<rect x="30" y="${228 + i * 26}" width="5" height="18" rx="2.5" fill="${[C.blue, C.violet, C.green, C.amber][i % 4]}"/>` +
      T(44, 242 + i * 26, wrap(s, 46, 1)[0], { size: 13.5, fill: c.fg })).join("") +
    T(30, 242 + cfg.certifications.featured.length * 26 + 8, `+ ${cfg.certifications.more} more on LinkedIn →`, { size: 13, weight: 700, fill: C.blue });
}, { accent: C.amber }) };

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

// Projects: full-colour stickers. The icon bobs, LIVE pulses, WIP shows a moving construction stripe.
cfg.projects.forEach((p, idx) => {
  cards[`project-${slug(p.name)}`] = { alt: `${p.name} (${p.status}): ${p.description}`, href: p.href, render: (t) => card(t, 300, 220, `${p.name}: ${p.description}`, (c, w, h, fill) => {
    const ink = onColor(fill);
    const live = p.status === "LIVE";
    const id = `s${idx}`;
    const status = live
      ? `<g class="pop" style="animation-delay:.2s"><rect x="24" y="24" width="64" height="24" rx="12" fill="${c.bg}" stroke="${c.edge}" stroke-width="2"/><circle cx="40" cy="36" r="4.5" fill="${C.green}"/><circle class="ping" cx="40" cy="36" r="4.5" fill="${C.green}"/><text x="50" y="40.5" font-family="${SANS}" font-size="11.5" font-weight="800" fill="${c.fg}">LIVE</text></g>`
      : `<g class="pop" style="animation-delay:.2s"><clipPath id="${id}"><rect x="24" y="24" width="98" height="24" rx="12"/></clipPath><g clip-path="url(#${id})"><rect x="24" y="24" width="98" height="24" fill="${C.amber}"/><g class="march">${Array.from({ length: 10 }, (_, k) => `<path d="M${16 + k * 16} 52l14-30h7l-14 30z" fill="#141417" opacity=".9"/>`).join("")}</g></g><rect x="24" y="24" width="98" height="24" rx="12" fill="none" stroke="${c.edge}" stroke-width="2"/></g>` +
        T(130, 41, "building", { size: 12, weight: 800, fill: ink, delay: 0.2 });
    const meta = [p.language, p.stars != null ? `★ ${p.stars}` : ""].filter(Boolean).join("  ·  ");
    const host = p.href.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
    return status +
      `<g class="bob" style="animation-delay:${(idx * 0.4).toFixed(1)}s">${icon(p.icon, w - 70, 22, 42, ink, "pop", 0.25)}</g>` +
      T(24, 100, p.name, { size: 23, weight: 800, ls: -0.5, fill: ink }) +
      wrap(p.description, 34, 2).map((l, i) => T(24, 124 + i * 19, l, { size: 13.5, weight: 500, fill: ink })).join("") +
      `<line x1="24" x2="${w - 24}" y1="${h - 46}" y2="${h - 46}" stroke="${ink}" stroke-opacity=".35" stroke-width="1.5" stroke-dasharray="4 4"/>` +
      (meta ? T(24, h - 22, meta, { size: 12, weight: 700, fill: ink, delay: 0.4 }) : "") +
      (meta ? "" : T(w - 24, h - 22, `${wrap(host, 34, 1)[0]} ↗`, { mono: true, size: 10.5, weight: 700, fill: ink, anchor: "end", delay: 0.4 }));
  }, { fill: p.color, r: 20 }) }; // shadow defaults to the outline colour so the coloured tile pops
});

shipped.forEach((r, i) => {
  const col = r.primaryLanguage?.color || [C.blue, C.violet, C.green, C.amber][i % 4];
  cards[`repo-${slug(r.name)}`] = { alt: `${r.name}${r.description ? `: ${r.description}` : ""}`, href: r.url, render: (t) => card(t, 300, 160, r.name, (c, w, h) =>
    `<rect class="sweep" x="24" y="24" width="38" height="8" rx="4" fill="${col}" stroke="${c.edge}" stroke-width="1.5"/>` +
    T(24, 60, wrap(r.name, 26, 1)[0], { size: 16.5, weight: 800, fill: c.fg }) +
    (r.description ? wrap(r.description, 36, 2).map((l, j) => T(24, 82 + j * 18, l, { size: 12.5, fill: c.muted })).join("") : "") +
    (r.primaryLanguage ? T(24, h - 22, r.primaryLanguage.name, { size: 12, weight: 700, fill: c.fg }) : "") +
    T(w - 24, h - 22, `pushed ${ago(r.pushedAt)}`, { size: 12, fill: c.dim, anchor: "end" }), { accent: col }) };
});

cards.blog = { alt: "Read the blog", href: cfg.blog, render: (t) => card(t, 900, 130, "Read the blog", (c, w) =>
  `<g class="wig"><rect x="30" y="34" width="56" height="56" rx="14" fill="${C.green}" stroke="${c.edge}" stroke-width="2"/><path d="M45 50h26M45 60h26M45 70h16" stroke="#141417" stroke-width="3" stroke-linecap="round"/></g>` +
  T(106, 60, "Notes on building, shipping and learning in public", { size: 21, weight: 800, fill: c.fg }) +
  T(106, 86, `${cfg.blog.replace(/^https?:\/\//, "")} ↗`, { size: 14, weight: 700, fill: C.blue }), { accent: C.green }) };

// Stack: brand-coloured chips with their real logos.
cards.stack = { alt: `Tech stack: ${cfg.stack.map((s) => s.name).join(", ")}`, render: (t) => {
  const W = 900 - 6;
  let x = 28, y = 28;
  const layout = cfg.stack.map((s, i) => {
    const cw = s.name.length * 8 + (icons[s.icon] ? 50 : 30);
    if (x + cw > W - 30) { x = 28; y += 46; }
    const pos = { s, x, y, i, cw };
    x += cw + 10;
    return pos;
  });
  return card(t, 900, y + 74, `Tech stack: ${cfg.stack.map((s) => s.name).join(", ")}`, (c) => layout.map(({ s, x, y, i, cw }) => {
    const col = brand(s.color || C.blue, c), ink = onColor(col);
    return `<g class="pop" style="animation-delay:${(i * 0.035).toFixed(2)}s"><rect x="${x + 3}" y="${y + 3}" width="${cw}" height="34" rx="17" fill="${c.edge}"/><rect x="${x}" y="${y}" width="${cw}" height="34" rx="17" fill="${col}" stroke="${c.edge}" stroke-width="2"/>` +
      (icons[s.icon] ? icon(s.icon, x + 12, y + 8, 18, ink) : "") +
      `<text x="${x + (icons[s.icon] ? 38 : 15)}" y="${y + 22}" font-family="${SANS}" font-size="13.5" font-weight="700" fill="${ink}">${esc(s.name)}</text></g>`;
  }).join(""), { accent: C.blue });
} };

// Socials: each tile wears its platform's colour and logo.
cfg.socials.forEach((s, i) => {
  cards[`social-${slug(s.name)}`] = { alt: `${s.name}: ${s.handle}`, href: s.url || undefined, render: (t) => card(t, 225, 100, s.name, (c, w, h, fill) => {
    const ink = onColor(fill);
    return `<g class="wig" style="animation-delay:${(i * 0.5).toFixed(1)}s">${icon(s.icon, 22, 22, 26, ink)}</g>` +
      T(58, 42, s.name, { size: 15.5, weight: 800, fill: ink }) +
      T(22, 74, s.handle.length > 31 ? s.handle.slice(0, 30) + "…" : s.handle, { size: 11.5, weight: 600, fill: ink });
  }, { fill: s.color, r: 16, off: 5 }) };
});

cards.footer = { alt: cfg.footer.text, href: cfg.footer.ctas[0]?.url, render: (t) => card(t, 900, 160, cfg.footer.text, (c) =>
  T(34, 78, cfg.footer.text, { size: 38, weight: 800, ls: -1.2, fill: c.fg }) +
  `<rect class="sweep" style="animation-delay:.3s" x="36" y="92" width="${cfg.footer.text.length * 19}" height="7" rx="3.5" fill="${C.amber}"/>` +
  T(36, 126, `${cfg.status || ""} · ${cfg.location}`, { size: 14, fill: c.muted }), { accent: C.amber, r: 24, off: 8 }) };
cfg.footer.ctas.forEach((b) => {
  cards[`cta-${slug(b.label)}`] = { alt: b.label, href: b.url, render: (t) => card(t, 300, 84, b.label, (c, w, h, fill) => {
    const ink = onColor(fill);
    return icon(b.icon, w / 2 - 50, 25, 22, ink, "wig") + T(w / 2 - 20, 42, `${b.label} ↗`, { size: 16, weight: 800, fill: ink });
  }, { fill: b.color, r: 16, off: 5 }) };
});

// ================================================================ write
const outDir = join(root, "profile", "dist", "cards");
rmSync(outDir, { recursive: true, force: true }); // drop cards of removed projects/repos
mkdirSync(outDir, { recursive: true });
for (const [name, c] of Object.entries(cards)) {
  writeFileSync(join(outDir, `${name}-dark.svg`), c.render("dark"));
  writeFileSync(join(outDir, `${name}-light.svg`), c.render("light"));
}

const pic = (name, width) => {
  const c = cards[name];
  const p = `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/dist/cards/${name}-dark.svg"><img src="profile/dist/cards/${name}-light.svg" width="${width}" alt="${esc(c.alt)}"></picture>`;
  return c.href ? `<a href="${esc(c.href)}">${p}</a>` : p;
};
const third = "33.33%";
const row = (names, width) => names.map((n) => pic(n, width)).join("");

const readme = `<!-- GENERATED by profile/src/generate.mjs from profile/profile.config.json. Edit the config, not this file. -->

<div align="center">

${pic("hero", "100%")}

<a href="${gh}"><img src="https://komarev.com/ghpvc/?username=${U}&label=profile%20views&color=2f9bff&labelColor=17171a&style=for-the-badge" alt="Profile views"></a>

${row(["stats", "activity"], "50%")}${pic("oss", "100%")}${pic("now", "100%")}${row(["experience", "education"], "50%")}

### Things I've built

${row(cfg.projects.map((p) => `project-${slug(p.name)}`), third)}

### Recently pushed

${row(shipped.map((r) => `repo-${slug(r.name)}`), third)}

### Where the code goes

${pic("languages", "100%")}${pic("history", "100%")}

### Stack

${pic("stack", "100%")}

### Writing

${pic("blog", "100%")}

### Find me

${row(cfg.socials.map((s) => `social-${slug(s.name)}`), "25%")}

<details>
<summary><b>The snake and the last 31 days</b></summary>
<br>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/${U}/${U}/output/github-snake-dark.svg">
  <img src="https://raw.githubusercontent.com/${U}/${U}/output/github-snake.svg" alt="Snake eating the contribution grid" width="100%">
</picture>
<br>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://grag.rodriaum.com/graph?username=${U}&bg_color=0d1117&color=F4F2EC&line=22c55e&point=22c55e&area=true&hide_border=true">
  <img src="https://grag.rodriaum.com/graph?username=${U}&bg_color=FFFFFF&color=17171A&line=22c55e&point=22c55e&area=true&hide_border=true" alt="Contribution activity, last 31 days" width="100%">
</picture>
</details>

${pic("footer", "100%")}${row(cfg.footer.ctas.map((b) => `cta-${slug(b.label)}`), third)}

<sub>Refreshed automatically every few hours · last update ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC</sub>

</div>
`;
writeFileSync(join(root, "README.md"), readme);
console.log("Generated README.md and", Object.keys(cards).length * 2, "cards", { total, mergedPRs, current, longest, latest: latest.length, shipped: shipped.length, icons: Object.keys(icons).length });
