// Shared pieces every card uses: the frame, captions, chips, section headers, formatting.
import { Svg, sparkle, arrowBadge } from "../render/svg.mjs";
import { tokens, C, luminance } from "../render/theme.mjs";

// Content widths; each SVG adds 8px padding per side, so they tile 900 / 450 / 300 / 225 in the README.
export const W = { full: 884, half: 434, third: 284, quarter: 209 };
export const PALETTE = [C.lime, C.violet, C.blue, C.orange, C.teal, C.amber];

export const fmt = (v) => Number(v).toLocaleString("en-US");
export const ago = (iso, now = Date.now()) => {
  const d = Math.max(0, Math.round((now - new Date(iso)) / 86400000));
  return d === 0 ? "today" : d === 1 ? "yesterday" : d < 30 ? `${d} days ago` : d < 365 ? `${Math.round(d / 30)} mo ago` : `${Math.round(d / 365)} yr ago`;
};
export const day = (iso) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).toUpperCase();

// Lime is unreadable on the light surface; use a deeper lime there.
export const accent = (mode, color) => (mode === "light" && color === C.lime ? "#5c8f00" : color);
// Near-black brand colours vanish on the dark surface; lift them.
export const tile = (mode, hex) => (mode === "dark" && luminance(hex) < 0.02 ? "#2c2c33" : hex);

export async function render(card, mode, icons = {}) {
  const tone = typeof card.tone === "function" ? card.tone(mode) : card.tone;
  const t = tokens(mode, tone);
  const s = new Svg(card.w, card.h, card.alt);
  s.icons = icons;
  const r = card.r ?? 26;
  s.clip = s.id("card");
  s.def(`<clipPath id="${s.clip}"><rect width="${card.w}" height="${card.h}" rx="${r}"/></clipPath>`);
  const outline = tone === "surface" || tone === "ink" ? ` stroke="${t.line}" stroke-width="1.5"` : "";
  s.add(`<rect class="fade" style="animation-delay:0s" x=".75" y=".75" width="${card.w - 1.5}" height="${card.h - 1.5}" rx="${r}" fill="${t.bg}"${outline}/>`);
  card.draw(s, t, mode);
  return s.toString();
}

export const clipped = (s, ...inner) => s.add(`<g clip-path="url(#${s.clip})">${inner.join("")}</g>`);
export const caption = (s, x, y, text, fill, o = {}) => s.text(x, y, String(text).toUpperCase(), { font: "mono", size: 11, ls: 1.4, fill, ...o });

// Rounded label. Returns its width so callers can lay out a row.
export function chip(s, x, y, label, { bg, fg, font = "mono", size = 10.5, h = 22, pad = 10, ls = 0.8, upper = true, delay } = {}) {
  const text = upper ? String(label).toUpperCase() : String(label);
  const w = s.width(font, text, size, ls) + pad * 2;
  const d = delay ?? s.at();
  s.add(`<rect class="pop" style="animation-delay:${d.toFixed(2)}s" x="${x}" y="${y}" width="${w.toFixed(1)}" height="${h}" rx="${h / 2}" fill="${bg}"/>`);
  s.text(x + pad, y + h / 2 + size * 0.36, text, { font, size, ls, fill: fg, anim: "fade", delay: d + 0.1 });
  return w;
}

export const arrow = (s, cx, cy, r, bg, fg, delay) =>
  s.add(`<g class="pop" style="animation-delay:${(delay ?? s.at()).toFixed(2)}s">${arrowBadge(cx, cy, r, bg, fg)}</g>`);

export function sectionHead(name, title, note, color) {
  return {
    name, alt: title, w: W.full, h: 76, tone: "surface", r: 24,
    draw(s, t, mode) {
      s.add(sparkle(40, 38, 13, accent(mode, color)));
      s.text(64, 47, title, { font: "display", size: 26, ls: -0.5, fill: t.fg });
      s.text(W.full - 34, 43, note, { font: "mono", size: 11, ls: 0.6, fill: t.dim, anchor: "end" });
    },
  };
}
