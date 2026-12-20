// Fills templates/README.md:
//   {{card NAME}}   one card     {{group NAME}}   every card in that group, side by side     {{var}}   a value
import { esc } from "./render/svg.mjs";
import { widthOf } from "./cards/index.mjs";

export function buildReadme(template, cards, vars) {
  const byName = new Map(cards.map((c) => [c.name, c]));
  const pic = (c) => {
    const p = `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/dist/cards/${c.name}-dark.svg"><img src="profile/dist/cards/${c.name}-light.svg" width="${widthOf(c)}" alt="${esc(c.alt)}"></picture>`;
    return c.href ? `<a href="${esc(c.href)}">${p}</a>` : p;
  };
  return template
    .replace(/\{\{card ([\w-]+)\}\}/g, (_, name) => {
      if (!byName.has(name)) throw new Error(`templates/README.md uses unknown card "${name}"`);
      return pic(byName.get(name));
    })
    .replace(/\{\{group ([\w-]+)\}\}/g, (_, g) => cards.filter((c) => c.group === g).map(pic).join(""))
    .replace(/\{\{(\w+)\}\}/g, (_, k) => {
      if (!(k in vars)) throw new Error(`templates/README.md uses unknown value "${k}"`);
      return vars[k];
    });
}
