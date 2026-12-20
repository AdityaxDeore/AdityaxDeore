import { C } from "../render/theme.mjs";
import { sparkle, wave, ring } from "../render/svg.mjs";
import { W, fmt, ago, caption, chip, accent } from "./kit.mjs";

export default function oss({ cfg, s: st }) {
  const o = st.oss;
  const pulls = `https://github.com/pulls?q=is%3Apr+author%3A${cfg.username}+-user%3A${cfg.username}+is%3Amerged`;
  const fresh = (iso) => Date.now() - new Date(iso) < 7 * 86400000;

  const main = {
    name: "oss", alt: `${fmt(o.merged)} pull requests merged into ${o.repos.length} repos I don't own, ${o.rate}% merge rate`,
    href: pulls, w: W.full, h: 304, tone: C.teal,
    draw(s, t) {
      const ink = C.ink;
      caption(s, 40, 46, "Open source · pull requests into repos I don't own", t.muted);
      s.add(wave(s, 470, 41, 90, ink, { amp: 4, period: 18, width: 2.5 }));
      s.add(ring(132, 176, 76, o.rate, ink, `${ink}24`, 15));
      s.text(132, 186, `${o.rate}%`, { font: "display", size: 36, fill: ink, anchor: "middle" });
      s.text(132, 208, "MERGED", { font: "mono", size: 10, ls: 1.2, fill: t.muted, anchor: "middle" });

      s.roll(250, 172, fmt(o.merged), { size: 108, fill: ink, ls: -4 });
      s.text(256, 210, "pull requests merged", { font: "display", size: 28, fill: ink });
      s.text(256, 236, `${fmt(o.opened)} opened · ${o.repos.length} repos`, { font: "mono", size: 12, fill: t.muted });
      let x = 256;
      for (const owner of o.owners.slice(0, 3)) {
        const label = `@${owner}`;
        if (x + s.width("mono", label, 11) + 24 > 560) break;
        x += chip(s, x, 254, label, { bg: ink, fg: C.teal, size: 11, h: 26, pad: 12, ls: 0, upper: false }) + 8;
      }

      s.add(sparkle(560, 66, 13, ink));
      s.add(`<rect class="fade" x="590" y="62" width="266" height="214" rx="18" fill="${ink}" fill-opacity=".1"/>`);
      s.text(610, 92, "TOP REPOS", { font: "mono", size: 10, ls: 1.2, fill: t.muted });
      const maxM = Math.max(1, ...o.repos.map((r) => r.merged));
      o.repos.slice(0, 5).forEach((r, i) => {
        const y = 124 + i * 34;
        s.text(610, y, s.fit("semi", r.name, 12.5, 168), { font: "semi", size: 12.5, fill: ink });
        s.text(836, y, `${r.merged}/${r.opened}`, { font: "mono", size: 10.5, fill: t.muted, anchor: "end" });
        s.add(`<rect x="610" y="${y + 8}" width="226" height="3" rx="1.5" fill="${ink}" fill-opacity=".16"/>`,
          `<rect class="growx" style="animation-delay:${(0.4 + i * 0.08).toFixed(2)}s" x="610" y="${y + 8}" width="${((226 * r.merged) / maxM).toFixed(1)}" height="3" rx="1.5" fill="${ink}"/>`);
      });
    },
  };

  const merges = {
    name: "merges", alt: `Latest merged pull requests: ${o.latest.map((p) => `${p.title} (${p.repo})`).join("; ")}`,
    href: pulls, w: W.half, h: 420, tone: "surface",
    draw(s, t, mode) {
      const teal = mode === "light" ? "#0f9f88" : C.teal;
      caption(s, 28, 44, "Latest merges", teal);
      s.text(W.half - 28, 44, "upstream, live", { font: "mono", size: 11, fill: t.dim, anchor: "end" });
      if (!o.latest.length) return void s.text(28, 96, "No merged pull requests yet.", { size: 14, fill: t.muted });
      o.latest.forEach((p, i) => {
        const y = 96 + i * 64, d = 0.2 + i * 0.1;
        if (i < o.latest.length - 1) s.add(`<line x1="36" x2="36" y1="${y + 6}" y2="${y + 50}" stroke="${t.line}" stroke-width="2" stroke-dasharray="3 4"/>`);
        s.add(`<circle class="pop" style="animation-delay:${d.toFixed(2)}s" cx="36" cy="${y - 5}" r="9" fill="${teal}"/>`,
          `<path d="M31.5 ${y - 5}l3 3 5.5-6" fill="none" stroke="${C.ink}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`);
        if (i === 0 && fresh(p.at)) s.add(`<circle class="ping" cx="36" cy="${y - 5}" r="9" fill="${teal}"/>`);
        s.text(58, y, s.fit("semi", p.title, 14, W.half - 86), { font: "semi", size: 14, fill: t.fg, delay: d });
        s.text(58, y + 21, s.fit("mono", `${p.repo} #${p.number} · ${ago(p.at)}`, 11, W.half - 86), { font: "mono", size: 11, fill: t.muted, delay: d });
      });
    },
  };
  return [main, merges];
}
