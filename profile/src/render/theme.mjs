// One palette for every card. Solid colours only: no gradients anywhere.
export const C = {
  lime: "#c8f25a",
  violet: "#5b34f2",
  blue: "#2f9bff",
  amber: "#ffb21e",
  orange: "#ff7a3d",
  teal: "#2fd8bd",
  ink: "#0e0e11",
  paper: "#fbfaf5",
};

const SURFACE = {
  dark: { bg: "#151518", line: "#29292e", fg: "#f4f2ec", muted: "#a9a69f", dim: "#6f6c66", raised: "#1e1e22" },
  light: { bg: "#f7f5ef", line: "#e2ddd1", fg: "#141416", muted: "#54514b", dim: "#8a867d", raised: "#ece8de" },
};
const INK = { bg: C.ink, line: "#25252b", fg: "#f4f2ec", muted: "#a9a69f", dim: "#6f6c66", raised: "#1c1c21" };

export function luminance(hex) {
  const h = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
// Pick whichever of ink / paper has more contrast on this colour.
export const onColor = (hex) => ((luminance(hex) + 0.05) / (luminance(C.ink) + 0.05) > (luminance(C.paper) + 0.05) / (luminance(hex) + 0.05) ? C.ink : C.paper);

// tone: "surface" follows light/dark, "ink" is always dark, a hex is a full-colour card.
export function tokens(mode, tone) {
  if (tone === "surface") return { ...SURFACE[mode], tone };
  if (tone === "ink") return { ...INK, tone };
  const fg = onColor(tone);
  return { bg: tone, fg, muted: `${fg}c4`, dim: `${fg}8c`, line: `${fg}26`, raised: `${fg}1f`, tone };
}
