import { C } from "../render/theme.mjs";
import { rings } from "../render/svg.mjs";
import { W, caption, clipped, accent, arrow } from "./kit.mjs";

export default function education({ cfg }) {
  const ed = cfg.education, certs = cfg.certifications;
  const total = certs.featured.length + certs.more;
  const linkedin = cfg.socials.find((x) => x.name === "LinkedIn")?.url || "";

  const pill = (name, label, href, bg, fg) => ({
    name, alt: label, href, w: W.half, h: 64, tone: "surface", r: 32,
    draw(s, t) {
      s.text(W.half / 2 - 12, 38, label, { font: "semi", size: 15, fill: t.fg, anchor: "middle" });
      arrow(s, W.half - 34, 32, 15, bg, fg);
    },
  });

  return [{
    name: "education", alt: `${ed.degree}, ${ed.school} (${ed.years}), CGPA ${ed.cgpa}; ${total} certifications including ${certs.featured.join(", ")}`,
    href: linkedin, w: W.half, h: 430, tone: "surface",
    draw(s, t, mode) {
      const w = W.half, violet = mode === "dark" ? "#a993ff" : C.violet;
      clipped(s, rings(w, 0, 34, 4, 15, C.amber, 0.7));
      caption(s, 28, 44, "Education", t.dim);
      s.add(`<rect class="pop" style="animation-delay:.1s" x="28" y="64" width="${w - 56}" height="96" rx="16" fill="${t.raised}"/>`);
      s.text(46, 96, s.fit("semi", ed.degree, 15, w - 160), { font: "semi", size: 15, fill: t.fg });
      s.text(w - 46, 96, ed.years, { font: "mono", size: 10.5, fill: t.dim, anchor: "end" });
      s.text(46, 118, ed.school, { size: 12.5, fill: t.muted });
      s.text(46, 142, `CGPA ${ed.cgpa}`, { font: "mono", size: 11, ls: 0.6, fill: accent(mode, C.lime) });

      caption(s, 28, 206, "Certifications", t.dim);
      s.text(w - 28, 214, String(total), { font: "display", size: 54, fill: violet, anchor: "end" });
      certs.featured.forEach((c, i) => {
        const y = 250 + i * 34;
        s.add(`<circle class="pop" cx="34" cy="${y - 4}" r="3.5" fill="${violet}"/>`);
        s.text(48, y, s.fit("semi", c, 13.5, w - 76), { font: "semi", size: 13.5, fill: t.fg });
      });
      if (certs.more) s.text(48, 250 + certs.featured.length * 34, `and ${certs.more} more`, { font: "mono", size: 10.5, fill: t.dim });
    },
  },
  pill("more-certs", `+${certs.more} more certifications`, `${linkedin.replace(/\/$/, "")}/details/certifications/`, C.violet, C.paper),
  pill("more-experience", "Full experience on LinkedIn", linkedin, C.lime, C.ink)];
}
