import { C } from "../render/theme.mjs";
import { sparkle } from "../render/svg.mjs";
import { W, fmt, caption } from "./kit.mjs";

export default function history({ cfg, s: st }) {
  const { best, firstActive, years } = st;
  const sub = best.year === firstActive.year
    ? "my first year on GitHub"
    : `${st.growth}x more than ${firstActive.year}`;
  return [{
    name: "history", alt: `Contributions per year: ${years.map((y) => `${y.year} ${y.total}`).join(", ")}`,
    href: `https://github.com/${cfg.username}`, w: W.half, h: 420, tone: C.orange,
    draw(s, t) {
      const ink = C.ink;
      caption(s, 28, 44, `Contributions per year · since ${st.firstYear}`, t.muted);
      s.add(sparkle(394, 54, 22, C.violet));
      s.text(24, 150, String(best.year), { font: "display", size: 104, ls: -4, fill: ink });
      s.text(28, 186, `was the big one: ${fmt(best.total)}`, { font: "display", size: 22, fill: ink });
      s.text(28, 210, sub, { font: "mono", size: 11.5, fill: t.muted });

      // Smooth line through each year's total.
      const x0 = 40, x1 = 394, base = 366, top = 246;
      const max = Math.max(1, ...years.map((y) => y.total));
      const pts = years.map((y, i) => [years.length === 1 ? (x0 + x1) / 2 : x0 + (i * (x1 - x0)) / (years.length - 1), base - (y.total / max) * (base - top)]);
      let d = `M${pts[0][0]} ${pts[0][1].toFixed(1)}`, len = 0;
      for (let i = 1; i < pts.length; i++) {
        const [ax, ay] = pts[i - 1], [bx, by] = pts[i], mx = (ax + bx) / 2;
        d += `C${mx} ${ay.toFixed(1)} ${mx} ${by.toFixed(1)} ${bx} ${by.toFixed(1)}`;
        len += Math.hypot(bx - ax, by - ay) * 1.15;
      }
      s.add(`<path class="fade" style="animation-delay:.6s" d="${d}L${pts.at(-1)[0]} ${base}L${pts[0][0]} ${base}Z" fill="${ink}" fill-opacity=".12"/>`);
      s.add(`<line x1="${x0 - 12}" x2="${x1 + 12}" y1="${base}" y2="${base}" stroke="${ink}" stroke-opacity=".25" stroke-width="1.5"/>`);
      s.add(`<path class="dash" style="--len:${len.toFixed(0)};animation-delay:.3s" d="${d}" fill="none" stroke="${ink}" stroke-width="3" stroke-linecap="round" stroke-dasharray="${len.toFixed(0)}"/>`);
      s.add(sparkle(pts.at(-1)[0] - 30, pts.at(-1)[1] - 22, 9, ink));
      pts.forEach(([x, y], i) => {
        const isBest = years[i].year === best.year;
        s.add(`<circle class="pop" style="animation-delay:${(0.6 + i * 0.12).toFixed(2)}s" cx="${x}" cy="${y.toFixed(1)}" r="${isBest ? 7 : 5}" fill="${isBest ? C.violet : C.orange}" stroke="${ink}" stroke-width="2.5"/>`);
        s.text(x, base + 24, `'${String(years[i].year).slice(2)}`, { font: "mono", size: 11, fill: t.muted, anchor: "middle", anim: "fade" });
      });
    },
  }];
}
