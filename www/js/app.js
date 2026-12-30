/* TrueVine Word – app. Plain JS, no build step. Works offline for the KJV, plans, highlights and saved hymns. */
(() => {
'use strict';
const SITE = 'https://www.truevineword.com', API = (localStorage.getItem('dm-api') || SITE) + '/api/';
const Cap = window.Capacitor, NATIVE = !!(Cap && Cap.isNativePlatform && Cap.isNativePlatform());
const IOS = !!(Cap && Cap.getPlatform && Cap.getPlatform() === 'ios');
const plug = n => (Cap && Cap.Plugins && Cap.Plugins[n]) || null;
const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const view = $('#view'), titleEl = $('#title'), actionsEl = $('#actions'), backBtn = $('#back'), sheetEl = $('#sheet');
const ymd = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const ICON = {
  chev: '<svg class="chev" viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>',
  share: '<svg viewBox="0 0 24 24"><circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4"/></svg>',
  copy: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>',
  img: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/></svg>',
  mark: '<svg viewBox="0 0 24 24"><path d="M6 3h12v18l-6-4-6 4z"/></svg>',
  speak: '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>',
  stop: '<svg viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>',
  book: '<svg viewBox="0 0 24 24"><path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h11"/></svg>',
  dl: '<svg viewBox="0 0 24 24"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>',
  moon: '<svg viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg>',
  sun: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.5"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/></svg>',
  search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/></svg>',
};

// ── storage ─────────────────────────────────────────────────
const ls = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { toast('Your phone storage is full'); } },
};
const idb = (() => {
  let dbp;
  const open = () => dbp || (dbp = new Promise((res, rej) => { const r = indexedDB.open('dmb', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }));
  const tx = async (mode, fn) => { const db = await open(); return new Promise((res, rej) => { const t = db.transaction('kv', mode); const st = t.objectStore('kv'); const r = fn(st); t.oncomplete = () => res(r && r.result); t.onerror = () => rej(t.error); }); };
  return { get: k => tx('readonly', s => s.get(k)), set: (k, v) => tx('readwrite', s => s.put(v, k)), del: k => tx('readwrite', s => s.delete(k)) };
})();
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

async function getJSON(url, ms = 12000) {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), ms);
  try { const r = await fetch(url, { signal: c.signal, cache: 'no-cache' }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); }
  finally { clearTimeout(t); }
}

// ── small helpers ───────────────────────────────────────────
let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2200); }
function sheet(html, onOpen) {
  sheetEl.innerHTML = '<div class="panel" role="dialog" aria-modal="true"><div class="grip"></div>' + html + '</div>'; sheetEl.hidden = false;
  sheetEl.onclick = e => { if (e.target === sheetEl) closeSheet(); };
  if (onOpen) onOpen($('.panel', sheetEl));
}
function closeSheet() { sheetEl.hidden = true; sheetEl.innerHTML = ''; if (typeof sheetEl.onclose === 'function') { const f = sheetEl.onclose; sheetEl.onclose = null; f(); } }
async function share(text, url) {
  const S = plug('Share');
  try { if (S) return await S.share({ text, url, dialogTitle: 'Share' }); if (navigator.share) return await navigator.share({ text, url }); } catch (e) { return; }
  copy(text + (url ? '\n' + url : ''));
}
async function copy(text) {
  const C = plug('Clipboard');
  try { if (C) await C.write({ string: text }); else await navigator.clipboard.writeText(text); toast('Copied'); } catch (e) { toast('Could not copy'); }
}
function openWeb(path) {
  const url = /^https?:/.test(path) ? path : SITE + path, B = plug('Browser');
  if (B) B.open({ url, toolbarColor: '#1f4d3a' }); else window.open(url, '_blank');
}
function haptic() { const H = plug('Haptics'); if (H) H.impact({ style: 'LIGHT' }).catch(() => {}); }
function greet() { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; }
function niceDate(s) { const d = s ? new Date(s + 'T12:00:00') : new Date(); return d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }); }

// ── settings ────────────────────────────────────────────────
const S = Object.assign({ t: 'kjv', fs: 20, theme: 'auto', red: true, vbv: true }, ls.get('dm-set', {}));
if (S.dark !== undefined) { S.theme = S.dark ? 'dark' : 'auto'; delete S.dark; }
const darkMQ = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
const isDark = () => S.theme === 'dark' || (S.theme === 'auto' && !!(darkMQ && darkMQ.matches));
if (darkMQ && darkMQ.addEventListener) darkMQ.addEventListener('change', () => applySet());
function saveSet() { ls.set('dm-set', S); applySet(); }
function applySet() {
  document.documentElement.style.setProperty('--fs', S.fs + 'px');
  const dk = isDark(); document.body.classList.toggle('dark', dk); const tb = $('#themeBtn'); if (tb) tb.innerHTML = dk ? ICON.sun : ICON.moon; document.body.classList.toggle('nored', !S.red); document.body.classList.toggle('vbv', S.vbv !== false);
  const SB = plug('StatusBar'); const mt = $('meta[name=theme-color]'); if (mt) mt.content = dk ? '#0b1210' : '#f6f8f6'; if (SB) { SB.setBackgroundColor({ color: dk ? '#0b1210' : '#f6f8f6' }).catch(() => {}); SB.setStyle({ style: dk ? 'DARK' : 'LIGHT' }).catch(() => {}); }
}

function themeSeg() { return '<div class="opt"><span>Appearance</span><div class="seg mini">' + [['light', 'Light'], ['dark', 'Dark'], ['auto', 'Auto']].map(([k, l]) => '<button data-th="' + k + '"' + (S.theme === k ? ' class="on"' : '') + '>' + l + '</button>').join('') + '</div></div>'; }
function bindTheme(root) { $$('[data-th]', root).forEach(b => b.onclick = () => { S.theme = b.dataset.th; saveSet(); $$('[data-th]', root).forEach(x => x.classList.toggle('on', x === b)); }); }
(function () { const tb = $('#themeBtn'); if (tb) { tb.onclick = () => toggleTheme(); tb.innerHTML = isDark() ? ICON.sun : ICON.moon; } })();
function toggleTheme() { S.theme = isDark() ? 'light' : 'dark'; saveSet(); toast(S.theme === 'dark' ? 'Dark mode on' : 'Light mode on'); }

// ── streak ──────────────────────────────────────────────────
function markDay() { const d = ls.get('dmb-days', []); const t = ymd(); if (!d.includes(t)) { d.push(t); ls.set('dmb-days', d.slice(-400)); const LN = plug('LocalNotifications'); if (LN) LN.cancel({ notifications: [{ id: 2000 }] }).catch(() => {}); } }
function streak() {
  const set = new Set(ls.get('dmb-days', [])); let n = 0; const d = new Date();
  if (!set.has(ymd(d))) d.setDate(d.getDate() - 1);
  while (set.has(ymd(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

// ── meta (translations, books, plans, hymn books) ───────────
let META = ls.get('dm-meta', null);
async function meta() {
  if (!META) { META = await (await fetch('data/meta.json')).json(); }
  return META;
}
async function refreshMeta(force) {
  if (!force && ls.get('dm-meta-at', 0) > Date.now() - 86400000 && META && META.hymnbooks) return;
  if (force && ls.get('dm-meta-at', 0) > Date.now() - 600000 && META && META.hymnbooks) return;
  try { const m = await getJSON(API + 'meta'); if (m && m.books) { META = m; ls.set('dm-meta', m); ls.set('dm-meta-at', Date.now()); } } catch (e) {}
}
const bk = id => META.books.find(b => b[0] === +id);
const bname = id => (bk(id) || [0, '?'])[1];
const refLabel = (b, c, v1, v2) => (+b === 19 ? 'Psalm' : bname(b)) + ' ' + c + (v1 ? ':' + v1 + (v2 && v2 !== v1 ? '–' + v2 : '') : '');
const trName = t => ((META.translations || []).find(x => x.id === t) || { abbr: t.toUpperCase() });

// ── Bible text ──────────────────────────────────────────────
const BIBLES = {};
const downloaded = () => ls.get('dm-dl', []);
async function bible(t) {
  if (BIBLES[t]) return BIBLES[t];
  let b = null;
  if (downloaded().includes(t)) { try { b = await idb.get('bible-' + t); } catch (e) {} }
  if (!b && t === 'kjv') b = await (await fetch('data/kjv.json')).json();
  if (b) BIBLES[t] = b;
  return b;
}
function cleanWj(html) { return String(html).replace(/<(?!\/?span\b)[^>]*>/gi, '').replace(/<span(?![^>]*class="wj")[^>]*>/gi, '<span>'); }
async function chapter(t, b, c) {
  const B = await bible(t);
  if (B && B.b && B.b[b] && B.b[b][c - 1]) {
    const wj = {}; for (let i = 1; i <= B.b[b][c - 1].length; i++) { const k = b + '.' + c + '.' + i; if (B.wj && B.wj[k]) wj[i] = B.wj[k]; }
    if (b >= 40 && !Object.keys(wj).length) Object.assign(wj, await wjChapter(t, b, c));
    return { v: B.b[b][c - 1], wj, offline: true };
  }
  const key = 'ch-' + t + '-' + b + '-' + c;
  try { const r = await getJSON(API + 'chapter/' + t + '/' + b + '/' + c, 10000); const v = []; Object.keys(r.v).forEach(k => { v[+k - 1] = r.v[k]; }); const o = { v, wj: r.wj || {}, at: Date.now() }; ls.set(key, o); return o; }
  catch (e) { const o = ls.get(key, null); if (o && !(trName(t).online && !(o.at > Date.now() - 30 * 86400000))) return o; return null; }   // online Bibles (NIV…): a saved copy is kept at most 30 days (licence)
}
async function wjChapter(t, b, c) {                // words of Jesus for a saved/built-in Bible that has none – asked once from the website, then kept
  const key = 'wj-' + t + '-' + b + '-' + c, have = ls.get(key, null);
  if (have && (Object.keys(have.w).length || have.at > Date.now() - 7 * 86400000)) return have.w;
  if (!navigator.onLine) return have ? have.w : {};
  try { const r = await getJSON(API + 'chapter/' + t + '/' + b + '/' + c, 4000); const w = r && r.wj ? r.wj : {}; ls.set(key, { w, at: Date.now() }); return w; }
  catch (e) { return have ? have.w : {}; }
}
async function verseText(t, b, c, v1, v2) { const ch = await chapter(t, b, c); if (!ch) return ''; const out = []; for (let i = v1; i <= (v2 || v1); i++) if (ch.v[i - 1]) out.push(ch.v[i - 1]); return out.join(' '); }

// ── router ──────────────────────────────────────────────────
const TABS = { today: 1, bible: 1, plans: 1, hymns: 1, more: 1 };
let speakingStop = null;
function setHead(title, opts = {}) {
  titleEl.textContent = title; actionsEl.innerHTML = opts.actions || '';
  backBtn.hidden = !!opts.root; document.title = title + ' – TrueVine Word';
  $$('#tabs a').forEach(a => a.classList.toggle('on', a.dataset.tab === opts.tab));
  const sb = $('#srchBtn'); if (sb) sb.hidden = !!opts.nosearch;
}
backBtn.onclick = () => history.length > 1 ? history.back() : (location.hash = '#/today');
async function route() {
  if (speakingStop) { speakingStop(); speakingStop = null; }
  closeSheet(); clearSwipe(); if (readCtx && readCtx.off) { readCtx.off(); readCtx.off = null; }
  const parts = (location.hash.replace(/^#\/?/, '') || 'today').split('/'); const [r, a, b, c] = parts;
  view.scrollTop = 0; view.innerHTML = '<div class="spin"></div>';
  await meta();
  try {
    if (r === 'today') return await pToday();
    if (r === 'bible') return await pBooks();
    if (r === 'book') return await pChapters(+a);
    if (r === 'read') return await pRead(+a, +b, +c || 0);
    if (r === 'plans') return await pPlans();
    if (r === 'plan') return await pPlan(a);
    if (r === 'hymns') return await pHymns();
    if (r === 'hymnbook') return await pHymnBook(a);
    if (r === 'hymn') return await pHymn(a, +b);
    if (r === 'church') return await pChurch();
    if (r === 'search') return await pSearch(decodeURIComponent(a || ''));
    if (r === 'more') return pMore();
    if (r === 'my') return pMy(a || 'bm');
    if (r === 'dev') return await pDev(a);
    if (r === 'devs') return await pDevs();
    if (r === 'versions') return pVersions();
    if (r === 'image') return await pImage(decodeURIComponent(a || ''), decodeURIComponent(b || ''));
    if (r === 'reminders') return pReminders();
    if (r === 'settings') return pSettings();
    location.hash = '#/today';
  } catch (e) { console.error(e); view.innerHTML = '<div class="empty"><b>Something went wrong</b>Please go back and try again.</div>'; }
}
window.addEventListener('hashchange', () => route().then(contBar));
// floating "Continue reading" bar on the Bible, Plans and Hymns tabs
function contBar() {
  let bar = $('#contbar'); const r = (location.hash.replace(/^#\/?/, '') || 'today').split('/')[0], last = ls.get('dmb-last', null);
  const show = last && ['bible', 'plans', 'hymns', 'book', 'hymnbook', 'more'].includes(r) && last.at > Date.now() - 14 * 86400000 && bk(last.b);
  if (!show) { if (bar) bar.hidden = true; return; }
  if (!bar) { bar = document.createElement('a'); bar.id = 'contbar'; document.getElementById('app').appendChild(bar); }
  bar.href = '#/read/' + last.b + '/' + last.c; bar.hidden = false;
  bar.innerHTML = '<span class="cb-ic">' + ICON.book + '</span><span class="cb-t"><small>Continue reading</small><b>' + esc(refLabel(last.b, last.c)) + ' · ' + esc(trName(last.t || 'kjv').abbr) + '</b></span>' + ICON.chev;
}

// ── Today ───────────────────────────────────────────────────
async function pToday() {
  setHead('TrueVine Word', { root: 1, tab: 'today' });
  const T = ls.get('dm-today', null); renderToday(T);
  if (!T || T.date !== ymd()) {
    try { const n = await getJSON(API + 'today'); if (n && n.votd) { ls.set('dm-today', n); if (!location.hash || /^#\/?(today)?$/.test(location.hash)) renderToday(n); scheduleReminders(); } }
    catch (e) { if (!T) renderToday(null); }
  }
}
async function renderToday(T) {
  const st = streak(), last = ls.get('dmb-last', null), plans = ls.get('dm-plans', {}), pid = Object.keys(plans)[0];
  let votd = T && T.votd;
  if (!votd) { const txt = await verseText('kjv', 43, 3, 16); votd = { ref: 'John 3:16', book: 43, ch: 3, v1: 16, v2: 16, kjv: txt }; }
  let h = '<div class="hello"><span class="muted">' + esc(greet()) + ' · ' + esc(niceDate()) + '</span><b>Your daily bread</b>' + (st ? '<span class="streak">🔥 ' + st + ' day' + (st > 1 ? 's' : '') + ' in a row</span>' : '') + '</div>';
  h += '<div class="card votd"><span class="label">Verse of the day</span><blockquote>' + esc(votd.kjv) + '</blockquote><cite>' + esc(votd.ref) + ' (KJV)</cite><div class="row">'
    + '<a class="btn small" href="#/read/' + votd.book + '/' + votd.ch + '/' + votd.v1 + '">Read chapter</a><button class="btn small" id="vShare">Share</button><a class="btn small" href="#/image/' + encodeURIComponent(votd.kjv) + '/' + encodeURIComponent(votd.ref + ' (KJV)') + '">Make image</a></div></div>';
  if (last) h += '<a class="card continue" href="#/read/' + last.b + '/' + last.c + '"><span class="dot">' + ICON.book + '</span><div><span class="label">Continue reading</span><b>' + esc(refLabel(last.b, last.c)) + '</b><small class="muted">' + esc(trName(last.t || 'kjv').abbr) + '</small></div>' + ICON.chev + '</a>';
  if (pid && META.plans) { const p = META.plans.find(x => x.id === pid); if (p) { const st2 = plans[pid]; const nd = nextDay(p, st2); h += '<a class="card continue" href="#/plan/' + pid + '"><span class="dot">📅</span><div><span class="label">Reading plan · Day ' + (nd + 1) + ' of ' + p.days.length + '</span><b>' + esc(dayLabel(p.days[nd] || [])) + '</b><small class="muted">' + esc(p.name) + '</small></div>' + ICON.chev + '</a>'; } }
  const d = T && T.devotional;
  if (d) h += '<a class="card dev" href="#/dev/today"><span class="label">Today\'s devotional</span><h3>' + esc(d.title) + '</h3><p class="muted small">' + esc(d.ref) + '</p><p>' + esc(strip(d.body).slice(0, 170)) + '…</p><span class="btn small out">Read devotional</span></a>';
  else h += '<a class="card" href="#/devs"><span class="label">Devotionals</span><b>Read past devotionals</b></a>';
  if (T && T.hymn) h += '<a class="card continue" href="#/hymn/' + esc(T.hymn.book) + '/' + T.hymn.num + '"><span class="dot">🎵</span><div><span class="label">Hymn of the day · ' + esc(T.hymn.short) + ' ' + T.hymn.num + '</span><b>' + esc(T.hymn.title) + '</b><small class="muted">' + esc(T.hymn.first) + '</small></div>' + ICON.chev + '</a>';
  const CD = ls.get('dm-church-data', null);
  if (ls.get('dm-church', '') && CD && CD.date && CD.date >= ymd(new Date(Date.now() - 86400000))) h += '<a class="card continue" href="#/church"><span class="dot">⛪</span><div><span class="label">' + (CD.date === ymd() ? 'Today' : esc(niceDay(CD.date))) + ' at ' + esc(CD.church) + '</span><b>' + esc([CD.readings.length ? CD.readings.length + ' reading' + (CD.readings.length > 1 ? 's' : '') : '', CD.hymns.length ? CD.hymns.length + ' hymn' + (CD.hymns.length > 1 ? 's' : '') : ''].filter(Boolean).join(' · ') || 'Service details') + '</b><small class="muted">' + esc(CD.title || 'Tap to follow along') + '</small></div>' + ICON.chev + '</a>';
  if (ls.get('dm-church', '')) churchData(true).then(n => { if (n && (!CD || n.updated !== CD.updated) && /^#\/?(today)?$/.test(location.hash || '#/today')) renderToday(T); });
  h += '<h2>Grow and pray</h2><ul class="list">'
    + li('', '💬', 'Ask the Bible', 'Questions answered with Bible verses', 'web:/ask')
    + li('', '🙏', 'Prayer wall', 'Share a request, pray for others', 'web:/prayer-wall')
    + li('', '❓', 'Daily Bible quiz', '5 questions and a weekly league', 'web:/quiz') + '</ul>';
  h += '<p class="muted small" style="margin-top:18px;text-align:center">Organised by the youth of KHGM Mercy Seat Parish</p>';
  view.innerHTML = h;
  const vs = $('#vShare'); if (vs) vs.onclick = () => share('“' + votd.kjv + '” – ' + votd.ref + ' (KJV)\n\nTrueVine Word', SITE);
  bindWeb();
}
function strip(html) { const d = document.createElement('div'); d.innerHTML = String(html || '').replace(/<\/(p|h\d|li|blockquote|div)>|<br\s*\/?>/gi, ' $&'); return (d.textContent || '').replace(/\s+/g, ' ').trim(); }
function li(href, ic, title, sub, web) {
  const inner = (ic ? '<span class="ic">' + ic + '</span>' : '') + '<span class="grow"><b>' + esc(title) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span>' + ICON.chev;
  return '<li>' + (web ? '<button class="li" data-web="' + esc(web.slice(4)) + '">' + inner + '</button>' : '<a href="' + esc(href) + '">' + inner + '</a>') + '</li>';
}
function bindWeb() { $$('[data-web]', view).forEach(b => b.onclick = () => openWeb(b.dataset.web)); }

// ── Bible: books and chapters ───────────────────────────────
async function pBooks() {
  // One list in Bible order (Old Testament, then New Testament), like a printed Bible. Tapping a book opens its chapters
  // right there; tapping a chapter shows its verse numbers; tapping a verse opens the reader at that verse.
  setHead('Bible', { root: 1, tab: 'bible', actions: '<button class="iconbtn txt" id="trBtn">' + esc(trName(S.t).abbr) + '</button>' });
  const read = new Set(ls.get('dm-read', []));
  let openB = 0;
  const row = B => '<div class="bk" id="bk' + B[0] + '"><button class="bkh" data-b="' + B[0] + '"><span>' + esc(B[1]) + '</span><small>' + B[2] + ' chapter' + (B[2] > 1 ? 's' : '') + '</small><i class="chev"></i></button><div class="bkp"></div></div>';
  const draw = (q = '') => {
    q = q.trim().toLowerCase(); const name = q.replace(/\s*\d+[:\s\d-]*$/, '') || q;
    const match = b => !q || b[1].toLowerCase().includes(name);
    const ot = META.books.filter(b => b[0] < 40 && match(b)), nt = META.books.filter(b => b[0] >= 40 && match(b));
    let h = '';
    if (ot.length) h += '<p class="label testa" id="tOT">The Old Testament <small>' + ot.length + ' book' + (ot.length > 1 ? 's' : '') + '</small></p>' + ot.map(row).join('');
    if (nt.length) h += '<p class="label testa" id="tNT">The New Testament <small>' + nt.length + ' book' + (nt.length > 1 ? 's' : '') + '</small></p>' + nt.map(row).join('');
    $('#bl').innerHTML = h || '<p class="muted">Press Enter to open “' + esc(q) + '”.</p>';
    openB = 0;
  };
  const under = el => { const bar = $('#bbar'); view.scrollTo({ top: Math.max(0, el.offsetTop - (bar ? bar.offsetHeight : 0) - 10), behavior: 'smooth' }); };
  const chapters = b => {
    const B = bk(b), p = $('#bk' + b + ' .bkp'); let g = '';
    for (let i = 1; i <= B[2]; i++) g += '<button data-c="' + i + '"' + (read.has(b + '.' + i) ? ' class="read"' : '') + '>' + i + '</button>';
    p.innerHTML = '<div class="bkbar"><span>Choose a chapter</span></div><div class="grid">' + g + '</div>';
    $$('[data-c]', p).forEach(x => x.onclick = () => verses(b, +x.dataset.c));
  };
  const verses = (b, c) => {
    const B = bk(b), p = $('#bk' + b + ' .bkp'), n = ((META.verses || {})[b] || [])[c - 1] || 0;
    if (!n) return (location.hash = '#/read/' + b + '/' + c);
    let g = ''; for (let i = 1; i <= n; i++) g += '<button data-v="' + i + '">' + i + '</button>';
    p.innerHTML = '<div class="bkbar"><button class="back">‹ Chapters</button><span>' + esc(B[1]) + ' ' + c + ' · choose a verse</span><a href="#/read/' + b + '/' + c + '">Read all</a></div><div class="grid">' + g + '</div>';
    $('.back', p).onclick = () => chapters(b);
    $$('[data-v]', p).forEach(x => x.onclick = () => (location.hash = '#/read/' + b + '/' + c + '/' + x.dataset.v));
  };
  view.innerHTML = '<div class="bsticky" id="bbar"><input class="search" id="q" type="search" placeholder="Type a book or reference, e.g. John 3:16" autocomplete="off"><div class="seg mini jump"><button data-j="tOT">Old Testament</button><button data-j="tNT">New Testament</button></div></div><div class="blist" id="bl"></div>';
  draw();
  $('#bl').onclick = e => {
    const h = e.target.closest('.bkh'); if (!h) return;
    const b = +h.dataset.b, box = h.parentNode, was = openB === b;
    $$('.bk.open', view).forEach(x => { x.classList.remove('open'); $('.bkp', x).innerHTML = ''; });
    openB = was ? 0 : b; if (was) return;
    box.classList.add('open'); chapters(b); under(box);
  };
  $$('.jump button').forEach(x => x.onclick = () => { if ($('#q').value) { $('#q').value = ''; draw(); } const el = $('#' + x.dataset.j); if (el) under(el); });
  $('#q').onkeydown = e => { if (e.key === 'Enter') goRef(e.target.value); };
  $('#q').oninput = e => draw(e.target.value);
  $('#trBtn').onclick = () => pickTranslation(() => pBooks());
}
function parseRef(s) {
  const m = String(s).trim().match(/^(\d?\s*[a-z][a-z .']*?)\s*(\d+)?(?:[:.\s]+(\d+))?$/i); if (!m) return null;
  const name = m[1].replace(/\s+/g, ' ').trim().toLowerCase(); const alias = { psalm: 'psalms', 'song of songs': 'song of solomon', revelations: 'revelation' };
  const want = alias[name] || name; if (want.length < 2) return null;
  const b = META.books.find(x => x[1].toLowerCase() === want) || META.books.find(x => x[1].toLowerCase().startsWith(want)) || META.books.find(x => x[1].toLowerCase().replace(/\s/g, '').startsWith(want.replace(/\s/g, '')));
  if (!b) return null;
  const c = m[2] ? Math.min(+m[2], b[2]) : 0;
  return { b: b[0], c, v: m[3] ? +m[3] : 0, label: c ? refLabel(b[0], c, m[3] ? +m[3] : 0) : b[1], hash: c ? '#/read/' + b[0] + '/' + c + (m[3] ? '/' + m[3] : '') : '#/book/' + b[0] };
}
function goRef(s) {
  const m = String(s).trim().match(/^(\d?\s*[a-z][a-z .']*?)\s*(\d+)?(?:[:.\s]+(\d+))?$/i); if (!m) return toast('Try a reference like John 3:16');
  const name = m[1].replace(/\s+/g, ' ').trim().toLowerCase(); const alias = { psalm: 'psalms', 'song of songs': 'song of solomon', revelations: 'revelation' };
  const want = alias[name] || name;
  const b = META.books.find(x => x[1].toLowerCase() === want) || META.books.find(x => x[1].toLowerCase().startsWith(want)) || META.books.find(x => x[1].toLowerCase().replace(/\s/g, '').startsWith(want.replace(/\s/g, '')));
  if (!b) return toast('Book not found');
  location.hash = m[2] ? '#/read/' + b[0] + '/' + Math.min(+m[2], b[2]) + (m[3] ? '/' + m[3] : '') : '#/book/' + b[0];
}
async function pChapters(b) {
  const B = bk(b); if (!B) return (location.hash = '#/bible');
  setHead(B[1], { tab: 'bible' });
  const read = new Set(ls.get('dm-read', []));
  let h = '<div class="chaps">'; for (let i = 1; i <= B[2]; i++) h += '<a href="#/read/' + b + '/' + i + '"' + (read.has(b + '.' + i) ? ' class="read"' : '') + '>' + i + '</a>'; h += '</div>';
  view.innerHTML = h;
}

// ── translation picker and downloads ────────────────────────
function pickTranslation(after) {
  const dl = downloaded(), groups = { en: 'English', yo: 'Nigerian', ig: 'Nigerian', ha: 'Nigerian' };
  const order = ['English', 'Nigerian', 'Other African', 'Other languages'];
  const grp = t => groups[t.lang] || (['sw', 'tw', 'ak'].includes(t.lang) ? 'Other African' : 'Other languages');
  let h = '<h3>Choose a Bible version</h3>';
  order.forEach(g => {
    const ts = META.translations.filter(t => grp(t) === g); if (!ts.length) return;
    h += '<p class="label" style="margin-top:12px">' + g + '</p><ul class="list">' + ts.map(t => '<li><button class="li" data-t="' + esc(t.id) + '"><span class="grow"><b>' + esc(t.abbr) + (t.id === S.t ? ' ✓' : '') + '</b><small>' + esc(t.name) + '</small></span><small>' + (t.id === 'kjv' || dl.includes(t.id) ? 'Offline' : 'Online') + '</small></button></li>').join('') + '</ul>';
  });
  h += '<p style="margin-top:14px"><a class="btn out small" href="#/versions">Download versions for offline</a></p>';
  sheet(h, p => $$('[data-t]', p).forEach(x => x.onclick = () => { S.t = x.dataset.t; saveSet(); closeSheet(); after && after(); }));
}
async function downloadBible(t, btn) {
  if (btn) { btn.disabled = true; btn.textContent = 'Downloading…'; }
  try {
    const r = await fetch(API + 'bible/' + t, { cache: 'no-cache' }); if (!r.ok) throw 0;
    const j = await r.json(); if (!j || !j.b) throw 0;
    await idb.set('bible-' + t, j); BIBLES[t] = j;
    const dl = downloaded(); if (!dl.includes(t)) dl.push(t); ls.set('dm-dl', dl);
    toast(trName(t).abbr + ' saved for offline'); return true;
  } catch (e) { toast('Download failed. Check your internet and try again.'); if (btn) { btn.disabled = false; btn.textContent = 'Download'; } return false; }
}
function pVersions() {
  setHead('Bible versions', { tab: 'more' });
  const dl = downloaded();
  view.innerHTML = '<p class="muted">Download a version once and read it anywhere, even with no data. Each one is about 2–6 MB, so use Wi-Fi if you can.</p><ul class="list">' + META.translations.map(t => {
    const has = dl.includes(t.id), kjv = t.id === 'kjv';
    if (t.online) return '<li><div class="li" style="display:flex;align-items:center;gap:12px;padding:12px 16px"><span class="grow"><b>' + esc(t.abbr) + ' · ' + esc(t.name) + '</b><small>Online – read with internet (cannot be downloaded)</small></span><span class="pill">Online</span></div></li>';
    return '<li><div class="li" style="display:flex;align-items:center;gap:12px;padding:12px 16px"><span class="grow"><b>' + esc(t.abbr) + ' · ' + esc(t.name) + '</b><small>' + (has ? 'Saved on this phone' : kjv ? 'Built in · download to add red letters' : 'Not downloaded') + '</small></span>'
      + (has && !kjv ? '<button class="btn small out" data-rm="' + esc(t.id) + '">Remove</button>' : '<button class="btn small" data-dl="' + esc(t.id) + '">' + (has ? 'Update' : 'Download') + '</button>') + '</div></li>';
  }).join('') + '</ul><p class="credit">Public-domain texts and texts used under Creative Commons licences. Online versions (NIV and others) are shown by permission through API.Bible. See each version for its credit line.</p>';
  $$('[data-dl]').forEach(b => b.onclick = async () => { if (await downloadBible(b.dataset.dl, b)) pVersions(); });
  $$('[data-rm]').forEach(b => b.onclick = async () => { await idb.del('bible-' + b.dataset.rm); delete BIBLES[b.dataset.rm]; ls.set('dm-dl', downloaded().filter(x => x !== b.dataset.rm)); if (S.t === b.dataset.rm) { S.t = 'kjv'; saveSet(); } pVersions(); });
}

// ── reader ──────────────────────────────────────────────────
let readCtx = null;
async function pRead(b, c, focus) {
  const B = bk(b); if (!B) return (location.hash = '#/bible');
  c = Math.max(1, Math.min(c || 1, B[2]));
  setHead(refLabel(b, c), { tab: 'bible', actions: '<button class="iconbtn txt" id="trBtn">' + esc(trName(S.t).abbr) + '</button><button class="iconbtn" id="lsBtn" aria-label="Listen">' + ICON.speak + '</button><button class="iconbtn" id="aaBtn" aria-label="Text settings">Aa</button>' });
  let ch = await chapter(S.t, b, c), note = '';
  if (!ch && S.t !== 'kjv') { note = '<div class="notice">' + esc(trName(S.t).abbr) + ' isn\'t saved on this phone and you\'re offline, so this is the KJV. <a href="#/versions">Download versions</a></div>'; ch = await chapter('kjv', b, c); }
  else if (ch && !ch.offline && S.t !== 'kjv') note = '<div class="notice">Reading online. <button class="btn small out" id="dlNow">Save ' + esc(trName(S.t).abbr) + ' for offline</button></div>';
  if (!ch) { view.innerHTML = '<div class="empty"><b>Can\'t load this chapter</b>Check your internet connection.</div>'; return; }
  const hl = ls.get('dmb-hl', {}), bm = ls.get('dmb-bm', []), lastBm = bm[0];
  let h = note + '<div class="reader"><header class="chhead"><small>' + esc(trName(S.t).name || '') + '</small><span class="bk">' + esc(+b === 19 ? 'Psalm' : B[1]) + '</span><span class="cn">' + c + '</span></header><p>';
  ch.v.forEach((txt, i) => {
    if (!txt) return; const n = i + 1, k = b + '.' + c + '.' + n, col = hl[k];
    const body = ch.wj && ch.wj[n] ? cleanWj(ch.wj[n]) : esc(txt);
    const stop = lastBm && lastBm.b === b && lastBm.c === c && lastBm.v === n ? '<span class="mark">Stopped here</span>' : '';
    h += '<span class="v' + (col ? ' h-' + col : '') + '" data-v="' + n + '">' + stop + '<sup>' + n + '</sup>' + body + ' </span>';
  });
  h += '</p>';
  const tr = trName(S.t); if (tr.credit) h += '<p class="credit">' + esc(tr.credit) + '</p>';
  h += '<nav class="chnav">' + (c > 1 || b > 1 ? '<a class="btn out" href="#/read/' + (c > 1 ? b + '/' + (c - 1) : (b - 1) + '/' + bk(b - 1)[2]) + '">‹ Previous</a>' : '<span></span>') + (c < B[2] || b < 66 ? '<a class="btn" href="#/read/' + (c < B[2] ? b + '/' + (c + 1) : (b + 1) + '/1') + '">Next ›</a>' : '<span></span>') + '</nav></div>';
  view.innerHTML = h;
  ls.set('dmb-last', { b, c, t: S.t, at: Date.now() });
  readCtx = { b, c, sel: new Set(), ch };
  $$('.v', view).forEach(el => el.onclick = () => toggleVerse(+el.dataset.v, el));
  $('#trBtn').onclick = () => pickTranslation(() => pRead(b, c));
  $('#aaBtn').onclick = textSheet;
  if (trName(S.t).online) $('#lsBtn').hidden = true;   // licence: copyrighted Bibles may not be read aloud by the phone
  $('#lsBtn').onclick = () => listen(b, c, ch);
  const dn = $('#dlNow'); if (dn) dn.onclick = async () => { if (await downloadBible(S.t, dn)) pRead(b, c); };
  const posKey = b + '.' + c, POS = ls.get('dm-pos', {});
  if (focus) { const el = $('.v[data-v="' + focus + '"]', view); if (el) { el.scrollIntoView({ block: 'center' }); el.classList.add('sel'); setTimeout(() => el.classList.remove('sel'), 1800); } }
  else if (POS[posKey] && POS[posKey].y > 80) { view.scrollTop = POS[posKey].y; toast('Back where you stopped'); }
  let posT = 0; const savePos = () => { clearTimeout(posT); posT = setTimeout(() => { const P = ls.get('dm-pos', {}); P[posKey] = { y: Math.round(view.scrollTop), at: Date.now() }; const keys = Object.keys(P).sort((x, y) => P[y].at - P[x].at).slice(0, 60); const o = {}; keys.forEach(k => o[k] = P[k]); ls.set('dm-pos', o); }, 400); };
  view.addEventListener('scroll', savePos); readCtx.off = () => view.removeEventListener('scroll', savePos);
  swipeNav(view, $('.chnav a.btn.out', view), $('.chnav a.btn:not(.out)', view));
  // count the chapter as read once they reach the end
  const onScroll = () => { if (view.scrollTop + view.clientHeight > view.scrollHeight - 160) { const r = new Set(ls.get('dm-read', [])); r.add(b + '.' + c); ls.set('dm-read', [...r]); markDay(); view.removeEventListener('scroll', onScroll); } };
  view.addEventListener('scroll', onScroll); setTimeout(onScroll, 1500);
}
function toggleVerse(n, el) {
  const s = readCtx.sel; s.has(n) ? s.delete(n) : s.add(n); el.classList.toggle('sel', s.has(n)); haptic();
  if (s.size) verseSheet(); else closeSheet();
}
function selRef() { const v = [...readCtx.sel].sort((a, b) => a - b); return { v, ref: refLabel(readCtx.b, readCtx.c, v[0], v[v.length - 1] !== v[0] ? v[v.length - 1] : 0), text: v.map(n => readCtx.ch.v[n - 1]).join(' ') }; }
function verseSheet() {
  const { ref } = selRef();
  sheet('<h3>' + esc(ref) + ' <span class="muted small">' + esc(trName(S.t).abbr) + '</span></h3><div class="swatches">'
    + [['y', '#fff1a8'], ['g', '#cdeccf'], ['b', '#cfe3fb'], ['p', '#f6d3e4']].map(([k, c]) => '<button data-h="' + k + '" style="background:' + c + '" aria-label="Highlight"></button>').join('')
    + '<button class="clear" data-h="" aria-label="Remove highlight">✕</button></div><div class="acts">'
    + '<button data-a="bm">' + ICON.mark + 'Stopped here</button><button data-a="copy">' + ICON.copy + 'Copy</button><button data-a="share">' + ICON.share + 'Share</button><button data-a="img">' + ICON.img + 'Image</button></div>', p => {
    $$('[data-h]', p).forEach(x => x.onclick = () => {
      const hl = ls.get('dmb-hl', {}); readCtx.sel.forEach(n => { const k = readCtx.b + '.' + readCtx.c + '.' + n; if (x.dataset.h) hl[k] = x.dataset.h; else delete hl[k]; });
      ls.set('dmb-hl', hl); readCtx.sel.forEach(n => { const el = $('.v[data-v="' + n + '"]', view); el.className = 'v' + (x.dataset.h ? ' h-' + x.dataset.h : ''); }); readCtx.sel.clear(); closeSheet(); toast(x.dataset.h ? 'Highlighted' : 'Highlight removed');
    });
    $$('[data-a]', p).forEach(x => x.onclick = () => {
      const { v, ref: r, text } = selRef(), a = x.dataset.a, full = '“' + text + '” – ' + r + ' (' + trName(S.t).abbr + ')';
      if (a === 'bm') { const bm = ls.get('dmb-bm', []).filter(z => !(z.b === readCtx.b && z.c === readCtx.c && z.v === v[0])); bm.unshift({ b: readCtx.b, c: readCtx.c, v: v[0], t: S.t, at: Date.now() }); ls.set('dmb-bm', bm.slice(0, 200)); toast('Saved – you\'ll find it on Today and in My Bible'); clearSel(); pRead(readCtx.b, readCtx.c); return; }
      if (a === 'copy') copy(full + '\nTrueVine Word');
      if (a === 'share') share(full + '\n\nTrueVine Word', SITE + '/' + bname(readCtx.b).toLowerCase().replace(/\s+/g, '-') + '/' + readCtx.c + '/' + v[0]);
      if (a === 'img') { clearSel(); location.hash = '#/image/' + encodeURIComponent(text) + '/' + encodeURIComponent(r + ' (' + trName(S.t).abbr + ')'); return; }
      clearSel(); closeSheet();
    });
  });
  sheetEl.onclose = clearSel;
}
function clearSel() { if (!readCtx) return; readCtx.sel.forEach(n => { const el = $('.v[data-v="' + n + '"]', view); if (el) el.classList.remove('sel'); }); readCtx.sel.clear(); }
function textSheet() {
  sheet('<h3>Text</h3><div class="opt"><span>Text size</span><div class="stepper"><button data-f="-1">A−</button><b id="fsv">' + S.fs + '</b><button data-f="1">A+</button></div></div>'
    + themeSeg()
    + '<div class="opt"><span>Words of Jesus in red</span><label class="switch"><input type="checkbox" id="rd"' + (S.red ? ' checked' : '') + '><span></span></label></div>'
    + '<div class="opt"><span>Each verse on its own line</span><label class="switch"><input type="checkbox" id="vb"' + (S.vbv !== false ? ' checked' : '') + '><span></span></label></div>', p => {
    $('#vb', p).onchange = e => { S.vbv = e.target.checked; saveSet(); };
    $$('[data-f]', p).forEach(x => x.onclick = () => { S.fs = Math.max(15, Math.min(32, S.fs + +x.dataset.f)); $('#fsv').textContent = S.fs; saveSet(); });
    bindTheme(p);
    $('#rd', p).onchange = e => { S.red = e.target.checked; saveSet(); };
  });
}

// ── listen (text to speech) ─────────────────────────────────
function listen(b, c, ch) {
  if (speakingStop) { speakingStop(); speakingStop = null; return; }
  const TTS = plug('TextToSpeech'), btn = $('#lsBtn'); let i = 0, stopped = false;
  const tr = trName(S.t), lang = { en: 'en-GB', yo: 'yo-NG', ig: 'ig-NG', ha: 'ha-NG', fr: 'fr-FR', es: 'es-ES', sw: 'sw-KE' }[tr.lang] || 'en-GB';
  const mark = n => { $$('.v.speak', view).forEach(x => x.classList.remove('speak')); const el = $('.v[data-v="' + n + '"]', view); if (el) { el.classList.add('speak'); el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } };
  const say = async txt => {
    if (TTS) { try { await TTS.speak({ text: txt, lang, rate: 0.95, category: 'playback' }); } catch (e) { await TTS.speak({ text: txt, lang: 'en-GB', rate: 0.95, category: 'playback' }); } return; }
    if ('speechSynthesis' in window) return new Promise(res => { const u = new SpeechSynthesisUtterance(txt); u.lang = lang; u.rate = .95; u.onend = u.onerror = res; speechSynthesis.speak(u); });
    throw new Error('no tts');
  };
  speakingStop = () => { stopped = true; if (TTS) TTS.stop().catch(() => {}); if ('speechSynthesis' in window) speechSynthesis.cancel(); $$('.v.speak', view).forEach(x => x.classList.remove('speak')); if (btn) btn.innerHTML = ICON.speak; };
  if (btn) btn.innerHTML = ICON.stop;
  (async () => {
    try { await say(refLabel(b, c)); while (!stopped && i < ch.v.length) { if (ch.v[i]) { mark(i + 1); await say(ch.v[i]); } i++; } }
    catch (e) { toast('Listening is not available on this phone'); }
    if (!stopped && speakingStop) { speakingStop(); speakingStop = null; markDay(); }
  })();
}

// ── plans ───────────────────────────────────────────────────
function dayLabel(chs) {
  if (!chs.length) return '';
  const out = []; let i = 0;
  while (i < chs.length) { let j = i; while (j + 1 < chs.length && chs[j + 1][0] === chs[i][0] && chs[j + 1][1] === chs[j][1] + 1) j++; out.push(refLabel(chs[i][0], chs[i][1]) + (j > i ? '–' + chs[j][1] : '')); i = j + 1; }
  return out.join(', ');
}
function nextDay(p, st) { const done = new Set((st && st.done) || []); for (let i = 0; i < p.days.length; i++) if (!done.has(i)) return i; return p.days.length - 1; }
async function pPlans() {
  setHead('Reading plans', { root: 1, tab: 'plans' });
  const mine = ls.get('dm-plans', {}); let h = '';
  const act = META.plans.filter(p => mine[p.id]), rest = META.plans.filter(p => !mine[p.id]);
  if (act.length) h += '<h2 style="margin-top:4px">My plans</h2>' + act.map(p => planCard(p, mine[p.id])).join('');
  h += '<h2' + (act.length ? '' : ' style="margin-top:4px"') + '>Start a plan</h2>' + rest.map(p => planCard(p, null)).join('');
  view.innerHTML = h;
}
function planCard(p, st) {
  const done = st ? st.done.length : 0, pc = Math.round(done / p.days.length * 100);
  return '<a class="card plan" style="--c:' + esc(p.color) + '" href="#/plan/' + esc(p.id) + '"><b style="color:var(--ink);font-size:17px">' + esc(p.name) + '</b><p class="muted small" style="margin:4px 0 0">' + esc(p.desc) + '</p>' + (st ? '<div class="bar"><i style="width:' + pc + '%"></i></div><small class="muted">' + done + ' of ' + p.days.length + ' days · ' + pc + '%</small>' : '') + '</a>';
}
async function pPlan(id) {
  const p = META.plans.find(x => x.id === id); if (!p) return (location.hash = '#/plans');
  setHead(p.name, { tab: 'plans' });
  const mine = ls.get('dm-plans', {}), st = mine[id];
  if (!st) {
    view.innerHTML = '<div class="card plan" style="--c:' + esc(p.color) + '"><b style="font-size:18px;color:var(--ink)">' + esc(p.name) + '</b><p class="muted" style="margin:6px 0 14px">' + esc(p.desc) + '</p><p>' + p.days.length + ' days · starts with ' + esc(dayLabel(p.days[0])) + '</p><button class="btn" id="go">Start this plan</button></div>';
    $('#go').onclick = () => { mine[id] = { start: ymd(), done: [] }; ls.set('dm-plans', mine); pPlan(id); };
    return;
  }
  const done = new Set(st.done), nd = nextDay(p, st), pc = Math.round(done.size / p.days.length * 100);
  let h = '<div class="card plan" style="--c:' + esc(p.color) + '"><div class="spread"><b style="color:var(--ink)">Day ' + (nd + 1) + ' of ' + p.days.length + '</b><span class="muted small">' + pc + '%</span></div><div class="bar"><i style="width:' + pc + '%"></i></div><p style="margin:10px 0 12px;font:600 19px/1.3 var(--serif);color:var(--ink)">' + esc(dayLabel(p.days[nd])) + '</p><div class="row">'
    + p.days[nd].map(x => '<a class="btn small out" href="#/read/' + x[0] + '/' + x[1] + '">' + esc(refLabel(x[0], x[1])) + '</a>').join('') + '</div><p style="margin:12px 0 0"><button class="btn" id="doneDay">Mark day ' + (nd + 1) + ' complete</button></p></div>';
  h += '<h2>All days</h2><ul class="list">' + p.days.map((d, i) => '<li><button class="li day" data-d="' + i + '"><span class="tick' + (done.has(i) ? ' on' : '') + '"></span><span class="grow"><b>Day ' + (i + 1) + '</b><small>' + esc(dayLabel(d)) + '</small></span></button></li>').join('') + '</ul>'
    + '<p style="margin-top:16px"><button class="btn out small" id="quit">Stop this plan</button></p>';
  view.innerHTML = h;
  const save = () => { st.done = [...done].sort((a, b) => a - b); mine[id] = st; ls.set('dm-plans', mine); };
  $('#doneDay').onclick = () => { done.add(nd); save(); markDay(); haptic(); toast(done.size === p.days.length ? 'Plan complete – well done!' : 'Day ' + (nd + 1) + ' done. See you tomorrow!'); pPlan(id); };
  $$('[data-d]').forEach(b => b.onclick = () => { const i = +b.dataset.d; done.has(i) ? done.delete(i) : done.add(i); save(); $('.tick', b).classList.toggle('on', done.has(i)); if (done.has(i)) markDay(); });
  $('#quit').onclick = () => { if (confirm('Stop this plan? Your progress will be removed.')) { delete mine[id]; ls.set('dm-plans', mine); location.hash = '#/plans'; } };
}

// ── Today in church: readings and hymns posted by the church's media team (truevineword.com/church.php) ──
const niceDay = d => { try { return new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }); } catch (e) { return d; } };
async function churchData(fresh) {
  const code = ls.get('dm-church', ''); if (!code) return null; const old = ls.get('dm-church-data', null);
  if (!fresh && old) return old;
  try { const d = await getJSON(API.replace(/api\/$/, '') + 'church.php?c=' + encodeURIComponent(code) + '&json=1&_=' + Date.now(), 10000); if (d && d.code) { ls.set('dm-church-data', d); return d; } } catch (e) {}
  return old;
}
async function pChurch() {
  setHead('Today in church', { tab: 'more' });
  const code = ls.get('dm-church', '');
  if (!code) {
    view.innerHTML = '<div class="card"><span class="label">Join your church</span><p>Enter the church code from your media team to see the Bible readings and hymns for each service.</p><input class="search" id="cc" maxlength="12" placeholder="Church code, e.g. KHGMMERCY" autocapitalize="characters" style="background-image:none;padding-left:16px"><button class="btn" id="cj" style="width:100%">Join</button></div><p class="muted small">Media team? Set up your church at truevineword.com/church.php – it\'s free.</p>';
    const join = async () => { const v = $('#cc').value.toUpperCase().replace(/[^A-Z0-9]/g, ''); if (v.length < 3) return toast('Enter the church code'); ls.set('dm-church', v); const d = await churchData(true); if (!d || d.code !== v) { ls.set('dm-church', ''); ls.set('dm-church-data', null); return toast('No church with that code'); } pChurch(); };
    $('#cj').onclick = join; $('#cc').onkeydown = e => { if (e.key === 'Enter') join(); }; return;
  }
  let d = ls.get('dm-church-data', null); const draw = () => {
    if (!d) { view.innerHTML = '<div class="empty"><b>Can\'t load your church</b>Check your internet connection.</div>'; return; }
    let h = '<div class="hello"><span class="muted">' + (d.date ? esc(niceDay(d.date)) : 'Nothing posted yet') + (d.title ? ' · ' + esc(d.title) : '') + '</span><b>' + esc(d.church) + '</b></div>';
    const ord = d.order || [], t12 = t => { const m = /^(\d{1,2}):(\d{2})$/.exec(t || ''); return m ? ((+m[1] % 12) || 12) + ':' + m[2] + (+m[1] < 12 ? ' AM' : ' PM') : ''; };
    if (ord.length) h += '<h2>Order of service</h2><ul class="list">' + ord.map(o => '<li><span class="li" style="display:flex;gap:12px;align-items:baseline;padding:14px 16px"><b style="min-width:4.8em;color:var(--gold-ink,#9a6612)">' + esc(t12(o.time) || '•') + '</b><span class="grow"><b>' + esc(o.title) + '</b>' + (o.who || o.minutes ? '<small class="muted" style="display:block">' + esc([o.who, o.minutes ? o.minutes + ' min' : ''].filter(Boolean).join(' · ')) + '</small>' : '') + '</span></span></li>').join('') + '</ul>';
    if (d.readings.length) h += '<h2>Bible readings</h2><ul class="list">' + d.readings.map(r => r.b ? li('#/read/' + r.b + '/' + r.c + (r.v1 ? '/' + r.v1 : ''), '📖', r.text, 'Tap to read') : '<li><span class="li" style="display:block;padding:15px 16px"><b>' + esc(r.text) + '</b></span></li>').join('') + '</ul>';
    if (d.hymns.length) h += '<h2>Hymns</h2><ul class="list">' + d.hymns.map(x => x.num ? '<li><a class="hymnrow" href="#/hymn/' + esc(x.book) + '/' + x.num + '"><span class="grow"><b><small>' + x.num + '</small>' + esc(x.title || x.short) + '</b><small>' + esc(x.short) + '</small></span>' + ICON.chev + '</a></li>' : '<li><span class="li" style="display:block;padding:15px 16px"><b>' + esc(x.text) + '</b></span></li>').join('') + '</ul>';
    if (d.notes) h += '<h2>Notices</h2><div class="card" style="white-space:pre-line">' + esc(d.notes) + '</div>';
    if (!d.readings.length && !d.hymns.length && !d.notes && !ord.length) h += '<div class="empty"><b>Nothing posted yet</b>Your media team hasn\'t posted this service yet.</div>';
    h += '<p class="muted small" style="margin-top:18px">Church code <b>' + esc(code) + '</b> · <a href="#" id="cl">Change church</a></p>';
    view.innerHTML = h; $('#cl').onclick = e => { e.preventDefault(); ls.set('dm-church', ''); ls.set('dm-church-data', null); pChurch(); };
  };
  draw(); const n = await churchData(true); if (n && location.hash.startsWith('#/church')) { d = n; draw(); }
}

// ── search everything: references, books, hymns, Bible words ─────
async function pSearch(q0) {
  setHead('Search', { nosearch: 1 });
  view.innerHTML = '<input class="search" id="sq" type="search" inputmode="search" enterkeyhint="search" placeholder="John 3:16, a word, or a hymn number" autocomplete="off" value="' + esc(q0) + '"><div id="sr"></div>';
  const inp = $('#sq'), out = $('#sr');
  const books = (META.hymnbooks || []); const hb = {};
  for (const b of books) { try { hb[b.slug] = HYMNS[b.slug] || await idb.get('hymns-' + b.slug); } catch (e) {} }
  let timer = 0;
  const run = async () => {
    const q = inp.value.trim(); history.replaceState(null, '', '#/search/' + encodeURIComponent(q));
    if (!q) { out.innerHTML = '<p class="muted">Search the Bible, open a reference like <b>Romans 8:28</b>, or find a hymn by number or title.</p>'; return; }
    let h = ''; const ql = q.toLowerCase();
    const ref = parseRef(q); if (ref) h += '<ul class="list">' + li(ref.hash, '📖', 'Open ' + ref.label, 'Go straight there') + '</ul>';
    const bm = META.books.filter(b => b[1].toLowerCase().includes(ql)).slice(0, 6);
    if (bm.length && !ref) h += '<h2>Books</h2><ul class="list">' + bm.map(b => li('#/book/' + b[0], '📖', b[1], b[2] + ' chapters')).join('') + '</ul>';
    const hy = [];
    for (const b of books) { const d = hb[b.slug]; if (!d || !d.hymns) continue;
      for (const x of d.hymns) { if (/^\d+$/.test(q) ? String(x[0]) === q : (x[1] + ' ' + x[2]).toLowerCase().includes(ql)) hy.push([b, x]); if (hy.length >= 20) break; } }
    if (hy.length) h += '<h2>Hymns</h2><ul class="list">' + hy.map(([b, x]) => '<li><a class="hymnrow" href="#/hymn/' + esc(b.slug) + '/' + x[0] + '"><span class="grow"><b><small>' + esc(b.short) + ' ' + x[0] + '</small>' + esc(x[1]) + '</b><small>' + esc(x[2]) + '</small></span>' + ICON.chev + '</a></li>').join('') + '</ul>';
    else if (/^\d+$/.test(q) && !Object.keys(hb).length) h += '<p class="muted small">Open a hymn book once (Hymns tab) to search hymns here.</p>';
    if (q.length >= 3 && !/^\d+$/.test(q)) {
      const t = downloaded().includes(S.t) ? S.t : 'kjv', B = await bible(t); const words = ql.split(/\s+/).filter(Boolean); const hits = []; let n = 0;
      if (B && B.b) for (const bid of Object.keys(B.b)) { const chs = B.b[bid]; for (let c = 0; c < chs.length; c++) for (let v = 0; v < chs[c].length; v++) { const tx = chs[c][v]; if (!tx) continue; const tl = tx.toLowerCase(); if (words.every(w => tl.includes(w))) { n++; if (hits.length < 60) hits.push([+bid, c + 1, v + 1, tx]); } } }
      const mark = s2 => { let e = esc(s2); words.forEach(w => { e = e.replace(new RegExp('(' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'ig'), '<mark>$1</mark>'); }); return e; };
      h += '<h2>In the Bible (' + esc(trName(t).abbr) + ')' + (n ? ' · ' + n + ' verse' + (n > 1 ? 's' : '') : '') + '</h2>';
      h += hits.length ? '<ul class="list srch">' + hits.map(x => '<li><a class="li" href="#/read/' + x[0] + '/' + x[1] + '/' + x[2] + '"><span class="grow"><b>' + esc(refLabel(x[0], x[1], x[2])) + '</b><small>' + mark(x[3]) + '</small></span></a></li>').join('') + '</ul>' + (n > 60 ? '<p class="muted small">Showing the first 60. Add another word to narrow it down.</p>' : '') : '<p class="muted">No verses found.</p>';
    }
    out.innerHTML = h || '<p class="muted">Nothing found.</p>';
  };
  inp.oninput = () => { clearTimeout(timer); timer = setTimeout(run, 250); };
  inp.onkeydown = e => { if (e.key === 'Enter') { const r = parseRef(inp.value); if (r) location.hash = r.hash; else run(); inp.blur(); } };
  run(); if (!q0) setTimeout(() => inp.focus(), 60);
}

// ── hymns ───────────────────────────────────────────────────
async function pHymns() {
  setHead('Hymns', { root: 1, tab: 'hymns' });
  if (!META.hymnbooks || !META.hymnbooks.length) { await refreshMeta(); } else if (navigator.onLine) { await refreshMeta(true); }
  const hb = META.hymnbooks || [];
  if (!hb.length) { view.innerHTML = '<div class="empty"><b>Connect to the internet once</b>The hymn books download the first time you open them, then work offline.</div>'; return; }
  view.innerHTML = '<p class="muted">Choose your hymn book. It saves on your phone the first time, so you can sing offline in church.</p><ul class="list">' + hb.map(b => li('#/hymnbook/' + b.slug, '🎵', b.name, b.count + ' hymns')).join('') + '</ul>';
}
const HYMNS = {};
async function hymnBook(slug) {
  const want = ((META.hymnbooks || []).find(b => b.slug === slug) || {}).count;
  if (HYMNS[slug] && (!want || !navigator.onLine || HYMNS[slug].hymns.length === want)) return HYMNS[slug];
  let d = HYMNS[slug] || null; if (!d) { try { d = await idb.get('hymns-' + slug); } catch (e) {} }
  if (d && d.hymns && want && d.hymns.length !== want && navigator.onLine) {      // the website's hymn book changed (e.g. numbering fixed) – get the new one now
    try { const n = await getJSON(API + 'hymns/' + slug, 30000); if (n && n.hymns) { d = n; await idb.set('hymns-' + slug, n); ls.set('dm-hy-at-' + slug, Date.now()); } } catch (e) {}
  }
  if (!d) { d = await getJSON(API + 'hymns/' + slug, 30000); if (d && d.hymns) { await idb.set('hymns-' + slug, d); ls.set('dm-hy-at-' + slug, Date.now()); } }
  else if (navigator.onLine && (ls.get('dm-hy-at-' + slug, 0) < Date.now() - 86400000)) getJSON(API + 'hymns/' + slug, 30000).then(n => { if (n && n.hymns) { idb.set('hymns-' + slug, n); HYMNS[slug] = n; ls.set('dm-hy-at-' + slug, Date.now()); } }).catch(() => {});
  HYMNS[slug] = d; return d;
}
async function pHymnBook(slug) {
  if (navigator.onLine) await refreshMeta(true);
  const meta2 = (META.hymnbooks || []).find(b => b.slug === slug);
  setHead(meta2 ? meta2.short || meta2.name : 'Hymns', { tab: 'hymns' });
  let d; try { d = await hymnBook(slug); } catch (e) { d = null; }
  if (!d) { view.innerHTML = '<div class="empty"><b>Can\'t download this hymn book</b>Check your internet connection and try again.</div>'; return; }
  view.innerHTML = '<input class="search" id="hq" type="search" inputmode="search" placeholder="Hymn number, title or first line" autocomplete="off"><ul class="list" id="hl"></ul>';
  const draw = q => {
    q = (q || '').trim().toLowerCase(); let rows = d.hymns;
    if (q) rows = /^\d+$/.test(q) ? rows.filter(h => String(h[0]).startsWith(q)) : rows.filter(h => (h[1] + ' ' + h[2]).toLowerCase().includes(q));
    $('#hl').innerHTML = rows.map(h => '<li><a class="hymnrow" href="#/hymn/' + esc(slug) + '/' + h[0] + '"><span class="grow"><b><small>' + h[0] + '</small>' + esc(h[1]) + '</b><small>' + esc(h[2]) + '</small></span>' + ICON.chev + '</a></li>').join('') || '<li><span class="li muted" style="display:block;padding:14px 16px">No hymn found</span></li>';
  };
  draw(''); $('#hq').oninput = e => draw(e.target.value);
}
// ── hymn tunes: instrumental recordings on the website (audio/hymns/<1200-book>-<number>.mp3) ──
const normL = x => String(x || '').toLowerCase().replace(/[’‘']/g, '').replace(/[^a-z]+/g, '');
async function hymnTune(slug, num, hy) {
  if (!navigator.onLine) return null;
  const big = (META.hymnbooks || []).find(b => /1200/.test(b.short)); if (!big) return null;
  let n = slug === big.slug ? num : 0;
  if (!n) { let B; try { B = await hymnBook(big.slug); } catch (e) { B = null; } const k = normL(hy[2]).slice(0, 34); const m = B && k && B.hymns.find(x => normL(x[2]).slice(0, 34) === k); if (m) n = m[0]; }
  if (!n) return null;
  const u = API.replace(/api\/$/, '') + 'audio/hymns/' + big.slug + '-' + n + '.mp3', known = ls.get('dm-tunes', {});
  if (u in known) return known[u] ? u : null;
  // check with an audio element (works across sites without CORS, unlike fetch)
  const ok = await new Promise(res => { const p = new Audio(); let done = false; const fin = v => { if (done) return; done = true; p.src = ''; res(v); };
    p.preload = 'metadata'; p.onloadedmetadata = () => fin(true); p.onerror = () => fin(false); setTimeout(() => fin(null), 8000); p.src = u; });
  if (ok === null) return IOS ? u : null;   // iPhones don't load audio before a tap: show the player, it says so if the tune is missing
  known[u] = ok; ls.set('dm-tunes', known); return ok ? u : null;
}
function tunePlayer(box, url) {
  box.innerHTML = '<div class="tune"><button class="tbtn" id="tp" aria-label="Play the tune"><svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg></button><div class="tmid"><b>Hymn tune</b><div class="tbar"><i id="tf"></i></div></div><span class="ttime" id="tt">0:00</span></div>';
  const a = new Audio(url), btn = $('#tp', box), fill = $('#tf', box), tt = $('#tt', box); a.preload = 'none';
  const fmt = x => isFinite(x) ? Math.floor(x / 60) + ':' + String(Math.floor(x % 60)).padStart(2, '0') : '0:00';
  const icon = on => btn.innerHTML = on ? '<svg viewBox="0 0 24 24"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>';
  btn.onclick = () => { if (a.paused) { a.play().catch(() => toast('Can\'t play the tune – check your internet')); } else a.pause(); };
  a.onplay = () => { icon(true); box.firstChild.classList.add('on'); }; a.onpause = () => icon(false); a.onended = () => { icon(false); fill.style.width = '0'; };
  a.ontimeupdate = () => { fill.style.width = (a.duration ? a.currentTime / a.duration * 100 : 0) + '%'; tt.textContent = fmt(a.duration ? a.duration - a.currentTime : 0); };
  $('.tbar', box).onclick = e => { if (!a.duration) return; const r = e.currentTarget.getBoundingClientRect(); a.currentTime = (e.clientX - r.left) / r.width * a.duration; };
  speakingStop = () => { a.pause(); a.src = ''; };
}
async function pHymn(slug, num) {
  let d; try { d = await hymnBook(slug); } catch (e) { d = null; }
  const hy = d && d.hymns.find(h => h[0] === num);
  if (!hy) { setHead('Hymn', { tab: 'hymns' }); view.innerHTML = '<div class="empty"><b>Hymn not found</b></div>'; return; }
  setHead(d.short + ' ' + num, { tab: 'hymns', actions: '<button class="iconbtn" id="hs" aria-label="Share">' + ICON.share + '</button><button class="iconbtn" id="aaBtn" aria-label="Text settings">Aa</button>' });
  let h = '<article class="hymn"><span class="no">' + esc(d.short) + ' ' + num + '</span><h2>' + esc(hy[1]) + '</h2>' + (hy[3] ? '<p class="muted small" style="font-family:var(--sans)">Words: ' + esc(hy[3]) + '</p>' : '') + '<div id="tune"></div>';
  if (hy[4].length) { let n = 0; hy[4].forEach(s => { h += '<div class="stanza' + (s[0] ? ' chorus' : '') + '">' + (s[0] ? '<span class="cl">Chorus</span>' : '<span class="n">' + (++n) + '</span>') + esc(s[1]) + '</div>'; }); }
  else if (navigator.onLine && !pHymn.retry && ls.get('dm-hy-at-' + slug, 0) < Date.now() - 600000) {   // words may have been added since – fetch the book again once
    pHymn.retry = 1; try { const n = await getJSON(API + 'hymns/' + slug, 20000); if (n && n.hymns) { await idb.set('hymns-' + slug, n); HYMNS[slug] = n; ls.set('dm-hy-at-' + slug, Date.now()); } } catch (e) {}
    const again = await pHymn(slug, num); pHymn.retry = 0; return again;
  }
  else h += '<p style="font-style:italic">“' + esc(hy[2]) + '…”</p><p class="muted small" style="font-family:var(--sans)">The words of this hymn are not available here. Please sing it from your hymn book.</p>';
  const i = d.hymns.indexOf(hy), pv = d.hymns[i - 1], nx = d.hymns[i + 1];
  h += '<nav class="chnav">' + (pv ? '<a class="btn out" href="#/hymn/' + esc(slug) + '/' + pv[0] + '">‹ ' + pv[0] + '</a>' : '<span></span>') + (nx ? '<a class="btn" href="#/hymn/' + esc(slug) + '/' + nx[0] + '">' + nx[0] + ' ›</a>' : '<span></span>') + '</nav></article>';
  view.innerHTML = h;
  $('#aaBtn').onclick = textSheet;
  swipeNav(view, $('.chnav a.btn.out', view), $('.chnav a.btn:not(.out)', view)); ls.set('dm-lasthymn', { slug, num, at: Date.now() });
  hymnTune(slug, num, hy).then(u => { const t = $('#tune'); if (!u || !t || !location.hash.startsWith('#/hymn/' + slug + '/' + num)) return; tunePlayer(t, u); });
  $('#hs').onclick = () => share(d.short + ' ' + num + ': ' + hy[1] + '\n\n' + (hy[4].length ? hy[4].map(s => s[1]).join('\n\n') : hy[2]) + '\n\nTrueVine Word', SITE + '/hymns/' + slug + '/' + num);
}

// ── devotionals ─────────────────────────────────────────────
async function pDev(slug) {
  setHead('Devotional', { tab: 'today', actions: '<button class="iconbtn" id="ds" aria-label="Share">' + ICON.share + '</button>' });
  let d = null;
  if (slug === 'today') d = (ls.get('dm-today', {}) || {}).devotional;
  if (!d) { const c = ls.get('dm-dev-' + slug, null); try { d = await getJSON(API + 'devotional/' + encodeURIComponent(slug)); ls.set('dm-dev-' + slug, d); } catch (e) { d = c; } }
  if (!d) { view.innerHTML = '<div class="empty"><b>Can\'t load this devotional</b>Check your internet connection.</div>'; return; }
  markDay();
  view.innerHTML = '<article class="prose"><p class="k">' + esc(niceDate(d.date)) + ' · Daily devotional</p><h1>' + esc(d.title) + '</h1>' + (d.verse ? '<blockquote>' + esc(d.verse) + '<br><b style="font:600 14px var(--sans)">' + esc(d.ref) + ' (KJV)</b></blockquote>' : '') + safeHtml(d.body) + '<p style="margin-top:20px"><a class="btn out small" href="#/devs">More devotionals</a></p></article>';
  $$('.prose a', view).forEach(a => { const href = a.getAttribute('href') || ''; const m = href.match(/^\/([a-z0-9-]+)\/(\d+)(?:\/(\d+))?$/); const b = m && META.books.find(x => x[1].toLowerCase().replace(/\s+/g, '-') === m[1]); a.onclick = e => { e.preventDefault(); if (b) location.hash = '#/read/' + b[0] + '/' + m[2] + (m[3] ? '/' + m[3] : ''); else openWeb(href); }; });
  $('#ds').onclick = () => share(d.title + ' – today\'s devotional on TrueVine Word', d.url);
}
function safeHtml(html) {
  const t = document.createElement('template'); t.innerHTML = html || '';
  t.content.querySelectorAll('script,style,iframe,object,embed,form,img,video,audio').forEach(n => n.remove());
  t.content.querySelectorAll('*').forEach(n => [...n.attributes].forEach(a => { if (!['href', 'class'].includes(a.name) || /^javascript:/i.test(a.value)) n.removeAttribute(a.name); }));
  return t.innerHTML;
}
async function pDevs() {
  setHead('Devotionals', { tab: 'today' });
  let r; try { r = await getJSON(API + 'devotionals?page=1'); ls.set('dm-devs', r); } catch (e) { r = ls.get('dm-devs', null); }
  if (!r || !r.items.length) { view.innerHTML = '<div class="empty"><b>No devotionals yet</b>Connect to the internet to load past devotionals.</div>'; return; }
  view.innerHTML = '<ul class="list">' + r.items.map(d => li('#/dev/' + d.slug, '', d.title, niceDate(d.date) + ' · ' + d.ref)).join('') + '</ul>';
}

// ── My Bible ────────────────────────────────────────────────
function pMy(tab) {
  setHead('My Bible', { tab: 'more' });
  const bm = ls.get('dmb-bm', []), hl = ls.get('dmb-hl', {});
  let h = '<div class="seg"><button data-t="bm"' + (tab === 'bm' ? ' class="on"' : '') + '>Stopped here (' + bm.length + ')</button><button data-t="hl"' + (tab === 'hl' ? ' class="on"' : '') + '>Highlights (' + Object.keys(hl).length + ')</button></div>';
  if (tab === 'bm') h += bm.length ? '<ul class="list">' + bm.map((x, i) => '<li><a href="#/read/' + x.b + '/' + x.c + '/' + x.v + '"><span class="grow"><b>' + esc(refLabel(x.b, x.c, x.v)) + (i === 0 ? ' · latest' : '') + '</b><small>' + new Date(x.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) + '</small></span>' + ICON.chev + '</a></li>').join('') + '</ul>' : '<div class="empty"><b>Nothing saved yet</b>Tap a verse while reading, then “Stopped here”, to find your place later.</div>';
  else { const ks = Object.keys(hl).map(k => k.split('.').map(Number)).sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
    h += ks.length ? '<ul class="list">' + ks.map(k => '<li><a href="#/read/' + k[0] + '/' + k[1] + '/' + k[2] + '"><span class="v h-' + hl[k.join('.')] + '" style="width:14px;height:14px;border-radius:50%;flex:none"></span><span class="grow"><b>' + esc(refLabel(k[0], k[1], k[2])) + '</b></span>' + ICON.chev + '</a></li>').join('') + '</ul>' : '<div class="empty"><b>No highlights yet</b>Tap a verse while reading and pick a colour.</div>'; }
  view.innerHTML = h; $$('.seg button').forEach(b => b.onclick = () => (location.hash = '#/my/' + b.dataset.t));
}

// ── More ────────────────────────────────────────────────────
function pMore() {
  setHead('More', { root: 1, tab: 'more' });
  view.innerHTML = '<ul class="list">' + li('#/church', '⛪', 'Today in church', ls.get('dm-church', '') ? 'Readings and hymns at ' + (ls.get('dm-church-data', {}).church || ls.get('dm-church', '')) : 'Your church\'s readings and hymns') + li('#/my', '🔖', 'My Bible', 'Stopped here and highlights') + li('#/image', '🖼️', 'Verse image maker', 'Pictures for WhatsApp Status') + li('#/devs', '📖', 'Past devotionals', 'Every day, archived') + li('#/versions', '⬇️', 'Bible versions', 'Download for offline reading') + li('#/reminders', '⏰', 'Daily reminder', 'Verse of the day each morning') + li('#/settings', '⚙️', 'Settings', 'Light or dark mode, text size, red letters') + '</ul>'
    + '<h2>On our website</h2><ul class="list">' + [['💬', 'Ask the Bible (AI)', 'Questions answered with Bible verses', '/ask'], ['🙏', 'Prayer wall', 'Share a request, pray for others', '/prayer-wall'], ['✨', 'Testimonies', 'What God has done', '/testimonies'], ['❓', 'Daily Bible quiz', '5 questions and a weekly league', '/quiz'], ['🧒', 'Kids Bible stories', 'With quizzes and memory verses', '/kids'], ['🎭', 'Drama scripts', 'Free for churches to perform', '/drama'], ['👤', 'Bible characters A–Z', 'Who was who in the Bible', '/characters'], ['🏷️', 'Bible verses by topic', 'Healing, fear, love and more', '/topics'], ['🕊️', 'Prayers', 'For every need and season', '/prayers'], ['🤝', 'Counselling', 'Talk to someone', '/counselling']].map(x => li('', x[0], x[1], x[2], 'web:' + x[3])).join('') + '</ul>'
    + '<h2>About</h2><ul class="list">' + li('', '🌱', 'About TrueVine Word', 'Organised by the youth of KHGM Mercy Seat Parish', 'web:/about') + li('', '✉️', 'Contact us', 'Questions, prayer or partnership', 'web:/contact') + li('', '🔒', 'Privacy policy', '', 'web:/privacy') + '<li><button class="li" id="shareApp"><span class="ic">📣</span><span class="grow"><b>Share the app</b><small>Invite family and friends</small></span>' + ICON.chev + '</button></li></ul><p class="muted small" style="text-align:center;margin-top:18px">TrueVine Word · version ' + (window.DM_VERSION || '1.0') + '</p>';
  bindWeb(); $('#shareApp').onclick = () => share('I read the Bible every day with the TrueVine Word app – KJV, Yoruba, Igbo, Hausa, hymns and devotionals, free.', 'https://play.google.com/store/apps/details?id=com.truevineword.app');
}
function pSettings() {
  setHead('Settings', { tab: 'more' });
  view.innerHTML = '<div class="card"><div class="opt"><span>Text size</span><div class="stepper"><button data-f="-1">A−</button><b id="fsv">' + S.fs + '</b><button data-f="1">A+</button></div></div>' + themeSeg() + '<div class="opt"><span>Words of Jesus in red</span><label class="switch"><input type="checkbox" id="rd"' + (S.red ? ' checked' : '') + '><span></span></label></div><div class="opt"><span>Bible version</span><button class="btn small out" id="tv">' + esc(trName(S.t).abbr) + '</button></div></div><p class="reader" style="font-size:var(--fs)">In the beginning was the Word, and the Word was with God, and the Word was God.</p>';
  $$('[data-f]').forEach(x => x.onclick = () => { S.fs = Math.max(15, Math.min(32, S.fs + +x.dataset.f)); $('#fsv').textContent = S.fs; saveSet(); });
  bindTheme(view); $('#rd').onchange = e => { S.red = e.target.checked; saveSet(); };
  $('#tv').onclick = () => pickTranslation(pSettings);
}

// swipe left = next chapter, swipe right = previous (also used by hymns)
function swipeNav(el, prevA, nextA) {
  if (el._sw) { el.removeEventListener('touchstart', el._sw[0]); el.removeEventListener('touchend', el._sw[1]); }
  let x0 = 0, y0 = 0, t0 = 0;
  const st = e => { const t = e.touches[0]; x0 = t.clientX; y0 = t.clientY; t0 = Date.now(); };
  const en = e => {
    const t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0;
    if (Date.now() - t0 > 700 || Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 2 || (window.getSelection && String(window.getSelection()))) return;
    const a = dx < 0 ? nextA : prevA; if (!a) return;
    view.classList.add(dx < 0 ? 'sw-l' : 'sw-r'); haptic(); setTimeout(() => { view.classList.remove('sw-l', 'sw-r'); location.hash = a.getAttribute('href'); }, 120);
  };
  el.addEventListener('touchstart', st, { passive: true }); el.addEventListener('touchend', en, { passive: true }); el._sw = [st, en];
}
function clearSwipe() { if (view._sw) { view.removeEventListener('touchstart', view._sw[0]); view.removeEventListener('touchend', view._sw[1]); view._sw = null; } }

// ── reminders (local notifications, no server needed) ───────
function pReminders() {
  setHead('Daily reminder', { tab: 'more' });
  const R = Object.assign({ on: false, time: '06:00', streak: false, stime: '20:00' }, ls.get('dm-rem', {}));
  view.innerHTML = '<div class="card"><div class="opt"><span><b style="color:var(--ink)">Morning verse</b><br><small class="muted">The verse of the day as a notification</small></span><label class="switch"><input type="checkbox" id="ron"' + (R.on ? ' checked' : '') + '><span></span></label></div><div class="opt"><span>Time</span><input type="time" id="rt" value="' + esc(R.time) + '" class="search" style="width:auto;margin:0;min-height:42px"></div></div><div class="card"><div class="opt"><span><b style="color:var(--ink)">Keep my streak 🔥</b><br><small class="muted">A gentle reminder in the evening, only on days you haven\'t read yet</small></span><label class="switch"><input type="checkbox" id="son"' + (R.streak ? ' checked' : '') + '><span></span></label></div><div class="opt"><span>Time</span><input type="time" id="st" value="' + esc(R.stime) + '" class="search" style="width:auto;margin:0;min-height:42px;padding:0 12px;background-image:none"></div></div><p class="muted small">Reminders are set on your phone, so they work even without data.</p>';
  const save = async () => { R.on = $('#ron').checked; R.time = $('#rt').value || '06:00'; R.streak = $('#son').checked; R.stime = $('#st').value || '20:00'; ls.set('dm-rem', R); const ok = await scheduleReminders(true); if (R.on && ok === false) { $('#ron').checked = false; R.on = false; ls.set('dm-rem', R); toast('Please allow notifications for TrueVine Word in your phone settings'); } else toast(R.on ? 'Reminder set for ' + R.time : 'Reminder off'); };
  $('#ron').onchange = save; $('#rt').onchange = save; $('#son').onchange = save; $('#st').onchange = save;
}
async function scheduleReminders(ask) {
  const LN = plug('LocalNotifications'); if (!LN) return null;
  const R = Object.assign({ on: false, time: '06:00', streak: false, stime: '20:00' }, ls.get('dm-rem', {}));
  try {
    const pend = await LN.getPending(); if (pend.notifications.length) await LN.cancel({ notifications: pend.notifications.map(n => ({ id: n.id })) });
    if (!R.on && !R.streak) return true;
    let perm = await LN.checkPermissions(); if (perm.display !== 'granted' && ask) perm = await LN.requestPermissions(); if (perm.display !== 'granted') return false;
    try { await LN.createChannel({ id: 'daily', name: 'Daily verse', description: 'Verse of the day each morning', importance: 4 }); } catch (e) {}
    const [hh, mm] = R.time.split(':').map(Number), T = ls.get('dm-today', null), list = [], now = new Date();
    const byDate = {}; if (T) { byDate[T.date] = { ref: T.votd.ref, text: T.votd.kjv }; (T.next || []).forEach(n => { byDate[n.date] = n; }); }
    if (R.streak) { const [sh, sm] = R.stime.split(':').map(Number), read = new Set(ls.get('dmb-days', []));
      for (let i = 0; i < 14; i++) { const d = new Date(now); d.setDate(d.getDate() + i); d.setHours(sh, sm, 0, 0); if (d <= now || read.has(ymd(d))) continue; const n = streak();
        list.push({ id: 2000 + i, channelId: 'daily', title: n ? 'Keep your ' + n + '-day streak 🔥' : 'A few minutes with God\'s word?', body: 'You haven\'t read today yet. Open TrueVine Word and read a chapter.', schedule: { at: d, allowWhileIdle: true }, extra: { go: '#/bible' } }); } }
    for (let i = 0; i < 30 && R.on; i++) {
      const d = new Date(now); d.setDate(d.getDate() + i); d.setHours(hh, mm, 0, 0); if (d <= now) continue;
      const v = byDate[ymd(d)];
      list.push({ id: 1000 + i, channelId: 'daily', title: v ? 'Verse of the day · ' + v.ref : 'Your daily word is ready', body: v ? v.text : 'Open today\'s verse and devotional.', largeBody: v ? v.text : undefined, schedule: { at: d, allowWhileIdle: true }, extra: { go: '#/today' } });
    }
    if (list.length) await LN.schedule({ notifications: list });
    return true;
  } catch (e) { console.warn(e); return null; }
}

// ── verse image maker ───────────────────────────────────────
const BGS = [['#1f4d3a', '#0f2a1f', '#f4efe2', '#d9a441'], ['#13213a', '#2c3e70', '#ffffff', '#f2b84b'], ['#f7efe0', '#ead7b5', '#2b2116', '#9a6612'], ['#5b2a86', '#c0507b', '#ffffff', '#ffe1a8'], ['#0f766e', '#134e4a', '#ffffff', '#fde68a'], ['#111111', '#2b2b2b', '#ffffff', '#d9a441']];
async function pImage(text, ref) {
  setHead('Verse image', { tab: 'more' });
  if (!text) { const T = ls.get('dm-today', null); if (T) { text = T.votd.kjv; ref = T.votd.ref + ' (KJV)'; } else { text = await verseText('kjv', 43, 3, 16); ref = 'John 3:16 (KJV)'; } }
  const st = { bg: 0, size: 'story' };
  view.innerHTML = '<div class="canvaswrap"><canvas id="cv"></canvas></div><div class="seg"><button data-s="story" class="on">Status 9:16</button><button data-s="square">Square</button></div><div class="bgs">' + BGS.map((b, i) => '<button data-b="' + i + '" style="background:linear-gradient(135deg,' + b[0] + ',' + b[1] + ')"' + (i ? '' : ' class="on"') + '></button>').join('') + '</div><textarea class="search" id="it">' + esc(text) + '</textarea><input class="search" id="ir" value="' + esc(ref) + '"><div class="row"><button class="btn" id="ish">' + ICON.share.replace('<svg', '<svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"') + ' Share image</button></div>';
  const cv = $('#cv'), draw = () => drawVerse(cv, $('#it').value, $('#ir').value, BGS[st.bg], st.size);
  $$('[data-b]').forEach(b => b.onclick = () => { st.bg = +b.dataset.b; $$('[data-b]').forEach(x => x.classList.toggle('on', x === b)); draw(); });
  $$('[data-s]').forEach(b => b.onclick = () => { st.size = b.dataset.s; $$('[data-s]').forEach(x => x.classList.toggle('on', x === b)); draw(); });
  $('#it').oninput = draw; $('#ir').oninput = draw;
  await document.fonts.ready; draw();
  $('#ish').onclick = () => shareCanvas(cv, $('#ir').value);
}
function drawVerse(cv, text, ref, bg, size) {
  const W = 1080, H = size === 'story' ? 1920 : 1080; cv.width = W; cv.height = H; const x = cv.getContext('2d');
  const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, bg[0]); g.addColorStop(1, bg[1]); x.fillStyle = g; x.fillRect(0, 0, W, H);
  const r = x.createRadialGradient(W * .85, H * .12, 0, W * .85, H * .12, W * .6); r.addColorStop(0, bg[3] + '55'); r.addColorStop(1, bg[3] + '00'); x.fillStyle = r; x.fillRect(0, 0, W, H);
  x.fillStyle = bg[2]; x.textAlign = 'center';
  let fs = 74; const maxW = W - 180; let lines;
  const wrap = f => { x.font = '400 ' + f + 'px Newsreader, Georgia, serif'; const out = []; let cur = ''; ('“' + text.trim() + '”').split(/\s+/).forEach(w => { const t = cur ? cur + ' ' + w : w; if (x.measureText(t).width > maxW && cur) { out.push(cur); cur = w; } else cur = t; }); if (cur) out.push(cur); return out; };
  const room = H - (size === 'story' ? 700 : 360);
  do { lines = wrap(fs); if (lines.length * fs * 1.4 <= room) break; fs -= 4; } while (fs > 34);
  const lh = fs * 1.4, top = (H - lines.length * lh) / 2 - 30 + fs;
  lines.forEach((l, i) => x.fillText(l, W / 2, top + i * lh));
  x.fillStyle = bg[3]; x.font = '600 44px "Inter Tight", system-ui, sans-serif'; x.fillText(ref.trim(), W / 2, top + lines.length * lh + 50);
  x.globalAlpha = .75; x.fillStyle = bg[2]; x.font = '600 32px "Inter Tight", system-ui, sans-serif'; x.fillText('TrueVine Word · truevineword.com', W / 2, H - (size === 'story' ? 160 : 70)); x.globalAlpha = 1;
}
async function shareCanvas(cv, ref) {
  const data = cv.toDataURL('image/png'), FS = plug('Filesystem'), SH = plug('Share');
  if (FS && SH) {
    try { const name = 'daily-manna-' + Date.now() + '.png'; const w = await FS.writeFile({ path: name, data: data.split(',')[1], directory: 'CACHE' }); await SH.share({ title: ref, text: ref + ' – TrueVine Word', files: [w.uri], dialogTitle: 'Share verse image' }); markDay(); return; }
    catch (e) { if (String(e && e.message).match(/cancel/i)) return; }
  }
  try { const blob = await (await fetch(data)).blob(); const file = new File([blob], 'daily-manna.png', { type: 'image/png' }); if (navigator.canShare && navigator.canShare({ files: [file] })) return await navigator.share({ files: [file], text: ref }); } catch (e) { return; }
  const a = document.createElement('a'); a.href = data; a.download = 'daily-manna.png'; a.click();
}

// ── start ───────────────────────────────────────────────────
async function start() {
  applySet(); setTimeout(contBar, 600);
  await meta();
  if (!location.hash) location.hash = '#/today'; else route();
  refreshMeta();
  const App = plug('App');
  if (App) App.addListener('backButton', () => {
    if (!sheetEl.hidden) return closeSheet();
    const r = (location.hash.replace(/^#\/?/, '') || 'today').split('/')[0];
    if (r === 'today') App.exitApp(); else if (TABS[r]) location.hash = '#/today'; else history.back();
  });
  // opened from the home screen widget (truevine://open/#/read/…)
  const openUrl = u => { const m = String(u || '').match(/^truevine:\/\/open\/(#\/.*)$/); if (m) location.hash = m[1]; };
  if (App) { App.getLaunchUrl().then(r => r && openUrl(r.url)).catch(() => {}); App.addListener('appUrlOpen', e => openUrl(e.url)); }
  if (App) App.addListener('resume', () => { const T = ls.get('dm-today', null); if (!T || T.date !== ymd()) { if ((location.hash || '#/today').startsWith('#/today')) route(); } });
  const LN = plug('LocalNotifications');
  if (LN) LN.addListener('localNotificationActionPerformed', a => { const go = a && a.notification && a.notification.extra && a.notification.extra.go; if (go) location.hash = go; });
  scheduleReminders(false);
  const SP = plug('SplashScreen'); if (SP) setTimeout(() => SP.hide().catch(() => {}), 150);
}
start();
})();
