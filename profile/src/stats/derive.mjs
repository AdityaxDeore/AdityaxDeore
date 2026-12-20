// Turns the raw snapshot into the numbers the cards show. Pure: no I/O, easy to test.
const sum = (a) => a.reduce((x, y) => x + y, 0);
const lower = (a) => new Set((a || []).map((s) => s.toLowerCase()));

// days: [[ "YYYY-MM-DD", count ], ...] sorted ascending, ending today.
export function streaks(days) {
  let longest = 0, run = 0;
  for (const [, n] of days) { run = n > 0 ? run + 1 : 0; longest = Math.max(longest, run); }
  let current = 0;
  for (let i = days.length - 1; i >= 0; i--) {
    if (days[i][1] > 0) current++;
    else if (i !== days.length - 1) break; // an empty today doesn't break the streak yet
  }
  return { current, longest };
}

export function personality(activeDays, weekday) {
  const pct = activeDays / 365;
  const weekend = (weekday[0] + weekday[6]) / Math.max(1, sum(weekday));
  if (pct >= 0.75) return "Always Shipping";
  if (pct >= 0.5) return "Steady Builder";
  if (weekend > 0.4) return "Weekend Hacker";
  if (pct >= 0.25) return "Sprint Mode";
  return "Warming Up";
}

export function derive(raw, cfg, now = new Date()) {
  const U = cfg.username;
  const today = now.toISOString().slice(0, 10);
  const seen = new Map();
  for (const y of raw.years) for (const [d, n] of y.days) if (d <= today) seen.set(d, n);
  const days = [...seen].sort((a, b) => a[0].localeCompare(b[0]));

  const last365 = days.slice(-365);
  const activeDays = last365.filter(([, n]) => n > 0).length;
  const weekday = [0, 0, 0, 0, 0, 0, 0];
  for (const [d, n] of last365) weekday[new Date(`${d}T00:00:00Z`).getUTCDay()] += n;

  const monthly = [];
  for (let i = 11; i >= 0; i--) {
    const m = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const key = m.toISOString().slice(0, 7);
    monthly.push({ label: "JFMAMJJASOND"[m.getUTCMonth()], total: sum(days.filter(([d]) => d.startsWith(key)).map(([, n]) => n)), current: i === 0 });
  }

  const years = raw.years.map((y) => ({ year: y.year, total: y.total }));
  const best = years.reduce((a, b) => (b.total > a.total ? b : a), years[0]);
  const firstActive = years.find((y) => y.total > 0) || years[0];

  // Languages by bytes across public repos, minus the ones the config excludes.
  const skip = lower(cfg.excludeFromLanguages);
  const bytes = {}, colors = {};
  for (const r of raw.user.repos.filter((r) => !skip.has(r.name.toLowerCase())))
    for (const [name, size, color] of r.languages) { bytes[name] = (bytes[name] || 0) + size; colors[name] = color; }
  const langTotal = sum(Object.values(bytes)) || 1;
  const languages = cfg.languages?.length
    ? cfg.languages.map((l) => ({ ...l, color: colors[l.name] || "#888888" })) // the order and shares set in profile.json
    : Object.entries(bytes).sort((a, b) => b[1] - a[1]).slice(0, 6)
    .map(([name, b]) => ({ name, pct: (b / langTotal) * 100, color: colors[name] || "#888888" }));

  // Open source: PRs into repos the user doesn't own.
  const { merged, opened } = raw.prs;
  const ossRepos = Object.entries(merged.byRepo).sort((a, b) => b[1] - a[1])
    .map(([name, m]) => ({ name, merged: m, opened: Math.max(m, opened.byRepo[name] || m) }));
  const owners = {};
  for (const r of ossRepos) { const o = r.name.split("/")[0]; owners[o] = (owners[o] || 0) + r.merged; }

  // Featured projects from config, topped up to 9 with the user's most-starred described repos.
  const repoBy = Object.fromEntries(raw.user.repos.map((r) => [r.name.toLowerCase(), r]));
  const picks = cfg.projects.map((p) => {
    const r = p.repo && repoBy[p.repo.toLowerCase()];
    return { name: p.name, description: p.description || r?.description || "", status: p.status || "", href: p.url || r?.homepage || r?.url || `https://github.com/${U}/${p.repo}`, stars: r?.stars ?? null, language: r?.language || p.language || "", repo: p.repo || "" };
  });
  const taken = lower([...cfg.projects.map((p) => p.repo || ""), U, ...(cfg.excludeFromShipped || []), ...(cfg.excludeFromLanguages || [])]);
  for (const r of [...raw.user.repos].sort((a, b) => b.stars - a.stars)) {
    if (picks.length >= 9) break;
    if (taken.has(r.name.toLowerCase()) || !r.description || r.stars === 0) continue;
    picks.push({ name: r.name, description: r.description, status: "", href: r.homepage || r.url, stars: r.stars, language: r.language, repo: r.name });
    taken.add(r.name.toLowerCase());
  }

  const shipSkip = lower([U, ...(cfg.excludeFromShipped || []), ...picks.map((p) => p.repo)]);
  const shipped = raw.user.repos.filter((r) => !shipSkip.has(r.name.toLowerCase())).slice(0, 6);
  const latestPush = raw.user.repos.find((r) => r.lastCommit && r.name.toLowerCase() !== U.toLowerCase()) || null;

  return {
    collectedAt: raw.collectedAt,
    firstYear: years[0].year,
    thisYear: now.getUTCFullYear(),
    total: sum(years.map((y) => y.total)),
    last12: sum(last365.map(([, n]) => n)),
    totals: Object.fromEntries(["commits", "prs", "reviews", "issues"].map((k) => [k, sum(raw.years.map((y) => y[k] || 0))])),
    stars: sum(raw.user.repos.map((r) => r.stars)),
    followers: raw.user.followers,
    repoCount: raw.user.repoCount,
    days,
    ...streaks(days),
    activeDays,
    weekday,
    personality: personality(activeDays, weekday),
    monthly,
    years,
    best,
    growth: firstActive.total ? Math.round(best.total / firstActive.total) : 0,
    firstActive,
    languages,
    oss: {
      merged: merged.total,
      opened: Math.max(opened.total, merged.total),
      rate: opened.total ? Math.min(100, Math.round((merged.total / opened.total) * 100)) : 100,
      repos: ossRepos,
      owners: Object.entries(owners).sort((a, b) => b[1] - a[1]).map(([o]) => o),
      latest: raw.latest,
      byDay: merged.byDay || {},
    },
    picks,
    shipped,
    latestPush,
  };
}
