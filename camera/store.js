/* Captures live in IndexedDB on the phone until saved to Photos. */
const open = () => new Promise((res, rej) => {
  const r = indexedDB.open('lens', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('media', { keyPath: 'id' });
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
});
let dbp;
const tx = async (mode, fn) => { const d = await (dbp ||= open()); return new Promise((res, rej) => { const t = d.transaction('media', mode); const q = fn(t.objectStore('media')); t.oncomplete = () => res(q?.result); t.onerror = () => rej(t.error); }); };
export const db = {
  put: item => tx('readwrite', s => s.put(item)),
  del: id => tx('readwrite', s => s.delete(id)),
  all: () => tx('readonly', s => s.getAll()),
};
