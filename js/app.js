import { $, $$, esc, uid, ymd, addDays, monday, dayNo, fmtLong, DOW, toast, fileToCanvas, canvasBlob, dominantColour, loadImg, hex, unhex, rgb2hsl, hsl2rgb } from './util.js';
import { icon, TYPES, TYPEN, COLOURS, COLN, COLHEX, MATERIALS, OCCASIONS, SEASONS, DIFFICULTY, SORTS, PROMPTS, nearestColour } from './data.js';
import { S, load, saveItem, saveBlob, delBlob, deleteItem, img, itemList, markWorn, daysSinceWorn, wornThisWeek, openSheet, closeSheet, sheetOpen, saveProfile } from './state.js';
import { autoMask, Editor, modelReady, cleanCanvas } from './cutout.js';
import { persist } from './store.js';
import * as PG from './playground.js';
import * as DY from './diary.js';
import * as ST from './settings.js';

/* ---------- router ---------- */
const VIEWS = { home: ['Home', 'home'], wardrobe: ['Wardrobe', 'hanger'], playground: ['Playground', 'sparkle'], diary: ['Diary', 'calendar'], settings: ['Settings', 'settings'] };
export const params = () => new URLSearchParams(location.hash.split('?')[1] || '');
export function go(view, p) { const q = p ? '?' + new URLSearchParams(p) : ''; if (location.hash === `#${view}${q}`) route(); else location.hash = `${view}${q}`; }
function route() {
  if (sheetOpen()) closeSheet();
  const v = location.hash.slice(1).split('?')[0];
  const view = VIEWS[v] ? v : 'home';
  $$('.view').forEach(s => s.classList.toggle('on', s.id === 'v-' + view));
  $$('#nav a').forEach(a => { if (a.dataset.v === view) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  RENDER[view]();
  document.title = view === 'home' ? 'OutfitSlayy' : `${VIEWS[view][0]} · OutfitSlayy`;
  window.scrollTo(0, 0);
}
export const rerender = () => { const v = location.hash.slice(1).split('?')[0]; (RENDER[v] || RENDER.home)(); };

/* ---------- home ---------- */
const lineToday = () => { const L = S.profile.lines.length ? S.profile.lines : ['Be your best creative self.']; return L[dayNo() % L.length]; };
const promptToday = () => PROMPTS[(dayNo() * 7) % PROMPTS.length];
function greeting() { const h = new Date().getHours(); return h < 5 ? 'Up late' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; }

function renderHome() {
  const el = $('#v-home'); const today = new Date(); const items = itemList();
  const resting = items.filter(i => daysSinceWorn(i) >= 30).length;
  el.innerHTML = `
  <div class="top"><div><h1 class="it" style="font-size:2rem">OutfitSlayy</h1><p class="muted">${fmtLong(today)}</p></div>
    <a class="icon-btn" href="#settings" aria-label="Settings">${icon('user')}</a></div>
  <div class="greet">
    <p class="hello" id="h-home">${greeting()}, <span class="it">${esc(S.profile.name || 'Diva')}</span></p>
    <p class="line">${esc(lineToday())}</p>
    <div class="row" style="margin-top:6px"><button class="btn" data-a="style">Style today's look</button><a class="btn ghost" href="#diary">Open diary</a></div>
  </div>
  <div class="prompt">
    <span class="pill">Today's creative prompt</span>
    <p>${esc(promptToday())}</p>
    <label class="sr" for="pnote">Your idea</label>
    <textarea id="pnote" rows="2" placeholder="Your idea, in your own words…">${esc(S.profile.promptNotes?.[ymd()] || '')}</textarea>
  </div>
  <div class="stats">
    <div class="stat"><b>${items.length}</b><span>pieces</span></div>
    <div class="stat"><b>${wornThisWeek()}</b><span>worn this week</span></div>
    <div class="stat"><b>${resting}</b><span>resting a while</span></div>
  </div>
  <div class="sec">
    <div class="sec-h"><h2>This week</h2><a class="link" href="#diary">Open diary</a></div>
    ${DY.weekStrip(monday(today))}
    <div class="stack">${DY.dayCard(ymd(today))}${DY.dayCard(ymd(addDays(today, 1)))}</div>
  </div>`;
  el.onclick = e => { const a = e.target.closest('[data-a]'); if (!a) return; if (a.dataset.a === 'style') go('playground', { date: ymd() }); else DY.onDayAction(a, e); };
  $('#pnote').oninput = e => { (S.profile.promptNotes ||= {})[ymd()] = e.target.value; saveProfile(); };
}

/* ---------- wardrobe ---------- */
const F = { q: '', types: new Set(), colours: new Set(), materials: new Set(), occasions: new Set(), seasons: new Set(), diff: new Set(), innerwear: false, repair: false, fav: false, resting: false, sort: 'new' };
const filterSets = ['types', 'colours', 'materials', 'occasions', 'seasons', 'diff'];
function matches(it, f = F) {
  const q = f.q.trim().toLowerCase();
  if (q && ![it.name, TYPEN[it.type], ...(it.colours || []).map(c => COLN[c]), ...(it.materials || []), ...(it.occasions || []), it.notes].join(' ').toLowerCase().includes(q)) return false;
  if (f.types.size && !f.types.has(it.type)) return false;
  if (f.colours.size && !(it.colours || []).some(c => f.colours.has(c))) return false;
  if (f.materials.size && !(it.materials || []).some(m => f.materials.has(m))) return false;
  if (f.occasions.size && !(it.occasions || []).some(o => f.occasions.has(o))) return false;
  if (f.seasons.size && !(it.seasons || []).some(s => f.seasons.has(s))) return false;
  if (f.diff.size && !f.diff.has(String(it.difficulty || 1))) return false;
  if (f.innerwear && !it.innerwear) return false;
  if (f.repair && !it.repair) return false;
  if (f.fav && !it.fav) return false;
  if (f.resting && daysSinceWorn(it) < 30) return false;
  return true;
}
function sorted(list, sort = F.sort) {
  const by = {
    'worn-most': (a, b) => (b.wornCount || 0) - (a.wornCount || 0), 'worn-least': (a, b) => (a.wornCount || 0) - (b.wornCount || 0),
    new: (a, b) => b.added - a.added, fav: (a, b) => (b.fav ? 1 : 0) - (a.fav ? 1 : 0) || b.added - a.added,
    easy: (a, b) => (a.difficulty || 1) - (b.difficulty || 1), hard: (a, b) => (b.difficulty || 1) - (a.difficulty || 1),
    repair: (a, b) => (b.repair ? 1 : 0) - (a.repair ? 1 : 0) || b.added - a.added
  }[sort];
  return [...list].sort(by);
}
const activeTags = () => {
  const t = [];
  for (const c of F.colours) t.push(['colours', c, COLN[c]]);
  for (const m of F.materials) t.push(['materials', m, m]);
  for (const o of F.occasions) t.push(['occasions', o, o]);
  for (const s of F.seasons) t.push(['seasons', s, s]);
  for (const d of F.diff) t.push(['diff', d, DIFFICULTY.find(x => String(x[0]) === d)[1]]);
  if (F.innerwear) t.push(['innerwear', '', 'Needs innerwear']); if (F.repair) t.push(['repair', '', 'Needs repair']);
  if (F.fav) t.push(['fav', '', 'Favourites']); if (F.resting) t.push(['resting', '', 'Not worn in 30 days']);
  return t;
};
const meta = it => [TYPEN[it.type], (it.materials || [])[0], it.wornCount ? `worn ${it.wornCount}×` : 'not worn yet'].filter(Boolean).join(' · ');
function itemCard(it) {
  return `<button class="item" data-a="open" data-id="${it.id}">
    <span class="pic"><img src="${img(it.img)}" alt="" loading="lazy"></span>
    <h3>${esc(it.name)}</h3><span class="meta">${it.hex ? `<i class="dotc" style="background:${it.hex}"></i>` : ''}${esc(meta(it))}</span>
    ${it.repair ? `<span class="flag badge">${icon('repair')}Repair</span>` : ''}
    <span class="fav" data-a="fav" data-id="${it.id}" role="button" aria-label="${it.fav ? 'Remove from favourites' : 'Add to favourites'}" aria-pressed="${!!it.fav}">${icon('heart', it.fav ? 'fill="currentColor"' : '')}</span>
  </button>`;
}
function renderWardrobe() {
  const el = $('#v-wardrobe'); const all = itemList(); const list = sorted(all.filter(i => matches(i)));
  const tags = activeTags(); const n = filterSets.reduce((s, k) => s + F[k].size, 0) - F.types.size + [F.innerwear, F.repair, F.fav, F.resting].filter(Boolean).length;
  const one = F.types.size === 1 ? [...F.types][0] : F.types.size ? null : 'all';
  el.innerHTML = `
  <h1>Your <span class="it">wardrobe</span></h1>
  <div class="sec">
    <div class="search"><label>${icon('search')}<span class="sr">Search</span><input id="q" type="search" placeholder="Search name, colour, note" value="${esc(F.q)}" enterkeyhint="search"></label>
      <button class="icon-btn dark" data-a="filters" aria-label="Filters${n ? `, ${n} on` : ''}">${icon('filter')}</button></div>
    ${tags.length ? `<div class="row">${tags.map(([k, v, l]) => `<span class="tag">${esc(l)}<button data-a="untag" data-k="${k}" data-v="${esc(v)}" aria-label="Remove ${esc(l)}">${icon('close')}</button></span>`).join('')}<button class="link" data-a="clear">Clear</button></div>` : ''}
    <div class="chips scroll" role="group" aria-label="Piece type">${[['all', 'All'], ...TYPES].map(([k, l]) => `<button class="chip" data-a="type" data-k="${k}" aria-pressed="${one === k || F.types.has(k) && F.types.size > 1}">${l}</button>`).join('')}</div>
  </div>
  <div class="sec">
    <div class="sec-h"><h2>${list.length} ${list.length === 1 ? 'piece' : 'pieces'}</h2>
      <label class="small muted">Sort <select id="sort" style="border:0;background:none;font-weight:700;color:var(--ink)">${SORTS.map(([k, l]) => `<option value="${k}" ${F.sort === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
    ${all.length === 0 ? `<div class="empty-state"><h3>Your wardrobe is waiting</h3><p class="muted">Add your first piece. Take a photo on a plain background and the background comes off by itself.</p><button class="btn" data-a="add">${icon('plus')}Add piece</button></div>`
      : list.length === 0 ? `<div class="empty-state"><h3>Nothing matches</h3><p class="muted">Try taking a filter off.</p><button class="btn ghost" data-a="clear">Clear filters</button></div>`
      : `<div class="grid">${list.map(itemCard).join('')}</div>`}
  </div>
  <button class="btn fab" data-a="add">${icon('plus')}Add piece</button>`;
  const q = $('#q'); q.oninput = () => { F.q = q.value; clearTimeout(q.t); q.t = setTimeout(() => { renderWardrobe(); const n = $('#q'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 250); };
  $('#sort').onchange = e => { F.sort = e.target.value; renderWardrobe(); };
  el.onclick = async e => {
    const a = e.target.closest('[data-a]'); if (!a) return; const act = a.dataset.a;
    if (act === 'fav') { e.stopPropagation(); const it = S.items[a.dataset.id]; it.fav = !it.fav; await saveItem(it); renderWardrobe(); return; }
    if (act === 'open') return openItem(a.dataset.id);
    if (act === 'add') return addPiece();
    if (act === 'filters') return openFilters();
    if (act === 'type') { F.types.clear(); if (a.dataset.k !== 'all') F.types.add(a.dataset.k); return renderWardrobe(); }
    if (act === 'clear') { filterSets.forEach(k => F[k].clear()); Object.assign(F, { innerwear: false, repair: false, fav: false, resting: false, q: '' }); return renderWardrobe(); }
    if (act === 'untag') { const k = a.dataset.k; if (F[k] instanceof Set) F[k].delete(a.dataset.v); else F[k] = false; return renderWardrobe(); }
  };
}

const chipGroup = (name, opts, sel, label) => `<div class="chips" role="group" aria-label="${label}">${opts.map(([k, l]) => `<button class="chip" data-g="${name}" data-k="${esc(k)}" aria-pressed="${sel.has(String(k))}">${esc(l)}</button>`).join('')}</div>`;
const swatchGroup = (name, sel) => `<div class="swatches" role="group" aria-label="Colour">${COLOURS.map(([k, l, h]) => `<button class="sw" data-g="${name}" data-k="${k}" aria-pressed="${sel.has(k)}" title="${l}" aria-label="${l}" style="background:${h}"></button>`).join('')}</div>`;

function openFilters() {
  const T = { ...F }; filterSets.forEach(k => T[k] = new Set(F[k]));
  const count = () => itemList().filter(i => matches(i, T)).length;
  const draw = () => {
    const sh = openSheet(`
      <div class="sh-head"><h2 id="sheet-title" tabindex="-1">Filters</h2><button class="link" data-a="reset">Reset</button></div>
      <div class="sh-body">
        <div class="group"><h3>Sort by</h3>${chipGroup('sort', SORTS, new Set([T.sort]), 'Sort')}</div>
        <div class="group"><h3>Colour</h3>${swatchGroup('colours', T.colours)}</div>
        <div class="group"><h3>Piece type</h3>${chipGroup('types', TYPES, T.types, 'Piece type')}</div>
        <div class="group"><h3>Material</h3><p class="hint">Pick as many as you like.</p>${chipGroup('materials', MATERIALS.map(m => [m, m]), T.materials, 'Material')}</div>
        <div class="group"><h3>Occasion</h3>${chipGroup('occasions', OCCASIONS.map(m => [m, m]), T.occasions, 'Occasion')}</div>
        <div class="group"><h3>Season</h3>${chipGroup('seasons', SEASONS.map(m => [m, m]), T.seasons, 'Season')}</div>
        <div class="group"><h3>Styling difficulty</h3>${chipGroup('diff', DIFFICULTY.map(([k, l]) => [String(k), l]), T.diff, 'Styling difficulty')}</div>
        <div class="group"><h3>Care</h3>
          <label class="toggle"><span>Needs innerwear</span><input type="checkbox" data-t="innerwear" ${T.innerwear ? 'checked' : ''}></label>
          <label class="toggle"><span>Needs repair</span><input type="checkbox" data-t="repair" ${T.repair ? 'checked' : ''}></label></div>
        <div class="group"><h3>Show</h3>
          <label class="toggle"><span>Favourites only</span><input type="checkbox" data-t="fav" ${T.fav ? 'checked' : ''}></label>
          <label class="toggle"><span>Not worn in 30 days</span><input type="checkbox" data-t="resting" ${T.resting ? 'checked' : ''}></label></div>
      </div>
      <div class="sh-foot"><button class="btn ghost" data-a="cancel">Cancel</button><button class="btn" data-a="apply" id="fApply">Show ${count()} pieces</button></div>`);
    sh.onclick = e => {
      const c = e.target.closest('[data-g]');
      if (c) { const g = c.dataset.g; if (g === 'sort') { T.sort = c.dataset.k; } else { T[g].has(c.dataset.k) ? T[g].delete(c.dataset.k) : T[g].add(c.dataset.k); } const y = $('.sh-body', sh).scrollTop; draw(); $('.sh-body').scrollTop = y; return; }
      const a = e.target.closest('[data-a]'); if (!a) return;
      if (a.dataset.a === 'cancel') closeSheet();
      if (a.dataset.a === 'reset') { filterSets.forEach(k => T[k].clear()); Object.assign(T, { innerwear: false, repair: false, fav: false, resting: false, sort: 'new' }); draw(); }
      if (a.dataset.a === 'apply') { Object.assign(F, T); closeSheet(); renderWardrobe(); }
    };
    sh.onchange = e => { const t = e.target.dataset.t; if (t) { T[t] = e.target.checked; $('#fApply').textContent = `Show ${count()} pieces`; } };
  };
  draw();
}

/* ---------- item detail ---------- */
function openItem(id) {
  const it = S.items[id]; if (!it) return;
  const chips = arr => arr && arr.length ? `<div class="row">${arr.map(x => `<span class="tag">${esc(x)}</span>`).join('')}</div>` : '';
  const sh = openSheet(`
    <div class="sh-head"><h2 id="sheet-title" tabindex="-1" style="overflow-wrap:anywhere">${esc(it.name)}</h2><button class="icon-btn" data-a="x" aria-label="Close">${icon('close')}</button></div>
    <div class="sh-body">
      <div class="shot"><img src="${img(it.img)}" alt="${esc(it.name)}"></div>
      <p class="muted">${it.hex ? `<i class="dotc" style="background:${it.hex}"></i>` : ''}${esc(TYPEN[it.type])} · ${it.wornCount ? `worn ${it.wornCount}×, last on ${esc(it.lastWorn)}` : 'not worn yet'} · ${esc(DIFFICULTY.find(d => d[0] === (it.difficulty || 1))[1].toLowerCase())} to style</p>
      ${chips([...(it.colours || []).map(c => COLN[c]), ...(it.materials || []), ...(it.occasions || []), ...(it.seasons || [])])}
      ${it.innerwear ? `<div class="tile"><b>Needs innerwear</b>${it.innerwearNote ? `<p class="muted">${esc(it.innerwearNote)}</p>` : ''}</div>` : ''}
      ${it.repair ? `<div class="tile"><b>Needs repair</b>${it.repairNote ? `<p class="muted">${esc(it.repairNote)}</p>` : ''}</div>` : ''}
      ${it.notes ? `<p class="it" style="font-size:1.1rem">“${esc(it.notes)}”</p>` : ''}
      ${it.wornImg ? `<div class="group"><h3>How it looks on me</h3><img src="${img(it.wornImg)}" alt="Me wearing ${esc(it.name)}" style="border-radius:20px;max-height:50dvh;object-fit:contain"></div>` : ''}
      <div class="row"><button class="btn" data-a="style">${icon('sparkle')}Style it</button><button class="btn ghost" data-a="worn">${icon('check')}Wore it today</button>
        <button class="btn ghost" data-a="fav" aria-pressed="${!!it.fav}">${icon('heart', it.fav ? 'fill="currentColor"' : '')}${it.fav ? 'Favourite' : 'Add to favourites'}</button></div>
    </div>
    <div class="sh-foot"><button class="btn danger" data-a="del">${icon('trash')}Delete</button><button class="btn ghost" data-a="edit">Edit</button></div>`);
  sh.onclick = async e => {
    const a = e.target.closest('[data-a]'); if (!a) return; const act = a.dataset.a;
    if (act === 'x') closeSheet();
    if (act === 'style') { closeSheet(); go('playground', { add: id }); }
    if (act === 'worn') { await markWorn([id]); toast('Logged as worn today'); closeSheet(); rerender(); }
    if (act === 'fav') { it.fav = !it.fav; await saveItem(it); openItem(id); rerender(); }
    if (act === 'edit') detailsStep({ item: it });
    if (act === 'del') {
      if (a.dataset.sure) { await deleteItem(id); closeSheet(); toast('Piece deleted'); rerender(); }
      else { a.dataset.sure = 1; a.innerHTML = `${icon('trash')}Tap again to delete`; }
    }
  };
}

/* ---------- add a piece: photo → cut-out → touch up → details ---------- */
const MODES = [['flat', 'Flat or hanger'], ['worn', 'Worn by me'], ['mirror', 'Mirror selfie']];
const TIPS = {
  flat: 'Lay it flat or hang it against a plain wall or sheet, in daylight, with the whole piece in frame.',
  worn: 'Stand against a plain wall. The cut-out keeps you and the piece, so you may need to erase arms or legs in Touch up.',
  mirror: 'Hold the phone to one side so it covers as little of the piece as possible. Expect a little touch-up.'
};
const A = { mode: 'flat', src: null, alpha: null, method: null, editor: null, orig: null };
const stepsBar = n => `<div class="steps" aria-label="Step ${n} of 3">${[1, 2, 3].map(i => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</div>`;

export function pickPhoto({ capture } = {}) {
  return new Promise(res => {
    const p = $('#pick'); p.value = '';
    if (capture) p.setAttribute('capture', capture); else p.removeAttribute('capture');
    p.onchange = () => res(p.files[0] || null); p.click();
  });
}

export function addPiece() {
  Object.assign(A, { src: null, alpha: null, method: null, editor: null, orig: null });
  const sh = openSheet(`
    <div class="sh-head"><h2 id="sheet-title" tabindex="-1">Add a piece</h2><button class="icon-btn" data-a="x" aria-label="Close">${icon('close')}</button></div>
    <div class="sh-body">
      ${stepsBar(1)}
      <div class="group"><h3>How was it photographed?</h3>
        <div class="seg" role="group" aria-label="Photo type">${MODES.map(([k, l]) => `<button data-m="${k}" aria-pressed="${A.mode === k}">${l}</button>`).join('')}</div>
        <p class="muted small" id="tip">${TIPS[A.mode]}</p></div>
      <div class="drop">
        <span class="icon-btn">${icon('camera')}</span>
        <h3>Add a photo of the piece</h3>
        <p class="muted small">The background comes off by itself, on your phone. Nothing is uploaded.</p>
        <div class="row" style="justify-content:center"><button class="btn" data-a="cam">${icon('camera')}Take a photo</button><button class="btn ghost" data-a="lib">Choose from library</button></div>
        ${modelReady() ? '' : '<p class="muted tiny">The first cut-out downloads the cut-out tool once (about 60 MB). Wi-Fi is best.</p>'}
      </div>
    </div>`);
  sh.onclick = async e => {
    const m = e.target.closest('[data-m]');
    if (m) { A.mode = m.dataset.m; $$('[data-m]', sh).forEach(b => b.setAttribute('aria-pressed', b === m)); $('#tip').textContent = TIPS[A.mode]; return; }
    const a = e.target.closest('[data-a]'); if (!a) return;
    if (a.dataset.a === 'x') closeSheet();
    if (a.dataset.a === 'cam' || a.dataset.a === 'lib') {
      const f = await pickPhoto({ capture: a.dataset.a === 'cam' ? 'environment' : null });
      if (f) cutStep(f);
    }
  };
}

async function cutStep(file) {
  const sh = openSheet(`
    <div class="sh-head"><h2 id="sheet-title" tabindex="-1">Your cut-out</h2><button class="icon-btn" data-a="x" aria-label="Close">${icon('close')}</button></div>
    <div class="sh-body">${stepsBar(2)}
      <div class="cut checker" id="cut"><div class="busy" id="busy"><div class="spin"></div><b id="busyT">Removing the background…</b><div class="bar-prog" id="prog" hidden><i></i></div><p class="muted small" id="busyS"></p></div></div>
      <div id="cutCtl" hidden class="stack">
        <p class="muted small" id="cutNote"></p>
        <div class="row"><button class="btn ghost sm" data-a="touch">${icon('brush')}Touch up</button><button class="btn ghost sm" data-a="compare" aria-pressed="false">${icon('eye')}Compare</button><button class="btn ghost sm" data-a="retake">${icon('camera')}Retake</button></div>
      </div>
    </div>
    <div class="sh-foot"><button class="btn" data-a="next" id="cutNext" disabled>Next: details</button></div>`);
  try { A.src = await fileToCanvas(file, 1200); }
  catch { toast("That photo couldn't be opened. Try another one."); return addPiece(); }
  A.orig = await canvasBlob(A.src, 'image/jpeg', 0.86);
  const first = !modelReady();
  const { alpha, method } = await autoMask(A.src, p => {
    if (!first || !p.total) return;
    const prog = $('#prog'); if (!prog) return; prog.hidden = false;
    $('#busyT').textContent = 'Getting the cut-out tool ready (one time only)'; $('#busyS').textContent = `${Math.round(p.current / 1048576)} of ${Math.round(p.total / 1048576)} MB for this part`;
    prog.firstElementChild.style.width = `${Math.round(100 * p.current / p.total)}%`;
  });
  A.alpha = alpha; A.method = method;
  if (!$('#cut')) return; // sheet was closed meanwhile
  const cv = document.createElement('canvas'); cv.setAttribute('aria-label', 'Cut-out preview');
  A.editor = new Editor(cv, A.src, alpha); A.editor.mount($('#cut'));
  $('#cut').insertAdjacentHTML('beforeend', `<span class="badge">${icon('check')}${method === 'ai' ? 'Background removed' : 'Simple cut-out'}</span>`);
  $('#cutCtl').hidden = false; $('#cutNext').disabled = false;
  $('#cutNote').textContent = method === 'ai'
    ? (A.mode === 'flat' ? 'Check the edges. Touch up if anything is missing or left over.' : 'Worn photos keep your body too. Use Touch up to erase what isn’t the piece.')
    : 'The cut-out tool couldn’t load, so this used a simpler method that works best on plain backgrounds. Touch up to tidy it.';
  sh.onclick = async e => {
    const a = e.target.closest('[data-a]'); if (!a) return; const act = a.dataset.a;
    if (act === 'x') closeSheet();
    if (act === 'retake') addPiece();
    if (act === 'compare') { A.editor.compare = !A.editor.compare; a.setAttribute('aria-pressed', A.editor.compare); A.editor.render(); }
    if (act === 'touch') touchStep();
    if (act === 'next') detailsStep({});
  };
}

function touchStep(back) {
  const ed = A.editor; ed.compare = false;
  const sh = openSheet(`
    <div class="sh-head"><h2 id="sheet-title" tabindex="-1">Touch up</h2><button class="btn sm" data-a="done">Done</button></div>
    <div class="sh-body">
      <div class="seg" role="group" aria-label="Brush"><button data-m="erase" aria-pressed="${ed.mode === 'erase'}">Erase</button><button data-m="restore" aria-pressed="${ed.mode === 'restore'}">Restore</button><button data-m="move" aria-pressed="${ed.mode === 'move'}">Move</button></div>
      <div class="cut checker" id="tcut"></div>
      <label class="field"><span>Brush size</span><input type="range" min="6" max="90" value="${ed.size}" id="bsize"></label>
      <div class="row"><button class="btn ghost sm" data-a="undo" id="tUndo">${icon('undo')}Undo</button><button class="btn ghost sm" data-a="auto">${icon('wand')}Auto again</button><button class="btn ghost sm" data-a="compare" aria-pressed="false">${icon('eye')}Compare</button><button class="btn ghost sm" data-a="fit">${icon('fit')}Fit</button></div>
      <p class="muted small">Paint with one finger. Erase takes away what shouldn't be there. Restore brings back parts of the piece that went missing. Pinch with two fingers to zoom in, and drag with two fingers (or pick Move) to get around.</p>
    </div>`);
  ed.mount($('#tcut'), { paint: true });
  const upd = () => { $('#tUndo').disabled = !ed.hist.length; }; ed.onchange = upd; upd();
  $('#bsize').oninput = e => ed.size = +e.target.value;
  sh.onclick = e => {
    const m = e.target.closest('[data-m]'); if (m) { ed.mode = m.dataset.m; $$('[data-m]', sh).forEach(b => b.setAttribute('aria-pressed', b === m)); return; }
    const a = e.target.closest('[data-a]'); if (!a) return; const act = a.dataset.a;
    if (act === 'undo') ed.undo();
    if (act === 'auto') ed.setAlpha(A.alpha);
    if (act === 'compare') { ed.compare = !ed.compare; a.setAttribute('aria-pressed', ed.compare); ed.render(); }
    if (act === 'fit') ed.resetZoom();
    if (act === 'done') { ed.compare = false; ed.render(); back ? back() : reopenCut(); }
  };
}
function reopenCut() {
  const sh = openSheet(`
    <div class="sh-head"><h2 id="sheet-title" tabindex="-1">Your cut-out</h2><button class="icon-btn" data-a="x" aria-label="Close">${icon('close')}</button></div>
    <div class="sh-body">${stepsBar(2)}<div class="cut checker" id="cut"></div>
      <div class="row"><button class="btn ghost sm" data-a="touch">${icon('brush')}Touch up</button><button class="btn ghost sm" data-a="retake">${icon('camera')}Retake</button></div></div>
    <div class="sh-foot"><button class="btn" data-a="next" id="cutNext">Next: details</button></div>`);
  A.editor.mount($('#cut'));
  sh.onclick = e => { const a = e.target.closest('[data-a]'); if (!a) return; ({ x: closeSheet, retake: addPiece, touch: () => touchStep(), next: () => detailsStep({}) })[a.dataset.a]?.(); };
}

async function detailsStep({ item }) {
  const editing = !!item; let preview, colourGuess = null;
  let hexGuess = null;
  if (!editing) { const r = await A.editor.result(); preview = r; const rgb = dominantColour(r); colourGuess = rgb && nearestColour(rgb); hexGuess = rgb && hex(rgb); }
  const it = item ? { ...item } : {
    id: uid(), name: '', type: 'tops', colours: colourGuess ? [colourGuess] : [], materials: [], occasions: [], seasons: [], difficulty: 1,
    innerwear: false, innerwearNote: '', repair: false, repairNote: '', notes: '', fav: false, wornLog: [], wornCount: 0, lastWorn: null, mode: A.mode, hex: hexGuess
  };
  let autoFam = it.hex ? nearestColour(unhex(it.hex)) : null;
  let wornFile = null;
  const sets = { colours: new Set(it.colours), materials: new Set(it.materials), occasions: new Set(it.occasions), seasons: new Set(it.seasons) };
  const previewUrl = editing ? img(it.img) : preview.toDataURL('image/png');
  const sh = openSheet(`
    <div class="sh-head"><h2 id="sheet-title" tabindex="-1">${editing ? 'Edit piece' : 'Details'}</h2><button class="icon-btn" data-a="x" aria-label="Close">${icon('close')}</button></div>
    <div class="sh-body">${editing ? '' : stepsBar(3)}
      <div class="row" style="align-items:center;flex-wrap:nowrap"><div class="shot" style="width:110px;height:110px;flex:none;margin:0"><img src="${previewUrl}" alt=""></div>
        ${editing && S.blobs[it.orig] ? `<button class="btn ghost sm" data-a="retouch">${icon('brush')}Touch up cut-out</button>` : ''}</div>
      <label class="field"><span>Name</span><input id="dName" value="${esc(it.name)}" maxlength="80" placeholder="e.g. Linen button-up" autocomplete="off"></label>
      <div class="group"><h3>Piece type</h3>${chipGroup('type', TYPES, new Set([it.type]), 'Piece type')}</div>
      <div class="group"><h3>Colour</h3>
        <div class="picked"><span class="sw" id="hexSw" style="background:${it.hex || 'transparent'}"></span><span><b id="hexT">${it.hex ? esc(it.hex) : 'No exact colour yet'}</b><br><span class="muted small">${it.hex ? 'Picked from the photo' : ''}</span></span>
          <button class="btn ghost sm" data-a="pick" style="margin-left:auto">${icon('wand')}Pick from photo</button></div>
        <div class="picker" id="picker" hidden>
          <p class="small"><b>Tap the piece</b> where the colour looks truest. Then fine-tune below if the light changed it.</p>
          <div class="pickbox checker" id="pickBox"><canvas id="pickCv"></canvas><span class="ring" id="ring" hidden></span></div>
          <label class="field"><span>Hue</span><input type="range" class="hue" id="cH" min="0" max="360"></label>
          <label class="field"><span>Richness</span><input type="range" class="tone" id="cS" min="0" max="100"></label>
          <label class="field"><span>Light or dark</span><input type="range" class="tone" id="cL" min="0" max="100"></label>
          <button class="btn sm" data-a="pickdone" style="align-self:flex-start">Done</button>
        </div>
        <p class="hint" style="margin-top:0">The filter group is chosen from it. Add more if the piece has several colours.</p>
        ${swatchGroup('colours', sets.colours).replace('</div>', `<button class="sw wheel" data-a="pick" title="Pick an exact colour" aria-label="Pick an exact colour"></button></div>`)}</div>
      <div class="group"><h3>Material</h3><p class="hint">Pick all that apply.</p>${chipGroup('materials', MATERIALS.map(m => [m, m]), sets.materials, 'Material')}</div>
      <div class="group"><h3>Occasion</h3>${chipGroup('occasions', OCCASIONS.map(m => [m, m]), sets.occasions, 'Occasion')}</div>
      <div class="group"><h3>Season</h3>${chipGroup('seasons', SEASONS.map(m => [m, m]), sets.seasons, 'Season')}</div>
      <div class="group"><h3>Styling difficulty</h3><div class="seg" role="group" aria-label="Styling difficulty">${DIFFICULTY.map(([k, l]) => `<button data-d="${k}" aria-pressed="${it.difficulty === k}">${l}</button>`).join('')}</div></div>
      <div class="group"><h3>Care</h3>
        <label class="toggle"><span>Needs special innerwear</span><input type="checkbox" id="dInner" ${it.innerwear ? 'checked' : ''}></label>
        <label class="field" id="dInnerF" ${it.innerwear ? '' : 'hidden'}><span>What does it need?</span><input id="dInnerN" value="${esc(it.innerwearNote)}" placeholder="e.g. strapless bra, nude slip"></label>
        <label class="toggle"><span>Needs repair</span><input type="checkbox" id="dRep" ${it.repair ? 'checked' : ''}></label>
        <label class="field" id="dRepF" ${it.repair ? '' : 'hidden'}><span>What needs fixing?</span><input id="dRepN" value="${esc(it.repairNote)}" placeholder="e.g. loose button, hem coming down"></label></div>
      <div class="group"><h3>How it looks on me</h3><p class="hint">Optional. A photo of you wearing it, kept as it is, just for you.</p>
        <div class="row"><button class="btn ghost sm" data-a="worn">${icon('camera')}${it.wornImg ? 'Replace photo' : 'Add a photo'}</button><span class="muted small" id="wornState">${it.wornImg ? 'Photo added' : ''}</span></div></div>
      <label class="field"><span>Notes for future styling</span><textarea id="dNotes" placeholder="What do you love about it? What does it go with?">${esc(it.notes)}</textarea></label>
    </div>
    <div class="sh-foot">${editing ? '' : '<button class="btn ghost" data-a="back">Back</button>'}<button class="btn" data-a="save">Save to wardrobe</button></div>`);
  const tog = (cb, f) => $(cb).onchange = e => $(f).hidden = !e.target.checked;
  tog('#dInner', '#dInnerF'); tog('#dRep', '#dRepF');

  /* exact colour: tap the photo to sample, then fine-tune hue, richness and lightness */
  const setHex = (h, fromTap) => {
    it.hex = h; $('#hexSw').style.background = h; $('#hexT').textContent = h;
    $('#hexT').nextElementSibling.nextElementSibling.textContent = fromTap ? 'Picked from the photo' : 'Fine-tuned by you';
    const [H, S2, L] = rgb2hsl(unhex(h)); $('#cH').value = H; $('#cS').value = S2; $('#cL').value = L; paintTracks(H, S2, L);
    const fam = nearestColour(unhex(h));
    if (fam !== autoFam) { if (autoFam) sets.colours.delete(autoFam); sets.colours.add(fam); autoFam = fam;
      $$('[data-g=colours]', sh).forEach(b => b.setAttribute('aria-pressed', sets.colours.has(b.dataset.k))); }
  };
  const paintTracks = (H, S2, L) => {
    $('#cS').style.background = `linear-gradient(90deg,hsl(${H} 0% ${L}%),hsl(${H} 100% ${L}%))`;
    $('#cL').style.background = `linear-gradient(90deg,#000,hsl(${H} ${S2}% 50%),#fff)`;
  };
  const fromSliders = () => { const v = ['#cH', '#cS', '#cL'].map(q => +$(q).value); setHex(hex(hsl2rgb(v)), false); };
  ['#cH', '#cS', '#cL'].forEach(q => $(q).oninput = fromSliders);
  let pickSrc = null;
  async function openPicker() {
    $('#picker').hidden = false;
    if (!pickSrc) {
      const cv = $('#pickCv');
      const src = editing ? await loadImg(img(it.img)) : preview;
      const s0 = Math.min(1, 900 / Math.max(src.width, src.height)); cv.width = Math.round(src.width * s0); cv.height = Math.round(src.height * s0);
      cv.getContext('2d', { willReadFrequently: true }).drawImage(src, 0, 0, cv.width, cv.height); pickSrc = cv;
      cv.onclick = e => {
        const r = cv.getBoundingClientRect(); const x = Math.round((e.clientX - r.left) * cv.width / r.width), y = Math.round((e.clientY - r.top) * cv.height / r.height);
        const d = cv.getContext('2d').getImageData(Math.max(0, x - 3), Math.max(0, y - 3), 7, 7).data; let R = 0, G = 0, B = 0, n = 0;
        for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) { R += d[i]; G += d[i + 1]; B += d[i + 2]; n++; }
        if (!n) return toast('Tap on the piece itself');
        const ring = $('#ring'); const box = $('#pickBox').getBoundingClientRect(); ring.hidden = false;
        ring.style.left = (e.clientX - box.left) + 'px'; ring.style.top = (e.clientY - box.top) + 'px';
        setHex(hex([R / n, G / n, B / n]), true);
      };
    }
    const h = it.hex || '#C9CCAE'; const [H, S2, L] = rgb2hsl(unhex(h)); $('#cH').value = H; $('#cS').value = S2; $('#cL').value = L; paintTracks(H, S2, L);
    $('#picker').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  sh.onclick = async e => {
    const c = e.target.closest('[data-g]');
    if (c) { const g = c.dataset.g; if (g === 'type') { it.type = c.dataset.k; $$('[data-g=type]', sh).forEach(b => b.setAttribute('aria-pressed', b === c)); } else { sets[g].has(c.dataset.k) ? sets[g].delete(c.dataset.k) : sets[g].add(c.dataset.k); c.setAttribute('aria-pressed', sets[g].has(c.dataset.k)); } return; }
    const d = e.target.closest('[data-d]'); if (d) { it.difficulty = +d.dataset.d; $$('[data-d]', sh).forEach(b => b.setAttribute('aria-pressed', b === d)); return; }
    const a = e.target.closest('[data-a]'); if (!a) return; const act = a.dataset.a;
    if (act === 'x') closeSheet();
    if (act === 'back') reopenCut();
    if (act === 'worn') { const f = await pickPhoto(); if (f) { wornFile = f; $('#wornState').textContent = 'Photo added'; } }
    if (act === 'retouch') { await retouch(it); }
    if (act === 'pick') return openPicker();
    if (act === 'pickdone') { $('#picker').hidden = true; return; }
    if (act === 'save') {
      a.disabled = true;
      it.name = $('#dName').value.trim() || `${COLN[[...sets.colours][0]] || ''} ${TYPEN[it.type].replace(/s$/, '').toLowerCase()}`.trim();
      Object.assign(it, { colours: [...sets.colours], materials: [...sets.materials], occasions: [...sets.occasions], seasons: [...sets.seasons],
        innerwear: $('#dInner').checked, innerwearNote: $('#dInnerN').value.trim(), repair: $('#dRep').checked, repairNote: $('#dRepN').value.trim(), notes: $('#dNotes').value.trim() });
      try {
        if (!editing) {
          it.added = Date.now(); it.cleaned = 1; it.img = 'img-' + it.id; it.orig = 'orig-' + it.id;
          await saveBlob(it.img, await canvasBlob(preview, 'image/png')); await saveBlob(it.orig, A.orig);
        }
        if (wornFile) { const c = await fileToCanvas(wornFile, 1400); await delBlob(it.wornImg); it.wornImg = 'worn-' + it.id; await saveBlob(it.wornImg, await canvasBlob(c, 'image/jpeg', 0.85)); }
        await saveItem(it); persist();
        closeSheet(); toast(editing ? 'Saved' : `${it.name} is in your wardrobe`);
        if (!editing && !location.hash.startsWith('#wardrobe')) go('wardrobe'); else rerender();
      } catch (err) { console.error(err); a.disabled = false; toast('Couldn’t save. Your phone may be out of space.'); }
    }
  };
}

/* re-open the touch-up editor for a saved piece, from its original photo */
async function retouch(it) {
  const src = document.createElement('canvas'); const o = await loadImg(img(it.orig)); src.width = o.width; src.height = o.height; src.getContext('2d').drawImage(o, 0, 0);
  const sh = openSheet(`<div class="sh-head"><h2 id="sheet-title" tabindex="-1">Touch up</h2></div><div class="sh-body"><div class="cut checker"><div class="busy"><div class="spin"></div><b>Getting your cut-out…</b></div></div></div>`);
  const { alpha, method } = await autoMask(src);
  const cv = document.createElement('canvas'); A.src = src; A.alpha = alpha; A.method = method; A.editor = new Editor(cv, src, alpha);
  touchStep(async () => {
    const r = await A.editor.result(); await saveBlob(it.img, await canvasBlob(r, 'image/png')); await saveItem(S.items[it.id] ? { ...S.items[it.id] } : it);
    toast('Cut-out updated'); closeSheet(); rerender();
  });
}

/* pieces saved before the cleanup step get tidied and cropped once */
async function fixOldCutouts() {
  const todo = Object.values(S.items).filter(it => !it.cleaned && S.blobs[it.img]);
  for (const it of todo) {
    try {
      const im = await loadImg(img(it.img)); const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
      c.getContext('2d').drawImage(im, 0, 0);
      await saveBlob(it.img, await canvasBlob(cleanCanvas(c), 'image/png'));
    } catch (err) { console.warn('cleanup skipped', err); }
    it.cleaned = 1; await saveItem(it);
  }
  if (todo.length) rerender();
}

/* ---------- boot ---------- */
const RENDER = { home: renderHome, wardrobe: renderWardrobe, playground: () => PG.render(), diary: () => DY.render(), settings: () => ST.render() };
async function boot() {
  $('#nav').innerHTML = Object.entries(VIEWS).map(([k, [l, ic]]) => `<a href="#${k}" data-v="${k}" aria-label="${l}">${icon(ic)}</a>`).join('');
  $('#scrim').onclick = closeSheet;
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && sheetOpen()) closeSheet(); });
  try { await load(); } catch (err) { console.error(err); toast('Storage isn’t available in this browser mode.'); }
  window.addEventListener('hashchange', route);
  route();
  fixOldCutouts();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
}
export const app = { go, params, rerender, addPiece, pickPhoto, sorted, matches, itemCard };
boot();
