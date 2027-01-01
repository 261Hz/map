/*
 * The sheets Over open ground (ways where nothing is mapped, each by its character, carrying someone out, flat ground for a helicopter), Leave the car, and Message for rescuers.
 * No way is called the best. The numbers are in src/terrain-core.js. Screen test: tools/ui-tests/ground2.py.
 */
(function (root, make) {
  // In Node, where the tests run, this file is a module; in the app it puts PMGroundUI on the page
  if (typeof module === 'object' && module.exports) module.exports = { make };
  else root.PMGroundUI = { make };
})(typeof self !== 'undefined' ? self : this, function (E) {
  'use strict';
  // The words, and small pieces of the sheets: a button, a row of buttons, a warning, a note
  const { t, esc, ST, fmtDist } = E, btn = (a, s, pri) => `<button type="button" ${pri ? 'class="pri" ' : ''}${a}>${s}</button>`, acts = (...b) => `<div class="tv-acts">${b.filter(Boolean).join('')}</div>`, late = s => `<p role="status"><b class="tv-late">${s}</b></p>`, note = s => `<p class="small dim">${s}</p>`;
  // Draws the sheet again, if it is the one that is open
  const again = k => { if (ST.mapDrawer === k) E.render(); };
  // What each character is called, what it means, and its color
  const KIND = { plain: [() => t('Direct', 'ישיר'), () => t('by the time it takes on foot', 'לפי זמן ההליכה'), '#1f77d0'], climb: [() => t('Little climbing', 'מעט עליות'), () => t('goes round hills', 'עוקף גבעות'), '#d96b00'], gentle: [() => t('Gentle slopes', 'שיפועים מתונים'), () => t('nothing over 15°', 'שום דבר מעל 15°'), '#2c9c4b'], hidden: [() => t('Out of sight', 'מחוץ לקו הראייה'), () => t('of the point you marked', 'של הנקודה שסימנת'), '#8a4fd0'], carry: [() => t('Carrying someone', 'נשיאת אדם'), () => t('nothing over 14°, and off the sides of slopes', 'שום דבר מעל 14°, והרחק מצדי מדרונות'), '#c2185b'] };
  // SHUT: places marked as blocked. G: the goal, the point to stay hidden from, the ways found, flat ground. C: the places to leave a car
  const SHUT = E.load('pm-shut', []), G = { to: null, eye: null, l: null, flat: null, busy: false, err: '', show: '', land: null }, C = { to: null, l: null, busy: false, err: '' };

  // Fetches heights and lines for a box: {h, ways, miss: whether the lines did not come}
  async function fetchLand(b) {
    const P = []; for (let y = 0; y <= 1.001; y += 1 / Math.ceil((b[2] - b[0]) * 111 / .9)) for (let x = 0; x <= 1.001; x += 1 / Math.ceil((b[3] - b[1]) * 85 / .9)) P.push({ lat: b[0] + (b[2] - b[0]) * y, lon: b[1] + (b[3] - b[1]) * x });
    const [h, ways] = await Promise.all([E.host().heights(P, 200), E.host().osm(b.map((v, i) => (i < 2 ? Math.floor(v * 100) : Math.ceil(v * 100)) / 100), b).catch(() => null)]); return { h, ways: ways || [], miss: !ways };
  }
  // Works out a way of every character
  async function work() {
    if (G.busy || !G.to) return; const a = E.spot(), b = G.to, m = PMRoute.dist(a, b); Object.assign(G, { l: null, flat: null, err: '', show: '' }); if (m > 12000) { G.err = t(`That is ${fmtDist(m)} away. Over open ground it reaches ${fmtDist(12000)}.`, `המרחק ${fmtDist(m)}. בשטח פתוח אפשר לחשב עד ${fmtDist(12000)}.`); return again('ground'); } if (m < 30) { G.err = t('You are there.', 'הגעת.'); return again('ground'); }
    G.busy = true; again('ground'); try {
      const box = PMTerrain.box(a, b), q = await fetchLand(box), L = PMTerrain.land(box, q.h, q.ways, { shut: SHUT, eye: G.eye }); G.miss = q.miss; G.land = L; const l = [];
      for (const k of Object.keys(KIND)) { if (k === 'hidden' && !G.eye) continue; await new Promise(r => setTimeout(r)); const w = k === 'carry' ? PMTerrain.way(L, b, a, k) : PMTerrain.way(L, a, b, k); if (k === 'carry' && w.line) w.line.reverse(); const twin = w.line && l.find(x => x.line && Math.abs(x.m - w.m) < 15 && Math.abs(x.up - w.up) < 3); if (twin) twin.also.push(k); else l.push({ k, also: [], ...w }); }
      G.l = l; G.flat = PMTerrain.flats(L, b); if (l.every(w => w.why)) G.err = l[0].why === 'end' ? t('One end lies in water, on a blocked place, or where heights are missing.', 'קצה אחד נמצא במים, במקום חסום או היכן שחסרים גבהים.') : t('No way was found: water, cliffs or steep ground lie across.', 'לא נמצאה דרך: מים, מצוקים או מדרון תלול חוסמים.'); else { G.show = l.find(w => w.line).k; if (ST.mapDrawer === 'ground') E.see(l.find(w => w.line).line); }
    } catch (e) { G.err = t('The heights did not come. Save this area ahead to have them with no signal.', 'הגבהים לא הגיעו. שמור את האזור מראש כדי שיהיו גם ללא רשת.'); } G.busy = false; again('ground'); E.draw();
  }
  // The sheet
  function groundHtml() {
    if (!G.to) return `<p>${t('Hold a finger on the map where you want to go, and press “Over open ground”.', 'החזק אצבע במפה במקום שאליו תרצה להגיע, ולחץ ״בשטח פתוח״.')}</p>`;
    const row = w => `<div class="tv-help"><span><b><i class="fd-dot" style="background:${KIND[w.k][2]}"></i>${[w.k, ...w.also].map(k => KIND[k][0]()).join(', ')}</b><small>${w.why ? t('no such way', 'אין דרך כזאת') : `${KIND[w.k][1]()}<br><bdi>${fmtDist(w.m)}</bdi>, ${E.min(w.sec)}, ${t('up', 'עלייה')} <bdi>${E.alt(w.up)}</bdi>, ${t('down', 'ירידה')} <bdi>${E.alt(w.down)}</bdi>, ${t('steepest', 'השיפוע המרבי')} <bdi>${Math.round(w.top)}°</bdi>${w.open != null ? `, ${t(`in sight ${Math.round(w.open * 100)} of 100`, `גלוי לעין ${Math.round(w.open * 100)} מתוך 100`)}` : ''}`}</small></span>${w.why ? '' : btn(`data-gu-show="${w.k}" aria-pressed="${G.show === w.k}"`, t('Show', 'הצג')) + btn(`data-gu-take="${w.k}"`, t('Take', 'קח'))}</div>`;
    return `<p>${t('From where you are to the point you chose, where no path is mapped.', 'מהמקום שלך אל הנקודה שבחרת, היכן שאין שביל במפה.')}</p>${G.busy ? `<p role="status">${t('Reading the ground…', 'קורא את פני השטח…')}</p>` : ''}${G.err ? late(G.err) : ''}${G.l ? `${G.miss ? late(t('Water and paths did not come: only the slopes are counted.', 'מים ושבילים לא הגיעו: רק השיפועים נחשבו.')) : ''}${G.land.holes > .02 ? late(t('Some heights are missing. Nothing leads through there.', 'חלק מהגבהים חסרים. שום דרך אינה עוברת שם.')) : ''}${G.l.map(row).join('')}` : ''}
      ${acts(btn('id="gu-again"', t('Work it out again from here', 'חשב מחדש מכאן')), SHUT.length ? btn('id="gu-open"', t(`Forget ${SHUT.length} blocked places`, `שכח ${SHUT.length} מקומות חסומים`)) : '', G.eye ? btn('id="gu-eye"', t('Forget the point to hide from', 'שכח את הנקודה להסתתר ממנה')) : '')}
      ${G.flat ? `<h4>${t('Flat ground near the goal', 'שטח מישורי ליד היעד')}</h4>${G.flat.length ? G.flat.map((q, i) => `<div class="tv-place"><span><b><bdi>${E.alt(q.wide)}</bdi> ${t('across', 'רוחב')}, <bdi>${q.tilt.toFixed(0)}°</bdi></b><small><bdi>${fmtDist(q.m)} ${E.cardinal(PMRoute.bearing(G.to, q))}</bdi> ${t('of the goal', 'מהיעד')}</small></span>${btn(`data-gu-flat="${i}"`, t('Show', 'הצג'))}</div>`).join('') : `<p>${t('None was found here.', 'לא נמצא כאן.')}</p>`}${note(t('By the heights alone. Trees, wires and soft ground are not known: a pilot decides where to land.', 'לפי הגבהים בלבד. עצים, חוטים וקרקע רכה אינם ידועים: הטייס מחליט היכן לנחות.'))}` : ''}
      ${note(t('By slope, mapped water, cliffs and paths. Fences, thickets, mud and private land are not counted: look before each step. Met a wall? Hold a finger on it, press “Blocked here”, and it is worked out again.', 'לפי שיפוע, מים, מצוקים ושבילים שבמפה. גדרות, סבך, בוץ ושטח פרטי אינם נחשבים: הסתכל לפני כל צעד. נתקלת בקיר? החזק עליו אצבע, לחץ ״חסום כאן״, והדרך תחושב מחדש.'))}`;
  }
  // From the card of a point: go there, keep out of its sight, or mark it as blocked
  const go = p => { G.to = { lat: p.lat, lon: p.lon }; ST.pick = null; ST.mapDrawer = 'ground'; E.render(); work(); };
  // The point to stay out of sight of
  const hide = p => { G.eye = { lat: p.lat, lon: p.lon }; ST.pick = null; if (G.to) { ST.mapDrawer = 'ground'; E.render(); work(); } else { E.say(t('Now choose where to go.', 'כעת בחר לאן ללכת.')); E.render(); } };
  // A place that turned out to be blocked
  const block = p => { SHUT.push({ lat: p.lat, lon: p.lon, r: 25 }); E.save('pm-shut', SHUT); ST.pick = null; if (G.to) { ST.mapDrawer = 'ground'; E.render(); work(); } else E.render(); };

  // ---------- leave the car ----------
  async function look() {
    if (C.busy || !C.to) return; Object.assign(C, { busy: true, l: null, err: '' }); again('leave'); const g = C.to, a = E.spot();
    try {
      const b = PMFind.around(g, 1500), ways = await E.host().osm(b, b), l = PMTerrain.stops(ways, g); if (!l.length) C.err = t('No road that a path joins to this point is on the map, within about a mile.', 'אין במפה כביש ששביל מחבר אותו לנקודה הזאת, בתוך כקילומטר וחצי.');
      else { let net = null; if (PMRoute.dist(a, g) > 300) try { net = PMDrive.net(await E.host().roads([a, l[0]])); } catch (e) { C.err = t('The roads to there did not come: only the walk is known.', 'הכבישים לשם לא הגיעו: רק ההליכה ידועה.'); } for (const q of l) { const r = net && PMDrive.route(net, a, q, 400); q.sec = r ? r.sec : null; q.far = r ? r.m : null; q.foot = (q.walk - q.steps) / 1.25 + q.steps / .5; } C.l = l.sort((x, y) => (x.sec ?? 9e9) + x.foot - (y.sec ?? 9e9) - y.foot).slice(0, 4); if (ST.mapDrawer === 'leave') E.see([...C.l[0].line, g]); }
    } catch (e) { C.err = t('The paths near this point did not come.', 'השבילים ליד נקודה זו לא הגיעו.'); } C.busy = false; again('leave'); E.draw();
  }
  // From the card of a point
  const leave = p => { C.to = { lat: p.lat, lon: p.lon, name: p.name }; ST.pick = null; ST.mapDrawer = 'leave'; E.render(); look(); };
  // The sheet
  const leaveHtml = () => `<p>${t('Where a car can stop, and the way from there by foot. Looked for from the goal outward, so that a wall or a river between them counts.', 'היכן רכב יכול לעצור, והדרך משם ברגל. מחושב מן היעד החוצה, כך שקיר או נהר ביניהם נחשבים.')}</p>${C.busy ? `<p role="status">${t('Looking…', 'מחפש…')}</p>` : ''}${C.err ? late(C.err) : ''}
      ${(C.l || []).map((q, i) => `<div class="tv-place"><span><b><i class="fd-dot" style="background:#ffd60a"></i>${i + 1}. <bdi>${esc(q.road || t('A road with no name', 'כביש ללא שם'))}</bdi></b><small>${q.sec != null ? `${t('drive', 'נסיעה')} ${E.min(q.sec)}, ` : ''}${t('then walk', 'ואז הליכה')} <bdi>${fmtDist(q.walk)}</bdi>, ${E.min(q.foot)}${q.steps > 3 ? `, ${t('of it on steps', 'מתוכם במדרגות')} <bdi>${fmtDist(q.steps)}</bdi>` : ''}${q.tight ? `, ${t('narrowest', 'הצר ביותר')} <bdi>${q.tight} m</bdi>` : ''}</small></span>${btn(`data-gu-drive="${i}"`, t('Drive there', 'נסיעה לשם'))}${btn(`data-gu-walk="${i}"`, t('Walk from there', 'הליכה משם'))}</div>`).join('')}
      ${note(t('Widths are told only where the map has them. Someone who knows the place can wait at the road and lead on.', 'רוחב נמסר רק היכן שהוא רשום במפה. מי שמכיר את המקום יכול לחכות ליד הכביש ולהוביל.'))}`;

  // On the map: the ways, the shown one last, blocked places, flat ground and the places to stop
  function draw(g, toPx, w, h) {
    const line = (l, c, lw) => { const q = l.map(p => toPx(p.lat, p.lon)); for (const [k, W] of [['#0e0e0d', lw + 3], [c, lw]]) { g.strokeStyle = k; g.lineWidth = W; g.beginPath(); q.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); } }, disc = (p, c, r) => { const [x, y] = toPx(p.lat, p.lon); g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = c; g.strokeStyle = '#0e0e0d'; g.lineWidth = 2.5; g.fill(); g.stroke(); return [x, y]; }; g.save(); g.setLineDash([]); g.lineJoin = 'round';
    if (ST.mapDrawer === 'ground' || ST.mapDrawer === 'leave') { if (ST.mapDrawer === 'ground' && G.l) { for (const q of [...G.l].sort((a, b) => (a.k === G.show) - (b.k === G.show))) if (q.line) { g.globalAlpha = q.k === G.show ? 1 : .55; line(q.line, KIND[q.k][2], q.k === G.show ? 5 : 3); } g.globalAlpha = 1; for (const q of G.flat || []) disc(q, '#8fe388', 6); } if (ST.mapDrawer === 'leave') (C.l || []).forEach((q, i) => { line(q.line, '#ffd60a', i ? 2.5 : 4); const [x, y] = disc(q, '#ffd60a', 7); E.pill(g, String(i + 1), x, y - 18, w, h); }); }
    if (G.eye) { const [x, y] = disc(G.eye, '#8a4fd0', 7); E.pill(g, t('Hide from here', 'להסתתר מכאן'), x, y - 18, w, h); }
    for (const q of SHUT) { const [x, y] = toPx(q.lat, q.lon); for (const [c, lw] of [['#0e0e0d', 6], ['#ff3b30', 3]]) { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.moveTo(x - 7, y - 7); g.lineTo(x + 7, y + 7); g.moveTo(x + 7, y - 7); g.lineTo(x - 7, y + 7); g.stroke(); } } g.restore();
  }
  // What the buttons do
  function bind(el) {
    const on = (q, f) => { const b = el.querySelector(q); if (b) b.onclick = f; }, all = (q, f) => el.querySelectorAll(q).forEach(b => { b.onclick = () => f(b); }), of = k => G.l.find(w => w.k === k);
    all('[data-gu-show]', b => { G.show = b.dataset.guShow; E.render(); }); all('[data-gu-take]', b => E.follow(of(b.dataset.guTake).line)); all('[data-gu-flat]', b => E.show({ ...G.flat[b.dataset.guFlat], name: t('Flat ground', 'שטח מישורי') })); on('#gu-again', work); on('#gu-open', () => { SHUT.length = 0; E.save('pm-shut', SHUT); work(); }); on('#gu-eye', () => { G.eye = null; work(); });
    el.querySelectorAll('[data-gu-tell]').forEach(b => { b.oninput = () => { R[b.dataset.guTell] = b.value; el.querySelector('#gu-msg').textContent = message(); }; }); on('#gu-en', () => { R.en = !R.en; E.render(); }); on('#gu-send', () => E.share(message()));
    all('[data-gu-drive]', b => E.drive(C.l[b.dataset.guDrive])); all('[data-gu-walk]', b => E.follow(C.l[b.dataset.guWalk].line));
  }
  // ---------- what to tell the rescuers ----------
  const R = { n: '1', hurt: '', land: '', need: '', bat: null, en: !E.he() };
  // The message: what every rescue service can read, with no app and no link. In English when that is asked for
  function message() {
    const s = E.spot(), T = (en, he) => (R.en ? en : he), age = s.t ? Math.round((Date.now() - s.t) / 6e4) : null, g = E.grid(s);
    return [T('EMERGENCY. I need help.', 'חירום. אני זקוק לעזרה.'), `${T('Position (WGS84)', 'מיקום (WGS84)')}: ${s.lat.toFixed(5)}, ${s.lon.toFixed(5)}`, g ? `MGRS / USNG: ${g}` : '', [Number.isFinite(s.alt) && s.alt ? `${T('height', 'גובה')} ${Math.round(s.alt)} m` : '', s.acc ? `${T('error up to', 'טעות עד')} ${Math.round(s.acc)} m` : '', age > 2 ? T(`measured ${age} min ago`, `נמדד לפני ${age} דק׳`) : ''].filter(Boolean).join(', '), `${T('People', 'אנשים')}: ${R.n || '?'}`, R.hurt ? `${T('Injured', 'פצועים')}: ${R.hurt}` : '', R.need ? `${T('Needed', 'נחוץ')}: ${R.need}` : '', R.land ? `${T('What is around', 'מה בסביבה')}: ${R.land}` : '', `${T('Time', 'שעה')}: ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC${R.bat != null ? `, ${T('phone battery', 'סוללת הטלפון')} ${R.bat}%` : ''}`].filter(Boolean).join('\n');
  }
  // The sheet
  function tellHtml() {
    if (R.bat == null) globalThis.navigator?.getBattery?.().then(b => { R.bat = Math.round(b.level * 100); const p = document.getElementById('gu-msg'); if (p) p.textContent = message(); }, () => {});
    const f = (k, n, ph) => `<label class="tv-fld" style="grid-column:1/-1"><span>${n}</span><input data-gu-tell="${k}" autocomplete="off" value="${esc(R[k])}" placeholder="${esc(ph)}"></label>`;
    return `<p>${t('Calling comes first. Send this when a call does not go through, or read it out.', 'קודם מתקשרים. שלח את זה כששיחה אינה עוברת, או הקרא.')}</p><div class="tv-flds">${f('n', t('How many people', 'כמה אנשים'), '2')}${f('hurt', t('Who is hurt and how', 'מי פצוע ואיך'), t('one, broken leg, awake', 'אחד, רגל שבורה, בהכרה'))}${f('need', t('What you need', 'מה נחוץ'), t('cannot walk, no water', 'לא יכול ללכת, אין מים'))}${f('land', t('What a searcher would see', 'מה יראה מי שמחפש'), t('west bank of the stream, red tent', 'הגדה המערבית של הנחל, אוהל אדום'))}</div>
      <button type="button" class="tv-sw" id="gu-en" aria-pressed="${R.en}"><span>${t('In English', 'באנגלית')}</span><i></i></button><pre id="gu-msg" class="fd-msg" dir="${R.en ? 'ltr' : 'auto'}">${esc(message())}</pre>${acts(btn('id="gu-send"', t('Send or copy', 'שלח או העתק'), true), btn('data-tv-drawer="help"', t('Whom to call', 'למי להתקשר')))}
      ${note(t('Not every emergency number takes text messages. A text often goes out where a call does not. Save the battery: lower the screen and close what you do not need, but leave the phone on so that it can be reached.', 'לא כל מספר חירום מקבל הודעות. הודעה יוצאת לעתים היכן ששיחה אינה עוברת. חסוך בסוללה: הנמך את הבהירות וסגור מה שאינו נחוץ, אך השאר את הטלפון דלוק כדי שיהיה אפשר להשיג אותך.'))}`;
  }
  // The sheets and their titles
  const SHEETS = { tell: [() => t('Message for rescuers', 'הודעה למחלצים'), tellHtml], ground: [() => t('Over open ground', 'בשטח פתוח'), groundHtml], leave: [() => t('Leave the car', 'היכן להשאיר את הרכב'), leaveHtml] };
  return { SHEETS, bind, draw, go, hide, block, leave, fetchLand, state: { G, C, SHUT } };
});
