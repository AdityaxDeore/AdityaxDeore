import { C, onColor } from "../render/theme.mjs";
import { rings, icon } from "../render/svg.mjs";
import { W, clipped, tile } from "./kit.mjs";

export default function stack({ cfg }) {
  const groups = [...new Set(cfg.stack.map((x) => x.group))].map((g) => [g, cfg.stack.filter((x) => x.group === g)]);
  const h = 104 + groups.length * 62;
  return [{
    name: "stack", alt: `Tech stack: ${groups.map(([g, xs]) => `${g}: ${xs.map((x) => x.name).join(", ")}`).join("; ")}`,
    w: W.full, h, tone: "surface",
    draw(s, t, mode) {
      clipped(s, `<circle class="pop" style="animation-delay:.3s" cx="${W.full}" cy="${h}" r="86" fill="${C.amber}"/>`, rings(W.full, h, 104, 3, 16, C.amber, 0.5));
      s.text(36, 58, "Tech stack", { font: "display", size: 28, ls: -0.5, fill: t.fg });
      s.text(W.full - 36, 54, `${cfg.stack.length} tools, daily drivers`, { font: "mono", size: 11, fill: t.dim, anchor: "end" });
      const label = mode === "light" ? "#c4520f" : C.orange;
      let k = 0;
      groups.forEach(([g, xs], row) => {
        const y = 96 + row * 62;
        s.text(36, y + 18, g.toUpperCase(), { font: "mono", size: 10.5, ls: 1, fill: label });
        s.text(36, y + 34, String(xs.length), { font: "mono", size: 10.5, fill: t.dim });
        xs.forEach((x, i) => {
          const tx = 186 + i * 52, bg = tile(mode, x.color), fg = onColor(bg), body = s.icons[x.icon];
          const d = (0.1 + k++ * 0.025).toFixed(3);
          const inner = body
            ? icon(body, tx + 10, y + 10, 24, fg)
            : `<text x="${tx + 22}" y="${y + 26}" font-family="'PMono',monospace" font-weight="500" font-size="10.5" fill="${fg}" text-anchor="middle">${x.name}</text>`;
          if (!body) s.use("mono", x.name);
          s.add(`<g class="pop" style="animation-delay:${d}s"><rect x="${tx}" y="${y}" width="44" height="44" rx="12" fill="${bg}"${bg === t.bg || mode === "dark" && bg === "#2c2c33" ? ` stroke="${t.line}"` : ""}/>${inner}<title>${x.name}</title></g>`);
        });
      });
    },
  }];
}
