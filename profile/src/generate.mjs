// Regenerates README.md and every SVG card from profile.config.json + live GitHub data.
// Run: GITHUB_TOKEN=... node profile/src/generate.mjs   (Actions provides the token)
import { readFileSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const cfg = JSON.parse(readFileSync(join(root, "profile", "profile.config.json"), "utf8"));
const token = process.env.PROFILE_TOKEN || process.env.GITHUB_TOKEN;
if (!token) throw new Error("Set GITHUB_TOKEN (or PROFILE_TOKEN)");
const U = cfg.username;

// ---------------------------------------------------------------- data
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
const last84 = days.slice(-84);
const activeThisYear = days.filter((d) => d.date.startsWith(String(thisYear)) && d.contributionCount > 0).length;

// Merged PRs into other people's repos, and which repos.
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

// Languages by bytes across public owned repos.
const langBytes = {};
const langColor = {};
const langSkip = new Set((cfg.excludeFromLanguages || []).map((n) => n.toLowerCase()));
for (const r of base.repositories.nodes.filter((r) => !langSkip.has(r.name.toLowerCase())))
  for (const e of r.languages.edges) {
    langBytes[e.node.name] = (langBytes[e.node.name] || 0) + e.size;
    langColor[e.node.name] = e.node.color;
  }
const langTotal = Object.values(langBytes).reduce((a, b) => a + b, 0) || 1;
const langs = Object.entries(langBytes).sort((a, b) => b[1] - a[1]).slice(0, 6)
  .map(([name, b]) => ({ name, pct: (b / langTotal) * 100, color: langColor[name] || "#888" }));

const stars = base.repositories.nodes.reduce((a, r) => a + r.stargazerCount, 0);
const total = years.reduce((a, y) => a + y.total, 0);
const fmt = (n) => Number(n).toLocaleString("en-US");

// Fill featured projects from their repos where one is given.
const repoByName = Object.fromEntries(base.repositories.nodes.map((r) => [r.name.toLowerCase(), r]));
for (const p of cfg.projects) {
  const r = p.repo && repoByName[p.repo.toLowerCase()];
  p.href = p.url || r?.homepageUrl || r?.url || `https://github.com/${U}/${p.repo}`;
  p.stars = r?.stargazerCount ?? null;
  p.language = r?.primaryLanguage?.name ?? "";
  p.description = p.description || r?.description || "";
}

// Recently shipped: latest pushed repos that are not featured and not this profile repo.
const featured = new Set(cfg.projects.map((p) => (p.repo || "").toLowerCase()));
const shipped = base.repositories.nodes
  .filter((r) => !featured.has(r.name.toLowerCase()) && r.name.toLowerCase() !== U.toLowerCase() && !(cfg.excludeFromShipped || []).map((n) => n.toLowerCase()).includes(r.name.toLowerCase()))
  .slice(0, 6);

// ---------------------------------------------------------------- design
const C = cfg.colors;
const accents = [C.blue, C.violet, C.green, C.amber];
const palette = {
  dark: { bg: "#161616", border: "#2a2a2a", fg: "#f4f1ea", muted: "#a8a59e", dim: "#77746e", track: "#242424" },
  light: { bg: "#faf8f3", border: "#e2ded3", fg: "#161616", muted: "#5f5c55", dim: "#8a867d", track: "#ece8de" },
};
const SANS = "Inter,'Segoe UI',Helvetica,Arial,sans-serif";
const MONO = "'JetBrains Mono','SFMono-Regular',Consolas,monospace";
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const css = `<style>
.rise{animation:rise .7s cubic-bezier(.2,.8,.2,1) both}
.fade{animation:fade .8s ease-out both}
.pop{transform-box:fill-box;transform-origin:center;animation:pop .7s cubic-bezier(.3,1.35,.5,1) both}
.grow{transform-box:fill-box;transform-origin:bottom;animation:grow .75s cubic-bezier(.2,.8,.2,1) both}
.sweep{transform-box:fill-box;transform-origin:left;animation:sweep .9s cubic-bezier(.2,.8,.2,1) both}
.pulse{transform-box:fill-box;transform-origin:center;animation:pulse 2.4s ease-out infinite}
@keyframes rise{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
@keyframes fade{from{opacity:0}to{opacity:1}}
@keyframes pop{from{opacity:0;transform:scale(.4)}to{opacity:1;transform:none}}
@keyframes grow{from{transform:scaleY(0)}to{transform:none}}
@keyframes sweep{from{transform:scaleX(0)}to{transform:none}}
@keyframes pulse{0%{opacity:.6;transform:scale(1)}70%,100%{opacity:0;transform:scale(2.6)}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}
</style>`;

const sq = (x, y, w, h, r) => {
  r = Math.min(r, w / 2, h / 2);
  const k = r * 0.1;
  return `M${x + r} ${y}H${x + w - r}C${x + w - k} ${y} ${x + w} ${y + k} ${x + w} ${y + r}V${y + h - r}C${x + w} ${y + h - k} ${x + w - k} ${y + h} ${x + w - r} ${y + h}H${x + r}C${x + k} ${y + h} ${x} ${y + h - k} ${x} ${y + h - r}V${y + r}C${x} ${y + k} ${x + k} ${y} ${x + r} ${y}Z`;
};
let delay = 0;
const T = (x, y, s, o = {}) => {
  const d = o.delay ?? (delay += 0.06);
  return `<g class="${o.cls || "rise"}" style="animation-delay:${d.toFixed(2)}s"><text x="${x}" y="${y}" font-family="${o.mono ? MONO : SANS}" font-size="${o.size || 14}"${o.weight ? ` font-weight="${o.weight}"` : ""} letter-spacing="${o.ls ?? (o.mono ? 0.8 : 0)}" fill="${o.fill}"${o.anchor ? ` text-anchor="${o.anchor}"` : ""}>${esc(s)}</text></g>`;
};
const dots = (x0, y0, cols, rows, gap) => {
  let d = "";
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) d += `M${x0 + i * gap} ${y0 + j * gap}h0`;
  return d;
};
const arrow = (cx, cy, bg, fg) =>
  `<g class="pop" style="animation-delay:.12s"><circle cx="${cx}" cy="${cy}" r="14" fill="${bg}"/><path d="M${cx - 5} ${cy + 5}L${cx + 5} ${cy - 5}M${cx - 3} ${cy - 5}H${cx + 5}V${cy + 3}" fill="none" stroke="${fg}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></g>`;
const pill = (x, y, label, bg, fg) => {
  const w = label.length * 7 + 16;
  return `<path d="${sq(x - w, y, w, 18, 9)}" fill="${bg}"/><text x="${x - w / 2}" y="${y + 12.5}" font-family="${MONO}" font-size="9" letter-spacing=".7" fill="${fg}" text-anchor="middle">${esc(label)}</text>`;
};
function wrap(text, max, lines) {
  const out = [];
  let cur = "";
  for (const w of String(text).split(/\s+/).filter(Boolean)) {
    if (cur && (cur + " " + w).length > max) { out.push(cur); cur = w; } else cur = (cur + " " + w).trim();
  }
  if (cur) out.push(cur);
  if (out.length > lines) { out.length = lines; out[lines - 1] = out[lines - 1].replace(/\s*\S*$/, "") + "…"; }
  return out;
}

// card(theme, width, height, accessible title, body(c, innerW, innerH))
function card(theme, w, h, title, body, r = 36) {
  const c = palette[theme];
  delay = 0;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(title)}">
<title>${esc(title)}</title>
${css}
<g transform="translate(8 8)">
<path d="${sq(0, 0, w - 16, h - 16, r)}" fill="${c.bg}" stroke="${c.border}"/>
${body(c, w - 16, h - 16)}
</g>
</svg>
`;
}
const eyebrow = (c, x, y, label, color) =>
  `<circle cx="${x + 4}" cy="${y - 4}" r="4" fill="${color}"/>` + T(x + 16, y, label.toUpperCase(), { mono: true, size: 10.5, fill: c.muted, delay: 0 });

// ---------------------------------------------------------------- cards
const cards = {}; // name -> { alt, href?, render(theme) }
const linkedin = cfg.socials.find((s) => s.name === "LinkedIn")?.url;

cards.hero = { alt: `${cfg.name}, ${cfg.title}`, href: cfg.blog, render: (t) => card(t, 900, 300, `${cfg.name}, ${cfg.title}`, (c, w, h) => `
<path d="${dots(w - 250, 40, 9, 9, 22)}" stroke="${C.blue}" stroke-width="4" stroke-linecap="round" stroke-opacity=".35" class="fade"/>
<path d="${dots(w - 162, 106, 4, 4, 22)}" stroke="${C.violet}" stroke-width="5" stroke-linecap="round" class="pop" style="animation-delay:.3s"/>
<path d="${dots(w - 96, 216, 2, 1, 22)}" stroke="${C.green}" stroke-width="6" stroke-linecap="round" class="pop" style="animation-delay:.45s"/>
<path d="${dots(w - 228, 238, 1, 1, 22)}" stroke="${C.amber}" stroke-width="7" stroke-linecap="round" class="pop" style="animation-delay:.55s"/>
${T(40, 64, "HELLO, I'M", { mono: true, size: 11, fill: c.muted, ls: 1.4 })}
${T(40, 128, cfg.name, { size: 62, weight: 700, ls: -2.4, fill: c.fg })}
${T(40, 170, cfg.title, { size: 22, weight: 600, ls: -0.4, fill: C.blue })}
${T(40, 202, `${cfg.tagline} ${fmt(mergedPRs)} merged PRs and counting.`, { size: 14.5, fill: c.muted })}
<g class="fade" style="animation-delay:.5s"><circle cx="46" cy="${h - 34}" r="5" fill="${C.green}"/><circle cx="46" cy="${h - 34}" r="5" fill="${C.green}" class="pulse"/></g>
${T(60, h - 30, cfg.location.toUpperCase(), { mono: true, size: 10.5, fill: c.muted, delay: 0.5 })}`, 48) };

cards.stats = { alt: `GitHub stats: ${fmt(total)} contributions all time`, href: `https://github.com/${U}`, render: (t) => card(t, 450, 300, `GitHub stats: ${fmt(total)} contributions all time`, (c) => {
  const rows = [["Merged PRs", fmt(mergedPRs), C.violet], ["Public repos", fmt(base.repositories.totalCount), C.green], ["Stars earned", fmt(stars), C.amber], ["Followers", fmt(base.followers.totalCount), C.blue]];
  return eyebrow(c, 28, 40, "GitHub", C.blue) +
    T(28, 104, fmt(total), { size: 54, weight: 700, ls: -2, fill: c.fg }) +
    T(28, 128, `CONTRIBUTIONS SINCE ${firstYear}`, { mono: true, size: 10.5, fill: c.muted }) +
    rows.map(([l, v, col], i) => {
      const x = 28 + (i % 2) * 200, y = 178 + Math.floor(i / 2) * 50;
      return `<rect x="${x}" y="${y - 14}" width="3" height="32" rx="1.5" fill="${col}"/>` +
        T(x + 14, y + 4, v, { size: 20, weight: 700, ls: -0.6, fill: c.fg }) + T(x + 14, y + 18, l.toUpperCase(), { mono: true, size: 9.5, fill: c.muted });
    }).join("");
}) };

cards.activity = { alt: `${current}-day current streak, ${longest}-day longest`, href: `https://github.com/${U}`, render: (t) => card(t, 450, 300, `${current}-day current streak, ${longest}-day longest`, (c, w, h) => {
  const max = Math.max(1, ...last84.map((d) => d.contributionCount));
  const bw = (w - 56) / 84;
  const bars = last84.map((d, i) => {
    const bh = Math.max(2, (d.contributionCount / max) * 70);
    return `<rect x="${(28 + i * bw).toFixed(2)}" y="${(h - 30 - bh).toFixed(2)}" width="${(bw - 1.2).toFixed(2)}" height="${bh.toFixed(2)}" rx="1" fill="${d.contributionCount ? C.green : c.track}" class="grow" style="animation-delay:${(0.2 + i * 0.006).toFixed(3)}s"/>`;
  }).join("");
  return eyebrow(c, 28, 40, "Streak", C.green) +
    T(28, 104, `${current}`, { size: 54, weight: 700, ls: -2, fill: c.fg }) +
    T(28 + String(current).length * 32 + 8, 104, "days", { size: 18, fill: c.muted }) +
    T(28, 128, "CURRENT STREAK", { mono: true, size: 10.5, fill: c.muted }) +
    T(w - 28, 76, `${longest}d`, { size: 22, weight: 700, fill: c.fg, anchor: "end" }) +
    T(w - 28, 92, "LONGEST", { mono: true, size: 9.5, fill: c.muted, anchor: "end" }) +
    T(w - 28, 122, `${activeThisYear}d`, { size: 22, weight: 700, fill: c.fg, anchor: "end" }) +
    T(w - 28, 138, `ACTIVE IN ${thisYear}`, { mono: true, size: 9.5, fill: c.muted, anchor: "end" }) +
    bars + T(28, h - 12, "LAST 12 WEEKS", { mono: true, size: 9, fill: c.dim });
}) };

cards.languages = { alt: `Top language: ${langs[0]?.name ?? "n/a"}`, href: `https://github.com/${U}?tab=repositories`, render: (t) => card(t, 900, 170, `Top language: ${langs[0]?.name ?? "n/a"}`, (c, w) => {
  let x = 28;
  const bw = w - 56;
  const segs = langs.map((l, i) => {
    const sw = (l.pct / 100) * bw;
    const s = `<rect x="${x.toFixed(2)}" y="62" width="${Math.max(sw - 3, 2).toFixed(2)}" height="14" rx="4" fill="${l.color}" class="sweep" style="animation-delay:${(0.1 + i * 0.08).toFixed(2)}s"/>`;
    x += sw;
    return s;
  }).join("");
  const legend = langs.map((l, i) => {
    const lx = 28 + (i % 3) * 280, ly = 108 + Math.floor(i / 3) * 24;
    return `<circle cx="${lx + 5}" cy="${ly - 4}" r="5" fill="${l.color}"/>` + T(lx + 18, ly, l.name, { size: 13, weight: 600, fill: c.fg }) +
      T(lx + 18 + l.name.length * 8 + 8, ly, `${l.pct.toFixed(1)}%`, { mono: true, size: 11, fill: c.muted });
  }).join("");
  return eyebrow(c, 28, 40, "Languages by code size", C.violet) + segs + legend;
}, 32) };

cards.history = { alt: `Contributions per year since ${firstYear}`, href: `https://github.com/${U}`, render: (t) => card(t, 900, 230, `Contributions per year since ${firstYear}`, (c, w, h) => {
  const max = Math.max(1, ...years.map((y) => y.total));
  const slot = (w - 56) / years.length;
  const bw = Math.min(90, slot - 20);
  return eyebrow(c, 28, 40, "Contributions per year", C.amber) + years.map((y, i) => {
    const bh = Math.max(3, (y.total / max) * 100);
    const x = 28 + i * slot + (slot - bw) / 2;
    const col = y.year === thisYear ? C.amber : C.blue;
    return `<rect x="${x.toFixed(1)}" y="${(h - 40 - bh).toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" rx="6" fill="${col}" class="grow" style="animation-delay:${(0.1 + i * 0.1).toFixed(2)}s"/>` +
      T(x + bw / 2, h - 46 - bh, fmt(y.total), { size: 13, weight: 700, fill: c.fg, anchor: "middle" }) +
      T(x + bw / 2, h - 20, String(y.year), { mono: true, size: 10.5, fill: c.muted, anchor: "middle" });
  }).join("");
}, 32) };

cards.oss = { alt: `${fmt(mergedPRs)} pull requests merged into ${topPrRepos.length} upstream repos`, href: `https://github.com/pulls?q=is%3Apr+author%3A${U}+-user%3A${U}+is%3Amerged`, render: (t) => card(t, 900, 210, `${fmt(mergedPRs)} pull requests merged into ${topPrRepos.length} upstream repos`, (c, w) => {
  let x = 28;
  const chips = topPrRepos.slice(0, 8).map(([name, n], i) => {
    const label = `${name.split("/")[1]} · ${n}`;
    const cw = label.length * 6.6 + 24;
    if (x + cw > w - 28) return "";
    const s = `<g class="pop" style="animation-delay:${(0.3 + i * 0.05).toFixed(2)}s"><path d="${sq(x, 150, cw, 26, 13)}" fill="none" stroke="${c.border}"/><text x="${x + cw / 2}" y="167" font-family="${MONO}" font-size="10.5" fill="${c.muted}" text-anchor="middle">${esc(label)}</text></g>`;
    x += cw + 8;
    return s;
  }).join("");
  return eyebrow(c, 28, 40, "Open source", C.green) +
    T(28, 100, fmt(mergedPRs), { size: 50, weight: 700, ls: -2, fill: c.fg }) +
    T(28 + fmt(mergedPRs).length * 29 + 12, 100, `merged PRs into ${topPrRepos.length} upstream repos`, { size: 18, fill: c.muted }) +
    T(28, 128, "TOP REPOS BY MERGED PRS", { mono: true, size: 10, fill: c.dim }) + chips;
}, 32) };

const listCard = (alt, label, color, items, w, h, href) => ({
  alt, href, render: (t) => card(t, w, h, alt, (c) => eyebrow(c, 28, 40, label, color) + items(c), 32),
});

cards.now = listCard("What I'm doing now", "Now", C.blue, (c) => cfg.now.map((s, i) =>
  `<circle cx="34" cy="${78 + i * 32 - 5}" r="4" fill="${accents[i % 4]}" class="pop" style="animation-delay:${(0.1 + i * 0.08).toFixed(2)}s"/>` +
  T(50, 78 + i * 32, s, { size: 15, fill: c.fg })).join(""), 900, 70 + cfg.now.length * 32 + 20, cfg.blog);

const expRow = (c, e, y, i) =>
  T(28, y, e.role, { size: 16, weight: 700, ls: -0.3, fill: c.fg }) +
  T(28, y + 20, e.org, { size: 13, fill: accents[i % 4] }) +
  T(450 - 16 - 28, y, e.dates.toUpperCase(), { mono: true, size: 9.5, fill: c.muted, anchor: "end" }) +
  (e.note ? T(28, y + 40, wrap(e.note, 52, 1)[0], { size: 12, fill: c.muted }) : "");
const mainExp = cfg.experience.slice(0, 3);
const moreExp = cfg.experience.slice(3);
cards.experience = listCard(`Experience: ${mainExp[0].role} at ${mainExp[0].org}`, "Experience", C.violet,
  (c) => mainExp.map((e, i) => expRow(c, e, 82 + i * 76, i)).join(""), 450, 330, linkedin);
cards.education = listCard(`Education and ${cfg.certifications.featured.length + cfg.certifications.more} certifications`, "Education", C.amber, (c) =>
  T(28, 82, cfg.education.degree, { size: 16, weight: 700, ls: -0.3, fill: c.fg }) +
  T(28, 102, `${cfg.education.school} · ${cfg.education.years}`, { size: 13, fill: c.muted }) +
  `<path d="${sq(450 - 16 - 28 - 76, 62, 76, 46, 14)}" fill="${C.amber}" class="pop"/>` +
  T(450 - 16 - 28 - 38, 84, cfg.education.cgpa.split("/")[0], { size: 17, weight: 700, fill: "#161616", anchor: "middle" }) +
  T(450 - 16 - 28 - 38, 99, "CGPA", { mono: true, size: 8.5, fill: "#161616", anchor: "middle" }) +
  T(28, 146, "FEATURED CERTIFICATIONS", { mono: true, size: 10, fill: c.dim }) +
  cfg.certifications.featured.map((s, i) => `<rect x="28" y="${164 + i * 30}" width="3" height="18" rx="1.5" fill="${accents[i % 4]}"/>` +
    T(40, 178 + i * 30, s, { size: 13, fill: c.fg })).join(""), 450, 330, linkedin);
cards["more-certs"] = { alt: `+${cfg.certifications.more} more certifications`, href: linkedin, render: (t) => card(t, 450, 330, `+${cfg.certifications.more} more certifications`, (c, w, h) =>
  eyebrow(c, 28, 40, "Certifications", C.amber) +
  `<path d="${dots(w - 150, 40, 6, 6, 22)}" stroke="${C.amber}" stroke-width="4" stroke-linecap="round" stroke-opacity=".4" class="fade"/>` +
  T(28, h - 90, `+${cfg.certifications.more}`, { size: 72, weight: 700, ls: -3, fill: c.fg }) +
  T(28, h - 58, "MORE CERTIFICATIONS", { mono: true, size: 11, fill: c.muted }) +
  T(28, h - 30, "SEE ALL ON LINKEDIN →", { mono: true, size: 10, fill: C.blue }), 32) };
cards["more-experience"] = listCard("More experience", "Also", C.violet,
  (c) => moreExp.map((e, i) => expRow(c, e, 82 + i * 76, i + 3)).join("") +
    T(28, 82 + moreExp.length * 76 + 10, "FULL HISTORY ON LINKEDIN →", { mono: true, size: 10, fill: C.blue }), 450, 330, linkedin);

const header = (key, label, index, color, href) => {
  cards[key] = { alt: label, href, render: (t) => card(t, 900, 96, label, (c, w) =>
    T(28, 52, String(index).padStart(2, "0"), { mono: true, size: 12, fill: color }) +
    T(64, 54, label, { size: 26, weight: 700, ls: -0.8, fill: c.fg }) +
    `<rect x="${64 + label.length * 15 + 20}" y="44" width="${w - 64 - label.length * 15 - 48}" height="1" fill="${c.border}" class="sweep" style="animation-delay:.2s"/>`, 28) };
};
header("h-projects", "Featured projects", 1, C.blue);
header("h-shipped", "Recently shipped", 2, C.violet, `https://github.com/${U}?tab=repositories&sort=updated`);
header("h-writing", "Writing", 3, C.green, cfg.blog);
header("h-stack", "Stack", 4, C.amber);
header("h-connect", "Connect", 5, C.blue);

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
cfg.projects.forEach((p, idx) => {
  const band = accents[idx % 4];
  cards[`project-${slug(p.name)}`] = { alt: `${p.name}: ${p.description}`, href: p.href, render: (t) => card(t, 300, 252, `${p.name}: ${p.description}`, (c) => {
    const lines = wrap(p.description, 38, 2);
    const meta = [p.stars != null ? `★ ${p.stars}` : "", p.language].filter(Boolean).join("   ");
    return `<g class="fade"><path d="${sq(10, 10, 264, 92, 30)}" fill="${band}"/><path d="${dots(164, 28, 6, 3, 12)}" stroke="#ffffff" stroke-width="3.6" stroke-linecap="round" stroke-opacity=".35"/></g>` +
      T(28, 88, p.name[0], { size: 60, weight: 700, ls: -2, fill: "#ffffff" }) + arrow(246, 38, "#ffffff", band) +
      T(22, 136, p.name, { size: 20, weight: 700, ls: -0.5, fill: c.fg }) +
      lines.map((l, i) => T(22, 160 + i * 18, l, { size: 12.5, fill: c.muted })).join("") +
      `<g class="fade" style="animation-delay:.4s">` + (meta ? `<text x="22" y="214" font-family="${MONO}" font-size="10.5" letter-spacing=".8" fill="${c.muted}">${esc(meta)}</text>` : "") +
      pill(262, 201, p.status, p.status === "LIVE" ? C.green : C.amber, "#121212") + `</g>`;
  }) };
});

shipped.forEach((r, i) => {
  cards[`repo-${slug(r.name)}`] = { alt: r.name, href: r.url, render: (t) => card(t, 300, 170, r.name, (c) => {
    const lines = wrap(r.description || "No description yet.", 38, 2);
    const col = r.primaryLanguage?.color || accents[i % 4];
    return `<rect x="22" y="26" width="24" height="4" rx="2" fill="${col}" class="sweep"/>` +
      T(22, 62, wrap(r.name, 24, 1)[0], { size: 17, weight: 700, ls: -0.4, fill: c.fg }) +
      lines.map((l, j) => T(22, 86 + j * 17, l, { size: 12, fill: c.muted })).join("") +
      T(22, 136, [r.primaryLanguage?.name, `★ ${r.stargazerCount}`, r.pushedAt.slice(0, 10)].filter(Boolean).join("   "), { mono: true, size: 9.5, fill: c.dim });
  }, 30) };
});

cards.blog = { alt: "Read the blog", href: cfg.blog, render: (t) => card(t, 900, 140, "Read the blog", (c, w) =>
  eyebrow(c, 28, 40, "Blog", C.green) +
  T(28, 88, "Notes on building, shipping and learning in public", { size: 22, weight: 700, ls: -0.6, fill: c.fg }) +
  T(28, 110, cfg.blog.replace(/^https?:\/\//, "").toUpperCase(), { mono: true, size: 10.5, fill: c.muted }) +
  arrow(w - 46, 62, C.green, "#121212"), 32) };

cards.stack = { alt: `Tech stack: ${cfg.stack.join(", ")}`, render: (t) => {
  const W = 900 - 16;
  let x = 28, y = 30;
  const layout = cfg.stack.map((s, i) => {
    const cw = s.length * 7.6 + 30;
    if (x + cw > W - 28) { x = 28; y += 40; }
    const pos = { s, x, y, i, cw };
    x += cw + 8;
    return pos;
  });
  return card(t, 900, y + 30 + 30 + 16, `Tech stack: ${cfg.stack.join(", ")}`, (c) => layout.map(({ s, x, y, i, cw }) =>
    `<g class="pop" style="animation-delay:${(i * 0.025).toFixed(3)}s"><path d="${sq(x, y, cw, 30, 15)}" fill="none" stroke="${c.border}"/><circle cx="${x + 14}" cy="${y + 15}" r="3.5" fill="${accents[i % 4]}"/><text x="${x + 24}" y="${y + 19.5}" font-family="${SANS}" font-size="12.5" fill="${c.fg}">${esc(s)}</text></g>`).join(""), 32);
} };

cfg.socials.forEach((s, i) => {
  cards[`social-${slug(s.name)}`] = { alt: s.name, href: s.url || undefined, render: (t) => card(t, 225, 110, s.name, (c, w) =>
    `<circle cx="30" cy="34" r="6" fill="${accents[i % 4]}" class="pop"/>` +
    T(22, 66, s.name, { size: 16, weight: 700, ls: -0.3, fill: c.fg }) +
    T(22, 84, s.handle.length > 31 ? s.handle.slice(0, 30) + "…" : s.handle, { mono: true, size: 9.5, fill: c.muted }) +
    (s.url ? arrow(w - 30, 32, c.fg, c.bg) : ""), 26) };
});

cards.footer = { alt: cfg.footer.text, href: cfg.footer.ctas[0]?.url, render: (t) => card(t, 900, 170, cfg.footer.text, (c) =>
  accents.map((a, i) => `<rect x="${28 + i * 30}" y="30" width="22" height="6" rx="3" fill="${a}" class="sweep" style="animation-delay:${(i * 0.08).toFixed(2)}s"/>`).join("") +
  T(28, 96, cfg.footer.text, { size: 38, weight: 700, ls: -1.4, fill: c.fg }) +
  T(28, 126, `${cfg.name.toUpperCase()} · ${cfg.location.toUpperCase()}`, { mono: true, size: 10.5, fill: c.muted }), 40) };
cfg.footer.ctas.forEach((b, i) => {
  cards[`cta-${slug(b.label)}`] = { alt: b.label, href: b.url, render: (t) => card(t, 300, 90, b.label, (c, w) =>
    `<path d="${sq(10, 10, w - 20, 54, 22)}" fill="${accents[i % 4]}" class="fade"/>` +
    T(32, 43, b.label, { size: 16, weight: 700, fill: "#121212" }) + arrow(w - 44, 37, "#121212", accents[i % 4]), 30) };
});

// ---------------------------------------------------------------- write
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
const order = [
  ["hero", "100%"], ["stats", "50%"], ["activity", "50%"], ["languages", "100%"], ["history", "100%"], ["oss", "100%"], ["now", "100%"],
  ["experience", "50%"], ["education", "50%"], ["more-certs", "50%"], ["more-experience", "50%"],
  ["h-projects", "100%"], ...cfg.projects.map((p) => [`project-${slug(p.name)}`, third]),
  ["h-shipped", "100%"], ...shipped.map((r) => [`repo-${slug(r.name)}`, third]),
  ["h-writing", "100%"], ["blog", "100%"], ["h-stack", "100%"], ["stack", "100%"],
  ["h-connect", "100%"], ...cfg.socials.map((s) => [`social-${slug(s.name)}`, "25%"]),
];

const readme = `<!-- GENERATED by profile/src/generate.mjs from profile/profile.config.json. Edit the config, not this file. -->

<div align="center">${pic("hero", "100%")}</div>

<p align="center"><a href="https://github.com/${U}"><img src="https://komarev.com/ghpvc/?username=${U}&label=PROFILE%20VIEWS&color=2f9bff&labelColor=161616&style=flat-square" alt="Profile views"></a></p>

<div align="center">${order.slice(1).map(([n, w]) => pic(n, w)).join("")}</div>

<details>
<summary><b>More GitHub stats</b></summary>
<br>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/${U}/${U}/output/github-snake-dark.svg">
  <img src="https://raw.githubusercontent.com/${U}/${U}/output/github-snake.svg" alt="Snake eating the contribution grid" width="100%">
</picture>
<br>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://grag.rodriaum.com/graph?username=${U}&bg_color=0D1117&color=E6EDF3&line=2f9bff&point=2f9bff&area=true&hide_border=true">
  <img src="https://grag.rodriaum.com/graph?username=${U}&bg_color=FFFFFF&color=18181B&line=2f9bff&point=2f9bff&area=true&hide_border=true" alt="Contribution activity, last 31 days" width="100%">
</picture>
</details>

<div align="center">${pic("footer", "100%")}${cfg.footer.ctas.map((b) => pic(`cta-${slug(b.label)}`, third)).join("")}</div>
`;
writeFileSync(join(root, "README.md"), readme);
console.log("Generated README.md and", Object.keys(cards).length * 2, "cards", { total, mergedPRs, current, longest, years: years.length, shipped: shipped.length });
