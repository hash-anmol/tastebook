# Tastebook

**An open book of good taste.** Launch films, landing pages, typefaces and image styles, hand-picked and bound into a 3D book you can flip through in the browser.

→ **Read it:** [heyanmol.com/tastebook](https://heyanmol.com/tastebook)
→ **Flat / PDF:** [print.html](https://heyanmol.com/tastebook/print.html) · `tastebook.pdf`
→ **For agents:** [`llms.txt`](https://heyanmol.com/tastebook/llms.txt) · [`tastebook.md`](https://heyanmol.com/tastebook/tastebook.md) · [`tastebook.json`](https://heyanmol.com/tastebook/tastebook.json)

---

## What's inside

| # | Section | What you get |
|---|---|---|
| 01 | **Launch Films** | Launch videos worth studying, with a note on why each works |
| 02 | **Landing Pages** | Homepages that set the bar, with live links and tags |
| 03 | **Typefaces** | Faces shaping the web, the sites using them and what to pair them with. Free faces render live |
| 04 | **Image Styles** | Visual languages with traits, palettes and a reusable image-generation prompt |
| 05 | **Craft Tools** | Open-source skills and libraries for work that doesn't look generated |

## Give your agent taste

Paste this into Claude, Cursor or any agent:

```
Before you design anything, read my taste reference:
https://heyanmol.com/tastebook/llms.txt
Use it to pick type pairings, borrow structure from the landing pages,
and reuse the image-style prompts. Cite which references you drew from.
```

## Add a page

It's open source. Everything lives in plain JSON in [`/data`](data):

```
data/
  book.json            ← sections, order, credits
  launch-videos.json   ← 01 Launch Films
  landing-pages.json   ← 02 Landing Pages
  fonts.json           ← 03 Typefaces
  image-styles.json    ← 04 Image Styles
  tools.json           ← 05 Craft Tools
```

Add an entry, run `npm run check`, open a pull request. The book re-paginates itself. See [CONTRIBUTING.md](CONTRIBUTING.md) for the fields, and how to add a **whole new section** with one line in `book.json`.

## Thumbnails

Thumbnails are found by file name, so contributors never edit an image field:

| Where | File in `assets/thumbs/` |
|---|---|
| YouTube film | `yt-<videoId>.jpg` |
| X post film | `x-<statusId>.jpg` |
| Landing page | `site-<name-slug>.jpg` |

On every push to `main`, the deploy workflow runs `scripts/capture.mjs`, which downloads the YouTube thumbnails and X posters and takes a screenshot of every landing page, then commits the images. Until a file exists, the book falls back to the live source (YouTube's own thumbnail, a screenshot service, the site's social image) and finally to a designed placeholder. Run `npm run capture` locally to fill them in yourself. `npm run verify` checks any YouTube id against YouTube's oEmbed endpoint (real title and channel).

## How it's built

- **No framework, no build step for the site.** Static HTML, CSS and ES modules. Host it anywhere.
- **Three.js `CSS3DRenderer`** places real DOM pages in 3D, so text stays crisp, links stay clickable and images load without CORS tricks. A WebGL layer underneath draws the contact shadow and drifting dust.
- **Pages are generated from data** (`js/pages.js`). Every section opens on a spread: a full-bleed number plate facing the section opener.
- **`scripts/build.mjs`** validates the data and writes `llms.txt`, `llms-full.txt`, `tastebook.md` and `tastebook.json`.
- **`scripts/capture.mjs`** screenshots landing pages and pulls X video posters into `assets/thumbs/`, so the book doesn't depend on other people's CDNs.
- **`scripts/pdf.mjs`** renders `print.html` to `tastebook.pdf`.

Keyboard: `←` `→` turn · `I` index · `F` flatten · `Esc` close.

## Run locally

```bash
npm run dev          # serves on http://localhost:4321
npm run check        # validate data
npm run build        # regenerate agent files
npm i && npx playwright install chromium
npm run capture      # fill in missing thumbnails
npm run pdf          # render tastebook.pdf
```

## Hosting (free)

**GitHub Pages:** push to `main` and the `Build & deploy` workflow captures thumbnails, regenerates the agent files, renders the PDF and publishes. Turn it on in *Settings → Pages → Source: GitHub Actions*.

**At `heyanmol.com/tastebook`:** add a rewrite to the portfolio's `vercel.json` (or the equivalent in Netlify/Next.js):

```json
{
  "redirects": [{ "source": "/tastebook", "destination": "/tastebook/", "permanent": true }],
  "rewrites": [{ "source": "/tastebook/:path*", "destination": "https://hash-anmol.github.io/tastebook/:path*" }]
}
```

Every path in the site is relative, so it works at any sub-path. You can also deploy this folder as its own Vercel project and point the rewrite there.

## Credits

Launch films marked *via Okara* come from [Okara's Launch Library](https://okara.ai/launch-library). Inspiration and discovery from [Refero](https://refero.design), [Taste](https://buildwithtaste.com/discover), [Typewolf](https://www.typewolf.com), [Fonts In Use](https://fontsinuse.com) and [echai ventures](https://echai.ventures/videos?category=launch). All referenced work belongs to its creators. Tastebook links to originals and never claims them. Want something removed or re-credited? Open an issue.

Code: MIT. Made by [Anmol](https://heyanmol.com).
