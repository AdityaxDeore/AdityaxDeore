import { C } from "../render/theme.mjs";
import { dots } from "../render/svg.mjs";
import { W, caption, clipped } from "./kit.mjs";

const SEG = [C.lime, C.ink, C.amber, C.paper, C.violet, C.orange, C.teal];
const burst = (cx, cy, r, stroke) =>
  `<g transform="translate(${cx} ${cy})"><g class="spin" stroke="${stroke}" stroke-width="5" stroke-linecap="round">${Array.from({ length: 6 }, (_, i) => { const a = (i * Math.PI) / 6; return `<line x1="${(-r * Math.cos(a)).toFixed(1)}" y1="${(-r * Math.sin(a)).toFixed(1)}" x2="${(r * Math.cos(a)).toFixed(1)}" y2="${(r * Math.sin(a)).toFixed(1)}"/>`; }).join("")}</g></g>`;

export default function languages({ cfg, s: st }) {
  const top = st.languages[0];
  return [{
    name: "languages", alt: `Top language ${top.name} ${top.pct.toFixed(0)}%; ${st.languages.map((l) => `${l.name} ${l.pct.toFixed(0)}%`).join(", ")}`,
    href: `https://github.com/${cfg.username}?tab=repositories`, w: W.full, h: 258, tone: C.blue,
    draw(s, t) {
      const w = W.full;
      clipped(s,
        `<circle class="pop" style="animation-delay:.2s" cx="${w - 30}" cy="6" r="104" fill="${C.amber}"/>`,
        `<g transform="translate(700 70) rotate(-28)"><g class="float"><rect class="pop" style="animation-delay:.3s" x="-72" y="-17" width="144" height="34" rx="17" fill="${C.lime}"/></g></g>`,
        burst(806, 132, 24, C.paper),
        dots(560, 38, 5, 4, 11, 2.2, C.ink, 0.35),
      );
      caption(s, 40, 46, cfg.languages?.length ? "Languages · what I build with most" : "Top language · by code size · public repos", t.muted);
      const size = Math.min(88, (520 / s.width("display", top.name, 100)) * 100);
      s.text(36, 134, top.name, { font: "display", size, ls: -3, fill: t.fg });
      s.text(46 + s.width("display", top.name, size, -3), 134, `${top.pct.toFixed(0)}%`, { font: "display", size: 34, fill: C.paper });

      let x = 40;
      const bw = w - 80;
      st.languages.forEach((l, i) => {
        const sw = (l.pct / 100) * bw;
        s.add(`<rect class="growx" style="animation-delay:${(0.2 + i * 0.1).toFixed(2)}s" x="${x.toFixed(1)}" y="158" width="${Math.max(sw - 6, 6).toFixed(1)}" height="20" rx="10" fill="${SEG[i % SEG.length]}"/>`);
        x += sw;
      });
      let lx = 40, ly = 206;
      st.languages.forEach((l, i) => {
        const need = 25 + s.width("semi", l.name, 13) + s.width("mono", "00%", 11);
        if (lx + need > w - 40) { lx = 40; ly += 24; } // wrap the legend instead of running off the card
        s.add(`<rect x="${lx}" y="${ly - 11}" width="12" height="12" rx="3" fill="${SEG[i % SEG.length]}"/>`);
        s.text(lx + 19, ly, l.name, { font: "semi", size: 13, fill: t.fg });
        const nx = lx + 25 + s.width("semi", l.name, 13);
        s.text(nx, ly, `${l.pct.toFixed(0)}%`, { font: "mono", size: 11, fill: t.muted });
        lx = nx + s.width("mono", `${l.pct.toFixed(0)}%`, 11) + 26;
      });
    },
  }];
}
