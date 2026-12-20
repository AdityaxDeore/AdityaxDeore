import { C } from "../render/theme.mjs";
import { sparkle } from "../render/svg.mjs";
import { W, caption, clipped, accent } from "./kit.mjs";

export default function experience({ cfg }) {
  const roles = cfg.experience, shown = roles.slice(0, 3);
  const linkedin = cfg.socials.find((x) => x.name === "LinkedIn")?.url;
  return [{
    name: "experience", alt: `Experience: ${roles.map((e) => `${e.role}, ${e.org} (${e.dates})`).join("; ")}`, href: linkedin,
    w: W.half, h: 430, tone: "surface",
    draw(s, t, mode) {
      const w = W.half, h = 430, lime = accent(mode, C.lime);
      clipped(s, `<circle class="pop" style="animation-delay:.4s" cx="${w}" cy="${h}" r="74" fill="${C.violet}"/>`, sparkle(w - 30, h - 30, 11, C.lime));
      caption(s, 28, 44, "Experience", t.dim);
      s.text(w - 28, 82, String(roles.length), { font: "display", size: 58, fill: lime, anchor: "end" });
      s.text(w - 28, 100, "ROLES SO FAR", { font: "mono", size: 9, ls: 1, fill: t.dim, anchor: "end" });

      s.add(`<line class="fade" x1="36" x2="36" y1="${112}" y2="${112 + (shown.length - 1) * 98}" stroke="${t.line}" stroke-width="2"/>`);
      shown.forEach((e, i) => {
        const y = 120 + i * 98, current = /present/i.test(e.dates), d = 0.2 + i * 0.12;
        s.add(`<circle class="pop" style="animation-delay:${d.toFixed(2)}s" cx="36" cy="${y - 8}" r="7" fill="${current ? C.violet : t.bg}" stroke="${current ? C.violet : t.dim}" stroke-width="2"/>`);
        if (current) s.add(`<circle class="ping" cx="36" cy="${y - 8}" r="7" fill="${C.violet}"/>`);
        s.text(58, y, s.fit("display", e.role, 20, w - 58 - 92), { font: "display", size: 20, fill: t.fg, delay: d });
        s.text(58, y + 20, s.fit("semi", e.org, 13, w - 86), { font: "semi", size: 13, fill: t.muted, delay: d });
        s.text(58, y + 39, e.dates.toUpperCase(), { font: "mono", size: 10.5, ls: 0.6, fill: current ? lime : t.dim, delay: d });
        if (e.note) s.text(58, y + 59, s.fit("sans", `• ${e.note}`, 12, w - 58 - (i === shown.length - 1 ? 100 : 30)), { size: 12, fill: t.muted, delay: d });
      });
      if (roles.length > shown.length) s.text(58, h - 22, `+${roles.length - shown.length} earlier roles, see LinkedIn`, { font: "mono", size: 10.5, fill: t.dim });
    },
  }];
}
