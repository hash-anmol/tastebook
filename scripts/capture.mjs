#!/usr/bin/env node
// Saves real thumbnails into assets/thumbs/ using fixed file names (no JSON edits needed):
//   yt-<videoId>.jpg        YouTube launch films
//   x-<statusId>.jpg        X/Twitter launch films (video poster via fxtwitter)
//   site-<slug>.jpg         landing page screenshots (slug = lowercase name, a-z0-9 and dashes)
// Existing files are skipped, so it is safe to re-run. js/pages.js finds them by the same names.
//
// Usage:  node scripts/capture.mjs            (everything missing)
//         ONLY=sites node scripts/capture.mjs (sites | films)
//         CAPTURE_CHANNEL=chrome node scripts/capture.mjs   (use installed Chrome instead of Playwright's Chromium)

import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'assets/thumbs');
await mkdir(outDir, { recursive: true });
const only = process.env.ONLY || '';
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const exists = (p) => access(p).then(() => true, () => false);
const book = JSON.parse(await readFile(path.join(root, 'data/book.json'), 'utf8'));
const report = { films: [], sites: [] };
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36';

const grab = async (url) => {
  const r = await fetch(url, { headers: { 'user-agent': UA } });
  if (!r.ok) throw new Error(`${r.status}`);
  return Buffer.from(await r.arrayBuffer());
};

/* ---------------- films */
if (only !== 'sites') {
  for (const sec of book.sections.filter((s) => s.layout === 'video')) {
    const items = JSON.parse(await readFile(path.join(root, sec.file), 'utf8'));
    for (const e of items) {
      const yt = (String(e.url).match(/(?:v=|youtu\.be\/|shorts\/)([\w-]{11})/) || [])[1];
      const x = (String(e.url).match(/status\/(\d+)/) || [])[1];
      try {
        if (yt) {
          const file = path.join(outDir, `yt-${yt}.jpg`);
          if (await exists(file)) continue;
          let buf;
          for (const q of ['maxresdefault', 'hq720', 'hqdefault']) {
            try { buf = await grab(`https://i.ytimg.com/vi/${yt}/${q}.jpg`); if (buf.length > 4000) break; } catch {}
          }
          if (!buf) throw new Error('no thumbnail');
          await writeFile(file, buf);
          report.films.push({ company: e.company, ok: true });
          console.log(`✓ film ${e.company}`);
        } else if (x) {
          const file = path.join(outDir, `x-${x}.jpg`);
          if (await exists(file)) continue;
          const j = await (await fetch(`https://api.fxtwitter.com/status/${x}`, { headers: { 'user-agent': 'tastebook-capture' } })).json();
          const m = j?.tweet?.media;
          const poster = m?.videos?.[0]?.thumbnail_url || m?.photos?.[0]?.url;
          if (!poster) throw new Error('no poster');
          await writeFile(file, await grab(poster));
          report.films.push({ company: e.company, ok: true });
          console.log(`✓ poster ${e.company}`);
        }
      } catch (err) {
        report.films.push({ company: e.company, ok: false, error: err.message });
        console.log(`✗ film ${e.company}: ${err.message}`);
      }
    }
  }
}

/* ---------------- sites */
if (only !== 'films') {
  let chromium;
  try { ({ chromium } = await import('playwright')); } catch { console.log('playwright not installed — skipping screenshots'); }
  if (chromium) {
    const channel = process.env.CAPTURE_CHANNEL || undefined;
    const browser = await chromium.launch({ channel });
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, userAgent: UA, locale: 'en-US' });
    for (const sec of book.sections.filter((s) => s.layout === 'site')) {
      const items = JSON.parse(await readFile(path.join(root, sec.file), 'utf8'));
      for (const e of items) {
        const file = path.join(outDir, `site-${slug(e.name)}.jpg`);
        if (await exists(file)) continue;
        const page = await ctx.newPage();
        try {
          const resp = await page.goto(e.url, { waitUntil: 'domcontentloaded', timeout: 40000 });
          await page.waitForLoadState('networkidle', { timeout: 12000 }).catch(() => {});
          await page.waitForTimeout(Number(process.env.WAIT) || 3000);
          for (const t of ['Accept all', 'Accept', 'Got it', 'I agree', 'Allow all', 'OK', 'Reject all', 'Decline']) {
            const b = page.getByRole('button', { name: t, exact: true });
            if (await b.count().catch(() => 0)) { await b.first().click({ timeout: 800 }).catch(() => {}); break; }
          }
          await page.waitForTimeout(600);
          await page.screenshot({ path: file, type: 'jpeg', quality: 72 });
          report.sites.push({ name: e.name, ok: true, status: resp?.status(), title: await page.title() });
          console.log(`✓ site ${e.name} (${resp?.status()}) ${await page.title()}`);
        } catch (err) {
          report.sites.push({ name: e.name, ok: false, error: err.message.split('\n')[0] });
          console.log(`✗ site ${e.name}: ${err.message.split('\n')[0]}`);
        }
        await page.close();
      }
    }
    await browser.close();
  }
}
await writeFile(path.join(root, 'capture-report.json'), JSON.stringify(report, null, 2));
console.log('done');
