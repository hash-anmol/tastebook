import { Book3D } from './book3d.js';
import { buildPages, fontLinks, esc } from './pages.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const body = document.body;

// image fallback chain → designed placeholder
window.__tbImg = (img) => {
  const rest = (img.dataset.fallbacks || '').split('|').filter(Boolean);
  if (rest.length) {
    img.dataset.fallbacks = rest.slice(1).join('|');
    img.src = rest[0];
    return;
  }
  const tpl = img.nextElementSibling;
  if (tpl && tpl.tagName === 'TEMPLATE') img.replaceWith(tpl.content.cloneNode(true));
  else img.remove();
};

async function load() {
  const book = await fetch('data/book.json').then((r) => r.json());
  const data = {};
  await Promise.all(book.sections.map(async (s) => {
    try { data[s.id] = await fetch(s.file).then((r) => r.json()); } catch { data[s.id] = []; }
  }));
  return { book, data };
}

function toast(msg) {
  const t = $('.toast');
  t.textContent = msg;
  t.classList.add('is-on');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove('is-on'), 1600);
}

async function copy(text, label = 'Copied') {
  try { await navigator.clipboard.writeText(text); toast(label); }
  catch { toast('Copy failed — select and copy manually'); }
}

const { book, data } = await load();
const fonts = book.sections.filter((s) => s.layout === 'font').flatMap((s) => data[s.id] || []);
for (const href of fontLinks(fonts)) {
  const l = document.createElement('link');
  l.rel = 'stylesheet'; l.href = href;
  document.head.appendChild(l);
}

const { pages, toc } = buildPages(book, data);
const N = pages.length;

const b3 = new Book3D({ stage: $('#stage'), gl: $('#gl') });

/* ------------------------------------------------------------ views
   spread mode : view s shows [pages[2s], pages[2s+1]]
   single mode : view j shows [blank, pages[j]] (j ≥ 1)                 */

let single = false;
let view = 0;

const viewCount = () => (single ? N - 1 : Math.ceil(N / 2));
const viewPages = (v) => (single ? [null, pages[v + 1]] : [pages[2 * v] || null, pages[2 * v + 1] || null]);
const viewOfPage = (i) => (single ? Math.max(0, i - 1) : Math.floor(i / 2));
const firstPageOf = (v) => (single ? v + 1 : 2 * v);
const progressOf = (v) => (viewCount() <= 1 ? 0 : v / (viewCount() - 1));

function render() {
  const [l, r] = viewPages(view);
  b3.setPages(l, r);
  b3.setProgress(progressOf(view));
  syncChrome();
}

function syncChrome() {
  const [l, r] = viewPages(view);
  const nums = [l, r].filter((p) => p && p.index > 0).map((p) => p.index);
  $('[data-folio]').textContent = nums.length ? `${nums.join('–')} / ${N - 1}` : `Cover`;
  $('[data-progress]').style.width = `${progressOf(view) * 100}%`;
  $('[data-action="prev"]').disabled = view <= 0;
  $('[data-action="next"]').disabled = view >= viewCount() - 1;
  const at = firstPageOf(view);
  let active = null;
  for (const t of toc) if (at + 1 >= t.page) active = t.sec.id;
  if (at <= 3) active = 'contents';
  $$('.ribbon-tab').forEach((b) => b.classList.toggle('is-active', b.dataset.sec === active));
  const hash = `#/p/${firstPageOf(view)}`;
  if (location.hash !== hash) history.replaceState(null, '', hash);
}

// Navigation coalesces: every input only moves `desired`; one runner turns leaves until
// the book catches up. Fast key presses become one longer jump instead of a long queue
// of full-length turns, and a reversal never replays stale steps.
let desired = 0;
let busy = null;
const clampView = (v) => Math.max(0, Math.min(viewCount() - 1, v));
const step = (d) => go(desired + d);
function go(target, { instant = false } = {}) {
  desired = clampView(target);
  if (instant) { if (!busy) { view = desired; render(); } return Promise.resolve(); }
  if (!busy) busy = run().finally(() => { busy = null; });
  return busy;
}
async function run() {
  while (view !== desired) {
    const target = desired;
    const dir = target > view ? 1 : -1;
    const [cl, cr] = viewPages(view);
    const [nl, nr] = viewPages(target);
    const gap = Math.abs(target - view);
    const ghosts = Math.min(3, gap - 1);
    const p = progressOf(target);
    view = target;
    syncChrome();
    const ms = gap > 1 ? 760 : 900;
    if (dir > 0) {
      await b3.turn(1, { front: cr, back: single ? null : nl, under: nr, landed: single ? null : nl, progressTo: p, ghosts, ms });
    } else {
      await b3.turn(-1, { front: nr, back: single ? null : cl, under: nl, landed: nr, progressTo: p, ghosts, ms });
    }
  }
}
const goPage = (i) => go(viewOfPage(i));

/* ------------------------------------------------------------ open / close */

let isOpen = false;
async function openBook(toView) {
  if (isOpen) return toView != null && go(toView);
  isOpen = true;
  body.classList.remove('is-closed');
  body.classList.add('is-opening');
  view = desired = 0;
  render();
  await b3.openBook();
  body.classList.remove('is-opening');
  body.classList.add('is-open');
  if (toView) await go(toView);
}
async function closeBook() {
  if (!isOpen) return;
  isOpen = false;
  body.classList.remove('is-open');
  body.classList.add('is-closed');
  view = desired = 0;
  await b3.closeBook();
  history.replaceState(null, '', location.pathname + location.search);
}

b3.onResize = (s) => {
  if (s === single) return;
  const page = firstPageOf(view) + (single ? 0 : 1);
  single = s;
  body.classList.toggle('is-single', single);
  view = desired = viewOfPage(page);
  if (isOpen) render();
};
b3.onResize(b3.single);

/* ------------------------------------------------------------ chrome */

const ribbons = $('.ribbons');
ribbons.innerHTML = [`<button class="ribbon-tab" data-sec="contents" data-goto="2"><span class="mono">00</span>Contents</button>`]
  .concat(toc.map((t) => `<button class="ribbon-tab" data-sec="${t.sec.id}" data-goto="${t.page}"><span class="mono">${typeof t.n === 'number' ? String(t.n).padStart(2, '0') : '—'}</span>${esc(t.sec.id === 'credits' ? 'Credits' : t.sec.title)}</button>`))
  .join('');

const repo = $('[data-repo]');
repo.href = book.repo;

const agentUrl = `${book.siteUrl.replace(/\/$/, '')}/llms.txt`;
$('[data-agent-prompt]').textContent =
`Before you design anything, read my taste reference:
${agentUrl}

It links to the full Tastebook (launch films, landing pages,
typefaces, image styles) as Markdown and JSON. Use it to:
- pick type pairings from the Typefaces section,
- borrow structure and restraint from the Landing Pages,
- reuse the image-style prompts for any generated imagery.
Cite which references you drew from.`;

// PDF: prefer a CI-built tastebook.pdf, else the printable flat view
fetch('tastebook.pdf', { method: 'HEAD' }).then((r) => {
  if (r.ok && (r.headers.get('content-type') || '').includes('pdf')) $('[data-pdf]').href = 'tastebook.pdf';
}).catch(() => {});

// index
function buildIndex(q = '') {
  q = q.trim().toLowerCase();
  let html = '';
  for (const sec of book.sections) {
    const items = pages.filter((p) => p.section === sec.id && p.entries)
      .flatMap((p) => p.entries.map((t) => ({ t, page: p.index })))
      .filter((x) => !q || x.t.toLowerCase().includes(q));
    if (!items.length) continue;
    html += `<p class="ix-sec mono"><span>${esc(sec.title)}</span><span>${items.length}</span></p>`;
    html += items.map((x) => `<button class="ix-item" data-goto="${x.page}"><span>${esc(x.t)}</span><span class="mono">p.${x.page}</span></button>`).join('');
  }
  $('.drawer__body').innerHTML = html || `<p class="ix-sec mono">Nothing found</p>`;
}
buildIndex();
$('.drawer__search').addEventListener('input', (e) => buildIndex(e.target.value));
const indexEl = $('#index');
const toggleIndex = (on = !indexEl.classList.contains('is-open')) => {
  indexEl.classList.toggle('is-open', on);
  indexEl.setAttribute('aria-hidden', String(!on));
  if (on) setTimeout(() => $('.drawer__search').focus({ preventScroll: true }), 300);
};
const agentsEl = $('#agents');
const toggleAgents = (on) => { agentsEl.classList.toggle('is-open', on); agentsEl.setAttribute('aria-hidden', String(!on)); };

/* ------------------------------------------------------------ input */

document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-action]');
  const g = e.target.closest('[data-goto]');
  const c = e.target.closest('[data-copy]');
  if (c) { e.preventDefault(); copy(c.dataset.copy, c.dataset.copy.length < 10 ? `Copied ${c.dataset.copy}` : 'Prompt copied'); return; }
  if (g) {
    e.preventDefault();
    toggleIndex(false);
    const i = +g.dataset.goto;
    isOpen ? goPage(i) : openBook(viewOfPage(i));
    return;
  }
  if (a) {
    const act = a.dataset.action;
    if (act === 'open') openBook();
    if (act === 'home') closeBook();
    if (act === 'prev') step(-1);
    if (act === 'next') step(1);
    if (act === 'index') toggleIndex();
    if (act === 'close-index') toggleIndex(false);
    if (act === 'agents') toggleAgents(true);
    if (act === 'close-agents') toggleAgents(false);
    if (act === 'copy-prompt') copy($('[data-agent-prompt]').textContent, 'Prompt copied');
    return;
  }
  if (e.target === agentsEl) toggleAgents(false);
});

// clicks on the book itself: open when closed, flip by half when open
const stage = $('#stage');
let down = null;
stage.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
stage.addEventListener('pointerup', (e) => {
  if (!down) return;
  const dx = e.clientX - down.x, dy = e.clientY - down.y;
  const dt = performance.now() - down.t;
  down = null;
  if (e.target.closest('a, button')) return;
  if (!isOpen) { if (e.target.closest('.board, .page, .edge, .spine')) openBook(); return; }
  if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) && dt < 800) { step(dx < 0 ? 1 : -1); return; }
  if (Math.abs(dx) < 6 && Math.abs(dy) < 6 && e.target.closest('.page')) {
    const pageEl = e.target.closest('.page');
    if (pageEl.classList.contains('page--right') || single) step(1);
    else step(-1);
  }
});

let wheelLock = 0;
addEventListener('wheel', (e) => {
  if (!isOpen || indexEl.classList.contains('is-open') || agentsEl.classList.contains('is-open')) return;
  const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
  if (Math.abs(d) < 18 || performance.now() < wheelLock) return;
  wheelLock = performance.now() + 900;
  step(d > 0 ? 1 : -1);
}, { passive: true });

addEventListener('keydown', (e) => {
  if (e.target.matches('input, textarea')) { if (e.key === 'Escape') toggleIndex(false); return; }
  if (e.key === 'Escape') { toggleIndex(false); toggleAgents(false); return; }
  if (!isOpen) { if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight') { e.preventDefault(); openBook(); } return; }
  if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') { e.preventDefault(); step(1); }
  if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); step(-1); }
  if (e.key === 'Home') go(0);
  if (e.key === 'End') go(viewCount() - 1);
  if (e.key.toLowerCase() === 'i') { e.preventDefault(); toggleIndex(); }
  if (e.key.toLowerCase() === 'f') { b3.setFlat(!b3.flat); toast(b3.flat ? 'Flat reading' : 'Tilted'); }
});

/* ------------------------------------------------------------ boot */

await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 2500))]).catch(() => {});
body.classList.add('is-ready');
const m = location.hash.match(/^#\/p\/(\d+)/);
const secHash = location.hash.match(/^#\/([\w-]+)$/);
if (m) openBook(viewOfPage(+m[1]));
else if (secHash) {
  const t = toc.find((x) => x.sec.id === secHash[1]);
  if (t) openBook(viewOfPage(t.page));
}
