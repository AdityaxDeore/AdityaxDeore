import { C } from "../render/theme.mjs";
import { sparkle, wave, icon } from "../render/svg.mjs";
import { W, caption, clipped, arrow } from "./kit.mjs";

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-");

export default function footer({ cfg }) {
  const [line1, line2] = cfg.footer.lines;
  const card = {
    name: "footer", alt: `${line1} ${line2}`, href: cfg.footer.ctas[0]?.url, w: W.full, h: 300, tone: "ink", r: 30,
    draw(s, t) {
      const w = W.full, h = 300;
      clipped(s,
        `<g class="breathe"><circle class="pop" style="animation-delay:.15s" cx="764" cy="128" r="94" fill="${C.lime}"/></g>`,
        `<g transform="translate(640 212) rotate(-24)"><g class="float"><rect class="pop" style="animation-delay:.3s" x="-66" y="-16" width="132" height="32" rx="16" fill="${C.amber}"/></g></g>`,
        sparkle(846, 44, 20, C.paper),
      );
      s.add(wave(s, 560, 62, 104, C.orange, { amp: 5, period: 20, width: 4 }));
      caption(s, 44, 58, "Let's talk", C.lime);
      const size = Math.min(66, (560 / s.width("display", line1, 100, -2)) * 100);
      s.text(40, 132, line1, { font: "display", size, ls: -2, fill: C.paper });
      s.text(40, 132 + size * 1.02, line2, { font: "display", size, ls: -2, fill: C.lime });
      s.text(44, h - 34, `${cfg.hero.email} · ${cfg.hero.site}`, { font: "mono", size: 12, fill: t.muted, anim: "fade" });
      s.text(w - 36, h - 34, "Auto-updated every 3 hours via GitHub Actions", { font: "mono", size: 10.5, fill: t.dim, anchor: "end", anim: "fade" });
    },
  };

  const ctas = cfg.footer.ctas.map((b, i) => ({
    name: `cta-${slug(b.label)}`, group: "ctas", alt: b.label, href: b.url, w: W.third, h: 64, tone: i === 0 ? C.lime : "surface", r: 32,
    draw(s, t) {
      s.add(icon(s.icons[b.icon], 26, 22, 20, t.fg));
      s.text(58, 38, b.label, { font: "semi", size: 15, fill: t.fg });
      arrow(s, W.third - 34, 32, 15, i === 0 ? C.ink : C.lime, i === 0 ? C.lime : C.ink);
    },
  }));
  return [card, ...ctas];
}
