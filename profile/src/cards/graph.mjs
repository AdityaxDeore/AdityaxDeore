// Contribution graph for the last 12 months, with the days a PR got merged marked in violet.
// Cells ripple in left to right, a scan line keeps sweeping, merge days pulse.
import { C } from "../render/theme.mjs";
import { W, fmt, caption, accent } from "./kit.mjs";

const MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");

export default function graph({ cfg, s: st }) {
  const last = st.days.length - 1;
  const lastDow = new Date(`${st.days[last][0]}T00:00:00Z`).getUTCDay();
  const first = Math.max(0, last - (52 * 7 + lastDow)); // start on a Sunday, 53 columns
  const cells = st.days.slice(first);
  const prDays = st.oss.byDay;
  const prsInRange = cells.reduce((a, [d]) => a + (prDays[d] || 0), 0);
  const nonZero = cells.map(([, n]) => n).filter(Boolean).sort((a, b) => a - b);
  const q = (p) => nonZero[Math.floor((nonZero.length - 1) * p)] || 1;
  const cuts = [q(0.25), q(0.5), q(0.75)];
  const level = (n) => (n === 0 ? 0 : 1 + cuts.filter((c) => n > c).length);

  return [{
    name: "graph", alt: `${fmt(st.last12)} contributions and ${prsInRange} merged pull requests in the last 12 months`,
    href: `https://github.com/${cfg.username}`, w: W.full, h: 272, tone: "surface",
    draw(s, t, mode) {
      const green = accent(mode, C.lime), violet = mode === "dark" ? "#a993ff" : C.violet;
      const empty = mode === "dark" ? "#232328" : "#e7e3d8";
      const x0 = 70, y0 = 126, pitch = 15, cell = 12;

      caption(s, 36, 44, "Contributions · last 12 months", green);
      s.text(36, 84, `${fmt(st.last12)} contributions`, { font: "display", size: 30, ls: -0.5, fill: t.fg });
      s.text(W.full - 36, 62, `${prsInRange} PRs merged`, { font: "display", size: 20, fill: violet, anchor: "end" });
      s.text(W.full - 36, 84, `${st.activeDays} active days · ${st.current}-day streak`, { font: "mono", size: 11.5, fill: t.muted, anchor: "end" });

      ["Mon", "Wed", "Fri"].forEach((d, i) => s.text(36, y0 + (1 + i * 2) * pitch + 9, d, { font: "mono", size: 9.5, fill: t.dim, anim: "fade" }));

      let lastMonth = -1, out = "", marks = "";
      cells.forEach(([d, n], i) => {
        const col = Math.floor(i / 7), row = new Date(`${d}T00:00:00Z`).getUTCDay();
        const x = x0 + col * pitch, y = y0 + row * pitch;
        const m = +d.slice(5, 7) - 1;
        if (row === 0 && m !== lastMonth && col < 51) { s.text(x, y0 - 10, MONTHS[m], { font: "mono", size: 9.5, fill: t.dim, anim: "fade", delay: 0.2 + col * 0.015 }); lastMonth = m; }
        const lv = level(n);
        out += `<rect class="pop" style="animation-delay:${(0.2 + col * 0.018 + row * 0.012).toFixed(3)}s" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="3" fill="${lv ? green : empty}"${lv ? ` fill-opacity="${[0, 0.3, 0.55, 0.8, 1][lv]}"` : ""}><title>${d}: ${n} contributions${prDays[d] ? `, ${prDays[d]} PR merged` : ""}</title></rect>`;
        if (prDays[d]) marks += `<circle class="blink" style="animation-delay:${((col % 9) * 0.3).toFixed(1)}s" cx="${x + cell / 2}" cy="${y + cell / 2}" r="3.2" fill="${violet}" stroke="${t.bg}" stroke-width="1.2"/>`;
      });
      const cols = Math.ceil(cells.length / 7);
      s.add(out, marks);
      // A soft scan line keeps sweeping the year, so the graph feels alive.
      s.add(`<rect class="scan" style="--d:${cols * pitch}px;animation-delay:1.6s" x="${x0 - 3}" y="${y0 - 3}" width="${pitch}" height="${7 * pitch + 3}" rx="4" fill="${green}" fill-opacity=".16"/>`);

      // Legend.
      const ly = y0 + 7 * pitch + 22;
      s.text(x0, ly + 9, "Less", { font: "mono", size: 10, fill: t.dim, anim: "fade" });
      [0, 1, 2, 3, 4].forEach((lv, i) => s.add(`<rect x="${x0 + 36 + i * 16}" y="${ly}" width="12" height="12" rx="3" fill="${lv ? green : empty}"${lv ? ` fill-opacity="${[0, 0.3, 0.55, 0.8, 1][lv]}"` : ""}/>`));
      s.text(x0 + 36 + 5 * 16 + 4, ly + 9, "More", { font: "mono", size: 10, fill: t.dim, anim: "fade" });
      s.add(`<circle cx="${W.full - 150}" cy="${ly + 6}" r="4" fill="${violet}"/>`);
      s.text(W.full - 140, ly + 10, "PR merged that day", { font: "mono", size: 10, fill: t.dim, anim: "fade" });
    },
  }];
}
