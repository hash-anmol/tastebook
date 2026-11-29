# Contributing to Tastebook

Tastebook gets better with every page. Here's how to add yours.

## The bar

- **Originals only.** Link the official channel, the live site, the foundry. No re-uploads.
- **Say why it works.** Every entry has a `note`: one line, in your own words, on what makes it good. "Looks cool" doesn't count. "The product appears at 0:04 and nothing else moves" does.
- **No rehosting.** Don't commit images of other people's work by hand. The deploy workflow fills in thumbnails automatically.

## 1. Add an entry

Open the right file in [`/data`](data) and append an object.

**Launch film** — `data/launch-videos.json`
```json
{
  "title": "Introducing r1",
  "company": "Rabbit",
  "url": "https://www.youtube.com/watch?v=22wlLy7hKP4",
  "platform": "youtube",
  "year": 2024,
  "note": "Hardware reveal with a bold orange identity."
}
```
`platform`: `youtube` | `x` | `vimeo` | `web`. YouTube thumbnails are automatic. Optional: `thumbnail`, `via`, `viaUrl`.

**Landing page** — `data/landing-pages.json`
```json
{ "name": "Linear", "url": "https://linear.app", "category": "dev tools", "tags": ["dark", "minimal"], "note": "Restraint and crisp hierarchy set the benchmark." }
```

**Typeface** — `data/fonts.json`
```json
{
  "name": "Satoshi", "foundry": "Indian Type Foundry", "classification": "sans", "license": "free",
  "embed": { "provider": "fontshare", "family": "satoshi", "cssFamily": "Satoshi", "weights": [400, 700] },
  "url": "https://www.fontshare.com/fonts/satoshi",
  "usedBy": [{ "name": "Example", "url": "https://example.com" }],
  "pairsWith": ["Instrument Serif"], "vibe": ["modern"], "note": "Geometric warmth without the clichés."
}
```
`classification`: `sans` | `serif` | `mono` | `display`. `embed.provider`: `google` (use the exact Google Fonts family name), `fontshare` (use the slug) or `none` (commercial, shown in a fallback).

**Image style** — `data/image-styles.json`
```json
{
  "name": "Risograph", "slug": "risograph",
  "summary": "Flat spot-colour layers, visible grain, slightly off-register.",
  "traits": ["grainy", "2–3 spot colours"], "palette": ["#FF48B0", "#0078BF", "#FFE800", "#F7F3EA"],
  "prompt": "risograph print illustration, 3 spot colours…", "avoid": "smooth gradients",
  "goodFor": ["posters"], "references": [{ "label": "…", "url": "https://…" }]
}
```
The preview art is generated from `slug` and `palette`. Known slugs get bespoke art (riso, clay, halftone, glass, chrome, brutal, swiss, film, iso, aurora, pixel, collage, bento, doodle). Others get palette bands.

**Craft tool** — `data/tools.json`
```json
{ "name": "papercraft", "url": "https://github.com/xikhar/papercraft", "author": "xikhar", "kind": "Agent skill",
  "license": "MIT", "works": "AI coding agents", "tags": ["paper", "3D"],
  "note": "Pop-up paper scenes for pages, games and animation." }
```
Only tools that help with *taste*: styles, anti-slop checks, hand-made looks. Not general utilities.

**Before you submit a launch film:** confirm it's on the brand's own channel. `node scripts/verify-videos.mjs <videoId>` prints the real title and channel from YouTube.

## 2. Add a whole new section

Add one object to `sections` in [`data/book.json`](data/book.json) and create its data file:

```json
{
  "id": "motion",
  "title": "Motion",
  "kicker": "Movement with intent",
  "description": "Interactions and transitions worth stealing.",
  "file": "data/motion.json",
  "layout": "card",
  "perPage": 4
}
```

`layout: "card"` takes `{ "title", "url", "note", "image"?, "author"? }`. The section gets its own number plate, opener, ribbon tab, index entries and agent docs automatically.

## 3. Check and open a PR

```bash
npm run check     # validates every file
npm run dev       # look at your page in the book
```

Then open a pull request. CI runs the same check. Once merged, the deploy workflow captures thumbnails, regenerates `llms.txt` and the PDF, and publishes.

Not comfortable with Git? [Open an issue](../../issues/new/choose) with the link and why it belongs.
