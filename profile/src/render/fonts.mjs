// Real fonts, embedded per card as a subset (only the glyphs that card uses), and measured with
// the same font files so text layout is exact. All fonts are SIL OFL; licences sit next to them.
import { readFileSync } from "node:fs";
import opentype from "opentype.js";
import subsetFont from "subset-font";

const dir = new URL("../../assets/fonts/", import.meta.url);

export const FONTS = {
  display: { file: "bricolage-800", family: "PDisplay", weight: 800, fallback: "'Arial Black',sans-serif" },
  sans: { file: "inter-400", family: "PSans", weight: 400, fallback: "'Segoe UI',Helvetica,Arial,sans-serif" },
  semi: { file: "inter-600", family: "PSans", weight: 600, fallback: "'Segoe UI',Helvetica,Arial,sans-serif" },
  mono: { file: "jetbrains-mono-500", family: "PMono", weight: 500, fallback: "Consolas,monospace" },
};

const parsed = {};
function face(key) {
  if (!parsed[key]) {
    const buf = readFileSync(new URL(`${FONTS[key].file}.woff`, dir));
    parsed[key] = opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  }
  return parsed[key];
}

export function measure(key, text, size, letterSpacing = 0) {
  const s = String(text);
  return face(key).getAdvanceWidth(s, size, { kerning: true }) + letterSpacing * Math.max(0, [...s].length - 1);
}

const cache = new Map();
export async function fontFace(key, chars) {
  const id = `${key}|${chars}`;
  if (!cache.has(id)) {
    const src = readFileSync(new URL(`${FONTS[key].file}.woff2`, dir));
    cache.set(id, (await subsetFont(src, chars, { targetFormat: "woff2" })).toString("base64"));
  }
  const f = FONTS[key];
  return `@font-face{font-family:'${f.family}';font-weight:${f.weight};src:url(data:font/woff2;base64,${cache.get(id)}) format('woff2')}`;
}
