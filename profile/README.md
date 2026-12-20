# Profile cards

Generates the root `README.md` and every SVG card in `dist/cards/` from live GitHub data.
A GitHub Action reruns it every 3 hours, so streaks, merges and stats stay current.

```
data/profile.json     everything about you: hero, now, experience, projects, stack, socials
data/stats.json       last GitHub snapshot (lets you re-render offline)
data/icons.json       cached brand logos from Iconify (Simple Icons)
templates/README.md   page layout: {{card name}}, {{group name}}, {{username}}
src/github/           API client, queries, collection
src/stats/            derive the numbers; validate refuses glitchy snapshots
src/render/           embedded fonts (subset per card), theme, SVG builder + shapes
src/cards/            one file per card
assets/fonts/         Bricolage Grotesque, Inter, JetBrains Mono (SIL OFL, licences included)
test/                 node --test self-check
```

```sh
npm ci
GITHUB_TOKEN=... npm run generate   # live
npm run offline                     # re-render from data/stats.json
npm test
```

To change content, edit `data/profile.json`. To change the order of sections, edit `templates/README.md`.
