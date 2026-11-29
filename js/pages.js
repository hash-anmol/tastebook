// Turns book data into an ordered list of page objects.
// Each page: { kind, html, section?, label, entries?: [{title, sub}] }

export const esc = (s = '') =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const hash = (s) => {
  let h = 2166136261;
  for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return Math.abs(h);
};
const hostOf = (u) => {
  try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; }
};
const pad = (n) => String(n).padStart(2, '0');

/* ---------------------------------------------------------------- images */

// <img> with a fallback chain; final fallback swaps in a designed placeholder.
function img(srcs, alt, placeholder) {
  const list = srcs.filter(Boolean);
  if (!list.length) return placeholder;
  return `<img src="${esc(list[0])}" data-fallbacks="${esc(list.slice(1).join('|'))}" alt="${esc(alt)}"
    referrerpolicy="no-referrer" decoding="async" draggable="false" onerror="window.__tbImg&&window.__tbImg(this)">
    <template>${placeholder}</template>`;
}

export const slugify = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const ytId = (url) => (String(url).match(/(?:v=|youtu\.be\/|shorts\/)([\w-]{11})/) || [])[1];
const xId = (url) => (String(url).match(/status\/(\d+)/) || [])[1];

// Thumbnails are found by naming convention, so contributors never touch image fields.
// Local copies (written by scripts/capture.mjs) win; live sources are the fallback.
function filmThumbs(e) {
  const t = [];
  const y = ytId(e.url), x = xId(e.url);
  if (y) t.push(`assets/thumbs/yt-${y}.jpg`);
  if (x) t.push(`assets/thumbs/x-${x}.jpg`);
  if (e.thumbnail) t.push(e.thumbnail);
  if (y) t.push(`https://i.ytimg.com/vi/${y}/hqdefault.jpg`);
  return t;
}
function siteThumbs(e) {
  const t = [`assets/thumbs/site-${slugify(e.name)}.jpg`];
  if (e.screenshot) t.push(e.screenshot);
  t.push(`https://s0.wp.com/mshots/v1/${encodeURIComponent(e.url)}?w=900&h=560`,
    `https://image.thum.io/get/width/900/crop/560/noanimate/${e.url}`);
  if (e.thumbnail) t.push(e.thumbnail);
  return t;
}

/* ---------------------------------------------------------- entry cards */

const platformLabel = { youtube: 'YouTube', x: 'X', vimeo: 'Vimeo', web: 'Web' };

function videoCard(e) {
  const h = hash(e.company) % 360;
  const ph = `<div class="ph ph--film" style="--h:${h}">
      <span class="ph__sprockets"></span>
      <span class="ph__name">${esc(e.company)}</span>
      <span class="ph__line mono">${esc(e.title)}</span>
    </div>`;
  const thumbs = filmThumbs(e);
  return `<a class="card card--video" href="${esc(e.url)}" target="_blank" rel="noopener">
    <div class="thumb thumb--video">${img(thumbs, e.title, ph)}
      <span class="play" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg></span>
      <span class="badge mono">${platformLabel[e.platform] || 'Watch'}</span>
    </div>
    <div class="card__row"><h3 class="card__name">${esc(e.company)}</h3>${e.year ? `<span class="mono card__year">${e.year}</span>` : ''}</div>
    <p class="card__quote">${esc(e.title)}</p>
    <p class="card__note">${esc(e.note || '')}</p>
    ${e.via ? `<span class="via mono">via ${esc(e.via.replace(' Launch Library', ''))}</span>` : ''}
  </a>`;
}

function siteCard(e) {
  const h = hash(e.name) % 360;
  const ph = `<div class="ph ph--site" style="--h:${h}"><span class="ph__name">${esc(e.name)}</span><span class="ph__line mono">${esc(hostOf(e.url))}</span></div>`;
  return `<a class="card card--site" href="${esc(e.url)}" target="_blank" rel="noopener">
    <div class="thumb thumb--site">
      <div class="browser"><i></i><i></i><i></i><span class="mono">${esc(hostOf(e.url))}</span></div>
      <div class="thumb__img">${img(siteThumbs(e), e.name, ph)}</div>
    </div>
    <div class="card__row"><h3 class="card__name">${esc(e.name)}</h3><span class="mono card__year">${esc(e.category || '')}</span></div>
    <p class="card__note">${esc(e.note || '')}</p>
  </a>`;
}

const fallbackStack = {
  sans: `'Hanken Grotesk', 'Helvetica Neue', Arial, sans-serif`,
  serif: `'Fraunces', Georgia, serif`,
  mono: `'DM Mono', ui-monospace, monospace`,
  display: `'Fraunces', Georgia, serif`,
};
export function fontFamilyCss(f) {
  const fb = fallbackStack[f.classification] || fallbackStack.sans;
  if (f.embed && f.embed.provider && f.embed.provider !== 'none') {
    const fam = f.embed.cssFamily || (f.embed.provider === 'google' ? f.embed.family : f.name);
    return `'${fam}', ${fb}`;
  }
  return `'${f.name}', ${fb}`;
}

const samples = [
  'Taste is a muscle you build by looking.',
  'Make it simple, then make it beautiful.',
  'Good design is as little design as possible.',
  'Quiet confidence beats loud features.',
  'Every pixel is a decision.',
];

function fontCard(f, i) {
  const fam = fontFamilyCss(f);
  const live = f.embed && f.embed.provider && f.embed.provider !== 'none';
  const used = (f.usedBy || []).slice(0, 4)
    .map((u) => `<a href="${esc(u.url)}" target="_blank" rel="noopener">${esc(u.name)}</a>`).join('<span>·</span>');
  return `<article class="font" style="--ff:${esc(fam)}">
    <div class="font__aa" aria-hidden="true">Aa</div>
    <div class="font__body">
      <div class="card__row">
        <h3 class="font__name">${f.url ? `<a href="${esc(f.url)}" target="_blank" rel="noopener">${esc(f.name)}</a>` : esc(f.name)}</h3>
        <span class="mono tag ${f.license === 'free' ? 'tag--free' : ''}">${esc(f.license || '')}</span>
      </div>
      <p class="mono font__meta">${esc(f.classification || '')} · ${esc(f.foundry || '')}${live ? '' : ' · preview in fallback'}</p>
      <p class="font__sample">${esc(samples[i % samples.length])}</p>
      ${used ? `<p class="font__used"><span class="mono">Used by</span> ${used}</p>` : ''}
      ${f.pairsWith && f.pairsWith.length ? `<p class="font__pairs mono">Pairs with ${esc(f.pairsWith.slice(0, 3).join(', '))}</p>` : ''}
    </div>
  </article>`;
}

/* Image-style previews: pure CSS/SVG art generated from the style's palette. */
function stylePreview(s) {
  const p = (s.palette && s.palette.length ? s.palette : ['#111', '#e5482c', '#f2eee5', '#888']).concat(['#111', '#fff', '#888', '#ccc']);
  const k = (s.slug || s.name || '').toLowerCase();
  const has = (...w) => w.some((x) => k.includes(x));
  let art;
  if (has('riso')) {
    art = `<div class="sp sp-riso" style="background:${p[3]}"><i style="background:${p[0]};left:14%;top:18%"></i><i style="background:${p[1]};left:38%;top:30%"></i><i style="background:${p[2]};left:24%;top:46%"></i><b class="noise"></b></div>`;
  } else if (has('clay')) {
    art = `<div class="sp sp-clay" style="background:${p[3]}"><i style="--c:${p[0]};left:16%;top:30%;width:34%"></i><i style="--c:${p[1]};left:48%;top:18%;width:26%"></i><i style="--c:${p[2]};left:56%;top:52%;width:22%"></i></div>`;
  } else if (has('halftone', 'duotone')) {
    art = `<div class="sp sp-half" style="--a:${p[0]};--b:${p[1]}"><i></i></div>`;
  } else if (has('glass')) {
    art = `<div class="sp sp-glass" style="background:${p[3]}"><i style="background:${p[0]};left:8%;top:12%"></i><i style="background:${p[1]};left:52%;top:40%"></i><i style="background:${p[2]};left:30%;top:56%"></i><div class="sp-glass__pane"><span></span><span></span></div></div>`;
  } else if (has('chrome', 'y2k')) {
    art = `<div class="sp sp-chrome"><span>Y2K</span><em>✦</em><em>✧</em></div>`;
  } else if (has('brutal')) {
    art = `<div class="sp sp-brutal" style="background:${p[3]}"><div style="background:${p[0]}">BUY</div><div style="background:${p[1]}">NOW</div><div style="background:${p[2]}">★</div></div>`;
  } else if (has('swiss', 'international')) {
    art = `<div class="sp sp-swiss" style="background:${p[2] || '#f2f0ea'}"><i style="background:${p[0]}"></i><b></b><b></b><span>Helvetica<br>1957</span></div>`;
  } else if (has('film', 'editorial', 'photo')) {
    art = `<div class="sp sp-film" style="--a:${p[0]};--b:${p[1]};--c:${p[2]}"><div class="sp-film__frame"><i></i></div><span class="mono">KODAK PORTRA 400 &nbsp; 24</span><b class="noise"></b></div>`;
  } else if (has('iso')) {
    const cube = (x, y, c) => `<g transform="translate(${x},${y})"><path d="M0 -20 L26 -35 L52 -20 L26 -5Z" fill="${c}"/><path d="M0 -20 L26 -5 L26 25 L0 10Z" fill="${c}" opacity=".7"/><path d="M52 -20 L26 -5 L26 25 L52 10Z" fill="${c}" opacity=".45"/></g>`;
    art = `<div class="sp" style="background:${p[3]}"><svg viewBox="0 0 200 150" width="100%" height="100%">${cube(48, 80, p[0])}${cube(100, 80, p[1])}${cube(74, 65, p[2])}${cube(74, 50, p[0])}${cube(126, 95, p[2])}</svg></div>`;
  } else if (has('aurora', 'mesh', 'gradient')) {
    art = `<div class="sp sp-aurora" style="background:${p[3]}"><i style="background:${p[0]};left:-10%;top:-20%"></i><i style="background:${p[1]};left:40%;top:10%"></i><i style="background:${p[2]};left:10%;top:50%"></i><b class="noise"></b></div>`;
  } else if (has('pixel', 'dither')) {
    let rects = '';
    for (let y = 0; y < 12; y++) for (let x = 0; x < 16; x++) {
      const v = (Math.sin(x * 0.7) + Math.cos(y * 0.9) + ((x + y) % 2) * 0.6) / 2.6;
      const c = v > 0.45 ? p[0] : v > 0.1 ? p[1] : v > -0.3 ? p[2] : p[3];
      rects += `<rect x="${x}" y="${y}" width="1" height="1" fill="${c}"/>`;
    }
    art = `<div class="sp"><svg viewBox="0 0 16 12" width="100%" height="100%" preserveAspectRatio="none" shape-rendering="crispEdges">${rects}</svg></div>`;
  } else if (has('collage', 'cutout', 'paper')) {
    art = `<div class="sp" style="background:${p[3]}"><svg viewBox="0 0 200 150" width="100%" height="100%"><defs><filter id="ds"><feDropShadow dx="2" dy="3" stdDeviation="2" flood-opacity=".25"/></filter></defs>
      <path filter="url(#ds)" d="M20 30 L95 18 L110 70 L60 98 L14 80Z" fill="${p[0]}"/><path filter="url(#ds)" d="M90 50 Q140 20 180 52 L170 120 L100 128Z" fill="${p[1]}"/><circle filter="url(#ds)" cx="70" cy="105" r="26" fill="${p[2]}"/><path filter="url(#ds)" d="M130 18 l8 20 l20 2 l-16 12 l6 20 l-18 -12 l-18 12 l6 -20 l-16 -12 l20 -2z" fill="${p[0]}"/></svg></div>`;
  } else if (has('bento')) {
    art = `<div class="sp sp-bento" style="background:${p[3]}"><i style="background:${p[0]}"></i><i style="background:${p[1]}"></i><i style="background:${p[2]}"></i><i style="background:${p[1]}"></i><i style="background:${p[0]}"></i></div>`;
  } else if (has('doodle', 'hand', 'sketch', 'naive')) {
    art = `<div class="sp" style="background:${p[3]}"><svg viewBox="0 0 200 150" width="100%" height="100%" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="3">
      <path d="M30 100 C40 60 70 60 80 95 S120 130 130 90 S170 50 175 80" stroke="${p[0]}"/><circle cx="60" cy="45" r="16" stroke="${p[1]}"/><path d="M52 42h1M66 42h1M54 52q6 5 12 0" stroke="${p[1]}"/><path d="M140 30 l6 14 l15 1 l-12 9 l5 15 l-14 -9 l-13 9 l4 -15 l-12 -9 l15 -1z" stroke="${p[2]}"/><path d="M25 128 q10 -8 20 0 t20 0 t20 0" stroke="${p[0]}"/></svg></div>`;
  } else {
    art = `<div class="sp sp-bands">${p.slice(0, 4).map((c) => `<i style="background:${c}"></i>`).join('')}<b class="noise"></b></div>`;
  }
  return art;
}

function styleCard(s) {
  return `<article class="card card--style">
    <div class="thumb thumb--style">${stylePreview(s)}</div>
    <div class="card__row"><h3 class="card__name">${esc(s.name)}</h3>
      <span class="swatches">${(s.palette || []).slice(0, 5).map((c) => `<button class="swatch" style="background:${esc(c)}" data-copy="${esc(c)}" title="Copy ${esc(c)}"></button>`).join('')}</span></div>
    <p class="card__note">${esc(s.summary || '')}</p>
    ${s.prompt ? `<button class="prompt mono" data-copy="${esc(s.prompt)}" title="Copy prompt"><span class="prompt__t"><span>Prompt</span>${esc(s.prompt)}</span></button>` : ''}
  </article>`;
}

function genericCard(e) {
  const h = hash(e.title || e.name) % 360;
  const ph = `<div class="ph ph--site" style="--h:${h}"><span class="ph__name">${esc(e.title || e.name)}</span></div>`;
  return `<a class="card card--site" href="${esc(e.url || '#')}" target="_blank" rel="noopener">
    <div class="thumb thumb--site"><div class="thumb__img">${img([e.image || e.thumbnail], e.title || e.name, ph)}</div></div>
    <div class="card__row"><h3 class="card__name">${esc(e.title || e.name)}</h3>${e.author ? `<span class="mono card__year">${esc(e.author)}</span>` : ''}</div>
    <p class="card__note">${esc(e.note || '')}</p>
  </a>`;
}

function toolCard(e) {
  const repo = String(e.url).replace(/^https?:\/\/github\.com\//, '');
  return `<a class="tool" href="${esc(e.url)}" target="_blank" rel="noopener">
    <div class="tool__top"><h3 class="tool__name">${esc(e.name)}</h3>
      <span class="mono tool__kind">${esc(e.kind || '')}</span></div>
    <p class="mono tool__repo">${esc(repo)}${e.license ? ` · ${esc(e.license)}` : ''}</p>
    <p class="tool__note">${esc(e.note || '')}</p>
    <div class="tags">${(e.tags || []).slice(0, 3).map((t) => `<span class="tag mono">${esc(t)}</span>`).join('')}${e.works ? `<span class="mono tool__works">${esc(e.works)}</span>` : ''}</div>
  </a>`;
}

const renderers = { video: videoCard, site: siteCard, font: fontCard, style: styleCard, tool: toolCard, card: genericCard };
const entryTitle = (e) => e.company ? `${e.company} — ${e.title}` : (e.name || e.title);

/* -------------------------------------------------------------- pages */

const head = (left, right) => `<header class="rh mono"><span>${left}</span><span>${right}</span></header>`;

export function buildPages(book, sectionData) {
  const pages = [];
  const push = (p) => { p.index = pages.length; pages.push(p); return p; };
  const folio = () => pages.length; // page number == index (endpaper is 0)

  // 0 — front endpaper (left of first spread)
  push({
    kind: 'endpaper', label: 'Endpaper',
    html: `<div class="endpaper"><div class="exlibris">
        <p class="mono">Ex Libris</p>
        <p class="exlibris__name">Tastebook</p>
        <p class="mono exlibris__line">This book belongs to everyone<br />who cares how things look.</p>
      </div>
      <p class="endpaper__how mono">← → to turn &nbsp;·&nbsp; I for index &nbsp;·&nbsp; F to flatten</p></div>`,
  });

  // 1 — title page
  push({
    kind: 'title', label: 'Title',
    html: `<div class="titlepage">
      <p class="mono titlepage__vol">Volume ${esc(book.volume)}</p>
      <h1 class="titlepage__title">Taste<em>book</em></h1>
      <p class="titlepage__tag">${esc(book.tagline)}</p>
      <div class="titlepage__rule"></div>
      <p class="titlepage__desc">${esc(book.description)}</p>
      <p class="mono titlepage__ed">Edited by <a href="${esc(book.editor.url)}" target="_blank" rel="noopener">${esc(book.editor.name)}</a> &amp; contributors</p>
      <p class="mono titlepage__imprint">${esc(hostOf(book.siteUrl))}${esc(new URL(book.siteUrl).pathname)}</p>
    </div>`,
  });

  // 2 — contents (filled after we know section page numbers)
  const contents = push({ kind: 'contents', label: 'Contents', html: '' });

  // 3 — how to use
  push({
    kind: 'text', label: 'How to use',
    html: `${head('Preface', '')}<div class="prose">
      <h2>How to use<br /><em>this book.</em></h2>
      <p><b>Read it.</b> Turn pages with the arrow keys, by clicking a page edge, or by swiping. The ribbons below jump between sections.</p>
      <p><b>Steal from it.</b> Every card opens the original: the film, the live site, the foundry. Click a swatch to copy a colour and a prompt to copy the prompt.</p>
      <p><b>Hand it to an agent.</b> The whole book lives at <span class="mono">llms.txt</span>, <span class="mono">tastebook.md</span> and <span class="mono">tastebook.json</span>. Point your agent there before it designs anything.</p>
      <p><b>Add a page.</b> It's open source. Add an entry to a file in <span class="mono">/data</span> and open a pull request. To add a whole new section, add one line to <span class="mono">book.json</span>.</p>
      <p class="mono prose__fine">${esc(book.license)}</p>
    </div>`,
  });

  const toc = [];
  for (const sec of book.sections) {
    const items = sectionData[sec.id] || [];
    const n = book.sections.indexOf(sec) + 1;
    // plate must land on a left (even) page so the opener faces it
    if (pages.length % 2 === 1) {
      push({ kind: 'notes', label: 'Notes', section: sec.id, html: `${head('Notes', '')}<div class="notes"><div class="notes__lines"></div><p class="mono">Space for your own references.</p></div>` });
    }
    const plate = push({
      kind: 'plate', label: `${pad(n)} ${sec.title}`, section: sec.id,
      html: `<div class="plate"><span class="mono plate__k">Section</span><span class="plate__n">${pad(n)}</span><span class="mono plate__t">${esc(sec.title)}</span></div>`,
    });
    toc.push({ n, sec, page: plate.index, count: items.length });
    push({
      kind: 'opener', label: sec.title, section: sec.id,
      html: `${head(`${pad(n)} — ${esc(sec.title)}`, '')}<div class="opener">
        <p class="mono opener__k">${esc(sec.kicker || '')}</p>
        <h2 class="opener__title">${esc(sec.title)}</h2>
        <p class="opener__desc">${esc(sec.description || '')}</p>
        <div class="opener__stats mono"><span><b>${items.length}</b> entries</span><span><b>${Math.ceil(items.length / (sec.perPage || 4))}</b> pages</span></div>
        <ol class="opener__list">${items.slice(0, 10).map((e) => `<li>${esc(e.company || e.name || e.title)}</li>`).join('')}${items.length > 10 ? `<li class="mono">+${items.length - 10} more</li>` : ''}</ol>
        <p class="opener__add mono">Add yours → <span>${esc(sec.file)}</span></p>
      </div>`,
    });
    const per = sec.perPage || 4;
    const render = renderers[sec.layout] || genericCard;
    for (let i = 0; i < items.length; i += per) {
      const chunk = items.slice(i, i + per);
      const pg = push({
        kind: `entries entries--${sec.layout}`, label: sec.title, section: sec.id,
        entries: chunk.map(entryTitle),
        html: '',
      });
      pg.html = `${head(`${pad(n)} — ${esc(sec.title)}`, `${i + 1}–${i + chunk.length} / ${items.length}`)}
        <div class="grid grid--${sec.layout}">${chunk.map((e, j) => render(e, i + j)).join('')}</div>`;
    }
  }

  // credits & contribute: always on a left page, back endpaper closes the book
  if (pages.length % 2 === 1) {
    push({ kind: 'notes', label: 'Notes', html: `${head('Notes', '')}<div class="notes"><div class="notes__lines"></div><p class="mono">Space for your own references.</p></div>` });
  }
  const repoPath = new URL(book.repo).pathname.replace(/^\//, '');
  const credits = push({
    kind: 'text', label: 'Credits', section: 'credits',
    html: `${head('Credits &amp; contribute', '')}<div class="prose prose--credits">
      <h2>Credits.</h2>
      <p>Every card links to the original. Nothing here is ours. Thumbnails load from the source.</p>
      <ul class="credits">${(book.credits || []).map((c) => `<li><a href="${esc(c.url)}" target="_blank" rel="noopener">${esc(c.label)}</a><span class="mono">${esc(c.for || '')}</span></li>`).join('')}</ul>
      <h3 class="addyours">Add your own.</h3>
      <ol class="steps">
        <li>Add an entry to a file in <span class="mono">/data</span>.</li>
        <li>Run <span class="mono">npm run check</span>.</li>
        <li>Open a pull request on <a href="${esc(book.repo)}" target="_blank" rel="noopener">${esc(repoPath)}</a>.</li>
      </ol>
      <p class="fine">No Git? Open an issue with the link. Want something removed or re-credited? Same place.</p>
    </div>`,
  });
  toc.push({ n: '—', sec: { id: 'credits', title: 'Credits & contribute' }, page: credits.index, count: null });
  push({ kind: 'endpaper endpaper--back', label: 'Endpaper', html: `<div class="endpaper"></div>` });

  contents.html = `${head('Contents', '')}<div class="contents">
      <h2 class="contents__title">Contents</h2>
      <ol>${toc.map((t) => `<li><button data-goto="${t.page}">
        <span class="mono contents__n">${typeof t.n === 'number' ? pad(t.n) : t.n}</span>
        <span class="contents__t">${esc(t.sec.title)}</span>
        <span class="contents__dots"></span>
        <span class="mono contents__p">${t.page}</span></button></li>`).join('')}
      </ol>
      <p class="mono contents__foot">${Object.values(sectionData).reduce((a, b) => a + b.length, 0)} references · ${pages.length} pages · always growing</p>
    </div>`;

  pages.forEach((p, i) => {
    if (i > 0 && !['plate', 'endpaper', 'endpaper endpaper--back', 'colophon', 'title'].includes(p.kind)) {
      p.html += `<span class="folio mono">${i}</span>`;
    }
  });

  return { pages, toc };
}

export function fontLinks(fonts) {
  const google = fonts.filter((f) => f.embed && f.embed.provider === 'google' && f.embed.family);
  const share = fonts.filter((f) => f.embed && f.embed.provider === 'fontshare' && f.embed.family);
  const links = [];
  if (google.length) {
    const fam = google.map((f) => `family=${encodeURIComponent(f.embed.family).replace(/%20/g, '+')}:wght@${(f.embed.weights && f.embed.weights.length ? f.embed.weights : [400]).slice().sort((a, b) => a - b).join(';')}`);
    // keep URLs short enough; chunk by 12 families
    for (let i = 0; i < fam.length; i += 12) links.push(`https://fonts.googleapis.com/css2?${fam.slice(i, i + 12).join('&')}&display=swap`);
  }
  if (share.length) {
    links.push(`https://api.fontshare.com/v2/css?${share.map((f) => `f[]=${f.embed.family}@${(f.embed.weights || [400]).join(',')}`).join('&')}&display=swap`);
  }
  return links;
}
