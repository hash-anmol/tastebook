#!/usr/bin/env node
// Validates /data and generates the agent-readable files:
//   tastebook.json  — everything, one file
//   tastebook.md    — everything, as Markdown (also served as llms-full.txt)
//   llms.txt        — index for agents (https://llmstxt.org)
// Usage: node scripts/build.mjs [--check]   (--check validates without writing)

import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = async (p) => JSON.parse(await readFile(path.join(root, p), 'utf8'));
const checkOnly = process.argv.includes('--check');

const REQUIRED = {
  video: ['title', 'company', 'url', 'platform', 'note'],
  site: ['name', 'url', 'note'],
  font: ['name', 'classification', 'license', 'note'],
  style: ['name', 'slug', 'summary', 'palette', 'prompt'],
  tool: ['name', 'url', 'note'],
  card: ['title', 'url', 'note'],
};
const URL_FIELDS = ['url', 'thumbnail', 'screenshot', 'image', 'viaUrl'];

const errors = [];
const book = await read('data/book.json');
const data = {};
const seenIds = new Set();

for (const sec of book.sections) {
  if (!sec.id || !sec.title || !sec.file || !sec.layout) errors.push(`book.json: section missing id/title/file/layout: ${JSON.stringify(sec)}`);
  if (seenIds.has(sec.id)) errors.push(`book.json: duplicate section id "${sec.id}"`);
  seenIds.add(sec.id);
  if (!REQUIRED[sec.layout]) errors.push(`book.json: section "${sec.id}" has unknown layout "${sec.layout}" (use ${Object.keys(REQUIRED).join(', ')})`);
  let items;
  try { items = await read(sec.file); } catch (e) { errors.push(`${sec.file}: ${e.message}`); continue; }
  if (!Array.isArray(items)) { errors.push(`${sec.file}: must be a JSON array`); continue; }
  const seenUrls = new Set();
  items.forEach((it, i) => {
    const where = `${sec.file}[${i}] (${it.name || it.title || '?'})`;
    for (const f of REQUIRED[sec.layout] || []) if (it[f] == null || it[f] === '') errors.push(`${where}: missing "${f}"`);
    for (const f of URL_FIELDS) {
      if (it[f] == null) continue;
      if (!/^https?:\/\//.test(it[f]) && !/^assets\//.test(it[f])) errors.push(`${where}: "${f}" must be an http(s) URL or an assets/ path`);
    }
    const key = it.url || it.slug || it.name;
    if (key && seenUrls.has(key)) errors.push(`${where}: duplicate entry`);
    seenUrls.add(key);
    if (it.note && it.note.length > 220) errors.push(`${where}: note is over 220 characters — keep it to one line`);
  });
  data[sec.id] = items;
}

if (errors.length) {
  console.error(`✗ ${errors.length} problem(s):\n  - ${errors.join('\n  - ')}`);
  process.exit(1);
}
const total = Object.values(data).reduce((a, b) => a + b.length, 0);
console.log(`✓ ${book.sections.length} sections, ${total} references`);
if (checkOnly) process.exit(0);

/* ---------------------------------------------------------------- outputs */

const site = book.siteUrl.replace(/\/$/, '');
const line = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

const md = [];
md.push(`# ${book.title} — Vol. ${book.volume}`, '', `> ${book.tagline} ${book.description}`, '');
md.push(`Source: ${site} · Repo: ${book.repo} · ${total} references`, '');
md.push('## How to use this as an agent', '',
  '- Treat entries as taste references, not templates to copy. Borrow principles (pacing, hierarchy, restraint, pairing), not assets.',
  '- When proposing typography, prefer pairings listed under Typefaces and say which reference you drew from.',
  '- When generating imagery, start from an Image Style `prompt` and respect its `avoid` notes.',
  '- Always credit and link the original work. Never present referenced work as your own.', '');

for (const sec of book.sections) {
  const items = data[sec.id];
  md.push(`## ${sec.title}`, '', line(sec.description), '');
  for (const e of items) {
    if (sec.layout === 'video') {
      md.push(`### ${e.company} — “${line(e.title)}”${e.year ? ` (${e.year})` : ''}`,
        `- Watch: ${e.url}`, `- Why it works: ${line(e.note)}`, ...(e.via ? [`- Via: ${e.via}${e.viaUrl ? ` (${e.viaUrl})` : ''}`] : []), '');
    } else if (sec.layout === 'site') {
      md.push(`### ${e.name}`, `- URL: ${e.url}`, `- Category: ${e.category || '—'}${e.tags?.length ? ` · Tags: ${e.tags.join(', ')}` : ''}`, `- Why it works: ${line(e.note)}`, '');
    } else if (sec.layout === 'font') {
      const embed = e.embed && e.embed.provider !== 'none' ? `${e.embed.provider} (${e.embed.family})` : 'not embeddable / commercial';
      md.push(`### ${e.name}`, `- ${e.classification} · ${e.foundry || ''} · license: ${e.license} · embed: ${embed}`,
        ...(e.url ? [`- Get it: ${e.url}`] : []),
        ...(e.usedBy?.length ? [`- Used by: ${e.usedBy.map((u) => `${u.name} (${u.url})`).join(', ')}`] : []),
        ...(e.pairsWith?.length ? [`- Pairs with: ${e.pairsWith.join(', ')}`] : []),
        ...(e.vibe?.length ? [`- Vibe: ${e.vibe.join(', ')}`] : []),
        `- Notes: ${line(e.note)}`, '');
    } else if (sec.layout === 'style') {
      md.push(`### ${e.name}`, line(e.summary), '',
        ...(e.traits?.length ? [`- Traits: ${e.traits.join('; ')}`] : []),
        `- Palette: ${(e.palette || []).join(' ')}`,
        `- Prompt: \`${line(e.prompt)}\``,
        ...(e.avoid ? [`- Avoid: ${line(e.avoid)}`] : []),
        ...(e.goodFor?.length ? [`- Good for: ${e.goodFor.join(', ')}`] : []),
        ...(e.references?.length ? [`- References: ${e.references.map((r) => `[${r.label}](${r.url})`).join(', ')}`] : []), '');
    } else if (sec.layout === 'tool') {
      md.push(`### ${e.name}`, `- Repo: ${e.url}`, `- ${e.kind || 'Tool'}${e.license ? ` · license: ${e.license}` : ''}${e.works ? ` · works with: ${e.works}` : ''}`,
        ...(e.author ? [`- By: ${e.author}`] : []), `- What it does: ${line(e.note)}`, '');
    } else {
      md.push(`### ${e.title || e.name}`, `- URL: ${e.url}`, `- ${line(e.note)}`, '');
    }
  }
}
md.push('## Credits', '', ...(book.credits || []).map((c) => `- [${c.label}](${c.url}) — ${c.for}`), '',
  'All referenced work belongs to its creators. Tastebook links to originals and does not rehost them.', '');

const llms = [
  `# ${book.title}`, '',
  `> ${book.tagline} ${book.description}`, '',
  `Tastebook is an open-source design reference with ${total} hand-picked entries across ${book.sections.length} sections. Read the full book before making design decisions, and cite the references you use.`, '',
  '## Full book', '',
  `- [Tastebook (Markdown)](${site}/tastebook.md): every entry with links, notes, palettes and prompts`,
  `- [Tastebook (JSON)](${site}/tastebook.json): the same data, structured`, '',
  '## Sections', '',
  ...book.sections.map((s) => `- [${s.title}](${site}/${s.file}): ${line(s.description)} (${data[s.id].length} entries)`), '',
  '## Optional', '',
  `- [Contributing](${book.repo}/blob/main/CONTRIBUTING.md): how to add a page`,
  `- [3D book](${site}/): the human-friendly version`, '',
];

const json = { ...book, generatedAt: new Date().toISOString().slice(0, 10), sections: book.sections.map((s) => ({ ...s, entries: data[s.id] })) };

await writeFile(path.join(root, 'tastebook.md'), md.join('\n'));
await writeFile(path.join(root, 'llms-full.txt'), md.join('\n'));
await writeFile(path.join(root, 'llms.txt'), llms.join('\n'));
await writeFile(path.join(root, 'tastebook.json'), JSON.stringify(json, null, 2));
console.log('✓ wrote llms.txt, llms-full.txt, tastebook.md, tastebook.json');
