import { $, $$, esc, uid, ymd, parseYmd, fmtLong, toast, loadImg, canvasBlob } from './util.js';
import { icon, TYPES, TYPEN, ZONE, STYLES, OCCASIONS, mannequinSVG } from './data.js';
import { S, img, itemList, saveLook, saveBlob, saveDay, openSheet, closeSheet, saveProfile } from './state.js';
import { go, params } from './app.js';

const P = { layers: [], sel: null, hist: [], tab: 'pieces', type: 'all', lookId: null, date: null, name: '', note: '' };
const saveDraft = () => localStorage.setItem('os-draft', JSON.stringify({ layers: P.layers, lookId: P.lookId, date: P.date, name: P.name, note: P.note }));
const loadDraft = () => { try { Object.assign(P, JSON.parse(localStorage.getItem('os-draft')) || {}); } catch {} P.layers = (P.layers || []).filter(l => S.items[l.itemId]); };
const snap = () => { P.hist.push(JSON.stringify(P.layers)); if (P.hist.length > 40) P.hist.shift(); };
const layer = key => P.layers.find(l => l.key === key);
const baseKind = () => S.profile.base === 'avatar' && !S.blobs.avatar ? 'figure' : S.profile.base || 'figure';
const BASEN = { avatar: 'My avatar', form: 'Dress form', figure: 'Figure' };

function normZ() { P.layers.sort((a, b) => a.z - b.z).forEach((l, i) => l.z = i + 1); }
function addLayer(itemId, at) {
  const it = S.items[itemId]; if (!it) return;
  snap(); const zn = ZONE[it.type] || ZONE.tops;
  /* slot it above every piece that normally sits under its type, and below the rest */
  const zoneZ = x => (ZONE[S.items[x.itemId]?.type] || ZONE.tops).z;
  const below = P.layers.filter(x => zoneZ(x) <= zn.z);
  const z = below.length ? Math.max(...below.map(x => x.z)) + 0.5 : 0.5;
  const l = { key: uid(), itemId, x: at?.x ?? zn.x, y: at?.y ?? zn.y, w: at?.w ?? zn.w, rot: at?.rot ?? 0, z, hidden: false, style: 'none', note: '' };
  P.layers.push(l); normZ(); P.sel = l.key; saveDraft();
}
function removeLayer(key) { snap(); P.layers = P.layers.filter(l => l.key !== key); if (P.sel === key) P.sel = null; saveDraft(); }

/* tucking: put the piece under or over the bottoms and crop its hem */
const CLIP = { tucked: 'inset(0 0 24% 0)', half: 'polygon(0 0,100% 0,100% 100%,52% 100%,52% 76%,0 76%)' };
function setStyle(l, style) {
  snap(); l.style = style;
  const lowers = P.layers.filter(x => x !== l && ['bottoms', 'skirts'].includes(S.items[x.itemId]?.type));
  if (lowers.length) {
    if (style === 'tucked' || style === 'half') l.z = Math.min(...lowers.map(x => x.z)) - 0.5;
    if (style === 'over') l.z = Math.max(...P.layers.filter(x => x !== l).map(x => x.z)) + 0.5;
  } else if (style === 'over') l.z = Math.max(0, ...P.layers.filter(x => x !== l).map(x => x.z)) + 0.5;
  normZ(); saveDraft();
}

function baseHTML() {
  const k = baseKind();
  return k === 'avatar' ? `<img src="${img('avatar')}" alt="">` : mannequinSVG(k);
}

export function render() {
  const p = params();
  if (!render.loaded) { loadDraft(); render.loaded = true; }
  if (p.get('look')) { const l = S.looks[p.get('look')]; if (l) Object.assign(P, { layers: structuredClone(l.layers), lookId: l.id, name: l.name, note: l.note || '', sel: null, hist: [] }); }
  if (p.get('date')) P.date = p.get('date');
  if (p.get('add')) { const id = p.get('add'); if (!P.layers.some(l => l.itemId === id)) addLayer(id); P.tab = 'style'; }
  if (p.toString()) history.replaceState(null, '', '#playground');
  draw();
}

function draw() {
  const el = $('#v-playground'); const k = baseKind();
  el.innerHTML = `
  <div class="top"><h1>Play<span class="it">ground</span></h1>
    <button class="chip" data-a="base" aria-label="Change base, now ${BASEN[k]}">${BASEN[k]} ${icon('down', 'style="width:16px;height:16px"')}</button></div>
  ${P.date ? `<p class="muted" style="margin-top:-18px">Styling for ${fmtLong(parseYmd(P.date))} <button class="link" data-a="nodate">change</button></p>` : ''}
  <div class="stage" id="stage" aria-label="Styling stage">
    <div class="base">${baseHTML()}</div>
    ${P.layers.map(l => { const it = S.items[l.itemId]; return `<div class="layer ${l.key === P.sel ? 'sel' : ''} ${l.hidden ? 'off' : ''}" data-k="${l.key}" style="left:${l.x}%;top:${l.y}%;width:${l.w}%;z-index:${l.z + 1};transform:translate(-50%,-50%) rotate(${l.rot}deg)"><img src="${img(it.img)}" alt="${esc(it.name)}" style="${CLIP[l.style] ? `clip-path:${CLIP[l.style]}` : ''}"></div>`; }).join('')}
    ${P.layers.length ? '' : `<p style="position:absolute;left:20px;right:20px;bottom:20px;text-align:center;font-weight:600;color:var(--kombu)">${itemList().length ? 'Tap a piece below to put it on' : 'Add pieces to your wardrobe to start styling'}</p>`}
  </div>
  <div class="stage-bar"><div class="row"><button class="icon-btn" data-a="undo" aria-label="Undo" ${P.hist.length ? '' : 'disabled'}>${icon('undo')}</button>
    <button class="btn ghost sm" data-a="clear" ${P.layers.length ? '' : 'disabled'}>Start over</button></div>
    <button class="btn" data-a="save" ${P.layers.length ? '' : 'disabled'}>${P.lookId ? 'Save changes' : 'Save look'}</button></div>
  <div class="seg" role="tablist" aria-label="Playground panels">${[['pieces', 'Pieces'], ['layers', `Layers${P.layers.length ? ` (${P.layers.length})` : ''}`], ['style', 'Style it']].map(([t, l]) => `<button role="tab" data-t="${t}" aria-selected="${P.tab === t}" aria-pressed="${P.tab === t}">${l}</button>`).join('')}</div>
  <div id="panel">${panel()}</div>`;
  bindStage();
  el.onclick = onClick;
  el.oninput = onInput;
}

function panel() {
  if (P.tab === 'pieces') {
    const all = itemList(); if (!all.length) return `<div class="empty-state"><p class="muted">Your playground only uses your own pieces.</p><a class="btn" href="#wardrobe">Go to wardrobe</a></div>`;
    const has = new Set(all.map(i => i.type));
    const list = all.filter(i => P.type === 'all' || i.type === P.type);
    const on = new Set(P.layers.map(l => l.itemId));
    return `<div class="sec"><div class="chips scroll">${[['all', 'All'], ...TYPES.filter(([k]) => has.has(k))].map(([k, l]) => `<button class="chip" data-type="${k}" aria-pressed="${P.type === k}">${l}</button>`).join('')}</div>
      <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(84px,1fr));gap:14px">${list.map(i => `<button class="tp ${on.has(i.id) ? 'on' : ''}" data-add="${i.id}" aria-pressed="${on.has(i.id)}"><span class="pic"><img src="${img(i.img)}" alt="" loading="lazy"></span><span>${esc(i.name)}</span></button>`).join('')}</div>
      <p class="muted small">Tap a piece to put it on or take it off. Drag on the stage to move it, pinch to resize.</p></div>`;
  }
  if (P.tab === 'layers') {
    if (!P.layers.length) return `<p class="muted">Nothing on yet. Pick pieces first.</p>`;
    const L = [...P.layers].sort((a, b) => b.z - a.z);
    return `<div class="layers"><p class="muted small">Top of the list sits on top. Move pieces up or down to layer them.</p>${L.map((l, i) => { const it = S.items[l.itemId]; return `<div class="lrow ${l.key === P.sel ? 'sel' : ''}">
      <button class="lp" data-sel="${l.key}" aria-label="Select ${esc(it.name)}"><img src="${img(it.img)}" alt=""></button>
      <button class="lt" data-sel="${l.key}"><b>${esc(it.name)}</b><span>${esc(TYPEN[it.type])}${l.style !== 'none' ? ' · ' + STYLES[l.style].toLowerCase() : ''}${l.note ? ' · note' : ''}</span></button>
      <button class="ib" data-up="${l.key}" aria-label="Move up" ${i === 0 ? 'disabled' : ''}>${icon('up')}</button>
      <button class="ib" data-down="${l.key}" aria-label="Move down" ${i === L.length - 1 ? 'disabled' : ''}>${icon('down')}</button>
      <button class="ib" data-eye="${l.key}" aria-label="${l.hidden ? 'Show' : 'Hide'}" aria-pressed="${l.hidden}">${icon(l.hidden ? 'eyeOff' : 'eye')}</button></div>`; }).join('')}</div>`;
  }
  const l = layer(P.sel);
  if (!l) return `<p class="muted">Tap a piece on the stage to style it.</p>`;
  const it = S.items[l.itemId]; const t = it.type;
  const tuckable = ['tops', 'innerwear'].includes(t);
  const similar = itemList().filter(x => x.type === t && x.id !== it.id);
  const goes = goesWith(it);
  return `<div class="sec">
    <div class="row" style="flex-wrap:nowrap"><span class="tile" style="padding:8px;width:56px;height:56px;display:grid;place-items:center;flex:none"><img src="${img(it.img)}" alt="" style="max-height:40px"></span><div style="min-width:0"><h3 style="overflow-wrap:anywhere">${esc(it.name)}</h3><p class="muted small">${esc(TYPEN[t])}${it.innerwear ? ' · needs ' + esc(it.innerwearNote || 'innerwear') : ''}${it.repair ? ' · needs repair' : ''}</p></div></div>
    <div class="acts-grid">
      ${tuckable ? ['tucked', 'half', 'over'].map(s => `<button class="act" data-style="${s}" aria-pressed="${l.style === s}">${icon(s === 'over' ? 'layers' : 'tuck')}${STYLES[s]}</button>`).join('') : `<button class="act" data-style="over" aria-pressed="${l.style === 'over'}">${icon('layers')}Bring to front</button>`}
      <button class="act" data-a="swap" ${similar.length ? '' : 'disabled'}>${icon('swap')}Swap for similar</button>
      <button class="act" data-a="hide">${icon(l.hidden ? 'eye' : 'eyeOff')}${l.hidden ? 'Show' : 'Hide'}</button>
      <button class="act" data-a="off">${icon('close')}Take off</button>
    </div>
    <div class="group"><h3>Adjust fit</h3>
      <label class="field"><span>Size</span><input type="range" min="6" max="110" step="1" value="${l.w}" data-fit="w"></label>
      <label class="field"><span>Tilt</span><input type="range" min="-45" max="45" step="1" value="${l.rot}" data-fit="rot"></label></div>
    <label class="field"><span>Note on this piece</span><input data-note value="${esc(l.note)}" placeholder="e.g. sleeves rolled twice, front tuck only"></label>
    ${goes.length ? `<div class="group"><h3>Goes with</h3><p class="hint">Pieces that share an occasion or season with this one.</p><div class="tray">${goes.map(i => `<button class="tp" data-add="${i.id}"><span class="pic"><img src="${img(i.img)}" alt=""></span><span>${esc(i.name)}</span></button>`).join('')}</div></div>` : ''}
  </div>`;
}

function goesWith(it) {
  const on = new Set(P.layers.map(l => l.itemId)); const onTypes = new Set(P.layers.map(l => S.items[l.itemId]?.type));
  const tags = new Set([...(it.occasions || []), ...(it.seasons || [])]);
  return itemList().filter(x => !on.has(x.id) && x.type !== it.type && !(onTypes.has(x.type) && !['jewellery', 'accessories'].includes(x.type)))
    .map(x => [x, [...(x.occasions || []), ...(x.seasons || [])].filter(t => tags.has(t)).length + (x.fav ? 0.5 : 0)])
    .filter(([, s]) => s > 0).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([x]) => x);
}

function redrawPanel() { $('#panel').innerHTML = panel(); }
function refresh() { const y = window.scrollY; draw(); window.scrollTo(0, y); }

async function onClick(e) {
  const t = e.target.closest('[data-t]'); if (t) { P.tab = t.dataset.t; return refresh(); }
  const ty = e.target.closest('[data-type]'); if (ty) { P.type = ty.dataset.type; return redrawPanel(); }
  const ad = e.target.closest('[data-add]');
  if (ad) { const id = ad.dataset.add; const ex = P.layers.find(l => l.itemId === id); if (ex && !ad.closest('.tray')) removeLayer(ex.key); else if (!ex) addLayer(id); return refresh(); }
  const sel = e.target.closest('[data-sel]'); if (sel) { P.sel = sel.dataset.sel; P.tab = 'style'; return refresh(); }
  const up = e.target.closest('[data-up],[data-down]');
  if (up) { const k = up.dataset.up || up.dataset.down; const L = [...P.layers].sort((a, b) => a.z - b.z); const i = L.findIndex(l => l.key === k); const j = up.dataset.up ? i + 1 : i - 1; if (L[j]) { snap(); [L[i].z, L[j].z] = [L[j].z, L[i].z]; normZ(); saveDraft(); } return refresh(); }
  const eye = e.target.closest('[data-eye]'); if (eye) { const l = layer(eye.dataset.eye); snap(); l.hidden = !l.hidden; saveDraft(); return refresh(); }
  const st = e.target.closest('[data-style]'); if (st) { const l = layer(P.sel); setStyle(l, l.style === st.dataset.style ? 'none' : st.dataset.style); return refresh(); }
  const a = e.target.closest('[data-a]'); if (!a) return;
  const l = layer(P.sel);
  switch (a.dataset.a) {
    case 'undo': { const s = P.hist.pop(); if (s) { P.layers = JSON.parse(s); if (!layer(P.sel)) P.sel = null; saveDraft(); } return refresh(); }
    case 'clear': snap(); Object.assign(P, { layers: [], sel: null, lookId: null, name: '', note: '' }); saveDraft(); return refresh();
    case 'nodate': P.date = null; saveDraft(); return refresh();
    case 'base': return chooseBase();
    case 'save': return saveSheet();
    case 'swap': { const it = S.items[l.itemId]; const sim = itemList().filter(x => x.type === it.type); const next = sim[(sim.findIndex(x => x.id === it.id) + 1) % sim.length]; snap(); l.itemId = next.id; saveDraft(); return refresh(); }
    case 'hide': snap(); l.hidden = !l.hidden; saveDraft(); return refresh();
    case 'off': removeLayer(l.key); P.tab = 'layers'; return refresh();
  }
}
function onInput(e) {
  const l = layer(P.sel); if (!l) return;
  const f = e.target.dataset.fit;
  if (f) { if (!onInput.snapped) { snap(); onInput.snapped = true; setTimeout(() => onInput.snapped = false, 800); } l[f] = +e.target.value; const n = $(`.layer[data-k="${l.key}"]`); n.style.width = l.w + '%'; n.style.transform = `translate(-50%,-50%) rotate(${l.rot}deg)`; saveDraft(); }
  if ('note' in e.target.dataset) { l.note = e.target.value; saveDraft(); }
}

/* drag to move, pinch to resize and tilt */
function bindStage() {
  const stage = $('#stage'); const pts = new Map(); let g = null;
  stage.onpointerdown = e => {
    const n = e.target.closest('.layer');
    if (!n) { if (P.sel) { P.sel = null; $$('.layer.sel', stage).forEach(x => x.classList.remove('sel')); if (P.tab === 'style') redrawPanel(); } return; }
    e.preventDefault(); stage.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    const l = layer(n.dataset.k);
    if (pts.size === 1) {
      if (P.sel !== l.key) { P.sel = l.key; $$('.layer', stage).forEach(x => x.classList.toggle('sel', x === n)); if (P.tab === 'style') redrawPanel(); }
      snap(); g = { l, n, x0: e.clientX, y0: e.clientY, lx: l.x, ly: l.y, moved: false };
    } else if (pts.size === 2 && g) {
      const [a, b] = [...pts.values()]; g.d0 = Math.hypot(b[0] - a[0], b[1] - a[1]); g.a0 = Math.atan2(b[1] - a[1], b[0] - a[0]); g.w0 = g.l.w; g.r0 = g.l.rot;
    }
  };
  stage.onpointermove = e => {
    if (!g || !pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]);
    const r = stage.getBoundingClientRect(); const { l, n } = g;
    if (pts.size >= 2 && g.d0) {
      const [a, b] = [...pts.values()]; const d = Math.hypot(b[0] - a[0], b[1] - a[1]); const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
      l.w = Math.max(5, Math.min(120, g.w0 * d / g.d0)); l.rot = Math.round(g.r0 + (ang - g.a0) * 180 / Math.PI);
    } else {
      l.x = Math.max(0, Math.min(100, g.lx + (e.clientX - g.x0) / r.width * 100)); l.y = Math.max(0, Math.min(100, g.ly + (e.clientY - g.y0) / r.height * 100));
    }
    g.moved = true;
    n.style.left = l.x + '%'; n.style.top = l.y + '%'; n.style.width = l.w + '%'; n.style.transform = `translate(-50%,-50%) rotate(${l.rot}deg)`;
  };
  const up = e => {
    pts.delete(e.pointerId);
    if (pts.size === 0 && g) { if (!g.moved) P.hist.pop(); else saveDraft(); g = null; const u = $('[data-a=undo]'); if (u) u.disabled = !P.hist.length; if (P.tab === 'style') redrawPanel(); }
    else if (pts.size === 1 && g) { const [p] = [...pts.values()]; Object.assign(g, { x0: p[0], y0: p[1], lx: g.l.x, ly: g.l.y, d0: 0 }); }
  };
  stage.onpointerup = up; stage.onpointercancel = up;
  stage.onwheel = e => { const l = layer(P.sel); if (!l) return; e.preventDefault(); l.w = Math.max(5, Math.min(120, l.w * (e.deltaY < 0 ? 1.05 : 0.95))); const n = $(`.layer[data-k="${l.key}"]`); n.style.width = l.w + '%'; saveDraft(); };
}

function chooseBase() {
  const k = baseKind();
  const sh = openSheet(`<div class="sh-head"><h2 id="sheet-title" tabindex="-1">Style on</h2><button class="icon-btn" data-a="x" aria-label="Close">${icon('close')}</button></div>
    <div class="sh-body"><div class="stack">
      ${['avatar', 'form', 'figure'].map(b => `<button class="act" data-b="${b}" aria-pressed="${k === b}">${icon(b === 'avatar' ? 'user' : 'hanger')}${BASEN[b]}${b === 'avatar' && !S.blobs.avatar ? ' (capture one first)' : ''}</button>`).join('')}
    </div><p class="muted small">Your avatar is a full-length photo of you with the background removed. It stays on this phone.</p></div>`);
  sh.onclick = e => {
    if (e.target.closest('[data-a=x]')) return closeSheet();
    const b = e.target.closest('[data-b]'); if (!b) return;
    if (b.dataset.b === 'avatar' && !S.blobs.avatar) { closeSheet(); return go('settings', { capture: 1 }); }
    S.profile.base = b.dataset.b; saveProfile(); closeSheet(); refresh();
  };
}

/* draws the look to a picture for the diary and wardrobe cards */
export async function renderThumb(layers, W = 600) {
  const H = Math.round(W * 4.4 / 3); const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  const gr = x.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#C9CCAE'); gr.addColorStop(1, '#A9AF8A'); x.fillStyle = gr; x.fillRect(0, 0, W, H);
  const k = baseKind();
  try {
    const bi = k === 'avatar' ? await loadImg(img('avatar')) : await loadImg('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(mannequinSVG(k)));
    const bw = W * 0.84, bh = H * 0.94; const iw = bi.naturalWidth || 360, ih = bi.naturalHeight || 600; const s = Math.min(bw / iw, bh / ih);
    x.drawImage(bi, (W - iw * s) / 2, H * 0.04 + (bh - ih * s), iw * s, ih * s);
  } catch {}
  for (const l of [...layers].sort((a, b) => a.z - b.z)) {
    if (l.hidden) continue; const it = S.items[l.itemId]; if (!it) continue;
    let im; try { im = await loadImg(img(it.img)); } catch { continue; }
    const w = l.w / 100 * W, h = w * im.naturalHeight / im.naturalWidth;
    x.save(); x.translate(l.x / 100 * W, l.y / 100 * H); x.rotate(l.rot * Math.PI / 180);
    if (l.style === 'tucked') { x.beginPath(); x.rect(-w / 2, -h / 2, w, h * 0.76); x.clip(); }
    if (l.style === 'half') { x.beginPath(); x.moveTo(-w / 2, -h / 2); x.lineTo(w / 2, -h / 2); x.lineTo(w / 2, h / 2); x.lineTo(w * 0.02, h / 2); x.lineTo(w * 0.02, h * 0.26); x.lineTo(-w / 2, h * 0.26); x.closePath(); x.clip(); }
    x.drawImage(im, -w / 2, -h / 2, w, h); x.restore();
  }
  return canvasBlob(c, 'image/jpeg', 0.86);
}

function saveSheet() {
  const date = P.date || '';
  const ex = date && S.diary[date];
  const sh = openSheet(`
    <div class="sh-head"><h2 id="sheet-title" tabindex="-1">${P.lookId ? 'Save changes' : 'Save this look'}</h2><button class="icon-btn" data-a="x" aria-label="Close">${icon('close')}</button></div>
    <div class="sh-body">
      <label class="field"><span>Name it</span><input id="lName" value="${esc(P.name)}" maxlength="60" placeholder="e.g. Lazy linen Monday"></label>
      <label class="toggle"><span>Add to my diary</span><input type="checkbox" id="lPlan" ${date ? 'checked' : ''}></label>
      <div id="planF" class="stack" ${date ? '' : 'hidden'}>
        <label class="field"><span>Day</span><input type="date" id="lDate" value="${date || ymd()}"></label>
        ${ex && ex.lookId !== P.lookId ? `<p class="muted small">This replaces what's planned for that day.</p>` : ''}
        <label class="field"><span>Occasion</span><select id="lOcc"><option value="">None</option>${OCCASIONS.map(o => `<option ${ex?.occasion === o ? 'selected' : ''}>${o}</option>`).join('')}</select></label>
        <label class="field"><span>Time (optional)</span><input type="time" id="lTime" value="${esc(ex?.time || '')}"></label>
      </div>
      <label class="field"><span>Styling note for future you</span><textarea id="lNote" placeholder="e.g. roll the sleeves, gold hoops, it works better with the boots">${esc(P.note)}</textarea></label>
    </div>
    <div class="sh-foot"><button class="btn" data-a="go" id="lGo">${date ? 'Save & plan' : 'Save look'}</button></div>`);
  $('#lPlan').onchange = e => { $('#planF').hidden = !e.target.checked; $('#lGo').textContent = e.target.checked ? 'Save & plan' : 'Save look'; };
  sh.onclick = async e => {
    const a = e.target.closest('[data-a]'); if (!a) return;
    if (a.dataset.a === 'x') return closeSheet();
    a.disabled = true;
    try {
      const id = P.lookId || uid(); const old = S.looks[id];
      const name = $('#lName').value.trim() || 'Untitled look'; const note = $('#lNote').value.trim();
      const thumbKey = 'look-' + id; await saveBlob(thumbKey, await renderThumb(P.layers));
      await saveLook({ id, name, note, layers: structuredClone(P.layers), base: baseKind(), created: old?.created || Date.now(), updated: Date.now(), thumb: thumbKey });
      let msg = 'Look saved';
      if ($('#lPlan').checked) {
        const d = $('#lDate').value || ymd();
        await saveDay({ ...(S.diary[d] || {}), date: d, lookId: id, title: name, occasion: $('#lOcc').value, time: $('#lTime').value, note, worn: S.diary[d]?.lookId === id ? !!S.diary[d].worn : false });
        msg = `Planned for ${fmtLong(parseYmd(d))}`;
      }
      Object.assign(P, { layers: [], sel: null, hist: [], lookId: null, date: null, name: '', note: '' }); saveDraft();
      closeSheet(); toast(msg); go('diary', $('#lPlan').checked ? { week: $('#lDate').value } : undefined);
    } catch (err) { console.error(err); a.disabled = false; toast('Couldn’t save the look.'); }
  };
}
