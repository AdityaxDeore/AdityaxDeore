import { C } from "../render/theme.mjs";
import { sparkle, rings } from "../render/svg.mjs";
import { W, fmt, caption, clipped, chip } from "./kit.mjs";
import { measure } from "../render/fonts.mjs";

export default function hero({ cfg, s: st }) {
  const tagline = `${cfg.tagline} ${fmt(st.oss.merged)} merged PRs and counting.`;
  const H = measure("sans", tagline, 15) > 540 ? 424 : 400; // room for a second tagline line
  return [{
    name: "hero", alt: `${cfg.name}, ${cfg.title}`, href: `https://${cfg.hero.site}`, w: W.full, h: H, tone: "ink", r: 30,
    draw(s, t) {
      const w = W.full, h = H;
      clipped(s,
        rings(650, 196, 70, 6, 26, C.paper, 0.1),
        `<g class="breathe"><circle class="pop" style="animation-delay:.15s" cx="742" cy="190" r="112" fill="${C.lime}"/></g>`,
        `<g transform="translate(660 312) rotate(-14)"><g class="float"><rect class="pop" style="animation-delay:.3s" x="-44" y="-44" width="88" height="88" rx="18" fill="${C.violet}"/></g></g>`,
        `<circle class="pop" style="animation-delay:.4s" cx="${w}" cy="${h}" r="140" fill="${C.amber}"/>`,
        sparkle(818, 326, 30, C.paper),
        sparkle(566, 96, 10, C.lime),
      );

      caption(s, 44, 60, `github.com/${cfg.username}`, C.lime);
      // Status pill, top right.
      const badge = cfg.hero.badge.toUpperCase();
      const bw = s.width("mono", badge, 11, 1) + 44;
      s.add(`<rect class="pop" x="${w - 30 - bw}" y="30" width="${bw}" height="28" rx="14" fill="${C.lime}"/>`,
        `<circle cx="${w - 30 - bw + 16}" cy="44" r="4.5" fill="${C.ink}"/><circle class="ping" cx="${w - 30 - bw + 16}" cy="44" r="4.5" fill="${C.ink}"/>`);
      s.text(w - 30 - bw + 28, 48, badge, { font: "mono", size: 11, ls: 1, fill: C.ink, anim: "fade" });

      const [first, ...rest] = cfg.name.split(" ");
      s.text(40, 146, first, { font: "display", size: 86, ls: -3, fill: C.paper });
      s.text(40, 226, rest.join(" "), { font: "display", size: 86, ls: -3, fill: C.lime });
      s.text(44, 272, cfg.title, { font: "semi", size: 22, fill: C.paper });
      const lines = s.wrap("sans", tagline, 15, 540, 2);
      lines.forEach((l, i) => s.text(44, 300 + i * 21, l, { size: 15, fill: t.muted }));

      let x = 44;
      const y = 300 + lines.length * 21 + 4;
      for (const e of cfg.experience.filter((e) => e.featured).slice(0, 2))
        x += chip(s, x, y, `${e.role} @ ${e.org}`, { bg: "#25252b", fg: C.paper, font: "semi", size: 12, h: 30, pad: 14, ls: 0, upper: false }) + 10;

      // Location · site · email, separated by lime dots.
      let fx = 44;
      [cfg.location, cfg.hero.site, cfg.hero.email].forEach((part, i) => {
        if (i) { s.add(`<circle cx="${fx + 9}" cy="${h - 26}" r="2.5" fill="${C.lime}"/>`); fx += 18; }
        s.text(fx, h - 22, part, { font: "mono", size: 12, fill: t.muted, anim: "fade" });
        fx += s.width("mono", part, 12);
      });
    },
  }];
}
