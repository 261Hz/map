/*
 * The sheet "Inside a building": the plan of a floor on the map, rooms by their number or name, and the floor by the barometer. The arithmetic is in indoor-core.js. Screen test: tools/ui-tests/indoor.py.
 */
(function (root, make) {
  // In Node, where the tests run, this file is a module; in the app it puts PMInside on the page
  if (typeof module === 'object' && module.exports) module.exports = { make }; else root.PMInside = { make };
})(typeof self !== 'undefined' ? self : this, function (E) {
  'use strict';
  const { t, esc, ST, fmtDist } = E, S = { q: null, box: '', at: 0, busy: false, err: false, f: null, word: '', set: E.load('pm-floor', []), p: null, tick: 0, pick: null };
  const KIND = { room: () => t('Room', 'חדר'), hall: () => t('Corridor', 'מסדרון'), area: () => t('Area', 'שטח'), steps: () => t('Stairs', 'מדרגות'), lift: () => t('Elevator', 'מעלית'), door: () => t('Door', 'דלת'), in: () => t('Entrance', 'כניסה'), wall: () => '' };
  const num = v => String(Math.round(v * 100) / 100), again = () => { if (ST.mapDrawer === 'inside') E.render(); E.draw(); };
  // The plan of what stands about the middle of the map: a box rounded outward, and the last eight stay on the phone for use with no signal
  async function plan(force) {
    const c = E.center(), r = .004, b = [Math.floor((c.lat - .001) / r) * r, Math.floor((c.lon - .0015) / r) * r, Math.ceil((c.lat + .001) / r) * r, Math.ceil((c.lon + .0015) / r) * r].map(v => +v.toFixed(3)), key = b.join(); if (S.busy || S.box === key && !force && !(S.err && Date.now() - S.at > 60000)) return; S.busy = true; S.err = false; S.box = key; S.at = Date.now();
    try { const kept = await E.store.get('indoor').catch(() => null) || []; let hit = kept.find(q => q.key === key && (Date.now() - q.at < 30 * 864e5 || globalThis.navigator?.onLine === false)); if (!hit || force) { hit = { key, at: Date.now(), q: PMIndoor.read(await E.things(PMIndoor.query(b))) }; await E.store.set('indoor', [hit, ...kept.filter(q => q.key !== key)].slice(0, 8)).catch(() => {}); } S.q = hit.q; if (S.f == null || !S.q.floors.includes(S.f)) S.f = S.q.floors.includes(0) ? 0 : S.q.floors[0] ?? null; } catch (e) { S.err = true; S.q = null; } S.busy = false; again();
  }
  // The floor now, by the pressure since the last floor that was named
  const here = () => (S.q && S.p ? PMIndoor.floor(S.set, S.p, Date.now(), PMIndoor.storey(S.q.houses, E.center()), S.q.floors) : S.p ? PMIndoor.floor(S.set, S.p, Date.now()) : null);
  // While the sheet is open the barometer is read every four seconds
  function beat() { if (S.tick) return; const read = async () => { if (ST.mapDrawer !== 'inside') { clearInterval(S.tick); S.tick = 0; return; } const p = await E.pressure(); if (!(p > 0)) return; const was = here()?.f; S.p = S.p ? S.p + (p - S.p) * .5 : p; const e = document.getElementById('in-now'); if (e) e.innerHTML = nowHtml(); const f = here()?.f; if (f != null && f !== was && was !== undefined && S.q?.floors.includes(f)) { S.f = f; again(); } }; S.tick = setInterval(read, 4000); S.tick.unref?.(); read(); }
  function nowHtml() {
    if (!S.p) return `<p>${t('This phone gives no air pressure, so it cannot tell the floor.', 'הטלפון אינו מוסר לחץ אוויר, ולכן אינו יכול לומר את הקומה.')}</p>`; const q = here(); if (!q) return `<p>${t('Choose the floor that you are on and press the button: from then on the barometer follows you up and down.', 'בחר את הקומה שבה אתה נמצא ולחץ על הכפתור: מאז הברומטר עוקב אחריך למעלה ולמטה.')}</p>`;
    const far = `<bdi>${q.up >= 0 ? '+' : '−'}${E.height(Math.abs(q.up))}</bdi>`; return `<p>${q.f != null ? `${t('You are on floor', 'אתה בקומה')} <b class="in-f"><bdi>${num(q.f)}</bdi></b>${q.rough ? ` ${t('or between it and the next', 'או בינה לבין הבאה')}` : ''}, ` : ''}${far} ${t('since floor', 'מאז קומה')} <bdi>${num(S.set[S.set.length - 1].f)}</bdi>.${q.f == null ? ` ${t('How high a floor is here is not known: name one more floor when you are on it, and it is measured.', 'גובה הקומה כאן אינו ידוע: ציין קומה נוספת כשתהיה בה, והוא יימדד.')}` : ''}${q.old > 1800000 ? ` <b class="tv-late">${t('Set over half an hour ago: the weather may have moved it. Set it again.', 'נקבע לפני יותר מחצי שעה: מזג האוויר אולי הזיז אותו. קבע שוב.')}</b>` : ''}</p>`;
  }
  const row = p => `<div class="tv-place"><span><b><bdi>${esc(p.name || p.what || KIND[p.k]())}</bdi></b><small>${[p.name && p.what ? esc(p.what) : '', p.at.length ? `${t('floor', 'קומה')} <bdi>${p.at.map(num).join(', ')}</bdi>` : t('floor not recorded', 'הקומה לא נרשמה')].filter(Boolean).join(', ')}</small></span><button type="button" data-in-show="${p.id}">${t('Show', 'הצג')}</button></div>`;
  // The rooms that fit the word, or nothing while none is typed
  const found = () => { const l = S.q ? PMIndoor.look(S.q.parts, S.word) : []; return S.word.trim() ? l.length ? l.slice(0, 12).map(row).join('') : `<p role="status">${t('No room here has that number or name on the map.', 'אין כאן במפה חדר במספר או בשם הזה.')}</p>` : ''; };
  function html() {
    setTimeout(() => { plan(); beat(); }, 0); const q = S.q, has = q?.parts.some(p => p.k !== 'in'), fl = q?.floors || [];
    return `${S.busy ? `<p class="small dim">${t('Reading the plan…', 'קורא את התוכנית…')}</p>` : ''}${S.err ? `<p><b class="tv-late">${t('The plan did not come, and none is kept for this place.', 'התוכנית לא הגיעה, ואין שמורה למקום הזה.')}</b></p>` : ''}
      ${q && !has && !S.busy ? `<p>${t('No one has drawn the inside of a building here in OpenStreetMap. Stations, malls, universities and hospitals often have it. You can lay a photographed plan over the map instead, under Files.', 'איש לא שרטט כאן ב־OpenStreetMap את פנים הבניין. לתחנות, קניונים, אוניברסיטאות ובתי חולים יש לעיתים קרובות. אפשר להניח על המפה צילום של תוכנית, תחת קבצים.')}</p><div class="tv-acts"><button type="button" data-tv-drawer="files">${t('Files', 'קבצים')}</button></div>` : ''}
      ${has ? `<div class="tr-look" role="search"><input id="in-word" type="search" enterkeyhint="search" autocomplete="off" aria-label="${t('Find a room', 'חיפוש חדר')}" placeholder="${t('Room number or name', 'מספר חדר או שם')}" value="${esc(S.word)}"></div><div id="in-found">${found()}</div>` : ''}
      ${fl.length ? `<h4>${t('Floor', 'קומה')}</h4><div class="fd-chips in-fl" role="group" aria-label="${t('Floor', 'קומה')}">${[...fl].reverse().map(f => `<button type="button" data-in-f="${f}" aria-pressed="${f === S.f}"><bdi>${num(f)}</bdi></button>`).join('')}</div>` : `<div class="tv-flds"><label class="tv-fld"><span>${t('Floor', 'קומה')}</span><input id="in-fn" type="number" step="1" inputmode="numeric" dir="ltr" value="${S.f ?? 0}"></label></div>`}
      <div id="in-now">${nowHtml()}</div>${S.p ? `<div class="tv-acts"><button type="button" class="pri" id="in-set">${t('I am on this floor', 'אני בקומה הזאת')}</button></div>` : ''}
      <p class="small dim">${t('Plans: OpenStreetMap contributors. The phone cannot tell which room you are in: the GPS is not good enough inside. Floor numbers are as the map has them; 0 is usually the ground floor.', 'תוכניות: תורמי OpenStreetMap. הטלפון אינו יכול לומר באיזה חדר אתה: ה־GPS אינו מדויק דיו בפנים. מספרי הקומות הם כבמפה; 0 היא לרוב קומת הקרקע.')}</p>`;
  }
  const FILL = { room: 'rgba(240,239,234,.9)', hall: 'rgba(255,214,120,.55)', area: 'rgba(190,210,230,.6)', steps: 'rgba(120,200,160,.85)' };
  // The plan of the chosen floor, while the sheet is open
  function draw(g, toPx, w, h, pill) {
    if (ST.mapDrawer !== 'inside' || !S.q || ST.zoom < 15) return; const on = S.q.parts.filter(p => p.k === 'in' || p.at.includes(S.f)), xy = r => r.map(p => toPx(p.lat, p.lon)), path = l => { g.beginPath(); l.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); }; g.save(); g.lineJoin = 'round'; g.setLineDash([]);
    for (const k of ['area', 'hall', 'room', 'steps']) for (const p of on) if (p.k === k) for (const r of p.g) { const l = xy(r); if (l.length < 3) continue; path(l); g.fillStyle = p.id === S.pick ? '#ffd60a' : FILL[k]; g.fill(); g.strokeStyle = '#3a3a37'; g.lineWidth = 1.2; g.stroke(); }
    for (const p of on) if (p.k === 'wall') for (const r of p.g) { path(xy(r)); g.strokeStyle = '#0e0e0d'; g.lineWidth = 3; g.stroke(); }
    for (const p of on) if (/^(lift|door|in)$/.test(p.k)) { const [x, y] = toPx(p.lat, p.lon); g.fillStyle = { lift: '#1f77d0', door: '#8a8780', in: '#17743a' }[p.k]; g.strokeStyle = '#ffffff'; g.lineWidth = 2; const a = p.k === 'door' ? 3 : 6; g.beginPath(); g.rect(x - a, y - a, 2 * a, 2 * a); g.fill(); g.stroke(); }
    // names, where there is room for them
    const put = []; g.font = '600 12px Inter,"Noto Sans Hebrew",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; for (const p of [...on].sort((a, b) => (b.id === S.pick) - (a.id === S.pick))) { const s = p.name || p.what; if (!s || p.k === 'wall') continue; const [x, y] = toPx(p.lat, p.lon), wide = g.measureText(s).width + 8; if (x < 0 || y < 0 || x > w || y > h || p.id !== S.pick && p.g[0].length > 2 && Math.max(...xy(p.g[0]).map(q => q[0])) - Math.min(...xy(p.g[0]).map(q => q[0])) < wide * .8 || put.some(q => Math.abs(q[0] - x) < (q[2] + wide) / 2 && Math.abs(q[1] - y) < 16)) continue; put.push([x, y, wide]); g.lineWidth = 3; g.strokeStyle = '#ffffff'; g.strokeText(s, x, y); g.fillStyle = '#0e0e0d'; g.fillText(s, x, y); } g.restore();
  }
  function bind(el) {
    const show = () => el.querySelectorAll('[data-in-show]').forEach(b => { b.onclick = () => { const p = S.q.parts.find(q => q.id === b.dataset.inShow); if (!p) return; S.pick = p.id; if (p.at.length && !p.at.includes(S.f)) S.f = p.at[0]; E.look(p); }; }), q = el.querySelector('#in-word'); show();
    if (q) q.oninput = () => { S.word = q.value; const d = el.querySelector('#in-found'); d.innerHTML = found(); show(); };
    el.querySelectorAll('[data-in-f]').forEach(b => { b.onclick = () => { S.f = +b.dataset.inF; again(); }; }); const n = el.querySelector('#in-fn'); if (n) n.oninput = () => { S.f = Math.round(+n.value) || 0; };
    const set = el.querySelector('#in-set'); if (set) set.onclick = () => { if (!S.p) return; S.f ??= 0; S.set = [...S.set.filter(x => Date.now() - x.t < 7200000), { f: S.f, p: S.p, t: Date.now() }].slice(-6); E.save('pm-floor', S.set); again(); };
  }
  return { SHEETS: { inside: [() => t('Inside a building', 'בתוך בניין'), html] }, bind, draw, state: S };
});
