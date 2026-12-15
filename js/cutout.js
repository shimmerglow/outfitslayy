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
    /* drop faint haze and firm up the solid parts, keeping soft edges in between */
    for (let i = 0; i < a.length; i++) { const v = d[i * 4 + 3]; a[i] = v < 40 ? 0 : v > 170 ? 255 : v; }
    tidy(a, c.width, c.height);
    localStorage.setItem('os-model-ready', '1');
    return { alpha: a, method: 'ai' };
  } catch (err) {
    console.warn('AI cut-out failed, using the simple one', err);
    return { alpha: simpleMask(canvas), method: 'simple' };
  }
}
/* drops stray bits away from the piece (solid or faint) and fills pin-holes inside it */
export function tidy(a, w, h) {
  const n = w * h, lab = new Int32Array(n), q = new Int32Array(n);
  const pass = (inside, fill) => {
    lab.fill(0); const sizes = [0]; let id = 0;
    for (let s = 0; s < n; s++) {
      if (lab[s] || !inside(a[s])) continue;
      id++; let qh = 0, qt = 0; q[qt++] = s; lab[s] = id; let touchesEdge = false;
      while (qh < qt) { const i = q[qh++]; const x = i % w; if (x === 0 || x === w - 1 || i < w || i >= n - w) touchesEdge = true;
        if (x > 0 && !lab[i - 1] && inside(a[i - 1])) { lab[i - 1] = id; q[qt++] = i - 1; }
        if (x < w - 1 && !lab[i + 1] && inside(a[i + 1])) { lab[i + 1] = id; q[qt++] = i + 1; }
        if (i >= w && !lab[i - w] && inside(a[i - w])) { lab[i - w] = id; q[qt++] = i - w; }
        if (i < n - w && !lab[i + w] && inside(a[i + w])) { lab[i + w] = id; q[qt++] = i + w; } }
      sizes.push(touchesEdge ? -qt : qt);
    }
    fill(lab, sizes);
  };
  // solid parts: keep pieces at least 2% the size of the biggest one
  const keep = new Uint8Array(n);
  pass(v => v >= 128, (lab, sizes) => { let big = 0; for (const z of sizes) big = Math.max(big, Math.abs(z)); for (let i = 0; i < n; i++) if (lab[i]) keep[i] = Math.abs(sizes[lab[i]]) >= big * 0.02 ? 1 : 0; });
  // anything (faint edges included) more than 4 px from a kept part goes
  const r = 4, tmp = new Uint8Array(n), near = new Uint8Array(n);
  for (let y = 0; y < h; y++) { let run = -1e9; for (let x = 0; x < w; x++) { if (keep[y * w + x]) run = x; tmp[y * w + x] = x - run <= r ? 1 : 0; } run = 1e9; for (let x = w - 1; x >= 0; x--) { if (keep[y * w + x]) run = x; if (run - x <= r) tmp[y * w + x] = 1; } }
  for (let x = 0; x < w; x++) { let run = -1e9; for (let y = 0; y < h; y++) { if (tmp[y * w + x]) run = y; near[y * w + x] = y - run <= r ? 1 : 0; } run = 1e9; for (let y = h - 1; y >= 0; y--) { if (tmp[y * w + x]) run = y; if (run - y <= r) near[y * w + x] = 1; } }
  for (let i = 0; i < n; i++) if (!near[i] || (a[i] >= 128 && !keep[i])) a[i] = 0;
  // pin-holes: see-through spots inside the piece smaller than 0.2% of the photo
  pass(v => v < 128, (lab, sizes) => { for (let i = 0; i < n; i++) if (lab[i] && sizes[lab[i]] > 0 && sizes[lab[i]] < n * 0.002) a[i] = 255; });
}

/* cleans a finished cut-out in place and crops it tight to the piece */
export function cleanCanvas(c) {
  const x = c.getContext('2d'); const id = x.getImageData(0, 0, c.width, c.height); const d = id.data;
  const a = new Uint8ClampedArray(c.width * c.height); for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3];
  tidy(a, c.width, c.height);
  for (let i = 0; i < a.length; i++) d[i * 4 + 3] = Math.min(d[i * 4 + 3], a[i]);
  x.putImageData(id, 0, 0);
  return trimCanvas(c, 6, 40);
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

/* ---------- touch-up editor ----------
   one finger paints, two fingers pinch to zoom and drag to move around. In Move mode one finger moves too. */
export class Editor {
  constructor(view, src, alpha) {
    this.view = view; this.src = src; this.mode = 'erase'; this.size = 28; this.compare = false; this.hist = [];
    this.zoom = { s: 1, x: 0, y: 0 };
    view.width = src.width; view.height = src.height;
    this.mask = document.createElement('canvas'); this.mask.width = src.width; this.mask.height = src.height;
    this.setAlpha(alpha, false);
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
  applyZoom() { const z = this.zoom; this.view.style.transform = `translate(${z.x}px,${z.y}px) scale(${z.s})`; if (this.hint) this.hint.textContent = z.s > 1.05 ? `${z.s.toFixed(1)}×` : 'Pinch to zoom'; }
  resetZoom() { this.zoom = { s: 1, x: 0, y: 0 }; this.applyZoom(); }
  /* puts the canvas in a box; paint = true lets fingers edit it */
  mount(box, { paint: editable = false } = {}) {
    this.resetZoom(); box.replaceChildren(this.view); this.view.style.transform = '';
    this.ac?.abort(); if (!editable) return;
    box.classList.add('zoomable');
    this.hint = document.createElement('span'); this.hint.className = 'zoom-hint'; box.append(this.hint); this.applyZoom();
    const ac = this.ac = new AbortController(); const o = { signal: ac.signal };
    const pts = new Map(); let stroke = null, pinch = null, pan = null;
    const pt = e => { const r = this.view.getBoundingClientRect(); return [(e.clientX - r.left) * this.view.width / r.width, (e.clientY - r.top) * this.view.height / r.height, this.view.width / r.width]; };
    const paint = (a, b) => {
      const m = this.mask.getContext('2d'); m.save();
      m.globalCompositeOperation = this.mode === 'erase' ? 'destination-out' : 'source-over';
      m.strokeStyle = '#fff'; m.lineCap = m.lineJoin = 'round'; m.lineWidth = this.size * b[2];
      m.beginPath(); m.moveTo(a[0], a[1]); m.lineTo(b[0], b[1]); m.stroke(); m.restore(); this.render();
    };
    const two = () => { const [a, b] = [...pts.values()]; return { d: Math.hypot(b[0] - a[0], b[1] - a[1]), mx: (a[0] + b[0]) / 2, my: (a[1] + b[1]) / 2 }; };
    box.addEventListener('pointerdown', e => {
      e.preventDefault(); try { box.setPointerCapture(e.pointerId); } catch {} pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 2) {
        if (stroke) { this.undo(); stroke = null; } // a second finger means zoom, so take back the dab the first finger made
        pan = null; const t = two(); pinch = { ...t, s: this.zoom.s, x: this.zoom.x, y: this.zoom.y };
      } else if (pts.size === 1) {
        if (this.mode === 'move' || this.compare) pan = { x0: e.clientX, y0: e.clientY, x: this.zoom.x, y: this.zoom.y };
        else { this.snap(); stroke = pt(e); paint(stroke, stroke); }
      }
    }, o);
    box.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pinch && pts.size >= 2) {
        const t = two(); const s = Math.max(1, Math.min(8, pinch.s * t.d / pinch.d));
        const r = box.getBoundingClientRect(); const cx = pinch.mx - r.left - r.width / 2, cy = pinch.my - r.top - r.height / 2;
        // keep the point between the fingers under the fingers while zooming and moving
        this.zoom = { s, x: cx - (cx - pinch.x) * s / pinch.s + (t.mx - pinch.mx), y: cy - (cy - pinch.y) * s / pinch.s + (t.my - pinch.my) };
        if (s === 1) this.zoom.x = this.zoom.y = 0; this.applyZoom();
      } else if (pan) { this.zoom.x = pan.x + e.clientX - pan.x0; this.zoom.y = pan.y + e.clientY - pan.y0; this.applyZoom(); }
      else if (stroke) { const p = pt(e); paint(stroke, p); stroke = p; }
    }, o);
    const up = e => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; if (!pts.size) { stroke = null; pan = null; } };
    box.addEventListener('pointerup', up, o); box.addEventListener('pointercancel', up, o);
    box.addEventListener('dblclick', () => this.resetZoom(), o);
    box.addEventListener('wheel', e => { e.preventDefault(); this.zoom.s = Math.max(1, Math.min(8, this.zoom.s * (e.deltaY < 0 ? 1.1 : 0.9))); if (this.zoom.s === 1) this.zoom.x = this.zoom.y = 0; this.applyZoom(); }, { ...o, passive: false });
  }
  async result() {
    const c = document.createElement('canvas'); c.width = this.src.width; c.height = this.src.height;
    const x = c.getContext('2d'); x.drawImage(this.src, 0, 0); x.globalCompositeOperation = 'destination-in'; x.drawImage(this.mask, 0, 0);
    return cleanCanvas(c);
  }
}
