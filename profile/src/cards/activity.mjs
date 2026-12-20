import { C } from "../render/theme.mjs";
import { wave, ring } from "../render/svg.mjs";
import { W, fmt, caption } from "./kit.mjs";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default function activity({ cfg, s: st }) {
  const pct = Math.round((st.activeDays / 365) * 100);
  return [{
    name: "activity", alt: `${st.current}-day streak, active on ${st.activeDays} of the last 365 days`, href: `https://github.com/${cfg.username}`,
    w: W.half, h: 480, tone: C.lime,
    draw(s, t) {
      const w = W.half, ink = C.ink;
      caption(s, 28, 44, "Streak · last 12 months", t.muted);
      s.add(wave(s, 300, 39, 106, ink, { amp: 4, period: 18, width: 2.5 }));

      const nw = s.roll(22, 158, st.current, { size: 116, fill: ink, ls: -4 });
      s.text(36 + nw, 114, "days", { font: "display", size: 30, fill: ink });
      s.text(36 + nw, 140, st.current ? "in a row." : "streak", { font: "semi", size: 17, fill: ink });

      s.add(ring(368, 106, 38, pct, ink, `${ink}26`, 9));
      s.text(368, 113, `${pct}%`, { font: "display", size: 20, fill: ink, anchor: "middle" });
      s.text(368, 166, "DAYS ACTIVE", { font: "mono", size: 9, ls: 1, fill: t.muted, anchor: "middle" });

      const pw = s.width("display", st.personality, 19) + 36;
      s.add(`<rect class="pop" x="28" y="194" width="${pw.toFixed(1)}" height="42" rx="21" fill="${ink}"/>`);
      s.text(46, 222, st.personality, { font: "display", size: 19, fill: C.lime, anim: "fade" });
      const px = 28 + pw + 16;
      s.text(px, 207, "CODING PERSONALITY", { font: "mono", size: 9, ls: 1, fill: t.muted });
      s.text(px, 223, `active on ${st.activeDays} of the`, { font: "semi", size: 12, fill: ink });
      s.text(px, 238, `last 365 days, longest ${st.longest}`, { font: "semi", size: 12, fill: ink });

      // Every day of the last year as a dot, one column per week.
      const last = st.days.slice(-364), max = Math.max(1, ...last.map(([, n]) => n));
      const cols = [];
      for (let c = 0; c < 52; c++) {
        let g = "";
        for (let r = 0; r < 7; r++) {
          const n = last[c * 7 + r]?.[1] ?? 0;
          const o = n === 0 ? 0.13 : [0.4, 0.6, 0.8, 1][Math.min(3, Math.floor((n / max) * 4))];
          g += `<circle cx="${(30 + c * 7.3).toFixed(1)}" cy="${(262 + r * 7.3).toFixed(1)}" r="2.4" fill-opacity="${o}"/>`;
        }
        cols.push(`<g class="fade" style="animation-delay:${(0.3 + c * 0.012).toFixed(3)}s">${g}</g>`);
      }
      s.add(`<g fill="${ink}">${cols.join("")}</g>`);

      // Which weekday the work lands on.
      const wmax = Math.max(1, ...st.weekday), top = st.weekday.indexOf(wmax);
      const slot = (w - 56) / 7, base = 436;
      st.weekday.forEach((v, i) => {
        const bh = Math.max(6, (v / wmax) * 100), x = 28 + i * slot + 5;
        s.add(`<rect class="grow" style="animation-delay:${(0.5 + i * 0.06).toFixed(2)}s" x="${x.toFixed(1)}" y="${(base - bh).toFixed(1)}" width="${(slot - 10).toFixed(1)}" height="${bh.toFixed(1)}" rx="7" fill="${ink}" fill-opacity="${i === top ? 1 : 0.24}"/>`);
        s.text(x + (slot - 10) / 2, base + 20, DAYS[i], { font: "semi", size: 11, fill: ink, anchor: "middle", anim: "fade" });
      });
    },
  }];
}
