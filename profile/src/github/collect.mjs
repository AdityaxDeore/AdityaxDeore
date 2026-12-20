// Pulls everything the cards need from GitHub and returns it as one plain JSON snapshot
// (saved to data/stats.json so `--offline` runs can re-render without the API).
import { client } from "./client.mjs";
import { USER, YEAR } from "./queries.mjs";

const repoOf = (item) => item.repository_url.split("/repos/")[1];

async function searchPRs(rest, q) {
  const byRepo = {}, byDay = {};
  let total = 0;
  for (let page = 1; page <= 3; page++) {
    const r = await rest(`/search/issues?q=${encodeURIComponent(q)}&per_page=100&page=${page}`);
    total = r.total_count;
    for (const it of r.items) {
      byRepo[repoOf(it)] = (byRepo[repoOf(it)] || 0) + 1;
      const d = (it.pull_request?.merged_at || it.closed_at || "").slice(0, 10);
      if (d) byDay[d] = (byDay[d] || 0) + 1;
    }
    if (r.items.length < 100) break;
  }
  return { total, byRepo, byDay };
}

export async function collect(cfg, token) {
  const { gql, rest } = client(token);
  const U = cfg.username;
  const user = (await gql(USER, { login: U })).user;

  const firstYear = new Date(user.createdAt).getUTCFullYear();
  const thisYear = new Date().getUTCFullYear();
  const years = [];
  for (let y = firstYear; y <= thisYear; y++) {
    const to = y === thisYear ? new Date().toISOString() : `${y}-12-31T23:59:59Z`;
    const c = (await gql(YEAR, { login: U, from: `${y}-01-01T00:00:00Z`, to })).user.contributionsCollection;
    years.push({
      year: y,
      total: c.contributionCalendar.totalContributions,
      commits: c.totalCommitContributions,
      prs: c.totalPullRequestContributions,
      reviews: c.totalPullRequestReviewContributions,
      issues: c.totalIssueContributions,
      days: c.contributionCalendar.weeks.flatMap((w) => w.contributionDays.map((d) => [d.date, d.contributionCount])),
    });
  }

  const mergedQ = `author:${U} type:pr is:merged -user:${U}`;
  const merged = await searchPRs(rest, mergedQ);
  const opened = await searchPRs(rest, `author:${U} type:pr -user:${U}`);
  const latest = (await rest(`/search/issues?q=${encodeURIComponent(mergedQ)}&sort=updated&order=desc&per_page=20`)).items
    .map((it) => ({ title: it.title, number: it.number, url: it.html_url, repo: repoOf(it), at: it.closed_at }))
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 5);

  return {
    collectedAt: new Date().toISOString(),
    user: {
      createdAt: user.createdAt,
      followers: user.followers.totalCount,
      repoCount: user.repositories.totalCount,
      repos: user.repositories.nodes.map((r) => ({
        name: r.name,
        description: r.description || "",
        url: r.url,
        homepage: r.homepageUrl || "",
        stars: r.stargazerCount,
        pushedAt: r.pushedAt,
        language: r.primaryLanguage?.name || "",
        languages: r.languages.edges.map((e) => [e.node.name, e.size, e.node.color]),
        lastCommit: r.defaultBranchRef?.target?.messageHeadline
          ? { message: r.defaultBranchRef.target.messageHeadline, at: r.defaultBranchRef.target.committedDate }
          : null,
      })),
    },
    years,
    prs: { merged, opened },
    latest,
  };
}
