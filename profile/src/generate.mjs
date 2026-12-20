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
  const d = r.description || "";
  p.description = d.length > 62 ? d.slice(0, 59).trimEnd() + "..." : d;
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
const palette = {
  dark: { bg: "#0d1117", fg: "#e6edf3", muted: "#8b949e", accent: "#cdf564", border: "#30363d" },
  light: { bg: "#ffffff", fg: "#18181b", muted: "#57606a", accent: "#4100f5", border: "#d0d7de" },
};

function card(theme, w, h, body) {
  const c = palette[theme];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
<rect width="${w}" height="${h}" rx="12" fill="${c.bg}" stroke="${c.border}"/>
${body(c)}
</svg>
`;
}

const cards = {
  hero: (t) => card(t, 880, 160, (c) => `
<text x="32" y="70" font-family="Segoe UI,Arial,sans-serif" font-size="40" font-weight="700" fill="${c.fg}">${esc(cfg.name)}</text>
<text x="32" y="108" font-family="Segoe UI,Arial,sans-serif" font-size="20" fill="${c.accent}">${esc(cfg.title)}</text>
<text x="32" y="140" font-family="Segoe UI,Arial,sans-serif" font-size="14" fill="${c.muted}">${esc(cfg.bio)}</text>`),
  stats: (t) => card(t, 880, 130, (c) => {
    const items = [["Contributions (all time)", stats.total], ["Merged PRs (others' repos)", stats.mergedPRs], ["Longest streak (days)", stats.longest], ["Top language", stats.topLang]];
    return items.map(([label, value], i) => `
<text x="${32 + i * 210}" y="58" font-family="Segoe UI,Arial,sans-serif" font-size="26" font-weight="700" fill="${c.accent}">${esc(value)}</text>
<text x="${32 + i * 210}" y="88" font-family="Segoe UI,Arial,sans-serif" font-size="13" fill="${c.muted}">${esc(label)}</text>`).join("") +
      `<text x="32" y="116" font-family="Segoe UI,Arial,sans-serif" font-size="11" fill="${c.muted}">Updated ${stats.updated}</text>`;
  }),
};
for (const p of cfg.projects) {
  const slug = p.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  cards[`project-${slug}`] = (t) => card(t, 430, 110, (c) => `
<text x="24" y="44" font-family="Segoe UI,Arial,sans-serif" font-size="20" font-weight="700" fill="${c.fg}">${esc(p.name)}</text>
<text x="24" y="72" font-family="Segoe UI,Arial,sans-serif" font-size="13" fill="${c.muted}">${esc(p.description)}</text>
<text x="24" y="96" font-family="Segoe UI,Arial,sans-serif" font-size="12" fill="${c.accent}">View project →</text>`);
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
