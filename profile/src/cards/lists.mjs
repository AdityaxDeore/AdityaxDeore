// Repeating cards: featured projects, recently shipped repos, writing, and the section headers above them.
import { C, onColor } from "../render/theme.mjs";
import { sparkle, rings, wave, dots, icon } from "../render/svg.mjs";
import { W, PALETTE, ago, day, accent, arrow, chip, clipped, sectionHead } from "./kit.mjs";

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function project(p, i) {
  const color = PALETTE[i % PALETTE.length], fg = onColor(color);
  return {
    name: `project-${slug(p.name)}`, group: "projects", alt: `${p.name}${p.status ? ` (${p.status})` : ""}: ${p.description}`, href: p.href,
    w: W.third, h: 236, tone: "surface", r: 22,
    draw(s, t, mode) {
      const bx = 10, by = 10, bw = W.third - 20, bh = 116, clip = s.id("b");
      s.def(`<clipPath id="${clip}"><rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="16"/></clipPath>`);
      const deco = [
        `<circle class="breathe" cx="${bx + bw - 30}" cy="${by + 16}" r="50" fill="${fg}" fill-opacity=".16"/>`,
        rings(bx + bw - 20, by + bh, 26, 4, 13, fg, 0.35),
        wave(s, bx + 120, by + bh - 24, 110, fg, { amp: 4, period: 18, width: 2.5 }),
        dots(bx + 120, by + 18, 8, 3, 9, 1.8, fg, 0.45),
      ][i % 4];
      s.add(`<g class="pop" style="animation-delay:.05s"><rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="16" fill="${color}"/></g>`, `<g clip-path="url(#${clip})">${deco}</g>`);
      s.text(30, 104, p.name.trim()[0].toUpperCase(), { font: "display", size: 70, fill: fg, anim: "pop" });
      arrow(s, bx + bw - 24, by + 24, 14, fg === C.ink ? C.ink : C.paper, fg === C.ink ? C.paper : C.ink);

      s.text(18, 154, s.fit("display", p.name, 18, W.third - 36), { font: "display", size: 18, fill: t.fg });
      s.wrap("sans", p.description, 12, W.third - 36, 2).forEach((l, k) => s.text(18, 175 + k * 16, l, { size: 12, fill: t.muted }));
      const meta = [p.stars != null ? `★ ${p.stars}` : "", p.language].filter(Boolean).join("  ");
      if (meta) s.text(18, 220, meta, { font: "mono", size: 10.5, fill: t.dim });
      if (p.status) {
        const label = p.status.toUpperCase(), bg = p.status === "LIVE" ? accent(mode, C.lime) : C.amber;
        const cw = s.width("mono", label, 9.5, 0.8) + 18;
        chip(s, W.third - 18 - cw, 206, label, { bg, fg: onColor(bg), size: 9.5, h: 19, pad: 9 });
      }
    },
  };
}

function shippedCard(r) {
  return {
    name: `repo-${slug(r.name)}`, group: "shipped", alt: `${r.name}${r.description ? `: ${r.description}` : ""}, pushed ${ago(r.pushedAt)}`, href: r.url,
    w: W.third, h: 158, tone: "surface", r: 22,
    draw(s, t, mode) {
      const teal = mode === "light" ? "#0f9f88" : C.teal;
      s.add(`<circle cx="24" cy="30" r="4" fill="${teal}"/>`);
      s.text(36, 34, day(r.pushedAt), { font: "mono", size: 10, ls: 0.8, fill: t.dim });
      arrow(s, W.third - 30, 30, 12, t.fg, t.bg);
      s.text(22, 68, s.fit("display", r.name, 17, W.third - 44), { font: "display", size: 17, fill: t.fg });
      s.wrap("sans", r.description || "No description yet.", 12, W.third - 44, 2).forEach((l, k) => s.text(22, 90 + k * 16, l, { size: 12, fill: t.muted }));
      s.text(22, 140, r.language || "", { font: "mono", size: 10.5, fill: t.dim });
      s.text(W.third - 22, 140, r.stars ? `★ ${r.stars}` : ago(r.pushedAt), { font: "mono", size: 10.5, fill: t.dim, anchor: "end" });
    },
  };
}

function writing(cfg) {
  const posts = cfg.posts || [];
  if (posts.length) return posts.slice(0, 4).map((p) => ({
    name: `post-${slug(p.title)}`, group: "writing", alt: p.title, href: p.url, w: W.half, h: 150, tone: "surface", r: 22,
    draw(s, t) {
      clipped(s, `<circle class="pop" cx="${W.half}" cy="150" r="46" fill="${C.amber}"/>`);
      s.text(24, 36, day(p.date), { font: "mono", size: 10, ls: 0.8, fill: C.amber });
      arrow(s, W.half - 30, 30, 12, t.fg, t.bg);
      s.wrap("display", p.title, 17, W.half - 80, 2).forEach((l, k) => s.text(24, 68 + k * 22, l, { font: "display", size: 17, fill: t.fg }));
      if (p.summary) s.text(24, 128, s.fit("sans", p.summary, 12, W.half - 100), { size: 12, fill: t.muted });
    },
  }));
  return [{
    name: "blog", group: "writing", alt: `Blog: ${cfg.blog}`, href: cfg.blog, w: W.full, h: 150, tone: "surface", r: 24,
    draw(s, t, mode) {
      clipped(s, `<circle class="pop" style="animation-delay:.2s" cx="${W.full}" cy="150" r="104" fill="${C.amber}"/>`, sparkle(W.full - 46, 108, 18, C.ink));
      s.text(36, 46, "BLOG", { font: "mono", size: 11, ls: 1.4, fill: accent(mode, C.lime) });
      s.text(36, 88, cfg.blogTagline, { font: "display", size: 26, ls: -0.5, fill: t.fg });
      s.text(36, 118, `${cfg.blog.replace(/^https?:\/\//, "")} ↗`, { font: "mono", size: 12, fill: t.muted });
    },
  }];
}

function social(x, i) {
  return {
    name: `social-${slug(x.name)}`, group: "socials", alt: `${x.name}: ${x.handle}`, href: x.url || undefined,
    w: W.quarter, h: 66, tone: "surface", r: 33,
    draw(s, t) {
      s.add(`<g class="pop" style="animation-delay:${(i * 0.05).toFixed(2)}s"><circle cx="33" cy="33" r="21" fill="#ffffff" stroke="${t.line}"/>${icon(s.icons[x.icon], 22, 22, 22)}</g>`);
      s.text(64, 30, s.fit("semi", x.name, 14, W.quarter - 80), { font: "semi", size: 14, fill: t.fg });
      s.text(64, 47, s.fit("mono", x.handle, 9.5, W.quarter - 78), { font: "mono", size: 9.5, fill: t.dim });
    },
  };
}

export default function lists({ cfg, s: st }) {
  return [
    sectionHead("head-projects", "Featured projects", `${st.picks.length} picks · click a card to open it`, C.lime),
    ...st.picks.map(project),
    sectionHead("head-shipped", "Recently shipped", "latest pushes · public repos", C.teal),
    ...st.shipped.map(shippedCard),
    sectionHead("head-writing", "Latest writing", cfg.blog.replace(/^https?:\/\//, ""), C.amber),
    ...writing(cfg),
    sectionHead("head-connect", "Connect", "say hi anywhere", C.violet),
    ...cfg.socials.map(social),
  ];
}
