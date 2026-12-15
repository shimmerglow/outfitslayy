import { canvasBlob, trimCanvas } from './util.js';

/* ---------- automatic cut-out ---------- */
let worker, seq = 0; const pending = new Map();
function getWorker() {
  if (worker) return worker;
  worker = new Worker(new URL('./cutout-worker.js', import.meta.url), { type: 'module' });
  worker.onmessage = e => {
    const p = pending.get(e.data.id); if (!p) return;
    if (e.data.type === 'progress') { p.progress?.(e.data); return; }
    pending.delete(e.data.id);
    e.data.type === 'done' ? p.res(e.data.blob) : p.rej(new Error(e.data.message));
  };
  worker.onerror = e => { for (const p of pending.values()) p.rej(new Error(e.message || 'worker failed')); pending.clear(); worker = null; };
  return worker;
}

/* returns an alpha mask (one byte per pixel) for the canvas, and which method made it */
export async function autoMask(canvas, onProgress) {
  try {
    const blob = await canvasBlob(canvas, 'image/png');
    const out = await new Promise((res, rej) => {
      const id = ++seq; pending.set(id, { res, rej, progress: onProgress });
      getWorker().postMessage({ id, blob });
    });
    const bmp = await createImageBitmap(out);
    const c = document.createElement('canvas'); c.width = canvas.width; c.height = canvas.height;
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    const a = new Uint8ClampedArray(c.width * c.height);
    /* clean faint specks and firm up the solid parts, keeping soft edges in between */
    for (let i = 0; i < a.length; i++) { const v = d[i * 4 + 3]; a[i] = v < 40 ? 0 : v > 170 ? 255 : v; }
    tidy(a, c.width, c.height);
    localStorage.setItem('os-model-ready', '1');
    return { alpha: a, method: 'ai' };
  } catch (err) {
    console.warn('AI cut-out failed, using the simple one', err);
    return { alpha: simpleMask(canvas), method: 'simple' };
  }
}
/* drops small stray bits away from the piece and fills pin-holes inside it */
function tidy(a, w, h) {
  const n = w * h, lab = new Int32Array(n), q = new Int32Array(n);
  const pass = (inside, fill) => {
    lab.fill(0); const sizes = [0]; let id = 0;
    for (let s = 0; s < n; s++) {
      if (lab[s] || inside(a[s]) !== true) continue;
      id++; let qh = 0, qt = 0; q[qt++] = s; lab[s] = id; let touchesEdge = false;
      while (qh < qt) { const i = q[qh++]; const x = i % w; if (x === 0 || x === w - 1 || i < w || i >= n - w) touchesEdge = true;
        for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < n && !lab[j] && inside(a[j])) { lab[j] = id; q[qt++] = j; } }
      sizes.push(touchesEdge ? -qt : qt);
    }
    fill(lab, sizes);
  };
  // stray opaque bits: keep parts at least 3% the size of the biggest
  pass(v => v >= 128, (lab, sizes) => { const big = Math.max(...sizes.map(Math.abs)); for (let i = 0; i < n; i++) if (lab[i] && Math.abs(sizes[lab[i]]) < big * 0.03) a[i] = 0; });
  // pin-holes: transparent spots inside the piece smaller than 0.2% of the photo
  pass(v => v < 128, (lab, sizes) => { for (let i = 0; i < n; i++) if (lab[i] && sizes[lab[i]] > 0 && sizes[lab[i]] < n * 0.002) a[i] = 255; });
}
export const modelReady = () => localStorage.getItem('os-model-ready') === '1';

/* fallback: flood fill from the edges over pixels close to the background colour */
export function simpleMask(canvas, tol = 38) {
  const { width: w, height: h } = canvas; const d = canvas.getContext('2d').getImageData(0, 0, w, h).data;
  let r = 0, g = 0, b = 0, n = 0;
  const sample = (x, y) => { const i = (y * w + x) * 4; r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; };
  for (let x = 0; x < w; x += 4) { sample(x, 0); sample(x, h - 1); } for (let y = 0; y < h; y += 4) { sample(0, y); sample(w - 1, y); }
  r /= n; g /= n; b /= n;
  const a = new Uint8ClampedArray(w * h).fill(255); const seen = new Uint8Array(w * h); const q = new Int32Array(w * h); let qh = 0, qt = 0;
  const near = i => { const j = i * 4; return Math.abs(d[j] - r) + Math.abs(d[j + 1] - g) + Math.abs(d[j + 2] - b) < tol * 3; };
  const push = i => { if (!seen[i] && near(i)) { seen[i] = 1; q[qt++] = i; } };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); } for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  while (qh < qt) { const i = q[qh++]; a[i] = 0; const x = i % w; if (x > 0) push(i - 1); if (x < w - 1) push(i + 1); if (i >= w) push(i - w); if (i < w * (h - 1)) push(i + w); }
  return a;
}

/* ---------- touch-up editor ---------- */
export class Editor {
  constructor(view, src, alpha) {
    this.view = view; this.src = src; this.mode = 'erase'; this.size = 28; this.compare = false; this.hist = [];
    view.width = src.width; view.height = src.height;
    this.mask = document.createElement('canvas'); this.mask.width = src.width; this.mask.height = src.height;
    this.setAlpha(alpha, false);
    this.bind();
  }
  setAlpha(alpha, keepHist = true) {
    if (keepHist) this.snap();
    const m = this.mask.getContext('2d'); const id = m.createImageData(this.mask.width, this.mask.height);
    for (let i = 0; i < alpha.length; i++) { const j = i * 4; id.data[j] = id.data[j + 1] = id.data[j + 2] = 255; id.data[j + 3] = alpha[i]; }
    m.putImageData(id, 0, 0); this.render();
  }
  snap() { const m = this.mask.getContext('2d'); this.hist.push(m.getImageData(0, 0, this.mask.width, this.mask.height)); if (this.hist.length > 15) this.hist.shift(); this.onchange?.(); }
  undo() { const s = this.hist.pop(); if (s) { this.mask.getContext('2d').putImageData(s, 0, 0); this.render(); } this.onchange?.(); }
  render() {
    const c = this.view.getContext('2d'); c.save(); c.clearRect(0, 0, this.view.width, this.view.height);
    c.drawImage(this.src, 0, 0);
    if (!this.compare) { c.globalCompositeOperation = 'destination-in'; c.drawImage(this.mask, 0, 0); }
    c.restore();
  }
  bind() {
    let last = null;
    const pt = e => { const r = this.view.getBoundingClientRect(); return [(e.clientX - r.left) * this.view.width / r.width, (e.clientY - r.top) * this.view.height / r.height, this.view.width / r.width]; };
    const paint = (a, b) => {
      const m = this.mask.getContext('2d'); m.save();
      m.globalCompositeOperation = this.mode === 'erase' ? 'destination-out' : 'source-over';
      m.strokeStyle = m.fillStyle = '#fff'; m.lineCap = m.lineJoin = 'round'; m.lineWidth = this.size * b[2];
      m.beginPath(); m.moveTo(a[0], a[1]); m.lineTo(b[0], b[1]); m.stroke(); m.restore(); this.render();
    };
    this.view.addEventListener('pointerdown', e => { if (this.compare) return; e.preventDefault(); this.view.setPointerCapture(e.pointerId); this.snap(); last = pt(e); paint(last, last); });
    this.view.addEventListener('pointermove', e => { if (!last) return; const p = pt(e); paint(last, p); last = p; });
    const end = () => { last = null; };
    this.view.addEventListener('pointerup', end); this.view.addEventListener('pointercancel', end);
  }
  async result() {
    const c = document.createElement('canvas'); c.width = this.src.width; c.height = this.src.height;
    const x = c.getContext('2d'); x.drawImage(this.src, 0, 0); x.globalCompositeOperation = 'destination-in'; x.drawImage(this.mask, 0, 0);
    return trimCanvas(c);
  }
}
