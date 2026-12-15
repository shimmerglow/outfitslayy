import * as db from './store.js';
import { DEFAULT_LINES } from './data.js';
import { $, blobUrl, ymd, addDays, parseYmd } from './util.js';

export const S = {
  items: {}, looks: {}, diary: {}, blobs: {},
  profile: { name: 'Diva', lines: [...DEFAULT_LINES], base: 'figure', promptNotes: {}, calAlarm: true, lastExport: null }
};

export async function load() {
  const [items, looks, diary, meta, blobs] = await Promise.all(['items', 'looks', 'diary', 'meta', 'blobs'].map(s => db.all(s)));
  Object.assign(S, { items, looks, diary, blobs });
  if (meta.profile) S.profile = { ...S.profile, ...meta.profile };
}
let profT;
export function saveProfile(now) {
  clearTimeout(profT);
  const go = () => db.put('meta', 'profile', S.profile).catch(() => {});
  now ? go() : (profT = setTimeout(go, 500));
}
export async function saveItem(it) { S.items[it.id] = it; await db.put('items', it.id, it); }
export async function saveLook(l) { S.looks[l.id] = l; await db.put('looks', l.id, l); }
export async function saveDay(d) { S.diary[d.date] = d; await db.put('diary', d.date, d); }
export async function delDay(date) { delete S.diary[date]; await db.del('diary', date); }
export async function saveBlob(key, blob) { S.blobs[key] = blob; await db.put('blobs', key, blob); }
export async function delBlob(key) { if (!key) return; delete S.blobs[key]; await db.del('blobs', key); }
export async function deleteItem(id) {
  const it = S.items[id]; if (!it) return;
  await delBlob(it.img); await delBlob(it.wornImg);
  delete S.items[id]; await db.del('items', id);
}
export async function deleteLook(id) {
  const l = S.looks[id]; if (!l) return;
  await delBlob(l.thumb); delete S.looks[id]; await db.del('looks', id);
  for (const d of Object.values(S.diary)) if (d.lookId === id) await delDay(d.date);
}
export const img = key => blobUrl(key, S.blobs[key]);
export const itemList = () => Object.values(S.items).sort((a, b) => b.added - a.added);

export function markWorn(itemIds, date = ymd()) {
  const out = [];
  for (const id of itemIds) {
    const it = S.items[id]; if (!it) continue;
    it.wornLog = [...new Set([...(it.wornLog || []), date])].sort();
    it.wornCount = it.wornLog.length; it.lastWorn = it.wornLog[it.wornLog.length - 1];
    out.push(saveItem(it));
  }
  return Promise.all(out);
}
export function unmarkWorn(itemIds, date) {
  return Promise.all(itemIds.map(id => {
    const it = S.items[id]; if (!it) return;
    it.wornLog = (it.wornLog || []).filter(d => d !== date); it.wornCount = it.wornLog.length; it.lastWorn = it.wornLog[it.wornLog.length - 1] || null;
    return saveItem(it);
  }));
}
export const daysSinceWorn = it => it.lastWorn ? Math.floor((Date.now() - parseYmd(it.lastWorn)) / 864e5) : Math.floor((Date.now() - it.added) / 864e5);
export function wornThisWeek() {
  const from = ymd(addDays(new Date(), -6)); let n = 0;
  for (const d of Object.values(S.diary)) if (d.worn && d.date >= from && d.date <= ymd()) n++;
  return n;
}

/* ---------- bottom sheet ---------- */
let onClose = null;
export function openSheet(html, { close } = {}) {
  const sh = $('#sheet'); sh.innerHTML = `<div class="grab" aria-hidden="true"></div>${html}`;
  onClose = close || null;
  $('#scrim').classList.add('on'); sh.classList.add('on');
  document.body.style.overflow = 'hidden';
  setTimeout(() => (sh.querySelector('[autofocus]') || sh.querySelector('h2'))?.focus?.({ preventScroll: true }), 260);
  return sh;
}
export function closeSheet() {
  $('#scrim').classList.remove('on'); $('#sheet').classList.remove('on');
  document.body.style.overflow = '';
  const f = onClose; onClose = null; f?.();
}
export const sheetOpen = () => $('#sheet').classList.contains('on');
