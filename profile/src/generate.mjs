// Regenerates README.md and SVG cards from live GitHub data.
// Run: node profile/src/generate.mjs   (needs GITHUB_TOKEN; Actions provides one)
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const cfg = JSON.parse(readFileSync(join(root, "profile", "profile.config.json"), "utf8"));
const token = process.env.PROFILE_TOKEN || process.env.GITHUB_TOKEN;
if (!token) throw new Error("Set GITHUB_TOKEN (or PROFILE_TOKEN)");

async function gql(query, variables) {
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

// Pull contributions, calendar and language data in one query.
const data = await gql(
  `query($login: String!) {
    user(login: $login) {
      contributionsCollection {
        totalCommitContributions
        totalPullRequestContributions
        contributionCalendar {
          totalContributions
          weeks { contributionDays { date contributionCount } }
        }
      }
      repositories(ownerAffiliations: OWNER, isFork: false, first: 100, orderBy: {field: STARGAZERS, direction: DESC}) {
        nodes { languages(first: 5) { edges { size node { name } } } }
      }
    }
  }`,
  { login: cfg.username },
);

const cc = data.user.contributionsCollection;
const days = cc.contributionCalendar.weeks.flatMap((w) => w.contributionDays);
const total = cc.contributionCalendar.totalContributions;

// Current and longest streak of days with at least one contribution.
let longest = 0, run = 0;
for (const d of days) {
  run = d.contributionCount > 0 ? run + 1 : 0;
  longest = Math.max(longest, run);
}
let current = 0;
for (let i = days.length - 1; i >= 0; i--) {
  if (days[i].contributionCount > 0) current++;
  else if (i !== days.length - 1) break;
}

// Merged PRs authored by you in other people's repos.
const prs = await rest(`/search/issues?q=${encodeURIComponent(`author:${cfg.username} type:pr is:merged -user:${cfg.username}`)}&per_page=1`);
const mergedPRs = prs.total_count;

// Top language by bytes across owned repos.
const bytes = {};
for (const r of data.user.repositories.nodes)
  for (const e of r.languages.edges) bytes[e.node.name] = (bytes[e.node.name] || 0) + e.size;
const topLang = Object.entries(bytes).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "n/a";

// Fill project description and URL from the repo itself.
for (const p of cfg.projects) {
  const r = await rest("/repos/" + cfg.username + "/" + p.repo);
  p.url = r.html_url;
  p.stars = r.stargazers_count;
  p.language = r.language || "";
  p.description = r.description || "";
}

const stats = {
  total: total.toLocaleString("en-US"),
  mergedPRs: mergedPRs.toLocaleString("en-US"),
  longest,
  current,
  topLang,
  updated: new Date().toISOString().slice(0, 10),
};

// ---- SVG cards (dark + light variants) ----
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
// Dark editorial theme: near-black card, hairline border, colored band header, accent pill.
const palette = {
  dark: { bg: "#161616", border: "#2a2a2a", fg: "#f4f1ea", muted: "#a8a59e", dim: "#77746e", band: "#2f9bff", bandInk: "#f4f1ea", pill: "#cdf564", pillInk: "#121212" },
  light: { bg: "#faf8f3", border: "#e2ded3", fg: "#161616", muted: "#5f5c55", dim: "#8a867d", band: "#2f9bff", bandInk: "#ffffff", pill: "#161616", pillInk: "#faf8f3" },
};
const FONT = "Inter,'Segoe UI',Helvetica,Arial,sans-serif";
const MONO = "'JetBrains Mono','SFMono-Regular',Consolas,monospace";
const css = `<style>
.rise{animation:rise .7s cubic-bezier(.2,.8,.2,1) both}
.fade{animation:fade .8s ease-out both}
.pop{transform-box:fill-box;transform-origin:center;animation:pop .7s cubic-bezier(.3,1.35,.5,1) both}
@keyframes rise{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
@keyframes fade{from{opacity:0}to{opacity:1}}
@keyframes pop{from{opacity:0;transform:scale(.4)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}
</style>`;

// Squircle-ish rounded rectangle path (corner radius r, curvature k).
const squircle = (x, y, w, h, r) =>
  `M${x + r} ${y}H${x + w - r}C${x + w - r * 0.1} ${y} ${x + w} ${y + r * 0.1} ${x + w} ${y + r}V${y + h - r}C${x + w} ${y + h - r * 0.1} ${x + w - r * 0.1} ${y + h} ${x + w - r} ${y + h}H${x + r}C${x + r * 0.1} ${y + h} ${x} ${y + h - r * 0.1} ${x} ${y + h - r}V${y + r}C${x} ${y + r * 0.1} ${x + r * 0.1} ${y} ${x + r} ${y}Z`;

function card(theme, w, h, title, body, radius = 36) {
  const c = palette[theme];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(title)}">
<title>${esc(title)}</title>
${css}
<g transform="translate(8 8)">
<path d="${squircle(0, 0, w - 16, h - 16, radius)}" fill="${c.bg}" stroke="${c.border}"/>
${body(c, w - 16, h - 16)}
</g>
</svg>
`;
}

// Word-wrap to lines of at most `max` characters, up to `lines` lines.
function wrap(text, max, lines) {
  const out = [];
  let cur = "";
  for (const word of String(text).split(/\s+/).filter(Boolean)) {
    if ((cur + " " + word).trim().length > max) { out.push(cur); cur = word; } else cur = (cur + " " + word).trim();
  }
  if (cur) out.push(cur);
  if (out.length > lines) { out.length = lines; out[lines - 1] = out[lines - 1].replace(/\s*\S*$/, "") + "…"; }
  return out;
}

const dots = (x0, y0, cols, rows, gap) => {
  let d = "";
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) d += `M${x0 + i * gap} ${y0 + j * gap}h0`;
  return d;
};

const cards = {
  hero: (t) => card(t, 880, 190, `${cfg.name}, ${cfg.title}`, (c, w, h) => `
<g class="rise"><text x="36" y="84" font-family="${FONT}" font-size="46" font-weight="700" letter-spacing="-1.5" fill="${c.fg}">${esc(cfg.name)}</text></g>
<g class="rise" style="animation-delay:.1s"><text x="36" y="122" font-family="${FONT}" font-size="20" fill="${c.band}">${esc(cfg.title)}</text></g>
<g class="rise" style="animation-delay:.2s"><text x="36" y="154" font-family="${FONT}" font-size="14" fill="${c.muted}">${esc(cfg.bio)}</text></g>
<path d="${dots(w - 200, 36, 8, 6, 20)}" stroke="${c.band}" stroke-width="4" stroke-linecap="round" stroke-opacity=".45" class="pop"/>`, 44),
  stats: (t) => card(t, 880, 150, `${stats.total} contributions, ${stats.mergedPRs} merged PRs, ${stats.longest}-day longest streak`, (c, w) => {
    const items = [["Contributions", stats.total], ["Merged PRs", stats.mergedPRs], ["Longest streak", `${stats.longest}d`], ["Top language", stats.topLang]];
    const cw = (w - 72) / items.length;
    return items.map(([label, value], i) => `
<g class="rise" style="animation-delay:${i * 0.08}s">
<text x="${36 + i * cw}" y="70" font-family="${FONT}" font-size="34" font-weight="700" letter-spacing="-1" fill="${c.fg}">${esc(value)}</text>
<text x="${36 + i * cw}" y="96" font-family="${MONO}" font-size="11" letter-spacing=".9" fill="${c.muted}">${esc(label.toUpperCase())}</text></g>`).join("") +
      `<g class="fade" style="animation-delay:.4s"><text x="36" y="122" font-family="${MONO}" font-size="10" letter-spacing=".8" fill="${c.dim}">UPDATED ${stats.updated}</text></g>`;
  }, 40),
};

for (const p of cfg.projects) {
  const slug = p.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  cards[`project-${slug}`] = (t) => card(t, 300, 252, `${p.name}: ${p.description}`, (c) => {
    const lines = wrap(p.description, 38, 2);
    return `
<g class="fade"><path d="${squircle(10, 10, 264 - 0, 92, 30)}" fill="${c.band}"/>
<path d="${dots(164, 28, 6, 3, 12)}" stroke="${c.bandInk}" stroke-width="3.6" stroke-linecap="round" stroke-opacity=".35"/></g>
<g class="rise" style="animation-delay:.06s"><text x="28" y="88" font-family="${FONT}" font-size="60" font-weight="700" letter-spacing="-2" fill="${c.bandInk}">${esc(p.name[0])}</text></g>
<g class="pop" style="animation-delay:.12s"><circle cx="246" cy="38" r="14" fill="${c.bandInk}"/>
<path d="M241 43L251 33M243 33H251V41" fill="none" stroke="${c.band}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></g>
<g class="rise" style="animation-delay:.18s"><text x="22" y="136" font-family="${FONT}" font-size="20" font-weight="700" letter-spacing="-.5" fill="${c.fg}">${esc(p.name)}</text></g>
${lines.map((l, i) => `<g class="rise" style="animation-delay:${0.24 + i * 0.06}s"><text x="22" y="${160 + i * 18}" font-family="${FONT}" font-size="12.5" fill="${c.muted}">${esc(l)}</text></g>`).join("")}
<g class="fade" style="animation-delay:.36s"><text x="22" y="214" font-family="${MONO}" font-size="10.5" letter-spacing=".8" fill="${c.muted}">★ ${p.stars}</text>
<text x="${22 + 22 + String(p.stars).length * 7}" y="214" font-family="${MONO}" font-size="10.5" letter-spacing=".8" fill="${c.dim}">${esc(p.language)}</text></g>`;
  });
}

const outDir = join(root, "profile", "dist", "cards");
mkdirSync(outDir, { recursive: true });
for (const [name, render] of Object.entries(cards)) {
  writeFileSync(join(outDir, `${name}-dark.svg`), render("dark"));
  writeFileSync(join(outDir, `${name}-light.svg`), render("light"));
}

// ---- README ----
const pic = (name, width, alt) => `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/dist/cards/${name}-dark.svg"><img src="profile/dist/cards/${name}-light.svg" width="${width}" alt="${esc(alt)}"></picture>`;
const projectCells = cfg.projects.map((p) => {
  const slug = p.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return `<a href="${p.url}">${pic(`project-${slug}`, "100%", `${p.name}: ${p.description}`)}</a>`;
}).join("");

const readme = `<!-- GENERATED by profile/src/generate.mjs from profile/profile.config.json. Edit the config, not this file. -->

<div align="center">

${pic("hero", "100%", cfg.name + ", " + cfg.title)}

<p>
  <a href="${cfg.links.portfolio}">Portfolio</a> ·
  <a href="${cfg.links.linkedin}">LinkedIn</a> ·
  <a href="${cfg.links.x}">X</a> ·
  <a href="${cfg.links.email}">Email</a>
</p>

${pic("stats", "100%", `${stats.total} contributions, ${stats.mergedPRs} merged PRs, ${stats.longest}-day longest streak`)}

</div>

## Selected work

<div align="center">
${projectCells}
</div>

## Stack

${cfg.stack.map((s) => `\`${s}\``).join(" · ")}

## Status

*${cfg.status}*

<div align="center">

[![Portfolio](https://img.shields.io/badge/Portfolio-adityadeore.vercel.app-2f9bff?style=for-the-badge&logo=vercel&logoColor=white)](${cfg.links.portfolio})
[![LinkedIn](https://img.shields.io/badge/LinkedIn-Aditya_Deore-0a66c2?style=for-the-badge&logo=linkedin&logoColor=white)](${cfg.links.linkedin})
[![X](https://img.shields.io/badge/X-@AdityaDeore2678-000000?style=for-the-badge&logo=x&logoColor=white)](${cfg.links.x})

</div>
`;
writeFileSync(join(root, "README.md"), readme);

console.log("Generated README.md and", Object.keys(cards).length * 2, "cards", stats);
