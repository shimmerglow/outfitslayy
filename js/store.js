/* Everything lives on this device in IndexedDB. Nothing is sent anywhere. */
const STORES = ['items', 'looks', 'diary', 'meta', 'blobs'];
let dbp;
function open() {
  return dbp ||= new Promise((res, rej) => {
    const r = indexedDB.open('outfitslayy', 1);
    r.onupgradeneeded = () => { for (const s of STORES) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function tx(store, mode, fn) {
  const d = await open();
  return new Promise((res, rej) => {
    const t = d.transaction(store, mode); const out = fn(t.objectStore(store));
    t.oncomplete = () => res(out && out.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
  });
}
export const get = (s, k) => tx(s, 'readonly', o => o.get(k));
export const put = (s, k, v) => tx(s, 'readwrite', o => o.put(v, k));
export const del = (s, k) => tx(s, 'readwrite', o => o.delete(k));
export const clear = s => tx(s, 'readwrite', o => o.clear());
export async function all(s) {
  const d = await open();
  return new Promise((res, rej) => {
    const out = {}; const c = d.transaction(s, 'readonly').objectStore(s).openCursor();
    c.onsuccess = () => { const cur = c.result; if (cur) { out[cur.key] = cur.value; cur.continue(); } else res(out); };
    c.onerror = () => rej(c.error);
  });
}
export async function persist() {
  try { if (navigator.storage?.persist && !(await navigator.storage.persisted())) return await navigator.storage.persist(); return true; } catch { return false; }
}

const toDataUrl = b => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(b); });
const fromDataUrl = async u => (await fetch(u)).blob();

export async function exportAll() {
  const data = { app: 'OutfitSlayy', version: 1, exported: new Date().toISOString() };
  for (const s of ['items', 'looks', 'diary', 'meta']) data[s] = await all(s);
  const blobs = await all('blobs'); data.blobs = {};
  for (const [k, b] of Object.entries(blobs)) if (b) data.blobs[k] = await toDataUrl(b);
  return new Blob([JSON.stringify(data)], { type: 'application/json' });
}
export async function importAll(file) {
  const data = JSON.parse(await file.text());
  if (data.app !== 'OutfitSlayy') throw new Error('not-ours');
  for (const s of STORES) await clear(s);
  for (const s of ['items', 'looks', 'diary', 'meta']) for (const [k, v] of Object.entries(data[s] || {})) await put(s, k, v);
  for (const [k, u] of Object.entries(data.blobs || {})) await put('blobs', k, await fromDataUrl(u));
}
export async function wipe() { for (const s of STORES) await clear(s); }
