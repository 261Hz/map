/*
 * The sheets "Around you now", "Two phones" and "Try it by a road": what sends by Bluetooth and Wi-Fi close by, seen from above, with distance, way and speed inferred from strength and told with their bounds.
 * The arithmetic is in around-core.js. Nothing is saved, except a recording that the user himself exports. Screen test: tools/ui-tests/around.py.
 * The picture takes anything that has a distance and, where known, a side: {m, az, kind}.
 */
(function (root, make) {
  // In Node, where the tests run, this file is a module; in the app it puts PMHere on the page
  if (typeof module === 'object' && module.exports) module.exports = { make }; else root.PMHere = { make };
})(typeof self !== 'undefined' ? self : this, function (E) {
  'use strict';
  const { t, esc, ST, fmtDist } = E, A = PMAround, B = A.book(), OPEN = ['around', 'twophones', 'roadtest'];
  const S = { tick: 0, seen: 0, quick: false, from: 0, way: [], turn: null, turned: null, all: false, held: true }, P2 = { mine: new Map(), them: new Map(), lag: {}, l: [], from: 0, sent: 0 }, REC = { on: false, log: null, r: null, no: new Map() };
  const KIND = { phone: () => t('Phone', 'טלפון'), computer: () => t('Computer', 'מחשב'), watch: () => t('Watch', 'שעון'), screen: () => t('Screen', 'מסך'), glasses: () => t('Glasses', 'משקפיים'), tag: () => t('Tag', 'תג'), audio: () => t('Headphones or speaker', 'אוזניות או רמקול'), sport: () => t('Sport sensor', 'חיישן ספורט'), bike: () => t('Bicycle sensor', 'חיישן אופניים'), car: () => t('Vehicle', 'כלי רכב') };
  const open = () => OPEN.includes(ST.mapDrawer), moving = () => { const f = ST.fix; return !!f && Date.now() - f.t < 5000 && f.speed > .8; };

  // ---------- listening ----------
  // Bluetooth came: into the list, into the turn, and into the recording
  function hear(l, kind) {
    B.hear(l, kind); if (kind !== 'bt') return; if (S.turn) S.turn.add(E.heading() ?? NaN, l);
    if (REC.on) for (const q of l) { if (!REC.no.has(q.id)) REC.no.set(q.id, REC.no.size + 1); REC.log.l.push([q.t, REC.no.get(q.id), Math.round((Number.isFinite(q.mean) ? q.mean : q.dbm) * 10) / 10]); }
  }
  // While one of these sheets is open the phone listens all the time; twenty seconds after it was closed, as before
  function wake() { S.seen = Date.now(); if (!S.from) S.from = Date.now(); if (S.tick) return; S.tick = setInterval(beat, 1000); beat(); }
  function beat() {
    const now = Date.now(); if (open() || REC.on) S.seen = now; if (now - S.seen > 20000 || !E.listening()) { if (S.quick) { S.quick = false; E.quick(false); } if (now - S.seen > 20000) { clearInterval(S.tick); S.tick = 0; S.from = 0; P2.from = 0; P2.mine.clear(); P2.them.clear(); S.turn = null; B.clear(); } return; }
    if (!S.quick) { S.quick = true; Promise.resolve(E.quick(true)).then(r => { if (r && r.held === false) S.held = false; }); S.from = now; } const f = ST.fix; if (f && !f.suspect && f.acc <= 30 && now - f.t < 3000 && f.t !== S.way[S.way.length - 1]?.t) { S.way.push({ lat: f.lat, lon: f.lon, t: f.t }); while (S.way.length && now - S.way[0].t > 45000) S.way.shift(); }
    if (S.turn && (S.turn.turned() >= 1 && now - S.turnAt > 20000 || now - S.turnAt > 90000)) { const r = S.turn.read(), part = S.turn.turned(); for (const [id, q] of r) B.side(id, q.a, q.err, now); S.turned = { n: r.size, part }; S.turn = null; }
    if (REC.on && now - REC.log.from > 600000) recStop(); if (ST.mapDrawer === 'twophones') both(now); redraw();
  }
  // How far one has come in a straight line since then, by GPS; 0 when it is not known
  const gone = T => { const a = S.way.find(q => q.t >= T), z = S.way[S.way.length - 1]; return a && z && a.t - T < 5000 ? PMRoute.dist(a, z) : 0; };
  const bounds = new Map(); function here() {
    bounds.clear(); for (const e of E.signals()) if (e.d) bounds.set(e.id, e.d.lo != null ? { m: e.d.m, lo: e.d.lo, hi: e.d.hi, guess: e.d.guess } : Number.isFinite(e.d.err) ? { m: e.d.m, lo: Math.max(0, e.d.m - e.d.err), hi: e.d.m + e.d.err, sure: e.d.how === 'measured' } : null);
    return B.now(Date.now(), id => bounds.get(id) || null, gone);
  }

  // ---------- words ----------
  const WAY = { closer: () => t('coming closer', 'מתקרב'), away: () => t('going away', 'מתרחק'), steady: () => t('no clear change', 'ללא שינוי ברור'), along: () => t('moving with you', 'נע איתך') };
  const SIDE = d => { const a = ((d + 360) % 360), i = Math.round(a / 45) % 8; return [t('ahead', 'מלפנים'), t('ahead on the right', 'מלפנים מימין'), t('on the right', 'מימין'), t('behind on the right', 'מאחור מימין'), t('behind', 'מאחור'), t('behind on the left', 'מאחור משמאל'), t('on the left', 'משמאל'), t('ahead on the left', 'מלפנים משמאל')][i]; };
  const nameOf = q => esc(q.name) || (KIND[A.what(q.look)] ? KIND[A.what(q.look)]() : A.MAKER[q.co] ? t(`${A.MAKER[q.co]} device`, `מכשיר ${A.MAKER[q.co]}`) : q.kind === 'wifi' ? t('Wi-Fi with no name', 'Wi-Fi ללא שם') : t('Says nothing about itself', 'אינו מוסר דבר על עצמו'));
  const near = m => fmtDist(m < 10 ? Math.max(1, Math.round(m)) : m), span = (a, b) => `<bdi>${near(a)}</bdi> ${t('to', 'עד')} <bdi>${near(b)}</bdi>`;
  function line(q) {
    const face = E.heading(), side = q.az && face != null ? SIDE(q.az.a - face) : ''; const kind = q.kind === 'wifi' ? 'Wi-Fi' : 'Bluetooth';
    return `<div class="ar-l${q.trend === 'closer' ? ' ar-hot' : ''}"><span><b><bdi>${nameOf(q)}</bdi></b><small>${kind}${q.trend ? `, ${WAY[q.trend]()}` : `, ${t('listening…', 'מאזין…')}`}${q.v ? ` <bdi>${E.speed(q.v.lo)}</bdi> ${t('to', 'עד')} <bdi>${E.speed(q.v.hi)}</bdi>` : ''}${q.busy != null ? `, ${t('connected to it', 'מחוברים אליו')}: <bdi>${q.busy}</bdi>` : ''}${side ? `, ${side} ±<bdi>${Math.round(q.az.err)}°</bdi>` : ''}</small></span><span class="nr-m"><b><bdi>${q.d.sure ? '' : '≈ '}${near(q.d.m)}</bdi></b><small>${span(q.d.lo, q.d.hi)}</small></span></div>`;
  }

  // ---------- the picture from above ----------
  const RINGS = () => (E.feet() ? [10, 30, 100, 300].map(v => v * .3048) : [3, 10, 30, 100]), R0 = 148, rad = m => R0 * Math.min(1, Math.log(1 + Math.max(0, m) / 1.5) / Math.log(1 + 100 / 1.5));
  /*
   * Ahead is up. What has a side is a dot, with an arc as wide as its error; what has none is counted on the ring of its distance, since a dot would claim a side. What comes closer with no side is a thick ring.
   */
  function picture(l) {
    const RING = RINGS(), face = E.heading(), c = 160, X = (a, r) => `${(c + r * Math.sin(a * Math.PI / 180)).toFixed(1)} ${(c - r * Math.cos(a * Math.PI / 180)).toFixed(1)}`; let s = ''; for (const m of RING) s += `<circle class="ar-ring" cx="${c}" cy="${c}" r="${rad(m).toFixed(1)}"/><text class="ar-m" x="${c}" y="${(c + rad(m) - 4).toFixed(1)}">${esc(fmtDist(m))}</text>`;
    const dots = l.filter(q => q.az && face != null), rest = l.filter(q => !(q.az && face != null)); RING.forEach((m, i) => { const n = rest.filter(q => q.d.m <= m && q.d.m > (RING[i - 1] || 0) || i === 3 && q.d.m > m).length, r = (rad(m) + rad(RING[i - 1] || 0)) / 2; if (n) s += `<text class="ar-n" x="${(c + r * .707).toFixed(1)}" y="${(c - r * .707 + 5).toFixed(1)}">${n}</text>`; });
    for (const q of rest.filter(x => x.trend === 'closer').slice(0, 3)) s += `<circle class="ar-come" cx="${c}" cy="${c}" r="${rad(q.d.m).toFixed(1)}"/>`;
    for (const q of dots) { const a = q.az.a - face, r = rad(q.d.m), e = Math.min(85, q.az.err); s += `<path class="ar-arc" d="M${X(a - e, r)}A${r.toFixed(1)} ${r.toFixed(1)} 0 0 1 ${X(a + e, r)}"/><circle class="ar-dot${q.trend === 'closer' ? ' ar-hotdot' : ''}" cx="${X(a, r).split(' ')[0]}" cy="${X(a, r).split(' ')[1]}" r="7"/>`; }
    for (const q of (E.eyes?.() || []).filter(x => x.kind !== 'light' && x.kind !== 'stop')) { const [x, y] = X(q.az, rad(q.d.m)).split(' '); s += `<rect class="ar-seen" x="${x - 6}" y="${y - 8}" width="12" height="16" rx="3"/>`; } // what the camera sees, while it is on
    return `<svg class="ar-pic" viewBox="0 0 320 320" role="img" aria-label="${t('What is around you, seen from above; ahead is up', 'מה שסביבך, במבט מלמעלה; קדימה הוא למעלה')}">${s}<path class="ar-me" d="M${c} ${c - 10} ${c + 7} ${c + 8} ${c} ${c + 4} ${c - 7} ${c + 8}z"/></svg>`;
  }

  // ---------- around you now ----------
  const btn = (a, w, pri) => `<button type="button" ${a}${pri ? ' class="pri"' : ''}>${w}</button>`, acts = (...b) => `<div class="tv-acts">${b.filter(Boolean).join('')}</div>`, late = w => `<p><b class="tv-late">${w}</b></p>`;
  // What stands before all three sheets while nothing is heard
  function notYet() { if (!E.isNative()) return `<p>${t('Only in the Android app.', 'רק ביישום Android.')}</p>`; if (!E.listening()) return `<p>${t('The phone listens for the Bluetooth and Wi-Fi signals that devices around you send anyway. Transmitters that stay in one place are remembered on this phone, to find your position by them. Phones and watches, which change their address, are not.', 'הטלפון מאזין לאותות Bluetooth ו־Wi-Fi שמכשירים סביבך משדרים ממילא. משדרים קבועים נזכרים בטלפון זה, כדי למצוא לפיהם את מיקומך. טלפונים ושעונים, שמחליפים כתובת, אינם נזכרים.')}</p>${acts(btn('data-ar-on="1"', t('Start listening', 'התחלת האזנה'), true))}`; return ''; }
  function live() {
    const l = here(), n = k => l.filter(q => q.kind === k).length, w = k => l.filter(q => q.trend === k).length, move = l.filter(q => q.trend === 'closer' || q.trend === 'away'), still = l.filter(q => !move.includes(q)), most = S.all ? 60 : 8;
    return `<p class="ar-sum"><b><bdi>Bluetooth ${n('bt')}</bdi>, <bdi>Wi-Fi ${n('wifi')}</bdi></b><br>${t('Coming closer', 'מתקרבים')}: <b><bdi>${w('closer')}</bdi></b>. ${t('Going away', 'מתרחקים')}: <b><bdi>${w('away')}</bdi></b>.${w('along') ? ` ${t('Moving with you', 'נעים איתך')}: <b><bdi>${w('along')}</bdi></b>.` : ''}</p>
      ${moving() ? `<p class="small dim">${t('You are moving, so it may be you who comes closer.', 'אתה בתנועה, ולכן ייתכן שאתה הוא המתקרב.')}</p>` : ''}${picture(l)}${move.map(line).join('')}${still.slice(0, most).map(line).join('')}`;
  }
  function turnHtml() {
    if (S.turn) return `<p role="status"><b><bdi>${Math.round(S.turn.turned() * 100)}%</bdi></b> ${t('of the turn', 'מן הסיבוב')}</p>`;
    const r = S.turned; return `${r ? `<p role="status">${r.part < .9 ? `<b class="tv-late">${t('The turn was not whole.', 'הסיבוב לא הושלם.')}</b>` : r.n ? `<b>${t('Sides found', 'צדדים שנמצאו')}: <bdi>${r.n}</bdi></b>` : t('No side stood out.', 'שום צד לא בלט.')}</p>` : ''}`;
  }
  function aroundHtml() {
    wake(); const no = notYet(); if (no) return no; const more = B.size() > 8;
    return `<div id="ar-live">${live()}</div>${acts(more ? btn('data-ar-all="1"', S.all ? t('Show fewer', 'הצג פחות') : t('Show all', 'הצג הכול')) : '')}
      <h4>${t('Which side they are on', 'באיזה צד הם')}</h4><p>${t('Hold the phone upright close to your chest, screen toward you, and turn once about yourself in some 40 seconds. Your body weakens each signal when it is behind you. It works for what stands still, by Bluetooth.', 'החזק את הטלפון זקוף צמוד לחזה, כשהמסך אליך, והסתובב פעם אחת סביב עצמך במשך כ־40 שניות. הגוף מחליש כל אות כשהוא מאחוריך. פועל לגבי מה שעומד במקומו, ב־Bluetooth.')}</p><div id="ar-turn">${turnHtml()}</div>${acts(btn('data-ar-turn="1"', S.turn ? t('Stop', 'עצור') : S.turned ? t('Once more', 'שוב') : t('Begin the turn', 'התחל את הסיבוב'), true))}
      <h4>${t('More exact', 'מדויק יותר')}</h4>${acts(btn('data-ar-go="twophones"', t('Speed with two phones', 'מהירות בשני טלפונים')), btn('data-ar-go="roadtest"', t('Try it by a road', 'ניסוי ליד כביש')))}
      ${late(t('An empty picture does not mean an empty road. Many cars and people send nothing, and one phone alone notices almost no car before it passes.', 'תמונה ריקה אינה אומרת שהדרך ריקה. מכוניות ואנשים רבים אינם משדרים דבר, וטלפון אחד לבדו כמעט אינו מבחין במכונית לפני שהיא חולפת.'))}
      <p class="small dim">${t('Distances are by strength: two in three lie within the bounds. A pocket or a wall makes a sender look farther. Speed is that toward you or away. The numbers on the rings are senders whose side is not known.', 'המרחקים הם לפי עוצמה: שניים מכל שלושה נמצאים בתוך הטווח. כיס או קיר גורמים למשדר להיראות רחוק יותר. המהירות היא אליך או ממך. המספרים על הטבעות הם משדרים שצדם אינו ידוע.')}</p>${S.held ? `<p class="small dim">${t('Android looks for Wi-Fi only four times in two minutes, too seldom to tell who comes closer. In Android’s Developer options, turn off “Wi-Fi scan throttling”, and it is looked for every four seconds while this page is open.', 'Android סורק Wi-Fi רק ארבע פעמים בשתי דקות, מעט מכדי לומר מי מתקרב. באפשרויות המפתחים של Android, כבה את „ויסות סריקת Wi-Fi”, והסריקה תיעשה כל ארבע שניות כל עוד דף זה פתוח.')}</p>` : ''}`;
  }

  // ---------- two phones ----------
  // Every two seconds: one's own strongest moments to the others, and what came from them laid beside one's own
  function both(now) {
    if (!E.sharing() || !E.listening()) return; if (!P2.from) P2.from = now;
    for (const id of B.ids()) { const l = B.series(id).filter(q => q[0] >= P2.from), p = A.peak(l, { from: Math.max(P2.from, now - 40000), to: now }); if (p && now - p.t < 60000) P2.mine.set(A.short(id), { t: Math.round(p.t), err: Math.round(p.err), name: nameOf({ ...(B.now(now).find(q => q.id === id) || { name: '' }) }) }); } for (const [h, q] of P2.mine) if (now - q.t > 90000) P2.mine.delete(h);
    if (now - P2.sent > 2000) { P2.sent = now; const lag = {}; for (const [id, q] of P2.them) if (q.d.length) lag[id] = Math.min(...q.d.map(x => x[1])); E.send({ k: 'pk', pk: [...P2.mine].filter(([, q]) => now - q.t < 60000).sort((a, b) => b[1].t - a[1].t).slice(0, 12).map(([h, q]) => [h, q.t, q.err]), lag }); }
    for (const [id, o] of P2.them) { if (now - o.at > 20000) { P2.them.delete(id); continue; } const c = clockOf(o), me = place(), he = E.group().find(q => q.id === id); if (!c || !me || !he || now - he.at > 30000) continue;
      for (const [h, T, err] of o.pk) { const m = P2.mine.get(h); if (!m) continue; const r = A.past({ t: m.t, err: m.err }, { t: T - c.off, err }, me, he, c.err); if (!r) continue; const was = P2.l.find(q => q.h === h && Math.abs(q.t - m.t) < 10000), e = { h, t: m.t, name: m.name, r }; if (was) Object.assign(was, e); else { P2.l.unshift(e); P2.l.length = Math.min(P2.l.length, 12); } } }
  }
  const clockOf = o => A.clocks(o.d.length ? Math.min(...o.d.map(x => x[1])) : NaN, o.lag);
  const place = () => { const f = ST.fix; return f && !f.suspect && Date.now() - f.t < 20000 ? { lat: f.lat, lon: f.lon, acc: f.acc } : null; };
  // A packet of another phone. Everything in it is checked: it comes from outside
  function packet(m, now) {
    if (m?.k !== 'pk' || typeof m.id !== 'string' || m.id === E.me() || !Number.isFinite(m.t)) return; const id = m.id.slice(0, 24), o = P2.them.get(id) || { d: [], pk: [], lag: NaN }; o.at = now; o.d.push([now, now - m.t]); o.d = o.d.filter(x => now - x[0] < 60000); const l = m.lag && typeof m.lag === 'object' ? m.lag[E.me()] : NaN; o.lag = Number.isFinite(l) ? l : NaN;
    o.pk = (Array.isArray(m.pk) ? m.pk : []).slice(0, 12).filter(q => Array.isArray(q) && typeof q[0] === 'string' && q[0].length < 10 && Number.isFinite(q[1]) && q[2] >= 0 && q[2] < 60000); P2.them.set(id, o);
  }
  function twoLive() {
    const me = place(), l = E.group().filter(q => P2.them.has(q.id)); const st = !l.length ? late(t('No other phone has this page open yet.', 'אין עדיין טלפון אחר שדף זה פתוח בו.')) : l.map(q => { const c = clockOf(P2.them.get(q.id)), d = me ? PMRoute.dist(me, q) : null, off = me ? Math.hypot(me.acc || 0, q.acc || 0) : 0; return `<p><b><bdi>${esc(q.name)}</bdi></b>: ${d == null ? t('this phone has no live position', 'לטלפון זה אין מיקום חי') : `<bdi>${fmtDist(d)}</bdi> ±<bdi>${fmtDist(off)}</bdi>`}${d != null && (d < 15 || d < 2 * off) ? `<br><b class="tv-late">${t('Too close together. Stand farther apart.', 'קרובים מדי. התרחקו זה מזה.')}</b>` : ''}${c ? `<br><small class="dim">${t('clocks agree within', 'השעונים תואמים עד כדי')} <bdi>${Math.round(c.err)} ms</bdi></small>` : ''}</p>`; }).join('');
    return `${st}${P2.l.length ? P2.l.map(q => `<div class="ar-l"><span><b><bdi>${q.name}</bdi></b><small><bdi>${E.clock(q.t)}</bdi>${q.r.close ? '' : `, ${t('toward', 'לכיוון')} <bdi>${esc(E.dir(q.r.az))}</bdi>`}</small></span><span class="nr-m">${q.r.close ? `<small>${t('too quick to tell', 'מהיר מכדי לומר')}</small>` : `<b><bdi>${E.speed(q.r.v)}</bdi></b><small><bdi>${E.speed(q.r.lo)}</bdi> ${t('to', 'עד')} <bdi>${E.speed(Math.min(q.r.hi, 90))}</bdi></small>`}</span></div>`).join('') : l.length ? `<p>${t('Nothing has passed both phones yet.', 'דבר עוד לא עבר ליד שני הטלפונים.')}</p>` : ''}`;
  }
  function twoHtml() {
    wake(); const no = notYet(); if (no) return no; const how = `<p>${t('Put two phones of your group along the road, some 60 m (200 ft) apart, with this page open on both. Each device that passes is strongest at one phone and then at the other, which gives its speed and its way.', 'הנח שני טלפונים של הקבוצה לאורך הכביש, כ־60 מ׳ זה מזה, כשדף זה פתוח בשניהם. כל מכשיר שעובר חזק ביותר ליד טלפון אחד ואחר כך ליד השני, ומכאן מהירותו וכיוונו.')}</p>`;
    if (!E.sharing()) return `${how}${late(t('First both phones share with the same group.', 'תחילה שני הטלפונים משתפים עם אותה קבוצה.'))}${acts(btn('data-ar-go="team"', t('Share with a group', 'שיתוף עם קבוצה'), true))}`;
    return `${how}<div id="ar-two">${twoLive()}</div><p class="small dim">${t('In a trial on a computer some seven of ten senders at 29 km/h (18 mph) were caught, and under half at 50 km/h (31 mph). Cars that send nothing are not seen. Between the phones goes a short number for each device, closed with the word of the group, and never its address.', 'בניסוי במחשב נקלטו כשבעה מכל עשרה משדרים ב־29 קמ״ש, ופחות ממחצית ב־50 קמ״ש. מכוניות שאינן משדרות אינן נראות. בין הטלפונים עובר מספר קצר לכל מכשיר, מוצפן במילת הקבוצה, ולעולם לא כתובתו.')}</p>`;
  }

  // ---------- try it by a road ----------
  const recStart = () => { Object.assign(REC, { on: true, r: null, log: { from: Date.now(), to: 0, l: [], marks: [] } }); REC.no.clear(); };
  function recStop() { REC.on = false; REC.log.to = Date.now(); REC.r = A.study(REC.log); REC.no.clear(); if (ST.mapDrawer === 'roadtest') E.render(); }
  const recLive = () => { const s = Math.round((Date.now() - REC.log.from) / 1000), n = k => REC.log.marks.filter(m => m.k === k).length; return `<p role="status"><b><bdi>${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}</bdi></b><br>${t('Devices heard', 'מכשירים שנקלטו')}: <bdi>${REC.no.size}</bdi>. ${t('Cars', 'מכוניות')}: <bdi>${n('car')}</bdi>. ${t('People', 'אנשים')}: <bdi>${n('walk')}</bdi>.</p>`; };
  function recHtml() {
    wake(); const no = notYet(); if (no) return no; if (REC.on) return `<div id="ar-rec">${recLive()}</div><div class="ar-two">${btn('data-ar-mark="car"', t('A car passes', 'מכונית עוברת'), true)}${btn('data-ar-mark="walk"', t('A person passes', 'אדם עובר'), true)}</div><p>${t('Tap at the moment when it is closest to you.', 'הקש ברגע שבו הוא הקרוב ביותר אליך.')}</p>${acts(btn('data-ar-stop="1"', t('Stop and show the result', 'עצור והצג תוצאה')))}`;
    const r = REC.r, row = (n, q) => (q.n ? `<div class="ar-l"><span><b>${n}</b><small>${t('had a signal as it passed', 'שידרו בעת המעבר')}: <bdi>${q.heard}</bdi> / <bdi>${q.n}</bdi></small></span><span class="nr-m"><b><bdi>${q.caught}</bdi> / <bdi>${q.n}</bdi></b><small>${t('noticed before', 'הובחנו לפני כן')}${q.lead != null ? `, <bdi>${Math.round(q.lead)} ${t('s', 'שנ׳')}</bdi>` : ''}</small></span></div>` : '');
    return `<p>${t('Does it work on your road? Stand still beside it for five to ten minutes. The phone writes down how strong each device is, and you tap as each car or person passes. Then you see how many were noticed before they came.', 'האם זה עובד בכביש שלך? עמוד לידו בלי לזוז חמש עד עשר דקות. הטלפון רושם את עוצמתו של כל מכשיר, ואתה מקיש בכל פעם שמכונית או אדם עוברים. אחר כך תראה כמה הובחנו לפני שהגיעו.')}</p>${r ? `<h4>${t('What came of it', 'התוצאה')}</h4>${r.n ? row(t('Cars', 'מכוניות'), r.by.car) + row(t('People', 'אנשים'), r.by.walk) : `<p>${t('You marked nothing.', 'לא סימנת דבר.')}</p>`}<p>${t('False calls', 'התרעות שווא')}: <b><bdi>${r.wrong}</bdi></b> ${t('in', 'תוך')} <bdi>${Math.max(1, Math.round(r.min))}</bdi> ${t('min', 'דק׳')}. ${t('Devices heard', 'מכשירים שנקלטו')}: <bdi>${r.senders}</bdi>.</p>` : ''}${acts(btn('data-ar-rec="1"', r ? t('Record again', 'הקלט שוב') : t('Start recording', 'התחל הקלטה'), true), r ? btn('data-ar-csv="1"', t('Save as a table (CSV)', 'שמור כטבלה (CSV)')) : '')}<p class="small dim">${t('In the table each device has only a number in order, no address and no name.', 'בטבלה לכל מכשיר יש רק מספר סידורי, בלי כתובת ובלי שם.')}</p>`;
  }
  // The table: time in seconds from the start, and a strength or a mark in each line
  const csv = L => ['seconds,device,dbm,mark', ...[...L.l.map(q => [q[0], `${q[1]},${q[2]},`]), ...L.marks.map(m => [m.t, `,,${m.k}`])].sort((a, b) => a[0] - b[0]).map(q => `${((q[0] - L.from) / 1000).toFixed(1)},${q[1]}`)].join('\n');

  // Only the parts that change are written anew, so that a finger finds its button
  function redraw() {
    for (const [id, f] of [['ar-live', live], ['ar-turn', turnHtml], ['ar-two', twoLive], ['ar-rec', () => (REC.on ? recLive() : '')]]) { const e = document.getElementById(id); if (!e) continue; const v = f(); if (e._h !== v) { e._h = v; e.innerHTML = v; } }
    const b = document.querySelector('[data-ar-turn]'), w = S.turn ? t('Stop', 'עצור') : S.turned ? t('Once more', 'שוב') : t('Begin the turn', 'התחל את הסיבוב'); if (b && b.textContent !== w) b.textContent = w;
  }
  function bind(el) {
    if (!open()) return; const on = (k, f) => el.querySelectorAll(`[data-ar-${k}]`).forEach(b => { b.onclick = () => f(b.getAttribute(`data-ar-${k}`)); });
    on('on', () => E.listen()); on('all', () => { S.all = !S.all; E.render(); }); on('go', k => { ST.mapDrawer = k; E.render(); }); on('turn', () => { if (S.turn) S.turn = null; else { E.compass?.(); S.turn = A.turn(); S.turnAt = Date.now(); S.turned = null; } redraw(); });
    on('rec', () => { recStart(); E.render(); }); on('stop', recStop); on('mark', k => { REC.log.marks.push({ t: Date.now(), k }); try { navigator.vibrate?.(30); } catch (e) { /* no motor */ } redraw(); }); on('csv', () => E.file('around.csv', 'text/csv', csv(REC.log)));
  }
  return { SHEETS: { around: [() => t('Around you now', 'סביבך עכשיו'), aroundHtml], twophones: [() => t('Speed with two phones', 'מהירות בשני טלפונים'), twoHtml], roadtest: [() => t('Try it by a road', 'ניסוי ליד כביש'), recHtml] }, bind, hear, packet, state: { S, P2, REC, B } };
});
