import { C } from "../render/theme.mjs";
import { sparkle } from "../render/svg.mjs";
import { W, fmt, caption } from "./kit.mjs";

export default function stats({ cfg, s: st }) {
  return [{
    name: "stats", alt: `${fmt(st.total)} contributions since ${st.firstYear}`, href: `https://github.com/${cfg.username}`,
    w: W.half, h: 480, tone: C.violet,
    draw(s, t) {
      const w = W.half;
      caption(s, 28, 44, `GitHub · since ${st.firstYear}`, C.lime);
      s.add(sparkle(390, 118, 20, C.lime));
      s.roll(24, 134, fmt(st.total), { size: 86, fill: t.fg, ls: -3 });
      s.text(28, 168, "contributions, all time", { font: "semi", size: 19, fill: t.fg });
      s.text(28, 192, `+${fmt(st.last12)} in the last 12 months`, { font: "mono", size: 12, fill: t.muted });

      // Last 12 months; this month in lime.
      const max = Math.max(1, ...st.monthly.map((m) => m.total));
      const slot = (w - 56) / 12, base = 290;
      st.monthly.forEach((m, i) => {
        const bh = Math.max(6, (m.total / max) * 66), x = 28 + i * slot + 4;
        s.add(`<rect class="grow" style="animation-delay:${(0.3 + i * 0.04).toFixed(2)}s" x="${x.toFixed(1)}" y="${(base - bh).toFixed(1)}" width="${(slot - 8).toFixed(1)}" height="${bh.toFixed(1)}" rx="5" fill="${m.current ? C.lime : C.paper}" fill-opacity="${m.current ? 1 : 0.22}"/>`);
        s.text(x + (slot - 8) / 2, base + 18, m.label, { font: "mono", size: 10, fill: t.dim, anchor: "middle", anim: "fade" });
      });

      const tiles = [["Commits", st.totals.commits], ["Pull requests", st.totals.prs], ["Code reviews", st.totals.reviews], ["Issues", st.totals.issues], ["Stars earned", st.stars], ["Followers", st.followers]];
      const tw = (w - 56 - 20) / 3;
      tiles.forEach(([label, v], i) => {
        const x = 28 + (i % 3) * (tw + 10), y = 332 + Math.floor(i / 3) * 72;
        s.add(`<rect class="pop" style="animation-delay:${(0.5 + i * 0.06).toFixed(2)}s" x="${x.toFixed(1)}" y="${y}" width="${tw.toFixed(1)}" height="62" rx="14" fill="${C.paper}" fill-opacity=".12"/>`);
        s.text(x + 14, y + 22, label.toUpperCase(), { font: "mono", size: 9, ls: 0.8, fill: t.muted });
        s.text(x + 14, y + 50, fmt(v), { font: "display", size: 24, fill: t.fg });
      });
    },
  }];
}
