// Brand logos from Iconify (Simple Icons), cached in data/icons.json so runs don't depend on Iconify.
import { readFileSync, writeFileSync, existsSync } from "node:fs";

export async function loadIcons(names, file) {
  const icons = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
  const missing = [...new Set(names.filter(Boolean))].filter((n) => !icons[n]);
  for (const prefix of new Set(missing.map((n) => n.split(":")[0]))) {
    const want = missing.filter((n) => n.startsWith(`${prefix}:`)).map((n) => n.split(":")[1]);
    try {
      const json = await (await fetch(`https://api.iconify.design/${prefix}.json?icons=${want.join(",")}`)).json();
      for (const [k, v] of Object.entries(json.icons || {})) icons[`${prefix}:${k}`] = { body: v.body, w: v.width || json.width || 24, h: v.height || json.height || 24 };
    } catch (e) {
      console.warn(`icons: ${prefix} fetch failed, rendering without them (${e.message})`);
    }
  }
  if (missing.length) writeFileSync(file, JSON.stringify(icons, null, 1) + "\n");
  return icons;
}
