import { $, esc, ymd, parseYmd, addDays, monday, DOW, MON, fmtLong, fmtShort, toast, download } from './util.js';
import { icon } from './data.js';
import { S, img, saveDay, delDay, markWorn, unmarkWorn, openSheet, closeSheet, deleteLook } from './state.js';
import { go, params, rerender } from './app.js';

let week = monday();

export function weekStrip(mon) {
  const today = ymd();
  return `<div class="week" role="list">${[0, 1, 2, 3, 4, 5, 6].map(i => {
    const d = addDays(mon, i), k = ymd(d), plan = !!S.diary[k]?.lookId;
    return `<button role="listitem" class="wd ${k === today ? 'today' : ''} ${plan ? 'plan' : ''}" data-a="day" data-d="${k}" aria-label="${fmtLong(d)}${plan ? ', planned' : ''}">${DOW[d.getDay()]}<b>${d.getDate()}</b><i></i></button>`;
  }).join('')}</div>`;
}

export function dayCard(k) {
  const d = parseYmd(k), e = S.diary[k], l = e && S.looks[e.lookId], today = k === ymd();
  const date = `<div class="date">${DOW[d.getDay()]}<b>${d.getDate()}</b></div>`;
  if (!l) return `<div class="day empty ${today ? 'today' : ''}" id="day-${k}">${date}<button class="body" data-a="plan" data-d="${k}" style="text-align:left"><h3>Nothing planned</h3><span class="muted small">Tap to style a look for this day</span></button><button class="icon-btn" data-a="plan" data-d="${k}" aria-label="Style a look for ${fmtLong(d)}">${icon('plus')}</button></div>`;
  return `<div class="day ${today ? 'today' : ''} ${e.worn ? 'worn' : ''}" id="day-${k}">${date}
    <button class="thumb" data-a="look" data-d="${k}" aria-label="Open ${esc(l.name)}"><img src="${img(l.thumb)}" alt=""></button>
    <div class="body"><h3>${esc(e.title || l.name)}</h3>
      <span class="muted small">${[e.occasion, e.time].filter(Boolean).map(esc).join(' · ') || '&nbsp;'}</span>
      ${e.note ? `<span class="note">“${esc(e.note)}”</span>` : ''}
      <div class="acts"><button class="chip" data-a="worn" data-d="${k}" aria-pressed="${!!e.worn}" style="min-height:40px;padding:6px 14px;font-size:.82rem">${icon('check', 'style="width:14px;height:14px"')}${e.worn ? 'Worn' : 'I wore this'}</button>
        <button class="icon-btn" data-a="cal" data-d="${k}" aria-label="Add to calendar">${icon('calAdd')}</button></div>
    </div></div>`;
}

/* ---------- calendar ---------- */
const icsEsc = s => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const fold = line => { const out = []; let s = line; while (s.length > 72) { out.push(s.slice(0, 72)); s = ' ' + s.slice(72); } out.push(s); return out.join('\r\n'); };
const compact = k => k.replace(/-/g, '');
function pieces(e) { const l = S.looks[e.lookId]; return (l?.layers || []).filter(x => !x.hidden).map(x => S.items[x.itemId]?.name).filter(Boolean); }
function describe(e) { const p = pieces(e); return [e.note, p.length ? 'Wearing: ' + p.join(', ') : ''].filter(Boolean).join('\n'); }
function vevent(e) {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const L = ['BEGIN:VEVENT', `UID:outfitslayy-${e.date}-${e.lookId}@outfitslayy`, `DTSTAMP:${stamp}`];
  if (e.time) { const t = e.time.replace(':', '') + '00'; L.push(`DTSTART:${compact(e.date)}T${t}`, 'DURATION:PT1H'); }
  else L.push(`DTSTART;VALUE=DATE:${compact(e.date)}`, `DTEND;VALUE=DATE:${compact(ymd(addDays(parseYmd(e.date), 1)))}`, 'TRANSP:TRANSPARENT');
  L.push(`SUMMARY:${icsEsc('Outfit: ' + (e.title || S.looks[e.lookId]?.name || 'my look'))}`, `DESCRIPTION:${icsEsc(describe(e))}`);
  if (S.profile.calAlarm) L.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsEsc('Outfit for tomorrow: ' + (e.title || ''))}`, `TRIGGER:${e.time ? '-PT12H' : '-PT3H'}`, 'END:VALARM');
  L.push('END:VEVENT'); return L;
}
async function sendIcs(entries, name) {
  const body = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//OutfitSlayy//Diary//EN', 'CALSCALE:GREGORIAN', ...entries.flatMap(vevent), 'END:VCALENDAR'].map(fold).join('\r\n');
  const file = new File([body], name, { type: 'text/calendar' });
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: 'OutfitSlayy diary' }); return; } catch (err) { if (err.name === 'AbortError') return; } }
  download(name, file);
}
const googleLink = e => {
  const dates = e.time ? `${compact(e.date)}T${e.time.replace(':', '')}00/${compact(e.date)}T${String((+e.time.slice(0, 2) + 1) % 24).padStart(2, '0')}${e.time.slice(3)}00` : `${compact(e.date)}/${compact(ymd(addDays(parseYmd(e.date), 1)))}`;
  return 'https://calendar.google.com/calendar/render?' + new URLSearchParams({ action: 'TEMPLATE', text: 'Outfit: ' + (e.title || ''), dates, details: describe(e) });
};
function calSheet(k) {
  const e = S.diary[k];
  const sh = openSheet(`<div class="sh-head"><h2 id="sheet-title" tabindex="-1">Add to calendar</h2><button class="icon-btn" data-a="x" aria-label="Close">${icon('close')}</button></div>
    <div class="sh-body"><p class="muted">${esc(e.title)} on ${fmtLong(parseYmd(k))}</p>
      <a class="btn" href="${esc(googleLink(e))}" target="_blank" rel="noopener">Google Calendar</a>
      <button class="btn ghost" data-a="ics">Apple or other calendar</button>
      <p class="muted small">Google opens a new event for you to save. The other option makes a calendar file your phone opens. Changes in OutfitSlayy don't update the calendar afterwards.</p></div>`);
  sh.onclick = e2 => { const a = e2.target.closest('[data-a]'); if (!a) return; if (a.dataset.a === 'x') closeSheet(); if (a.dataset.a === 'ics') { sendIcs([e], `outfit-${k}.ics`); closeSheet(); } };
}

/* actions shared by the home screen and the diary */
export async function onDayAction(a) {
  const k = a.dataset.d, act = a.dataset.a;
  if (act === 'day') { const el = document.getElementById('day-' + k); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' }); else { go('diary', { week: k }); } return; }
  if (act === 'plan') return go('playground', { date: k });
  if (act === 'cal') return calSheet(k);
  if (act === 'look') return lookSheet(S.diary[k].lookId, k);
  if (act === 'worn') {
    const e = S.diary[k]; const ids = (S.looks[e.lookId]?.layers || []).map(l => l.itemId);
    e.worn = !e.worn; await saveDay(e); await (e.worn ? markWorn(ids, k) : unmarkWorn(ids, k));
    if (e.worn) import('./util.js').then(u => u.toast('Logged. Every piece counts one more wear.'));
    return rerender();
  }
}

function lookSheet(id, k) {
  const l = S.looks[id]; if (!l) return;
  const names = (l.layers || []).map(x => S.items[x.itemId]?.name).filter(Boolean);
  const sh = openSheet(`<div class="sh-head"><h2 id="sheet-title" tabindex="-1" style="overflow-wrap:anywhere">${esc(l.name)}</h2><button class="icon-btn" data-a="x" aria-label="Close">${icon('close')}</button></div>
    <div class="sh-body">
      <div style="border-radius:24px;overflow:hidden;max-width:280px;margin:0 auto"><img src="${img(l.thumb)}" alt="${esc(l.name)}"></div>
      ${l.note ? `<p class="it" style="font-size:1.1rem">“${esc(l.note)}”</p>` : ''}
      ${names.length ? `<p class="muted small">Wearing: ${names.map(esc).join(', ')}</p>` : ''}
      <label class="field"><span>Plan it for</span><input type="date" id="pDate" value="${k || ymd()}"></label>
    </div>
    <div class="sh-foot">${k ? '<button class="btn ghost" data-a="unplan">Remove from day</button>' : '<button class="btn danger" data-a="del">Delete</button>'}<button class="btn ghost" data-a="edit">Edit look</button><button class="btn" data-a="plan">Plan</button></div>`);
  sh.onclick = async e => {
    const a = e.target.closest('[data-a]'); if (!a) return;
    switch (a.dataset.a) {
      case 'x': return closeSheet();
      case 'edit': closeSheet(); return go('playground', { look: id, ...(k ? { date: k } : {}) });
      case 'unplan': await delDay(k); closeSheet(); toast('Removed from the diary. The look is still saved.'); return rerender();
      case 'del': if (!a.dataset.sure) { a.dataset.sure = 1; a.textContent = 'Tap again to delete'; return; } await deleteLook(id); closeSheet(); return rerender();
      case 'plan': {
        const d = $('#pDate').value || ymd();
        if (k && k !== d) await delDay(k);
        await saveDay({ ...(S.diary[d] || {}), date: d, lookId: id, title: l.name, note: l.note || '', worn: false });
        closeSheet(); toast(`Planned for ${fmtLong(parseYmd(d))}`); week = monday(parseYmd(d)); return rerender();
      }
    }
  };
}

export function render() {
  const p = params().get('week'); if (p) { week = monday(parseYmd(p)); history.replaceState(null, '', '#diary'); }
  const end = addDays(week, 6);
  const range = week.getMonth() === end.getMonth() ? `${week.getDate()} – ${end.getDate()} ${MON[end.getMonth()]}` : `${fmtShort(week)} – ${fmtShort(end)}`;
  const planned = new Set(Object.values(S.diary).map(d => d.lookId));
  const loose = Object.values(S.looks).filter(l => !planned.has(l.id)).sort((a, b) => (b.updated || b.created) - (a.updated || a.created));
  const el = $('#v-diary');
  el.innerHTML = `
  <div class="top"><h1>Your <span class="it">diary</span></h1><button class="btn ghost sm" data-a="week-cal">${icon('calAdd')}Add week to calendar</button></div>
  <div class="sec">
    <div class="sec-h" style="align-items:center"><button class="icon-btn" data-a="prev" aria-label="Previous week">${icon('back')}</button><h2 style="font-size:1.1rem">${range}</h2><button class="icon-btn" data-a="next" aria-label="Next week">${icon('next')}</button></div>
    ${weekStrip(week)}
  </div>
  <div class="stack" style="gap:16px">${[0, 1, 2, 3, 4, 5, 6].map(i => dayCard(ymd(addDays(week, i)))).join('')}</div>
  <div class="sec"><div class="sec-h"><h2>Saved, not planned</h2></div>
    ${loose.length ? `<div class="looks">${loose.map(l => `<button class="look-card" data-look="${l.id}"><span class="pic"><img src="${img(l.thumb)}" alt=""></span><b>${esc(l.name)}</b>${l.note ? `<span class="muted tiny">${esc(l.note.slice(0, 60))}</span>` : ''}</button>`).join('')}</div>` : '<p class="muted">Looks you save without a date wait here.</p>'}
  </div>`;
  el.onclick = e => {
    const lc = e.target.closest('[data-look]'); if (lc) return lookSheet(lc.dataset.look);
    const a = e.target.closest('[data-a]'); if (!a) return;
    if (a.dataset.a === 'prev') { week = addDays(week, -7); return render(); }
    if (a.dataset.a === 'next') { week = addDays(week, 7); return render(); }
    if (a.dataset.a === 'week-cal') {
      const es = [0, 1, 2, 3, 4, 5, 6].map(i => S.diary[ymd(addDays(week, i))]).filter(x => x && S.looks[x.lookId]);
      if (!es.length) return toast('Nothing planned this week yet');
      return sendIcs(es, `outfits-${ymd(week)}.ics`);
    }
    onDayAction(a);
  };
}
