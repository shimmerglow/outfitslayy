/* Lens: a web camera tuned for iPhone Safari.
   Everything runs on the phone. Captures are kept in IndexedDB until you save them to Photos via the share sheet. */
import { db } from './store.js';
import { stackFrames } from './stack.js';

const $ = s => document.querySelector(s);
const v = $('#v'), v2 = $('#v2');
const IS_IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/* ---------- settings ---------- */
const DEF = {
  photoRes: 'max', videoRes: '4k', fps: 30, aspect: '4:3', format: 'jpeg', quality: 0.95,
  bitrate: 25, codec: 'h264', grid: false, timer: 0, flash: 'off', mirrorFront: true,
  bothLand: '16:9', bothPort: '9:16', bothVideoCap: 1920,
  native: false, night: 0, keepOriginal: true,
  dualLayout: 'pip', dualMain: 'back', dualSeparate: false, rawAudio: true, useImageCapture: true,
};
const S = Object.assign({}, DEF, JSON.parse(localStorage.getItem('lens-settings') || '{}'));
const save = () => localStorage.setItem('lens-settings', JSON.stringify(S));

const RES = { max: [4032, 3024], '4k': [3840, 2160], '1080': [1920, 1080], '720': [1280, 720] };
const ASPECTS = ['4:3', '16:9', '1:1', '3:2', 'full'];
const ratio = s => { const [a, b] = s.split(':').map(Number); return a / b; };

/* ---------- state ---------- */
const st = {
  mode: localStorage.getItem('lens-mode') || 'photo', sub: 'photo',
  facing: 'environment', lens: 'wide', devices: { wide: null, uw: null, front: null },
  stream: null, stream2: null, audio: null, caps: {}, zoom: 1, dz: 1,
  busy: false, rec: null, dualConcurrent: null, opening: null, pendingBack: null,
};

/* ---------- small helpers ---------- */
const sleep = ms => new Promise(r => setTimeout(r, ms));
let toastT;
function toast(msg, ms = 2200) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), ms); }
function stamp() { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`; }
const stopStream = s => s && s.getTracks().forEach(t => t.stop());
const vtrack = () => st.stream?.getVideoTracks()[0];
const isVideoKind = () => st.mode === 'video' || ((st.mode === 'both' || st.mode === 'dual') && st.sub === 'video');
const portraitFrame = el => el.videoHeight > el.videoWidth;

/* ---------- camera ---------- */
function constraintsFor(which) {
  const [w, h] = RES[isVideoKind() ? S.videoRes : S.photoRes];
  const c = { width: { ideal: w }, height: { ideal: h }, frameRate: { ideal: isVideoKind() ? S.fps : 30 } };
  const id = st.devices[which];
  if (id) c.deviceId = { exact: id };
  else c.facingMode = which === 'front' ? 'user' : 'environment';
  return c;
}

async function getStream(which, small) {
  const c = constraintsFor(which);
  if (small) { c.width = { ideal: 1920 }; c.height = { ideal: 1080 }; }
  try { return await navigator.mediaDevices.getUserMedia({ video: c, audio: false }); }
  catch (e) {
    if (e.name === 'OverconstrainedError') { delete c.deviceId; c.facingMode = which === 'front' ? 'user' : 'environment'; return navigator.mediaDevices.getUserMedia({ video: c, audio: false }); }
    throw e;
  }
}

async function findDevices() {
  const list = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput');
  const by = re => list.find(d => re.test(d.label));
  st.devices.uw = by(/ultra ?wide/i)?.deviceId || null;
  st.devices.front = by(/front|user|face/i)?.deviceId || null;
  st.devices.wide = list.find(d => /^back camera$/i.test(d.label))?.deviceId
    || list.find(d => /back|rear|environment/i.test(d.label) && !/ultra|dual|triple|tele/i.test(d.label))?.deviceId || null;
}

async function attach(el, stream) {
  el.srcObject = stream;
  await new Promise(r => { if (el.readyState >= 2 && el.videoWidth) r(); else el.onloadeddata = () => r(); });
  try { await el.play(); } catch {}
}

/* Opens the right camera(s) for the current mode. Serialised so taps during a switch don't race. */
function openCamera() { st.opening = (st.opening || Promise.resolve()).then(openCameraNow, openCameraNow); return st.opening; }
async function openCameraNow() {
  if (st.rec) return;
  stopStream(st.stream); stopStream(st.stream2); st.stream = st.stream2 = null;
  v.srcObject = null; v2.srcObject = null;
  $('#startOv').hidden = true;
  try {
    if (st.mode === 'dual') await openDual();
    else {
      const which = st.facing === 'user' ? 'front' : st.lens;
      st.stream = await getStream(which);
      if (!st.devices.wide && !st.devices.front) { await findDevices(); }
      await attach(v, st.stream);
    }
    readCaps();
    applyZoom();
    layout();
    renderZooms();
    hud();
  } catch (e) {
    console.error(e);
    $('#startMsg').textContent = e.name === 'NotAllowedError'
      ? 'Camera access was blocked. In Settings > Safari > Camera (or the app’s website settings), choose Allow, then try again.'
      : (location.protocol !== 'https:' && location.hostname !== 'localhost') ? 'The camera only works over HTTPS.' : `Couldn’t open the camera (${e.name || e.message}).`;
    $('#startOv').hidden = false;
  }
}

async function openDual() {
  const main = await getStream('wide', isVideoKind());
  st.stream = main;
  if (!st.devices.wide && !st.devices.front) await findDevices();
  await attach(v, main);
  st.facing = 'environment'; st.lens = 'wide';
  if (st.dualConcurrent === false) { dualFallbackUI(); return; }
  let second;
  try { second = await getStream('front', true); } catch { st.dualConcurrent = false; dualFallbackUI(); return; }
  await attach(v2, second);
  st.stream2 = second;
  // iOS has historically stopped the first camera when a second one opens. Check the first is still delivering frames.
  const t = main.getVideoTracks()[0];
  const alive = (await framesIn(v, 800)) && t.readyState === 'live' && !t.muted;
  const alive2 = second.getVideoTracks()[0].readyState === 'live' && !second.getVideoTracks()[0].muted;
  if (alive && alive2) { st.dualConcurrent = true; $('#paneBNote').textContent = ''; if (!st.pendingBack) $('#banner').hidden = true; return; }
  st.dualConcurrent = false;
  stopStream(second); st.stream2 = null; v2.srcObject = null;
  if (!alive) { stopStream(main); st.stream = await getStream('wide', isVideoKind()); await attach(v, st.stream); }
  dualFallbackUI();
}

/* Did this video element show new frames in the next ms milliseconds? */
async function framesIn(el, ms) {
  if (el.requestVideoFrameCallback) {
    let n = 0, on = true; const cb = () => { n++; if (on) el.requestVideoFrameCallback(cb); };
    el.requestVideoFrameCallback(cb); await sleep(ms); on = false; return n > 1;
  }
  const t0 = el.currentTime; await sleep(ms); return el.currentTime > t0;
}

function dualFallbackUI() {
  $('#paneBNote').textContent = 'Front shot is taken right after the back one';
  const b = $('#banner');
  if (S.native || st.pendingBack) return; // HQ uses the iPhone camera twice, so this limit doesn't apply
  b.innerHTML = '<b>This browser can’t run both cameras at the same time.</b> Photos are taken back first, then front, about a second apart, and combined. Front + Back video needs both at once, so it’s off here.';
  b.hidden = false; setTimeout(() => (b.hidden = true), 7000);
  if (st.sub === 'video') { st.sub = 'photo'; }
  renderModes();
}

function readCaps() {
  const t = vtrack();
  st.caps = t?.getCapabilities ? t.getCapabilities() : {};
}

/* ---------- zoom & lenses ---------- */
function zoomStops() {
  const s = [];
  if (st.facing !== 'user' && st.devices.uw && st.mode !== 'dual') s.push(0.5);
  s.push(1, 2);
  const max = st.caps.zoom?.max;
  if (max && max >= 5) s.push(5);
  return s;
}
function renderZooms() {
  const z = $('#zooms'); z.innerHTML = '';
  for (const n of zoomStops()) {
    const b = document.createElement('button');
    const on = n === 0.5 ? st.lens === 'uw' : (st.lens !== 'uw' && nearestStop(st.zoom) === n);
    b.textContent = on ? (n === 0.5 ? '.5×' : +st.zoom.toFixed(1) + '×') : (n < 1 ? '.5' : n);
    b.classList.toggle('on', on);
    b.onclick = () => setZoomStop(n);
    z.append(b);
  }
}
const nearestStop = z => zoomStops().filter(n => n >= 1).reduce((a, n) => (z >= n ? n : a), 1);
async function setZoomStop(n) {
  if (st.rec) { if (n >= 1 && st.lens !== 'uw') { st.zoom = n; applyZoom(); renderZooms(); } return; }
  if (n === 0.5) { if (st.lens !== 'uw') { st.lens = 'uw'; st.zoom = 1; await openCamera(); } return; }
  st.zoom = n;
  if (st.lens === 'uw') { st.lens = 'wide'; await openCamera(); } else { applyZoom(); renderZooms(); hud(); }
}
/* Uses the camera's own zoom when the browser offers it, otherwise crops the frame (digital zoom). */
function applyZoom() {
  const t = vtrack(), zc = st.caps.zoom;
  st.dz = 1;
  if (zc && t) {
    const z = Math.min(zc.max, Math.max(zc.min, st.zoom * (zc.min || 1)));
    t.applyConstraints({ advanced: [{ zoom: z }] }).catch(() => {});
  } else st.dz = Math.max(1, st.zoom);
  styleVideo();
}
function styleVideo() {
  const mirror = st.facing === 'user' && st.mode !== 'dual';
  v.style.transform = `scale(${st.dz}) ${mirror ? 'scaleX(-1)' : ''}`;
  v2.style.transform = 'scaleX(-1)';
}

/* pinch to zoom */
let pinch = null;
$('#stage').addEventListener('touchstart', e => { if (e.touches.length === 2) pinch = { d: dist(e.touches), z: st.zoom }; }, { passive: true });
$('#stage').addEventListener('touchmove', e => {
  if (!pinch || e.touches.length !== 2) return;
  const max = st.caps.zoom ? st.caps.zoom.max / (st.caps.zoom.min || 1) : 6;
  st.zoom = Math.min(max, Math.max(1, pinch.z * dist(e.touches) / pinch.d));
  applyZoom(); hud(); renderZooms();
}, { passive: true });
$('#stage').addEventListener('touchend', () => { pinch = null; });
const dist = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);

/* ---------- geometry ---------- */
/* Largest centred rectangle of ratio r (w/h) inside sw×sh, shrunk further by digital zoom dz. */
function cropRect(sw, sh, r, dz = 1) {
  let w = sw, h = sw / r;
  if (h > sh) { h = sh; w = sh * r; }
  w /= dz; h /= dz;
  return { x: (sw - w) / 2, y: (sh - h) / 2, w, h };
}
/* Output ratio for Photo/Video: the chosen aspect, turned to match how the phone is held. */
function targetRatio(el = v) {
  const nat = el.videoWidth / el.videoHeight || 3 / 4;
  if (S.aspect === 'full') return nat;
  let r = ratio(S.aspect);
  return portraitFrame(el) ? 1 / r : r;
}
function fitBox(r, W, H) { let w = W, h = W / r; if (h > H) { h = H; w = H * r; } return { w, h, x: (W - w) / 2, y: (H - h) / 2 }; }

function layout() {
  const stage = $('#stage').getBoundingClientRect();
  const nat = v.videoWidth / v.videoHeight || 3 / 4;
  let r = nat;
  if (st.mode === 'photo' || st.mode === 'video') r = targetRatio();
  const b = fitBox(r, stage.width, stage.height);
  Object.assign($('#frame').style, { left: b.x + 'px', top: b.y + 'px', width: b.w + 'px', height: b.h + 'px' });

  // Both ways: show the two crop guides over the full frame.
  const g = $('#guides'); g.hidden = st.mode !== 'both';
  if (st.mode === 'both') {
    const L = cropRect(b.w, b.h, ratio(S.bothLand), st.dz), P = cropRect(b.w, b.h, ratio(S.bothPort), st.dz);
    for (const [el, q] of [[$('#gLand'), L], [$('#gPort'), P]]) Object.assign(el.style, { left: q.x + 'px', top: q.y + 'px', width: q.w + 'px', height: q.h + 'px' });
  }

  // Front + Back: picture-in-picture or split screen.
  const pa = $('#paneA'), pb = $('#paneB');
  pa.removeAttribute('style'); pb.removeAttribute('style');
  pb.hidden = st.mode !== 'dual';
  if (st.mode === 'dual') {
    // Same geometry as composeDual(), so the preview matches the saved picture.
    const portrait = b.h >= b.w, mn = Math.min(b.w, b.h);
    const [big, small] = S.dualMain === 'front' ? [pb, pa] : [pa, pb];
    const plain = 'border-radius:0;border:0;box-shadow:none;z-index:1;';
    if (S.dualLayout === 'split') {
      big.style.cssText = plain + (portrait ? 'top:0;left:0;right:0;bottom:50%' : 'top:0;left:0;bottom:0;right:50%');
      small.style.cssText = plain + (portrait ? 'top:50%;left:0;right:0;bottom:0' : 'top:0;left:50%;bottom:0;right:0');
    } else {
      const m = Math.round(mn * 0.04), pw = Math.round(mn * 0.3), ph = Math.round(portrait ? pw * 4 / 3 : pw * 3 / 4);
      big.style.cssText = plain + 'inset:0';
      small.style.cssText = `inset:auto;top:${m}px;left:${m}px;width:${pw}px;height:${ph}px;border-radius:12px;border:2px solid #fff;box-shadow:0 4px 18px rgba(0,0,0,.5);z-index:2`;
    }
  }
  $('#gridOv').classList.toggle('show', S.grid);
}
v.addEventListener('resize', () => { layout(); hud(); });
addEventListener('resize', () => setTimeout(layout, 50));

function hud() {
  if (S.native) { $('#hud').textContent = 'HQ: the iPhone camera takes the shot, with its own processing'; return; }
  const t = vtrack(); if (!t) return;
  const s = t.getSettings();
  const w = v.videoWidth, h = v.videoHeight;
  let out = '';
  if (st.mode === 'photo' || st.mode === 'video') { const c = cropRect(w, h, targetRatio(), st.dz); out = ` → ${Math.round(c.w)}×${Math.round(c.h)}`; }
  const lens = st.facing === 'user' ? 'Front' : st.lens === 'uw' ? 'Ultra Wide' : 'Wide';
  $('#hud').textContent = `${lens} · ${w}×${h}${out} · ${Math.round(s.frameRate || 0)} fps${st.dz > 1 ? ` · ${st.dz.toFixed(1)}× digital` : ''}`;
}

/* ---------- frame capture ---------- */
/* Full-resolution still: ImageCapture where the browser has it (Chrome/Android), otherwise the live video frame (Safari). */
async function grabFrame(el, track) {
  if (S.useImageCapture && 'ImageCapture' in window && track && el === v && st.mode !== 'dual') {
    try { const blob = await new ImageCapture(track).takePhoto(); return await createImageBitmap(blob); } catch {}
  }
  const c = document.createElement('canvas');
  c.width = el.videoWidth; c.height = el.videoHeight;
  c.getContext('2d').drawImage(el, 0, 0);
  return c;
}
function cropTo(src, r, dz, mirror) {
  const R = cropRect(src.width, src.height, r, dz);
  const k = Math.min(1, Math.sqrt(16e6 / (R.w * R.h))); // iOS refuses canvases over ~16.7 million pixels
  const c = document.createElement('canvas');
  c.width = Math.round(R.w * k); c.height = Math.round(R.h * k);
  const x = c.getContext('2d');
  if (mirror) { x.translate(c.width, 0); x.scale(-1, 1); }
  x.drawImage(src, R.x, R.y, R.w, R.h, 0, 0, c.width, c.height);
  return c;
}
const FMT = { jpeg: ['image/jpeg', 'jpg'], png: ['image/png', 'png'], webp: ['image/webp', 'webp'] };
function encode(canvas) {
  const [type] = FMT[S.format] || FMT.jpeg;
  return new Promise(r => canvas.toBlob(b => {
    if (b && b.type === type) return r(b);
    canvas.toBlob(r, 'image/jpeg', S.quality); // browser can't write that format: fall back to JPEG
  }, type, S.quality));
}
function thumbOf(src) {
  const s = 240 / Math.max(src.width || src.videoWidth, src.height || src.videoHeight);
  const c = document.createElement('canvas');
  c.width = Math.round((src.width || src.videoWidth) * s); c.height = Math.round((src.height || src.videoHeight) * s);
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  return new Promise(r => c.toBlob(b => { release(c); r(b); }, 'image/jpeg', 0.7));
}
async function store(blob, src, tag, group, pre = {}) {
  const ext = pre.ext || (blob.type.includes('png') ? 'png' : blob.type.includes('webp') ? 'webp' : blob.type.includes('jpeg') ? 'jpg' : blob.type.includes('mp4') ? 'mp4' : blob.type.includes('webm') ? 'webm' : 'mov');
  const kind = blob.type.startsWith('video') ? 'video' : 'photo';
  const item = {
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()),
    created: Date.now(), kind, tag, group, mime: blob.type, blob,
    name: `${kind === 'video' ? 'VID' : 'IMG'}_${stamp()}${tag ? '_' + tag : ''}.${ext}`,
    thumb: pre.thumb || await thumbOf(src), source: pre.source || 'lens', w: pre.w ?? (src.width || src.videoWidth), h: pre.h ?? (src.height || src.videoHeight),
  };
  await db.put(item);
  setThumb(item.thumb);
  return item;
}
/* iOS caps total canvas memory, and old canvases are freed slowly. Shrinking them to 0×0 frees it at once. */
function release(...cs) { for (const c of cs) if (c && c.getContext) { c.width = 0; c.height = 0; } else c?.close?.(); }
function setThumb(b) { const img = $('#thumb'); if (img.dataset.url) URL.revokeObjectURL(img.dataset.url); const u = URL.createObjectURL(b); img.src = u; img.dataset.url = u; }

/* ---------- flash ---------- */
const hasTorch = () => !!st.caps.torch;
async function torch(on) { const t = vtrack(); if (t && hasTorch()) { try { await t.applyConstraints({ advanced: [{ torch: on }] }); } catch {} } }
async function withFlash(fn) {
  const front = st.facing === 'user';
  if (S.flash === 'on' && front) { $('#flashOv').classList.add('on'); await sleep(250); try { return await fn(); } finally { $('#flashOv').classList.remove('on'); } }
  if (S.flash === 'on' && hasTorch()) { await torch(true); await sleep(400); try { return await fn(); } finally { if (S.flash !== 'torch') torch(false); } }
  return fn();
}
function blink() { const o = $('#flashOv'); o.style.background = '#000'; o.classList.add('on'); setTimeout(() => { o.classList.remove('on'); setTimeout(() => (o.style.background = '#fff'), 120); }, 60); }

/* ---------- photo modes ---------- */
async function takePhoto() {
  let src;
  if (S.night) {
    const ov = document.createElement('div'); ov.id = 'busy'; $('#stage').append(ov);
    try {
      const res = await withFlash(() => stackFrames(v, S.night, (k, n) => (ov.textContent = `Hold still… ${k}/${n}`)));
      src = res.canvas;
      if (res.movedShare > 0.25) toast('A lot moved during the shot, so parts use a single frame');
    } finally { ov.remove(); }
  } else src = await withFlash(() => grabFrame(v, vtrack()));
  blink();
  const r = S.aspect === 'full' ? src.width / src.height : (src.height > src.width ? 1 / ratio(S.aspect) : ratio(S.aspect));
  const c = cropTo(src, r, st.dz, st.facing === 'user' && S.mirrorFront);
  await store(await encode(c), c, '', null);
  toast(`Saved ${c.width}×${c.height}`);
  release(src, c);
}

async function takeBoth() {
  const src = await withFlash(() => grabFrame(v, vtrack()));
  blink();
  const mirror = st.facing === 'user' && S.mirrorFront, g = stamp();
  const L = cropTo(src, ratio(S.bothLand), st.dz, mirror), P = cropTo(src, ratio(S.bothPort), st.dz, mirror);
  await store(await encode(L), L, 'landscape', g);
  await store(await encode(P), P, 'portrait', g);
  toast(`Landscape ${L.width}×${L.height} + portrait ${P.width}×${P.height}`, 3000);
  release(src, L, P);
}

async function takeDual() {
  let back, front;
  if (st.dualConcurrent) {
    [back, front] = await Promise.all([grabFrame(v), grabFrame(v2)]);
    blink();
  } else {
    // One camera at a time: back, then front, then back again for the preview.
    back = await grabFrame(v); blink();
    $('#paneBNote').textContent = 'Front…';
    stopStream(st.stream); st.stream = null;
    const fs = await getStream('front');
    await attach(v2, fs);
    await sleep(450); // let exposure settle
    front = await grabFrame(v2);
    stopStream(fs); v2.srcObject = null;
    $('#paneBNote').textContent = 'Front shot is taken right after the back one';
    st.stream = await getStream('wide'); await attach(v, st.stream); readCaps();
  }
  if (S.mirrorFront) { const m = mirrorCanvas(front); release(front); front = m; }
  const out = composeDual(back, front, Math.max(back.width, back.height));
  const g = stamp();
  await store(await encode(out), out, 'frontback', g);
  if (S.dualSeparate) {
    await store(await encode(back), back, 'back', g);
    await store(await encode(front), front, 'front', g);
  }
  toast(`Saved ${out.width}×${out.height}${S.dualSeparate ? ' + both originals' : ''}`);
  release(back, front, out);
}
function mirrorCanvas(src) { const c = document.createElement('canvas'); c.width = src.width; c.height = src.height; const x = c.getContext('2d'); x.translate(c.width, 0); x.scale(-1, 1); x.drawImage(src, 0, 0); return c; }

/* Draws back and front into one picture. Size follows the back camera frame, capped at maxLong. */
function composeDual(back, front, maxLong, canvas) {
  const bw = back.width || back.videoWidth, bh = back.height || back.videoHeight;
  const s = Math.min(1, maxLong / Math.max(bw, bh));
  const W = Math.round(bw * s), H = Math.round(bh * s);
  const c = canvas || document.createElement('canvas');
  if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
  const x = c.getContext('2d');
  const [big, small] = S.dualMain === 'front' ? [front, back] : [back, front];
  const fw = f => f.width || f.videoWidth, fh = f => f.height || f.videoHeight;
  const cover = (f, dx, dy, dw, dh, mirror) => {
    const R = cropRect(fw(f), fh(f), dw / dh);
    x.save();
    if (mirror) { x.translate(dx + dw, dy); x.scale(-1, 1); x.drawImage(f, R.x, R.y, R.w, R.h, 0, 0, dw, dh); }
    else x.drawImage(f, R.x, R.y, R.w, R.h, dx, dy, dw, dh);
    x.restore();
  };
  // live video elements from the front camera still need mirroring; captured frames were mirrored already
  const mir = f => f instanceof HTMLVideoElement && f === v2 && S.mirrorFront;
  x.fillStyle = '#000'; x.fillRect(0, 0, W, H);
  if (S.dualLayout === 'split') {
    if (H >= W) { cover(big, 0, 0, W, H / 2, mir(big)); cover(small, 0, H / 2, W, H / 2, mir(small)); }
    else { cover(big, 0, 0, W / 2, H, mir(big)); cover(small, W / 2, 0, W / 2, H, mir(small)); }
  } else {
    cover(big, 0, 0, W, H, mir(big));
    const pw = Math.round(Math.min(W, H) * 0.3), ph = H >= W ? Math.round(pw * 4 / 3) : Math.round(pw * 3 / 4);
    const m = Math.round(Math.min(W, H) * 0.04), rad = Math.round(pw * 0.08), bd = Math.max(2, Math.round(pw * 0.02));
    x.save(); roundRect(x, m - bd, m - bd, pw + 2 * bd, ph + 2 * bd, rad + bd); x.fillStyle = '#fff'; x.fill(); x.restore();
    x.save(); roundRect(x, m, m, pw, ph, rad); x.clip(); cover(small, m, m, pw, ph, mir(small)); x.restore();
  }
  return c;
}
function roundRect(x, X, Y, w, h, r) { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath(); }

/* ---------- video ---------- */
function pickMime() {
  if (!window.MediaRecorder) return null;
  const hevc = ['video/mp4;codecs=hvc1.1.6.L153.B0,mp4a.40.2', 'video/mp4;codecs=hvc1', 'video/mp4;codecs=hev1'];
  const h264 = ['video/mp4;codecs=avc1.640033,mp4a.40.2', 'video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4'];
  const webm = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  const order = S.codec === 'hevc' ? [...hevc, ...h264, ...webm] : [...h264, ...webm];
  return order.find(m => MediaRecorder.isTypeSupported(m)) || '';
}
async function audioTracks() {
  if (st.audio && st.audio.getAudioTracks()[0]?.readyState === 'live') return st.audio.getAudioTracks();
  const a = S.rawAudio ? { echoCancellation: false, noiseSuppression: false, autoGainControl: false } : true;
  try { st.audio = await navigator.mediaDevices.getUserMedia({ audio: a, video: false }); return st.audio.getAudioTracks(); }
  catch { toast('No microphone access: recording without sound'); return []; }
}
function recorder(stream, tag, group, thumbSrc) {
  const mimeType = pickMime();
  const mr = new MediaRecorder(stream, { ...(mimeType ? { mimeType } : {}), videoBitsPerSecond: S.bitrate * 1e6, audioBitsPerSecond: 192000 });
  const chunks = [];
  mr.ondataavailable = e => e.data.size && chunks.push(e.data);
  const thumbP = thumbOf(thumbSrc), w = thumbSrc.width || thumbSrc.videoWidth, h = thumbSrc.height || thumbSrc.videoHeight;
  const done = new Promise(r => (mr.onstop = async () => {
    const blob = new Blob(chunks, { type: (mr.mimeType || mimeType || 'video/mp4').split(';')[0] });
    const item = await store(blob, null, tag, group, { thumb: await thumbP, w, h }).catch(() => null);
    r(item);
  }));
  mr.start(1000);
  return { mr, done };
}
/* Re-draws a source into a canvas every frame so it can be cropped, mirrored or combined before recording. */
function frameLoop(draw) {
  let on = true;
  const tick = () => { if (!on) return; draw(); if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(tick); else requestAnimationFrame(tick); };
  tick();
  return () => (on = false);
}
const clones = [];
const aclone = audio => audio.map(t => { const c = t.clone(); clones.push(c); return c; });
function canvasStream(c, audio) {
  const s = c.captureStream(S.fps);
  aclone(audio).forEach(t => s.addTrack(t));
  return s;
}

async function startRec() {
  const audio = await audioTracks();
  const g = stamp(), long = RES[S.videoRes][0];
  const rec = { parts: [], stops: [], t0: Date.now() };
  const mirror = st.facing === 'user' && S.mirrorFront;
  if (S.flash === 'on' && st.facing !== 'user') await torch(true);

  if (st.mode === 'video') {
    const nat = v.videoWidth / v.videoHeight, r = targetRatio();
    if (Math.abs(r - nat) < 0.01 && st.dz === 1 && !mirror) {
      // Straight from the camera: best quality, no re-drawing.
      rec.parts.push(recorder(new MediaStream([...st.stream.getVideoTracks(), ...aclone(audio)]), '', null, v));
    } else {
      const c = document.createElement('canvas');
      const R = cropRect(v.videoWidth, v.videoHeight, r, st.dz), s = Math.min(1, long / Math.max(R.w, R.h));
      c.width = Math.round(R.w * s) & ~1; c.height = Math.round(R.h * s) & ~1;
      const x = c.getContext('2d');
      if (mirror) { x.translate(c.width, 0); x.scale(-1, 1); }
      rec.stops.push(frameLoop(() => { const q = cropRect(v.videoWidth, v.videoHeight, c.width / c.height, st.dz); x.drawImage(v, q.x, q.y, q.w, q.h, 0, 0, c.width, c.height); }));
      rec.parts.push(recorder(canvasStream(c, audio), '', null, c));
    }
  } else if (st.mode === 'both') {
    const cap = Math.min(long, S.bothVideoCap);
    const mk = rs => {
      const R = cropRect(v.videoWidth, v.videoHeight, ratio(rs), st.dz), s = Math.min(1, cap / Math.max(R.w, R.h));
      const c = document.createElement('canvas'); c.width = Math.round(R.w * s) & ~1; c.height = Math.round(R.h * s) & ~1;
      const x = c.getContext('2d'); if (mirror) { x.translate(c.width, 0); x.scale(-1, 1); }
      return { c, x, r: ratio(rs) };
    };
    const A = mk(S.bothLand), B = mk(S.bothPort);
    rec.stops.push(frameLoop(() => {
      for (const o of [A, B]) { const q = cropRect(v.videoWidth, v.videoHeight, o.r, st.dz); o.x.drawImage(v, q.x, q.y, q.w, q.h, 0, 0, o.c.width, o.c.height); }
    }));
    rec.parts.push(recorder(canvasStream(A.c, audio), 'landscape', g, A.c));
    rec.parts.push(recorder(canvasStream(B.c, audio), 'portrait', g, B.c));
  } else if (st.mode === 'dual') {
    const c = document.createElement('canvas');
    composeDual(v, v2, Math.min(long, 1920), c);
    rec.stops.push(frameLoop(() => composeDual(v, v2, Math.min(long, 1920), c)));
    rec.parts.push(recorder(canvasStream(c, audio), 'frontback', g, c));
  }
  st.rec = rec;
  try { rec.lock = await navigator.wakeLock?.request('screen'); } catch {}
  $('#shutter').classList.add('rec'); $('#recTime').hidden = false;
  rec.timer = setInterval(() => { const s = Math.floor((Date.now() - rec.t0) / 1000); $('#recTime').textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; }, 250);
  lockUI(true);
}
async function stopRec() {
  const rec = st.rec; if (!rec) return;
  clearInterval(rec.timer);
  rec.parts.forEach(p => p.mr.state !== 'inactive' && p.mr.stop());
  const items = await Promise.all(rec.parts.map(p => p.done));
  rec.stops.forEach(f => f());
  clones.splice(0).forEach(t => t.stop());
  rec.lock?.release?.();
  if (S.flash !== 'torch') torch(false);
  st.rec = null;
  $('#shutter').classList.remove('rec'); $('#recTime').hidden = true; $('#recTime').textContent = '00:00';
  lockUI(false);
  const ok = items.filter(Boolean);
  const mb = ok.reduce((a, i) => a + i.blob.size, 0) / 1e6;
  toast(ok.length ? `Saved ${ok.length} video${ok.length > 1 ? 's' : ''} (${mb.toFixed(1)} MB)` : 'Recording failed', 3000);
}
function lockUI(on) { for (const s of ['#modes', '#sub', '#bFlip', '#bSettings', '#bGallery', '#bAspect']) $(s).style.pointerEvents = on ? 'none' : ''; for (const s of ['#modes', '#sub', '#bFlip', '#bSettings', '#bGallery', '#bAspect']) $(s).style.opacity = on ? .35 : ''; }

/* ---------- shutter ---------- */
async function countdown() {
  if (!S.timer) return;
  const el = $('#count'); el.hidden = false;
  for (let i = S.timer; i > 0; i--) { el.textContent = i; await sleep(1000); }
  el.hidden = true;
}
$('#shutter').onclick = async () => {
  if (S.native && !st.rec) return nativeShutter();
  if (st.rec) return stopRec();
  if (st.busy || !st.stream) return;
  st.busy = true; $('#shutter').disabled = true;
  try {
    await countdown();
    if (isVideoKind()) {
      if (st.mode === 'dual' && !st.dualConcurrent) { toast('Front + Back video needs both cameras at once, which this browser doesn’t allow'); return; }
      if (!window.MediaRecorder) { toast('This browser can’t record video'); return; }
      await startRec();
    } else if (st.mode === 'both') await takeBoth();
    else if (st.mode === 'dual') await takeDual();
    else await takePhoto();
  } catch (e) { console.error(e); toast('Capture failed: ' + (e.message || e.name)); }
  finally { st.busy = false; $('#shutter').disabled = false; }
};

/* ---------- top bar ---------- */
function renderTop() {
  $('#flashTxt').textContent = { off: 'Off', on: 'On', torch: 'Light' }[S.flash];
  $('#bFlash').classList.toggle('on', S.flash !== 'off');
  $('#timerTxt').textContent = S.timer ? S.timer + 's' : 'Off';
  $('#bTimer').classList.toggle('on', !!S.timer);
  $('#aspectTxt').textContent = S.aspect === 'full' ? 'Full' : S.aspect;
  $('#bAspect').style.visibility = (st.mode === 'photo' || st.mode === 'video') ? '' : 'hidden';
  $('#bGrid').classList.toggle('on', S.grid);
  $('#bHQ').classList.toggle('on', S.native);
  $('#nightTxt').textContent = S.night ? S.night + 'f' : 'Off';
  $('#bNight').classList.toggle('on', !!S.night);
  $('#bNight').hidden = S.native || st.mode !== 'photo';
  for (const b of ['#bFlash', '#bTimer']) $(b).hidden = S.native;
  if (S.native) $('#bAspect').style.visibility = 'hidden';
  hud();
}
$('#bFlash').onclick = async () => {
  const order = hasTorch() ? ['off', 'on', 'torch'] : ['off', 'on'];
  S.flash = order[(order.indexOf(S.flash) + 1) % order.length]; save(); renderTop();
  await torch(S.flash === 'torch');
  if (S.flash === 'on' && !hasTorch() && st.facing !== 'user') toast('This browser doesn’t give web apps the flash. Front “flash” lights the screen instead.', 3500);
};
$('#bHQ').onclick = () => {
  S.native = !S.native; save(); st.pendingBack = null; $('#banner').hidden = true;
  if (S.native && st.sub === 'video' && (st.mode === 'both' || st.mode === 'dual')) st.sub = 'photo';
  renderModes();
  toast(S.native ? 'HQ on: the shutter opens the iPhone camera. Lens then crops or combines the result.' : 'HQ off: Lens’s own live camera', 3200);
};
$('#bNight').onclick = () => {
  S.night = { 0: 8, 8: 16, 16: 0 }[S.night]; save(); renderTop();
  if (S.night) toast(`Night: stacks ${S.night} frames. Hold still for about ${S.night === 8 ? 1 : 2} seconds.`, 3000);
};
$('#bTimer').onclick = () => { S.timer = { 0: 3, 3: 10, 10: 0 }[S.timer]; save(); renderTop(); };
$('#bGrid').onclick = () => { S.grid = !S.grid; save(); renderTop(); layout(); };
$('#bAspect').onclick = () => { S.aspect = ASPECTS[(ASPECTS.indexOf(S.aspect) + 1) % ASPECTS.length]; save(); renderTop(); layout(); hud(); };
$('#bFlip').onclick = async () => {
  if (st.mode === 'dual') { S.dualMain = S.dualMain === 'back' ? 'front' : 'back'; save(); layout(); return; }
  st.facing = st.facing === 'user' ? 'environment' : 'user'; st.lens = 'wide'; st.zoom = 1;
  await openCamera();
};
for (const p of ['#paneA', '#paneB']) $(p).onclick = () => { if (st.mode === 'dual' && S.dualLayout === 'pip') { S.dualMain = S.dualMain === 'back' ? 'front' : 'back'; save(); layout(); } };

/* ---------- modes ---------- */
function renderModes() {
  document.querySelectorAll('#modes button').forEach(b => b.classList.toggle('on', b.dataset.mode === st.mode));
  const sub = $('#sub'); sub.hidden = !(st.mode === 'both' || st.mode === 'dual');
  sub.querySelectorAll('button').forEach(b => {
    b.classList.toggle('on', b.dataset.sub === st.sub);
    b.disabled = b.dataset.sub === 'video' && ((st.mode === 'dual' && st.dualConcurrent === false) || S.native);
  });
  $('#shutter').classList.toggle('video', isVideoKind());
  renderTop();
}
document.querySelectorAll('#modes button').forEach(b => b.onclick = async () => {
  const prevVid = isVideoKind(), prev = st.mode;
  st.mode = b.dataset.mode; localStorage.setItem('lens-mode', st.mode); st.pendingBack = null;
  if (st.mode === 'dual') { st.zoom = 1; st.lens = 'wide'; st.facing = 'environment'; }
  renderModes();
  $('#banner').hidden = true;
  if (prev === 'dual' || st.mode === 'dual' || prevVid !== isVideoKind()) await openCamera();
  else { layout(); hud(); renderZooms(); styleVideo(); }
});
document.querySelectorAll('#sub button').forEach(b => b.onclick = async () => {
  if (b.disabled) return;
  const prev = isVideoKind(); st.sub = b.dataset.sub; renderModes();
  if (prev !== isVideoKind()) await openCamera();
});

/* ---------- settings sheet ---------- */
const FIELDS = [
  ['Photo', [
    ['photoRes', 'Resolution', { max: 'Maximum the browser allows', '4k': '4K (3840×2160)', '1080': '1080p', '720': '720p' }, 'The browser reports what it actually gave you at the top of the screen.', true],
    ['aspect', 'Aspect ratio', { '4:3': '4:3', '16:9': '16:9', '1:1': '1:1 square', '3:2': '3:2', full: 'Full sensor frame' }],
    ['format', 'Format', { jpeg: 'JPEG', png: 'PNG (lossless, large)', webp: 'WebP' }, 'HEIC can’t be written by a web page. Unsupported formats fall back to JPEG.'],
    ['quality', 'JPEG / WebP quality', 'range:0.7:1:0.01'],
    ['mirrorFront', 'Mirror front camera', 'bool'],
    ['keepOriginal', 'HQ Both ways: also keep the original', 'bool', 'The untouched iPhone photo, alongside the two crops.'],
  ]],
  ['Video', [
    ['videoRes', 'Resolution', { '4k': '4K', '1080': '1080p', '720': '720p', max: 'Maximum' }, '', true],
    ['fps', 'Frame rate', { 24: '24 fps', 30: '30 fps', 60: '60 fps' }, '60 fps is usually only offered at 1080p or lower.', true],
    ['bitrate', 'Bitrate', { 8: '8 Mbps', 16: '16 Mbps', 25: '25 Mbps', 40: '40 Mbps', 60: '60 Mbps' }, 'Higher means sharper detail and bigger files. A guide: 25 Mbps for 4K30.'],
    ['codec', 'Codec', { h264: 'H.264 (plays everywhere)', hevc: 'HEVC if supported (smaller files)' }],
    ['rawAudio', 'Unprocessed audio', 'bool', 'Turns off noise suppression and auto gain for more natural sound.'],
  ]],
  ['Both ways', [
    ['bothLand', 'Landscape shape', { '16:9': '16:9', '4:3': '4:3', '3:2': '3:2' }],
    ['bothPort', 'Portrait shape', { '9:16': '9:16 (Stories, Reels)', '3:4': '3:4', '4:5': '4:5 (Instagram feed)', '2:3': '2:3' }],
    ['bothVideoCap', 'Video size per clip', { 1280: 'Up to 720p', 1920: 'Up to 1080p', 3840: 'Up to 4K (may drop frames)' }, 'Two clips are encoded at once, so this is capped to keep the phone smooth.'],
  ]],
  ['Front + Back', [
    ['dualLayout', 'Layout', { pip: 'Picture in picture', split: 'Split screen' }],
    ['dualMain', 'Main camera', { back: 'Back', front: 'Front' }, 'You can also tap the small window to swap.'],
    ['dualSeparate', 'Also keep each camera’s photo', 'bool'],
  ]],
];
const RELOAD = new Set(['photoRes', 'videoRes', 'fps']);
function renderSettings() {
  const body = $('#settingsBody'); body.innerHTML = '';
  for (const [title, rows] of FIELDS) {
    const g = document.createElement('div'); g.className = 'grp';
    g.innerHTML = `<h3>${title}</h3>`;
    for (const [key, label, opts, help] of rows) {
      const row = document.createElement('div'); row.className = 'row';
      const id = 's-' + key;
      row.innerHTML = `<label for="${id}">${label}${help ? `<small>${help}</small>` : ''}</label>`;
      let input;
      if (opts === 'bool') { input = document.createElement('input'); input.type = 'checkbox'; input.checked = !!S[key]; input.onchange = () => set(key, input.checked); }
      else if (typeof opts === 'string' && opts.startsWith('range')) {
        const [, mn, mx, step] = opts.split(':'); input = document.createElement('input'); input.type = 'range'; Object.assign(input, { min: mn, max: mx, step, value: S[key] });
        input.oninput = () => set(key, +input.value);
      } else {
        input = document.createElement('select');
        for (const [val, txt] of Object.entries(opts)) input.add(new Option(txt, val, false, String(S[key]) === val));
        input.onchange = () => set(key, isNaN(+input.value) ? input.value : +input.value);
      }
      input.id = id; row.append(input); g.append(row);
    }
    body.append(g);
  }
  const n = document.createElement('div'); n.className = 'note';
  const t = vtrack(), s = t?.getSettings?.() || {};
  const mime = pickMime();
  n.innerHTML = `<b>What this camera is getting right now:</b> ${v.videoWidth}×${v.videoHeight} at ${Math.round(s.frameRate || 0)} fps. Video will be written as ${mime ? mime.split(';')[0] + (mime.includes('hvc') || mime.includes('hev') ? ' (HEVC)' : mime.includes('avc') ? ' (H.264)' : '') : 'nothing (recording not supported)'}.
  Hardware zoom: ${st.caps.zoom ? 'yes' : 'no (digital crop)'} · Flash/torch: ${hasTorch() ? 'yes' : 'no'} · Both cameras at once: ${st.dualConcurrent == null ? 'not tested yet' : st.dualConcurrent ? 'yes' : 'no'}.<br><br>
  <b>Limits of a web app on iPhone:</b> Safari gives web pages the camera’s video feed, not Apple’s photo pipeline. So there is no 48 MP, ProRAW, Night mode, Deep Fusion, Portrait blur, Cinematic, ProRes or Dolby Vision, and photos carry no location data. Captures stay in this app until you tap Save / Share and choose “Save Image” or “Save Video”.`;
  body.append(n);
}
async function set(key, val) {
  S[key] = val; save(); renderTop(); layout(); hud();
  if (RELOAD.has(key)) await openCamera();
}
$('#bSettings').onclick = () => { renderSettings(); $('#sheet').hidden = false; };
$('#bCloseSettings').onclick = () => { $('#sheet').hidden = true; };

/* ---------- gallery ---------- */
let selecting = false; const sel = new Set(); const urls = [];
async function openGallery() {
  selecting = false; sel.clear(); $('#bSelect').textContent = 'Select'; $('#galBar').hidden = true;
  $('#gallery').hidden = false;
  await renderGrid();
}
async function renderGrid() {
  urls.splice(0).forEach(URL.revokeObjectURL);
  const items = (await db.all()).sort((a, b) => b.created - a.created);
  const grid = $('#grid'); grid.innerHTML = '';
  $('#galTitle').textContent = selecting ? `${sel.size} selected` : `Captures (${items.length})`;
  if (!items.length) { grid.innerHTML = '<div class="empty">Nothing here yet.<br>Captures wait here until you save them to Photos.</div>'; return; }
  for (const it of items) {
    const d = document.createElement('button'); d.className = 'it' + (sel.has(it.id) ? ' sel' : '');
    const u = URL.createObjectURL(it.thumb); urls.push(u);
    d.innerHTML = `<img src="${u}" alt="">${it.tag ? `<span class="tag">${{ landscape: 'LAND', portrait: 'PORT', frontback: 'F+B', back: 'BACK', front: 'FRONT', original: 'ORIG' }[it.tag]}</span>` : ''}${it.kind === 'video' ? '<span class="dur">▶︎</span>' : ''}`;
    d.onclick = () => {
      if (selecting) { sel.has(it.id) ? sel.delete(it.id) : sel.add(it.id); d.classList.toggle('sel'); $('#galTitle').textContent = `${sel.size} selected`; }
      else openViewer(it);
    };
    grid.append(d);
  }
}
$('#bGallery').onclick = openGallery;
$('#bCloseGallery').onclick = () => { $('#gallery').hidden = true; urls.splice(0).forEach(URL.revokeObjectURL); };
$('#bSelect').onclick = () => { selecting = !selecting; sel.clear(); $('#bSelect').textContent = selecting ? 'Cancel' : 'Select'; $('#galBar').hidden = !selecting; renderGrid(); };
$('#bShareSel').onclick = async () => { const items = (await db.all()).filter(i => sel.has(i.id)); if (items.length) await share(items); };
$('#bDelSel').onclick = async () => {
  if (!sel.size || !confirm(`Delete ${sel.size} capture${sel.size > 1 ? 's' : ''} from this app? Anything already saved to Photos stays there.`)) return;
  for (const id of sel) await db.del(id);
  sel.clear(); await renderGrid(); refreshThumb();
};

let viewing = null, viewUrl;
function openViewer(it) {
  viewing = it; if (viewUrl) URL.revokeObjectURL(viewUrl);
  viewUrl = URL.createObjectURL(it.blob);
  const m = $('#viewMedia'); m.innerHTML = '';
  const el = document.createElement(it.kind === 'video' ? 'video' : 'img');
  el.src = viewUrl; if (it.kind === 'video') { el.controls = true; el.playsInline = true; }
  m.append(el);
  $('#viewTitle').textContent = `${it.w}×${it.h} · ${(it.blob.size / 1e6).toFixed(1)} MB`;
  $('#viewer').hidden = false;
}
$('#bCloseViewer').onclick = () => { $('#viewer').hidden = true; $('#viewMedia').innerHTML = ''; };
$('#bShareOne').onclick = () => viewing && share([viewing]);
$('#bDelOne').onclick = async () => {
  if (!viewing || !confirm('Delete from this app? A copy already saved to Photos stays there.')) return;
  await db.del(viewing.id); $('#viewer').hidden = true; $('#viewMedia').innerHTML = ''; await renderGrid(); refreshThumb();
};

/* The iOS share sheet is how a web app gets files into Photos: choose “Save Image” / “Save Video”. */
async function share(items) {
  const files = items.map(i => new File([i.blob], i.name, { type: i.mime }));
  if (navigator.canShare?.({ files })) {
    try { await navigator.share({ files }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  for (const f of files) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
}
async function refreshThumb() {
  const items = (await db.all()).sort((a, b) => b.created - a.created);
  if (items[0]) setThumb(items[0].thumb); else { $('#thumb').removeAttribute('src'); }
}

/* ---------- HQ: let the iPhone camera take the shot ----------
   A file input with "capture" opens Apple's own camera, so the photo goes through Apple's processing
   (Smart HDR, Deep Fusion and so on). Lens then keeps the original and does the cropping or combining. */
const pick = $('#pickNative');
function openPicker({ accept, capture, multiple }) {
  pick.value = ''; pick.accept = accept; pick.multiple = !!multiple;
  if (capture) pick.setAttribute('capture', capture); else pick.removeAttribute('capture');
  stopStream(st.stream); stopStream(st.stream2); st.stream = st.stream2 = null; // hand the camera over to iOS
  pick.click();
}
function nativeShutter() {
  const video = st.mode === 'video';
  const front = st.mode === 'dual' ? !!st.pendingBack : st.facing === 'user';
  openPicker({ accept: video ? 'video/*' : 'image/*', capture: front ? 'user' : 'environment' });
}
$('#bImport').onclick = () => openPicker({ accept: 'image/*,video/*', multiple: true });
pick.addEventListener('change', async () => {
  const files = [...pick.files];
  try { await handleFiles(files); } catch (e) { console.error(e); toast('Import failed: ' + (e.message || e.name)); }
  if (!$('#gallery').hidden) renderGrid();
  openCamera();
});
pick.addEventListener('cancel', () => { openCamera(); });

function loadImage(file) {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Can’t read that image (this browser may not open HEIC or RAW)')); i.src = URL.createObjectURL(file); });
}
async function loadVideoFrame(file) {
  const el = document.createElement('video'); el.muted = true; el.playsInline = true; el.preload = 'auto'; el.src = URL.createObjectURL(file);
  await Promise.race([new Promise(r => (el.onloadeddata = r)), sleep(4000)]);
  try { el.currentTime = 0.1; await Promise.race([new Promise(r => (el.onseeked = r)), sleep(1500)]); } catch {}
  return el;
}
/* Copies an <img> into a canvas, scaled down only if iOS's canvas size limit requires it. */
function imgCanvas(img) {
  const w = img.naturalWidth, h = img.naturalHeight, k = Math.min(1, Math.sqrt(16e6 / (w * h)));
  const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return c;
}
const extOf = f => (f.name.match(/\.([a-z0-9]+)$/i) || [])[1]?.toLowerCase();

async function keepOriginal(file, el, tag, group) {
  const w = el.naturalWidth || el.videoWidth || 0, h = el.naturalHeight || el.videoHeight || 0;
  const thumb = await thumbOf(el).catch(() => new Blob());
  return store(file, null, tag, group, { thumb, w, h, ext: extOf(file), source: 'iphone' });
}

async function handleFiles(files) {
  if (!files.length) return;
  const images = files.filter(f => f.type.startsWith('image') || /\.(heic|heif|jpe?g|png|dng)$/i.test(f.name));
  const videos = files.filter(f => f.type.startsWith('video'));
  const g = stamp();
  for (const f of videos) { const el = await loadVideoFrame(f); await keepOriginal(f, el, '', g); URL.revokeObjectURL(el.src); }

  if (st.mode === 'dual') {
    if (st.pendingBack && images[0]) { const back = st.pendingBack; st.pendingBack = null; $('#banner').hidden = true; return combineFiles(back, images[0]); }
    if (images.length >= 2) return combineFiles(images[0], images[1]);
    if (images.length === 1) {
      st.pendingBack = images[0];
      const b = $('#banner');
      b.innerHTML = '<b>Back photo done.</b> Now take the front one and Lens will combine them.<button id="bFront">Take front photo</button>';
      b.hidden = false; $('#bFront').onclick = () => { b.hidden = true; openPicker({ accept: 'image/*', capture: 'user' }); };
      return;
    }
  }
  for (const f of images) {
    const img = await loadImage(f);
    if (st.mode === 'both') {
      // crop straight from the full image, so each crop keeps as many pixels as iOS allows
      const L = cropTo(img, ratio(S.bothLand), 1, false), P = cropTo(img, ratio(S.bothPort), 1, false);
      await store(await encode(L), L, 'landscape', g, { source: 'iphone' });
      await store(await encode(P), P, 'portrait', g, { source: 'iphone' });
      if (S.keepOriginal) await keepOriginal(f, img, 'original', g);
      toast(`From ${img.naturalWidth}×${img.naturalHeight}: landscape ${L.width}×${L.height} + portrait ${P.width}×${P.height}`, 3500);
      release(L, P);
    } else {
      await keepOriginal(f, img, '', g);
      toast(`Kept the original: ${img.naturalWidth}×${img.naturalHeight}, ${(f.size / 1e6).toFixed(1)} MB`, 3000);
    }
    URL.revokeObjectURL(img.src);
  }
  if (videos.length) toast(`Kept ${videos.length} video${videos.length > 1 ? 's' : ''} as recorded`);
}

async function combineFiles(backFile, frontFile) {
  const [bi, fi] = await Promise.all([loadImage(backFile), loadImage(frontFile)]);
  const back = imgCanvas(bi); let front = imgCanvas(fi);
  if (S.mirrorFront) { const m = mirrorCanvas(front); release(front); front = m; }
  const out = composeDual(back, front, Math.min(4096, Math.max(back.width, back.height)));
  const g = stamp();
  await store(await encode(out), out, 'frontback', g, { source: 'iphone' });
  if (S.dualSeparate) { await keepOriginal(backFile, bi, 'back', g); await keepOriginal(frontFile, fi, 'front', g); }
  toast(`Combined: ${out.width}×${out.height}`);
  release(back, front, out); URL.revokeObjectURL(bi.src); URL.revokeObjectURL(fi.src);
}

/* ---------- lifecycle ---------- */
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (st.rec) stopRec();
    stopStream(st.stream); stopStream(st.stream2); st.stream = st.stream2 = null;
    stopStream(st.audio); st.audio = null;
  } else openCamera();
});
$('#bStart').onclick = () => openCamera();

async function init() {
  renderModes(); renderTop();
  refreshThumb();
  navigator.storage?.persist?.();
  if (!navigator.mediaDevices?.getUserMedia) { $('#startMsg').textContent = 'This browser has no camera access for web pages. Open this page in Safari over HTTPS.'; $('#startOv').hidden = false; $('#bStart').hidden = true; return; }
  await openCamera();
  if (IS_IOS && !navigator.standalone && !localStorage.getItem('lens-a2hs')) {
    localStorage.setItem('lens-a2hs', '1');
    toast('Tip: Share > Add to Home Screen to use Lens full screen', 4000);
  }
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {});
init();
