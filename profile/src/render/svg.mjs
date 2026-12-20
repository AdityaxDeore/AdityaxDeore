// SVG builder: text with embedded fonts, rolling numbers, shapes and the shared motion CSS.
// Motion is entrance + gentle ambient loops; README images can't receive hover, so nothing relies on it.
import { FONTS, measure, fontFace } from "./fonts.mjs";

export const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const n = (v) => +Number(v).toFixed(2);

const CSS = `
.up{animation:up .7s cubic-bezier(.2,.8,.2,1) both}
.fade{animation:fade .8s ease-out both}
.pop{transform-box:fill-box;transform-origin:center;animation:pop .6s cubic-bezier(.3,1.5,.5,1) both}
.grow{transform-box:fill-box;transform-origin:50% 100%;animation:grow .8s cubic-bezier(.2,.8,.2,1) both}
.growx{transform-box:fill-box;transform-origin:0 50%;animation:growx .9s cubic-bezier(.2,.8,.2,1) both}
.roll{animation:roll 1.5s cubic-bezier(.16,1,.3,1) both}
.spin{transform-box:fill-box;transform-origin:center;animation:spin 16s linear infinite}
.float{animation:float 5s ease-in-out infinite alternate}
.drift{animation:drift 2.6s linear infinite}
.ping{transform-box:fill-box;transform-origin:center;animation:ping 2.2s ease-out infinite}
.breathe{transform-box:fill-box;transform-origin:center;animation:breathe 5s ease-in-out infinite alternate}
.dash{animation:dash 1.8s cubic-bezier(.2,.8,.2,1) both}
.blink{animation:blink 2.6s ease-in-out infinite}
.scan{animation:scan 7s linear infinite both}
@keyframes up{from{opacity:0;transform:translateY(14px)}}
@keyframes fade{from{opacity:0}}
@keyframes pop{from{opacity:0;transform:scale(.2)}}
@keyframes grow{from{transform:scaleY(0)}}
@keyframes growx{from{transform:scaleX(0)}}
@keyframes roll{from{transform:translateY(var(--from))}}
@keyframes spin{to{transform:rotate(360deg)}}
@keyframes float{to{transform:translate(4px,-10px) rotate(5deg)}}
@keyframes drift{to{transform:translateX(var(--p))}}
@keyframes ping{0%{opacity:.8;transform:scale(1)}80%,100%{opacity:0;transform:scale(3)}}
@keyframes breathe{to{transform:scale(1.07)}}
@keyframes dash{from{stroke-dashoffset:var(--len)}}
@keyframes blink{50%{opacity:.3}}
@keyframes scan{from{transform:translateX(0)}to{transform:translateX(var(--d))}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}`;

export class Svg {
  constructor(w, h, title, pad = 8) {
    Object.assign(this, { w, h, title, pad });
    this.parts = [];
    this.defs = [];
    this.chars = {};
    this.t = 0.05;
    this.uid = 0;
  }
  id(p = "u") { return `${p}${this.uid++}`; }
  at(step = 0.05) { const d = this.t; this.t += step; return d; }
  add(...s) { this.parts.push(...s); return this; }
  def(s) { this.defs.push(s); return this; }
  anim(cls, delay) { return cls ? ` class="${cls}" style="animation-delay:${n(delay ?? this.at())}s"` : ""; }
  use(font, str) { const set = (this.chars[font] ??= new Set()); for (const ch of String(str)) set.add(ch); }

  width(font, str, size, ls = 0) { return measure(font, str, size, ls); }
  fit(font, str, size, max, ls = 0) {
    let s = String(str);
    if (measure(font, s, size, ls) <= max) return s;
    while (s.length > 1 && measure(font, `${s}…`, size, ls) > max) s = s.slice(0, -1);
    return `${s.trimEnd()}…`;
  }
  wrap(font, str, size, max, lines = 2) {
    const out = [];
    let cur = "";
    for (const w of String(str).split(/\s+/).filter(Boolean)) {
      const next = cur ? `${cur} ${w}` : w;
      if (cur && measure(font, next, size) > max) { out.push(cur); cur = w; } else cur = next;
    }
    if (cur) out.push(cur);
    if (out.length > lines) { out.length = lines; out[lines - 1] = `${out[lines - 1]} …`; }
    return out.map((l) => this.fit(font, l.replace(/ …$/, "…"), size, max));
  }

  text(x, y, str, o = {}) {
    const font = o.font || "sans";
    const f = FONTS[font];
    this.use(font, str);
    return this.add(`<text${this.anim(o.anim === undefined ? "up" : o.anim, o.delay)} x="${n(x)}" y="${n(y)}" font-family="'${f.family}',${f.fallback}" font-weight="${f.weight}" font-size="${o.size || 14}"${o.ls ? ` letter-spacing="${o.ls}"` : ""} fill="${o.fill}"${o.anchor ? ` text-anchor="${o.anchor}"` : ""}>${esc(str)}</text>`);
  }

  // Odometer: each digit column rolls from 0 up to its value. Returns the rendered width.
  roll(x, y, value, o = {}) {
    const font = o.font || "display", size = o.size || 64, f = FONTS[font], ls = o.ls || 0;
    const s = String(value), lh = size * 1.1, clip = this.id("r");
    this.use(font, `0123456789${s}`);
    const total = measure(font, s, size, ls);
    this.def(`<clipPath id="${clip}"><rect x="${n(x - 4)}" y="${n(y - size * 0.95)}" width="${n(total + 12)}" height="${n(size * 1.2)}"/></clipPath>`);
    const attrs = `font-family="'${f.family}',${f.fallback}" font-weight="${f.weight}" font-size="${size}" fill="${o.fill}"`;
    let out = `<g clip-path="url(#${clip})">`, cx = x;
    [...s].forEach((ch, i) => {
      const w = measure(font, ch, size) + ls;
      if (/\d/.test(ch)) {
        const d = +ch;
        const col = Array.from({ length: d + 1 }, (_, k) => `<text x="${n(cx)}" y="${n(y - (d - k) * lh)}" ${attrs}>${k}</text>`).join("");
        out += `<g class="roll" style="--from:${n(d * lh)}px;animation-delay:${n((o.delay ?? 0.1) + i * 0.07)}s">${col}</g>`;
      } else out += `<text x="${n(cx)}" y="${n(y)}" ${attrs}>${esc(ch)}</text>`;
      cx += w;
    });
    this.add(`${out}</g>`);
    return total;
  }

  async toString() {
    const faces = await Promise.all(Object.entries(this.chars).map(([font, set]) => fontFace(font, [...set].join("") || " ")));
    const W = this.w + this.pad * 2, H = this.h + this.pad * 2;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(this.title)}">
<title>${esc(this.title)}</title>
<style>${faces.join("")}${CSS}</style>
<defs>${this.defs.join("")}</defs>
<g transform="translate(${this.pad} ${this.pad})">
${this.parts.join("\n")}
</g>
</svg>
`;
  }
}

// ---------------------------------------------------------------- shapes (plain strings)
export const sparkle = (cx, cy, r, fill, cls = "spin") =>
  `<g transform="translate(${n(cx)} ${n(cy)})"><path${cls ? ` class="${cls}"` : ""} d="M0 ${-r}Q0 0 ${r} 0Q0 0 0 ${r}Q0 0 ${-r} 0Q0 0 0 ${-r}Z" fill="${fill}"/></g>`;

export const rings = (cx, cy, r0, count, gap, stroke, opacity = 0.25) =>
  `<g class="breathe" fill="none" stroke="${stroke}" stroke-opacity="${opacity}" stroke-width="1.5">${Array.from({ length: count }, (_, i) => `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r0 + i * gap)}"/>`).join("")}</g>`;

export function wave(svg, x, y, w, stroke, { amp = 5, period = 22, width = 3 } = {}) {
  const clip = svg.id("w");
  svg.def(`<clipPath id="${clip}"><rect x="${n(x)}" y="${n(y - amp - width)}" width="${n(w)}" height="${n(amp * 2 + width * 2)}"/></clipPath>`);
  let d = `M${n(x - period)} ${n(y)}`;
  for (let px = x - period; px < x + w + period; px += period) d += `q${period / 4} ${-amp * 2} ${period / 2} 0t${period / 2} 0`;
  return `<g clip-path="url(#${clip})"><path class="drift" style="--p:${period}px" d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round"/></g>`;
}

export const dots = (x, y, cols, rows, gap, r, fill, opacity = 0.5) =>
  `<g fill="${fill}" fill-opacity="${opacity}">${Array.from({ length: cols * rows }, (_, i) => `<circle cx="${n(x + (i % cols) * gap)}" cy="${n(y + Math.floor(i / cols) * gap)}" r="${r}"/>`).join("")}</g>`;

export const arrowBadge = (cx, cy, r, bg, fg) =>
  `<g transform="translate(${n(cx)} ${n(cy)})"><circle r="${r}" fill="${bg}"/><path d="M${n(-r * 0.32)} ${n(r * 0.32)}L${n(r * 0.32)} ${n(-r * 0.32)}M${n(-r * 0.2)} ${n(-r * 0.34)}H${n(r * 0.34)}V${n(r * 0.2)}" fill="none" stroke="${fg}" stroke-width="${n(Math.max(1.6, r * 0.16))}" stroke-linecap="round" stroke-linejoin="round"/></g>`;

// Progress ring that sweeps to `pct` (0-100) on load.
export function ring(cx, cy, r, pct, stroke, track, width) {
  const c = 2 * Math.PI * r, on = (c * Math.min(100, Math.max(0, pct))) / 100;
  return `<circle cx="${n(cx)}" cy="${n(cy)}" r="${r}" fill="none" stroke="${track}" stroke-width="${width}"/>` +
    `<circle class="dash" style="--len:${n(on)}" cx="${n(cx)}" cy="${n(cy)}" r="${r}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-dasharray="${n(on)} ${n(c)}" stroke-dashoffset="0" transform="rotate(-90 ${n(cx)} ${n(cy)})"/>`;
}

// Inline an Iconify icon at x,y. Entries are a 24x24 body string or { body, w, h }.
export function icon(entry, x, y, size, color) {
  if (!entry) return "";
  const { body, w = 24, h = 24 } = typeof entry === "string" ? { body: entry } : entry;
  const paint = color ? ` style="color:${color}" fill="${color}"` : "";
  return `<svg x="${n(x)}" y="${n(y)}" width="${size}" height="${size}" viewBox="0 0 ${w} ${h}"${paint}>${body}</svg>`;
}
