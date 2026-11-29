#!/usr/bin/env node
// Checks YouTube videos against YouTube's oEmbed endpoint (no API key).
// Prints the real title and channel for each id so you can confirm it is an official upload.
//   node scripts/verify-videos.mjs ID1 ID2 ...            check ids
//   node scripts/verify-videos.mjs --file research/x.json  check every {id} in a JSON array
//   node scripts/verify-videos.mjs --data                  check every YouTube entry in data/launch-videos.json
// Writes verify-result.json next to where you run it.

import { readFile, writeFile } from 'node:fs/promises';

const args = process.argv.slice(2);
let ids = [];
if (args[0] === '--file') ids = JSON.parse(await readFile(args[1], 'utf8')).map((x) => x.id);
else if (args[0] === '--data') {
  ids = JSON.parse(await readFile('data/launch-videos.json', 'utf8'))
    .map((e) => (String(e.url).match(/(?:v=|youtu\.be\/)([\w-]{11})/) || [])[1]).filter(Boolean);
} else ids = args;

const out = {};
const run = async (id) => {
  try {
    const r = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}&format=json`);
    if (!r.ok) { out[id] = { ok: false, status: r.status }; return; }
    const j = await r.json();
    out[id] = { ok: true, title: j.title, channel: j.author_name };
  } catch (e) { out[id] = { ok: false, error: e.message }; }
};
for (let i = 0; i < ids.length; i += 8) await Promise.all(ids.slice(i, i + 8).map(run));
for (const id of ids) console.log(id, out[id].ok ? `${out[id].channel} | ${out[id].title}` : `FAILED ${out[id].status || out[id].error}`);
await writeFile('verify-result.json', JSON.stringify(out, null, 2));
