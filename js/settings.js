import { $, $$, esc, ymd, toast, download, fileToCanvas, canvasBlob, fmtShort, parseYmd } from './util.js';
import { icon } from './data.js';
import { S, img, saveProfile, saveBlob, delBlob, openSheet, closeSheet, load } from './state.js';
import { exportAll, importAll, wipe, persist } from './store.js';
import { autoMask, Editor } from './cutout.js';
import { params, pickPhoto, rerender } from './app.js';

let installEvt = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; });
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export async function render() {
  if (params().get('capture')) { history.replaceState(null, '', '#settings'); setTimeout(capture, 50); }
  const pf = S.profile; const el = $('#v-settings');
  let est = ''; try { const e = await navigator.storage?.estimate?.(); if (e) est = `Using about ${Math.max(1, Math.round(e.usage / 1048576))} MB on this phone.`; } catch {}
  const kept = await navigator.storage?.persisted?.().catch(() => false);
  el.innerHTML = `
  <h1 class="it" style="font-weight:500">Settings</h1>
  <div class="card"><h2>You</h2>
    <label class="field"><span>What should the greeting call you?</span><input id="sName" value="${esc(pf.name)}" maxlength="40"></label>
    <div class="group"><h3>Your morning lines</h3><p class="hint">One shows each day on Home. Add as many as you like, in your own words.</p>
      <ul class="lines">${pf.lines.map((l, i) => `<li><span>${esc(l)}</span><button data-del-line="${i}" aria-label="Remove line">${icon('close')}</button></li>`).join('')}</ul>
      <div class="row" style="flex-wrap:nowrap"><label class="sr" for="sLine">New line</label><input id="sLine" maxlength="160" placeholder="Write one for future you…" style="flex:1;min-width:0;min-height:48px;border:1.5px solid var(--line);border-radius:14px;padding:10px 14px;background:var(--bg)"><button class="btn ghost sm" data-a="add-line">Add</button></div></div>
  </div>
  <div class="card"><h2>Mannequin</h2>
    <div class="seg" role="group" aria-label="Style on">${[['avatar', 'My avatar'], ['form', 'Dress form'], ['figure', 'Figure']].map(([k, l]) => `<button data-base="${k}" aria-pressed="${pf.base === k}">${l}</button>`).join('')}</div>
    ${S.blobs.avatar ? `<div class="tile row" style="flex-wrap:nowrap;align-items:center;gap:16px"><img src="${img('avatar')}" alt="Your avatar" style="width:72px;height:110px;object-fit:contain;flex:none">
        <div class="stack" style="gap:8px"><b>Captured ${pf.avatarDate ? fmtShort(parseYmd(pf.avatarDate)) : ''}</b><span class="muted small">Kept on this phone only.</span>
        <div class="row"><button class="btn sm" data-a="capture">Retake</button><button class="btn ghost sm" data-a="del-avatar">Delete</button></div></div></div>`
      : `<div class="tile stack"><b>Make your avatar</b><p class="muted small">A full-length photo of you against a plain wall, in fitted clothes. The background comes off on your phone and the photo never leaves it.</p><button class="btn sm" data-a="capture" style="align-self:flex-start">${icon('camera')}Capture my avatar</button></div>`}
  </div>
  <div class="card"><h2>Diary & calendar</h2>
    <label class="toggle"><span>Calendar entries remind me the evening before</span><input type="checkbox" id="sAlarm" ${pf.calAlarm ? 'checked' : ''}></label>
    <p class="muted small">Planned looks go to Google or Apple Calendar from each day in the diary. Reminders come from your calendar app.</p>
  </div>
  <div class="card"><h2>Backup</h2>
    <p class="muted">Everything lives on this phone. Export makes one file with your pieces, looks, diary and notes that you can import on another device.</p>
    <div class="row"><button class="btn" data-a="export">${icon('export')}Export my wardrobe</button><button class="btn ghost" data-a="import">${icon('import')}Import a file</button></div>
    <p class="muted small">Last export: ${pf.lastExport ? new Date(pf.lastExport).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' }) : 'never'}. ${est}${kept ? '' : ' Your browser may clear this data if space runs low, so export now and then.'}</p>
  </div>
  <div class="card"><h2>App</h2>
    ${standalone() ? '<p class="muted">Installed. OutfitSlayy opens full screen and works offline.</p>'
      : installEvt ? '<p class="muted">Install it to open OutfitSlayy from your home screen, full screen and offline.</p><button class="btn ghost" data-a="install" style="align-self:flex-start">Install OutfitSlayy</button>'
      : `<p class="muted">${ios ? 'Install: tap Share, then Add to Home Screen.' : 'Install: open the browser menu, then Install app or Add to Home screen.'} OutfitSlayy then opens full screen and works offline.</p>${ios ? '<p class="muted small">On iPhone, installing also keeps Safari from clearing your data after a few weeks of not opening it.</p>' : ''}`}
  </div>
  <div class="card"><h2>Start fresh</h2>
    <p class="muted">Deletes every piece, look, diary entry and your avatar from this phone. Export first if you might want them back.</p>
    <button class="btn danger" data-a="wipe" style="align-self:flex-start">Delete everything</button>
  </div>
  <p class="muted tiny" style="text-align:center">OutfitSlayy · made for Diva · <a href="https://github.com/imgly/background-removal-js" class="link" style="font-size:inherit">cut-out tool by IMG.LY (AGPL)</a></p>`;
  $('#sName').oninput = e => { pf.name = e.target.value.trim() || 'Diva'; saveProfile(); };
  $('#sAlarm').onchange = e => { pf.calAlarm = e.target.checked; saveProfile(); };
  $('#sLine').onkeydown = e => { if (e.key === 'Enter') addLine(); };
  el.onclick = async e => {
    const dl = e.target.closest('[data-del-line]'); if (dl) { pf.lines.splice(+dl.dataset.delLine, 1); saveProfile(true); return render(); }
    const b = e.target.closest('[data-base]');
    if (b) { if (b.dataset.base === 'avatar' && !S.blobs.avatar) return capture(); pf.base = b.dataset.base; saveProfile(true); return render(); }
    const a = e.target.closest('[data-a]'); if (!a) return;
    switch (a.dataset.a) {
      case 'add-line': return addLine();
      case 'capture': return capture();
      case 'del-avatar': if (!a.dataset.sure) { a.dataset.sure = 1; a.textContent = 'Tap again'; return; } await delBlob('avatar'); if (pf.base === 'avatar') pf.base = 'form'; saveProfile(true); toast('Avatar deleted'); return render();
      case 'export': {
        a.disabled = true; a.textContent = 'Preparing…';
        try { const b = await exportAll(); const name = `outfitslayy-backup-${ymd()}.json`; const f = new File([b], name, { type: 'application/json' });
          if (navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f], title: 'OutfitSlayy backup' }); } catch (err) { if (err.name !== 'AbortError') download(name, f); } } else download(name, f);
          pf.lastExport = Date.now(); saveProfile(true); } catch (err) { console.error(err); toast('Export failed'); }
        return render();
      }
      case 'import': {
        const p = $('#pickJson'); p.value = '';
        p.onchange = () => { const f = p.files[0]; if (f) confirmImport(f); }; return p.click();
      }
      case 'install': if (installEvt) { installEvt.prompt(); await installEvt.userChoice; installEvt = null; } return render();
      case 'wipe': if (!a.dataset.sure) { a.dataset.sure = 1; a.textContent = 'Tap again to delete everything'; return; }
        await wipe(); localStorage.removeItem('os-draft'); location.reload();
    }
  };
}
function addLine() { const v = $('#sLine').value.trim(); if (!v) return; S.profile.lines.push(v); saveProfile(true); render(); toast('Added to your morning lines'); }

function confirmImport(file) {
  const sh = openSheet(`<div class="sh-head"><h2 id="sheet-title" tabindex="-1">Import a backup?</h2></div>
    <div class="sh-body"><p>This replaces everything on this phone with what's in <b>${esc(file.name)}</b>.</p></div>
    <div class="sh-foot"><button class="btn ghost" data-a="no">Cancel</button><button class="btn" data-a="yes">Replace and import</button></div>`);
  sh.onclick = async e => {
    const a = e.target.closest('[data-a]'); if (!a) return; if (a.dataset.a === 'no') return closeSheet();
    a.disabled = true; a.textContent = 'Importing…';
    try { await importAll(file); localStorage.removeItem('os-draft'); await load(); closeSheet(); toast('Imported'); location.hash = '#home'; location.reload(); }
    catch (err) { console.error(err); closeSheet(); toast(err.message === 'not-ours' ? "That file isn't an OutfitSlayy backup." : 'Import failed. The file may be damaged.'); }
  };
}

/* ---------- capture my avatar ---------- */
async function capture() {
  const ov = document.createElement('div'); ov.className = 'cam'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'Capture my avatar');
  ov.innerHTML = `<div class="ct"><button data-a="cancel">Cancel</button><b>Capture my avatar</b><button data-a="flip">Flip</button></div>
    <div class="vf"><video playsinline muted autoplay></video><div class="guide"></div><div class="tip"><b>Fit your whole body in the outline</b><br>Arms a little away from your body, plain wall, fitted clothes.</div><div class="count" hidden></div></div>
    <div class="cb"><button class="pill-btn" data-a="timer" aria-pressed="true">Timer 5s</button><button class="shutter" data-a="shoot" aria-label="Take photo"></button><button class="pill-btn" data-a="lib">Library</button></div>`;
  document.body.append(ov);
  const video = $('video', ov); let stream = null, facing = 'user', timer = true;
  const stop = () => stream?.getTracks().forEach(t => t.stop());
  const start = async () => {
    stop();
    try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 1920 } }, audio: false }); video.srcObject = stream; video.classList.toggle('back', facing !== 'user'); }
    catch { $('.tip', ov).innerHTML = '<b>Camera isn’t available</b><br>Use Library to pick a full-length photo instead.'; $('[data-a=shoot]', ov).disabled = true; }
  };
  const close = () => { stop(); ov.remove(); };
  const useCanvas = async c => { close(); await avatarCut(c); };
  ov.onclick = async e => {
    const a = e.target.closest('[data-a]'); if (!a) return;
    switch (a.dataset.a) {
      case 'cancel': return close();
      case 'flip': facing = facing === 'user' ? 'environment' : 'user'; return start();
      case 'timer': timer = !timer; a.setAttribute('aria-pressed', timer); return;
      case 'lib': { const f = await pickPhoto(); if (f) useCanvas(await fileToCanvas(f, 1400)); return; }
      case 'shoot': {
        if (!video.videoWidth) return;
        if (timer) { const n = $('.count', ov); n.hidden = false; for (let i = 5; i > 0; i--) { n.textContent = i; await new Promise(r => setTimeout(r, 1000)); } n.hidden = true; }
        const s = Math.min(1, 1400 / Math.max(video.videoWidth, video.videoHeight));
        const c = document.createElement('canvas'); c.width = Math.round(video.videoWidth * s); c.height = Math.round(video.videoHeight * s);
        const x = c.getContext('2d'); if (facing === 'user') { x.translate(c.width, 0); x.scale(-1, 1); } x.drawImage(video, 0, 0, c.width, c.height);
        return useCanvas(c);
      }
    }
  };
  if (navigator.mediaDevices?.getUserMedia) start(); else $('[data-a=shoot]', ov).disabled = true;
}

async function avatarCut(src) {
  let sh = openSheet(`<div class="sh-head"><h2 id="sheet-title" tabindex="-1">Your avatar</h2></div><div class="sh-body"><div class="cut checker"><div class="busy"><div class="spin"></div><b>Removing the background…</b><p class="muted small" id="aProg"></p></div></div></div>`);
  const { alpha } = await autoMask(src, p => { const n = $('#aProg'); if (n && p.total) n.textContent = `Getting the cut-out tool ready: ${Math.round(100 * p.current / p.total)}%`; });
  const cv = document.createElement('canvas'); const ed = new Editor(cv, src, alpha);
  sh = openSheet(`<div class="sh-head"><h2 id="sheet-title" tabindex="-1">Your avatar</h2><button class="icon-btn" data-a="x" aria-label="Close">${icon('close')}</button></div>
    <div class="sh-body"><div class="cut checker" id="acut"></div>
      <div class="seg" role="group" aria-label="Brush"><button data-m="erase" aria-pressed="true">Erase</button><button data-m="restore" aria-pressed="false">Restore</button><button data-m="move" aria-pressed="false">Move</button></div>
      <div class="row"><button class="btn ghost sm" data-a="undo">${icon('undo')}Undo</button><button class="btn ghost sm" data-a="retake">${icon('camera')}Retake</button></div>
      <p class="muted small">Tidy any leftover background with your finger. Pinch to zoom, drag with two fingers to move. Nothing here is uploaded or analysed.</p></div>
    <div class="sh-foot"><button class="btn" data-a="save">Use as my avatar</button></div>`);
  ed.mount($('#acut'), { paint: true });
  sh.onclick = async e => {
    const m = e.target.closest('[data-m]'); if (m) { ed.mode = m.dataset.m; $$('[data-m]', sh).forEach(b => b.setAttribute('aria-pressed', b === m)); return; }
    const a = e.target.closest('[data-a]'); if (!a) return;
    if (a.dataset.a === 'x') return closeSheet();
    if (a.dataset.a === 'undo') return ed.undo();
    if (a.dataset.a === 'retake') { closeSheet(); return capture(); }
    if (a.dataset.a === 'save') {
      a.disabled = true; const r = await ed.result();
      await saveBlob('avatar', await canvasBlob(r, 'image/png')); S.profile.base = 'avatar'; S.profile.avatarDate = ymd(); saveProfile(true); persist();
      closeSheet(); toast('Avatar saved'); rerender();
    }
  };
}
