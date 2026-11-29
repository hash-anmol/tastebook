#!/usr/bin/env node
// Fills in missing thumbnails so the book doesn't depend on other people's CDNs.
//  - landing pages: real screenshots → assets/thumbs/site-<slug>.jpg  (sets `screenshot`)
//  - X/Twitter launch films: video poster via the public fxtwitter API → assets/thumbs/film-<slug>.jpg (sets `thumbnail`)
// Only touches entries that don't have a local asset yet. Safe to re-run.
// Usage: npm run capture   (needs: npx playwright install chromium)

import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'assets/thumbs');
await mkdir(outDir, { recursive: true });
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const exists = (p) => access(p).then(() => true, () => false);
const book = JSON.parse(await readFile(path.join(root, 'data/book.json'), 'utf8'));

let changed = 0;

/* -------- X / Twitter posters */
for (const sec of book.sections.filter((s) => s.layout === 'video')) {
  const file = path.join(root, sec.file);
  const items = JSON.parse(await readFile(file, 'utf8'));
  for (const e of items) {
    if (e.platform !== 'x' || (e.thumbnail && e.thumbnail.startsWith('assets/'))) continue;
    const id = (e.url.match(/status\/(\d+)/) || [])[1];
    if (!id) continue;
    try {
      const r = await fetch(`https://api.fxtwitter.com/status/${id}`, { headers: { 'user-agent': 'tastebook-capture' } });
      const j = await r.json();
      const media = j?.tweet?.media;
      const poster = media?.videos?.[0]?.thumbnail_url || media?.photos?.[0]?.url;
      if (!poster) { console.log(`· no poster for ${e.company}`); continue; }
      const img = Buffer.from(await (await fetch(poster)).arrayBuffer());
      const rel = `assets/thumbs/film-${slug(e.company)}-${id.slice(-6)}.jpg`;
      await writeFile(path.join(root, rel), img);
      e.thumbnail = rel;
      changed++;
      console.log(`✓ poster ${e.company}`);
    } catch (err) { console.log(`✗ ${e.company}: ${err.message}`); }
  }
  await writeFile(file, JSON.stringify(items, null, 2) + '\n');
}

/* -------- landing page screenshots */
let chromium;
try { ({ chromium } = await import('playwright')); } catch { console.log('playwright not installed — skipping screenshots'); }
if (chromium) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 990 }, deviceScaleFactor: 1, colorScheme: 'dark' });
  for (const sec of book.sections.filter((s) => s.layout === 'site')) {
    const file = path.join(root, sec.file);
    const items = JSON.parse(await readFile(file, 'utf8'));
    for (const e of items) {
      const rel = `assets/thumbs/site-${slug(e.name)}.jpg`;
      if (e.screenshot && await exists(path.join(root, e.screenshot))) continue;
      const page = await ctx.newPage();
      try {
        await page.goto(e.url, { waitUntil: 'networkidle', timeout: 45000 }).catch(() => {});
        await page.waitForTimeout(2500);
        // dismiss the most common cookie banners
        for (const t of ['Accept', 'Accept all', 'Got it', 'I agree', 'OK']) {
          const b = page.getByRole('button', { name: t, exact: true });
          if (await b.count().catch(() => 0)) { await b.first().click({ timeout: 1000 }).catch(() => {}); break; }
        }
        await page.screenshot({ path: path.join(root, rel), type: 'jpeg', quality: 72 });
        e.screenshot = rel;
        changed++;
        console.log(`✓ screenshot ${e.name}`);
      } catch (err) { console.log(`✗ ${e.name}: ${err.message}`); }
      await page.close();
    }
    await writeFile(file, JSON.stringify(items, null, 2) + '\n');
  }
  await browser.close();
}

console.log(`done — ${changed} new asset(s)`);
