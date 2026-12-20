import { C } from "../render/theme.mjs";
import { W, ago, accent } from "./kit.mjs";

export default function now({ cfg, s: st }) {
  const rows = cfg.now.map((r) => ({ ...r, note: "" }));
  if (st.latestPush) rows.push({ label: "Latest push", text: `${st.latestPush.name}: ${st.latestPush.lastCommit.message}`, note: ago(st.latestPush.lastCommit.at) });
  const h = 92 + rows.length * 38;
  return [{
    name: "now", alt: `Now: ${rows.map((r) => `${r.label}: ${r.text}`).join("; ")}`, href: `https://${cfg.hero.site}`,
    w: W.full, h, tone: "surface",
    draw(s, t, mode) {
      const lime = accent(mode, C.lime);
      s.add(`<rect class="grow" x="30" y="28" width="5" height="${h - 56}" rx="2.5" fill="${lime}"/>`);
      s.text(54, 50, "NOW", { font: "mono", size: 11, ls: 1.4, fill: lime });
      s.text(90, 51, "currently", { font: "display", size: 18, fill: t.muted });
      rows.forEach((r, i) => {
        const y = 94 + i * 38;
        s.text(54, y, r.label.toUpperCase(), { font: "mono", size: 10, ls: 1, fill: t.dim });
        const noteW = r.note ? s.width("mono", r.note, 11) + 24 : 0;
        s.text(196, y, s.fit("semi", r.text, 15, W.full - 196 - 36 - noteW), { font: "semi", size: 15, fill: t.fg });
        if (r.note) s.text(W.full - 34, y, r.note, { font: "mono", size: 11, fill: t.dim, anchor: "end" });
      });
    },
  }];
}
