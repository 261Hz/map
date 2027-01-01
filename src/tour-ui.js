/*
 * The sheets "Pass and avoid" and "Three routes".
 * Pass and avoid: the places a route goes by, found by their kind or name, each with what it adds to the way; areas and streets it keeps out of; the order.
 * Three routes: a primary one, an alternate and a backup, kept on the phone and drawn beside one another; on the way one goes over to another of them from where one is.
 * The reckoning is in tour-core.js. Screen test: tools/ui-tests/tour.py.
 */
(function (root, make) {
  // In Node, where the tests run, this file is a module; in the app it puts PMTourUI on the page
  if (typeof module === 'object' && module.exports) module.exports = { make };
  else root.PMTourUI = { make };
})(typeof self !== 'undefined' ? self : this, function (E) {
  'use strict';
  const { t, esc, ST, PL, fmtDist, fmtMin } = E, LS = 'pm-travel-three', LS_SET = 'pm-travel-tour';
  // Small pieces of the sheets
  const btn = (a, s, pri) => `<button type="button" ${pri ? 'class="pri" ' : ''}${a}>${s}</button>`, acts = (...b) => `<div class="tv-acts">${b.filter(Boolean).join('')}</div>`, late = s => `<p role="status"><b class="tv-late">${s}</b></p>`, note = s => `<p class="small dim">${s}</p>`;
  const sel = (id, now, l) => `<select id="${id}">${l.map(([v, w]) => `<option value="${v}"${String(v) === String(now) ? ' selected' : ''}>${w}</option>`).join('')}</select>`, fld = (name, input) => `<label class="tv-fld"><span>${name}</span>${input}</label>`;
  // Q: what is looked for (a kind, or a word), how near one wants to pass, how far from the way to look, what came. draw: the corners of an area that is being drawn; tap: a street is to be tapped
  const Q = Object.assign({ kind: '', word: '', near: 100, wide: 3000, past: [] }, E.load(LS_SET, {}), { l: null, busy: false, err: '', est: '', turn: 0, draw: null, tap: false, say: '' });
  // The distances to choose from, round in the units that the user reads, in meters; and of these the one nearest to what was chosen
  const NEAR = () => (E.us() ? [100, 200, 300, 600, 1500].map(f => f * .3048) : [30, 50, 100, 200, 500]), WIDE = () => (E.us() ? [.3, .5, 2, 5].map(m => m * 1609.344) : [500, 1000, 3000, 10000]), pick = (l, v) => l.reduce((a, x) => (Math.abs(x - v) < Math.abs(a - v) ? x : a), l[0]);
  const keepQ = () => E.save(LS_SET, { kind: Q.kind, word: Q.word, near: Q.near, wide: Q.wide, past: Q.past });
  const again = () => { if (ST.mapDrawer === 'tour' || ST.mapDrawer === 'three') E.render(); else E.draw(); };
  // The points that the user set, without those that a way put between them
  const mine = () => PL.pts.filter(p => !p.auto), avoid = () => PL.avoid || [], KINDS = PMFind.THINGS;
  const word = T => t(T.en, T.he, globalThis.PM_AR?.[T.en]), kindNow = () => { const w = Q.word.trim(), T = KINDS.find(q => q.id === Q.kind); return T && word(T) === w ? T : w ? KINDS.find(q => word(q).toLowerCase() === w.toLowerCase()) || { word: w } : null; };
  // The kinds that the typed letters may mean: those that begin with them first. With nothing typed, the kinds looked for lately.
  const guess = () => { const w = Q.word.trim().toLowerCase(), names = T => [word(T), T.en, T.he].map(x => x.toLowerCase()); if (!w) return Q.past.map(id => KINDS.find(T => T.id === id)).filter(Boolean); return KINDS.map(T => ({ T, k: Math.min(...names(T).map(x => (x.startsWith(w) ? 0 : x.split(/[ ,]+/).some(y => y.startsWith(w)) ? 1 : x.includes(w) ? 2 : 9))) })).filter(q => q.k < 9).sort((a, b) => a.k - b.k).slice(0, 6).map(q => q.T); };
  const tipsHtml = () => { const w = Q.word.trim(), l = guess(), T = kindNow(); return `${l.map(q => `<button type="button" data-tr-k="${q.id}" aria-pressed="${T === q}">${esc(word(q))}</button>`).join('')}${w && T?.word ? `<button type="button" data-tr-k="">${t('Named', 'בשם')} “<bdi>${esc(w)}</bdi>”</button>` : ''}`; };
  // What a place is called: its name, or its kind
  const called = p => p.name || p.kind || t('Place', 'מקום');
  // The route is worked out anew from the points the user set
  function renew(pts) { PL.pts = pts.map(p => ({ lat: p.lat, lon: p.lon, ...(p.pass ? { pass: p.pass } : {}) })); PL.alts = null; PL.G = null; E.changed(); }

  // ---------- the roads, for what a place adds ----------
  // The net round some points, and the quickest or shortest way in it: {m, sec}. Without one, the engine on the phone; without that, the straight line, and it says so
  async function measurer(pts) {
    const shut = PMTour.shut(avoid()); try {
      if (E.byCar()) { const D = await E.roads(pts), G = PMDrive.net(D, shut); return { how: 'net', nodes: PMTour.stops(G.segs.filter(s => !/^motorway/.test(s[2].t.highway))), far: async (a, b) => { const r = PMDrive.route(G, a, b); return r && { m: r.m, sec: r.sec }; } }; }
      const ways = await E.osm(PMRoute.box(pts, 500)), G = PMRoute.net(ways, shut); return { how: 'net', nodes: PMTour.stops(G.segs), far: async (a, b) => { const r = PMRoute.route(G, a, b, 150); return r && { m: r.m, sec: null }; } };
    } catch (e) { /* no roads: too far, or no signal */ }
    if (await E.phone(pts)) return { how: 'phone', nodes: null, far: async (a, b) => { const w = await E.quick([a, b]).catch(() => null); return w && { m: w.m, sec: w.sec }; } };
    return { how: 'line', nodes: null, far: async (a, b) => ({ m: PMRoute.dist(a, b), sec: null }) };
  }
  // Without a net the point of the outline by which the straight way grows least; the engine finds the road beside it
  const edge = (q, a, b) => { let best = null; for (const g of q.shape) for (const [lat, lon] of g) { const p = { lat, lon }, more = PMRoute.dist(a, p) + PMRoute.dist(p, b); if (!best || more < best.more) best = { ...p, more, d: 0 }; } return best; };
  // Looks for places of the kind near the way, and reckons for the nearest of them what each adds
  async function find() {
    const T = kindNow(), pts = mine(), me = ++Q.turn, old = () => me !== Q.turn; Q.err = ''; Q.l = null; Q.est = ''; if (pts.length < 2 || !T) return again(); if (T.id) { Q.kind = T.id; Q.past = [T.id, ...Q.past.filter(x => x !== T.id)].slice(0, 5); } keepQ(); Q.busy = true; again();
    const line = E.line(), b = PMFind.boxOf(line.length > 1 ? line : pts, Q.wide).map(v => +v.toFixed(3)), kind = T.word ? '' : word(T); let l = null;
    if (PMRoute.boxKm2(b) > 20000) { Q.busy = false; Q.err = t('The way is too long to look along all of it. Look nearer to it, or set a point between.', 'הדרך ארוכה מכדי לחפש לכל אורכה. חפש קרוב יותר אליה, או הוסף נקודה ביניים.'); return again(); }
    try { const kept = await E.landmarks(b, PMRoute.boxOfPoints(line.length > 1 ? line : pts)); Q.part = !!kept?.part; if (kept) l = kept.l.filter(p => PMTour.fits(T, p.tags)); else if (globalThis.navigator?.onLine === false) throw new Error('off'); else l = PMTour.places(await E.things(PMTour.ask(T, b)), T); } catch (e) { if (old()) return; Q.busy = false; Q.err = e.message === 'off' ? t('No internet, and no saved area holds this route. Save an area while there is a signal; its landmarks are then here.', 'אין אינטרנט, ואין אזור שמור שמכיל את הדרך. שמור אזור כשיש קליטה, וציוני הדרך שלו יהיו כאן.') : t('OpenStreetMap did not answer. Try again in a minute.', 'OpenStreetMap לא ענה. נסה שוב בעוד דקה.'); return again(); }
    if (old()) return; const full = l.length >= PMTour.MOST, legs = PL.order === 'mine' ? [pts.length - 2] : pts.slice(1).map((_, i) => i), rough = q => Math.min(...legs.map(i => PMRoute.dist(pts[i], q) + PMRoute.dist(q, pts[i + 1]) - PMRoute.dist(pts[i], pts[i + 1])));
    const all = line.length > 1 ? line : pts; l = l.map(q => ({ ...q, rough: rough(q), off: PMTour.gapAt(all.reduce((m, p) => (PMRoute.dist(p, q) < PMRoute.dist(m, q) ? p : m), all[0]), q) })).filter(q => q.off <= Q.wide && !pts.some(p => p.pass?.key === q.key)).sort((x, y) => x.rough - y.rough); const few = l.slice(0, 8);
    const M = few.length ? await measurer([...pts, ...few]) : null; if (old()) return; const plain = [];
    for (const q of few) {
      let best = null; for (const i of legs) { const a = pts[i], z = pts[i + 1], s = M.nodes ? PMTour.spot(M.nodes, q, Q.near, a, z) : edge(q, a, z); if (!s) continue; plain[i] ??= await M.far(a, z); const u = await M.far(a, s), v = u && await M.far(s, z); if (old()) return; if (!v || !plain[i]) continue; const m = u.m + v.m - plain[i].m, sec = u.sec != null && v.sec != null ? u.sec + v.sec - plain[i].sec : null, by = sec ?? m; if (!best || by < best.by) best = { by, m: Math.max(0, m), sec: sec == null ? null : Math.max(0, sec), leg: i, at: { lat: +s.lat.toFixed(6), lon: +s.lon.toFixed(6) } }; }
      q.kind = kind || ''; q.add = best;
    }
    Q.busy = false; Q.est = M?.how || ''; Q.full = full; Q.rest = Math.max(0, l.length - few.length); Q.l = few.sort((x, y) => (x.add?.by ?? 1e12) - (y.add?.by ?? 1e12)); const seen = Q.l.filter(q => q.add); if (seen.length) E.fit([...all, ...seen.flatMap(q => q.shape.flat().map(x => ({ lat: x[0], lon: x[1] })))]); again(); globalThis.document?.getElementById('tr-find')?.scrollIntoView({ block: 'start' }); // what was found stands under the button
  }
  // Puts a place into the route, where it adds least, or last when the user keeps his own order
  async function pass(q) {
    const pts = mine().map(p => ({ ...p })), i = q.add?.leg ?? pts.length - 2; pts.splice(i + 1, 0, { ...(q.add?.at || { lat: q.lat, lon: q.lon }), pass: { key: q.key, name: q.name, kind: q.kind || '', near: Q.near, shape: q.shape, ring: q.ring, lat: q.lat, lon: q.lon } }); Q.l = null; renew(pts); if (PL.order !== 'mine' && pts.length > 3) await sort(); again();
  }
  // The points between start and end in the order by which the whole is shortest
  async function sort() {
    const pts = mine(), n = pts.length; if (n < 4) return; if (n > 12) { Q.say = t('More than ten places: put them in order yourself.', 'יותר מעשרה מקומות: סדר אותם בעצמך.'); return again(); } const me = ++Q.turn; Q.busy = true; Q.say = ''; again();
    const M = await measurer(pts), cost = pts.map(() => new Array(n).fill(0)); let line = M.how === 'line' || n > 7 && M.how === 'phone'; for (let i = 0; i < n - 1; i++) for (let j = 1; j < n; j++) if (i !== j) { const r = line ? { m: PMRoute.dist(pts[i], pts[j]) } : await M.far(pts[i], pts[j]); cost[i][j] = r ? r.sec ?? r.m : Infinity; if (me !== Q.turn) return; }
    Q.busy = false; const o = PMTour.order(cost); if (!o) Q.say = t('Not all of these places can be reached by road from one another.', 'לא ניתן להגיע בדרך מכל אחד מהמקומות האלה לאחר.'); else if (o.some((k, i) => k !== i + 1)) renew([pts[0], ...o.map(k => pts[k]), pts[n - 1]]); if (o && line) Q.say = t('In order by straight lines, since the roads did not come.', 'מסודר לפי קווים ישרים, כי הדרכים לא התקבלו.'); again();
  }

  // ---------- to stay out of ----------
  // Adds something to avoid, or takes one away
  function bar(q) { PL.avoid = [...avoid(), { id: `v${Date.now().toString(36)}`, ...q }]; Q.draw = null; Q.tap = false; ST.mapDrawer = 'tour'; if (PL.pts.length > 1) renew(mine()); else { PL.G = null; E.keep(); } E.render(); }
  function unbar(id) { PL.avoid = avoid().filter(q => q.id !== id); if (PL.pts.length > 1) renew(mine()); else { PL.G = null; E.keep(); } E.render(); }
  // Keeps the route away from places that were found: out of the ground they hold, or, when they are small, so far away as was chosen. A street is left out along its length and may be crossed.
  function shun(l) {
    const roads = l.filter(q => q.tags?.highway), rest = l.filter(q => !q.tags?.highway), polys = rest.map(q => {
      const P = PMRoute.plane(q), r = Math.max(...q.shape.flat().map(x => Math.hypot(...P.to({ lat: x[0], lon: x[1] })))); return { name: called(q), kind: 'place', near: Q.near, polys: q.ring && r > 150 ? q.shape : [Array.from({ length: 16 }, (_, i) => P.from([Math.sin(i * Math.PI / 8) * (r + Q.near), Math.cos(i * Math.PI / 8) * (r + Q.near)])).map(p => [+p.lat.toFixed(6), +p.lon.toFixed(6)])] }; });
    if (polys.length) { polys.slice(0, -1).forEach((q, i) => { PL.avoid = [...avoid(), { id: `v${Date.now().toString(36)}${i}`, ...q }]; }); bar(polys[polys.length - 1]); }
    if (roads.length) { const g = roads[0].shape[0], m = g[g.length >> 1]; street({ lat: m[0], lon: m[1] }); }
  }
  // A closed road by its line as a road department gave it: three squares of 30 m on it, since that line lies some meters beside the map's own. Crossing it elsewhere stays allowed.
  function keepOff(name, pts) { const l = pts.length > 1 ? PMRoute.sample(pts, 20) : pts, at = [...new Set([.25, .5, .75].map(u => l[Math.min(l.length - 1, Math.floor(l.length * u))]))]; bar({ name, kind: 'street', polys: at.map(c => { const P = PMRoute.plane(c); return [[-15, -15], [15, -15], [15, 15], [-15, 15]].map(x => P.from(x)).map(p => [+p.lat.toFixed(6), +p.lon.toFixed(6)]); }) }); }
  // A street by a point on it
  async function street(p) {
    Q.tap = false; Q.say = ''; Q.busy = true; ST.mapDrawer = 'tour'; ST.pick = null; E.render(); let ways = null; try { ways = await E.osm(PMRoute.box([p], 2000)); } catch (e) { /* told below */ } Q.busy = false; const s = ways && PMTour.street(ways, p);
    if (!s) { Q.say = ways ? t('No road within 40 m of that point.', 'אין דרך במרחק 40 מ׳ מהנקודה.') : t('The roads did not come. Try again with a signal.', 'הדרכים לא התקבלו. נסה שוב כשיש קליטה.'); return E.render(); } bar({ ...s, name: s.name || t('a road with no name', 'דרך ללא שם') });
  }
  // The map was touched: a corner of an area, or a street. true when it was meant for this
  function touch(lat, lon) { if (Q.draw) { Q.draw.push([+lat.toFixed(6), +lon.toFixed(6)]); E.render(); return true; } if (Q.tap) { street({ lat, lon }); return true; } return false; }
  const busy = () => !!Q.draw || Q.tap;
  // The strip under the map while the map is touched for this
  function dock() {
    return `<p class="tv-planline" role="status">${Q.tap ? t('Tap the street to keep out of', 'הקש על הרחוב שיש להימנע ממנו') : Q.draw.length < 3 ? t('Tap the corners of the area, one after the other', 'הקש על פינות השטח, זו אחר זו') : t(`${Q.draw.length} corners. Tap more, or press Done`, `${Q.draw.length} פינות. הקש עוד, או לחץ סיום`)}</p>${acts(btn('data-tr-stop="1"', t('Cancel', 'ביטול')), Q.draw ? btn(`data-tr-back="1"${Q.draw.length ? '' : ' disabled'}`, t('Undo', 'בטל')) : '', Q.draw ? btn(`data-tr-done="1"${Q.draw.length > 2 ? '' : ' disabled'}`, t('Done', 'סיום'), true) : '')}`;
  }
  // What the route does though it was told not to, in words; '' when it keeps the rules
  function warn() {
    if (PL.pts.length < 2 || PL.busy) return ''; const line = E.line(), l = PMTour.broken(line, avoid()).map(n => t(`goes through what you avoid: ${esc(n)}`, `עובר במה שביקשת להימנע ממנו: ${esc(n)}`)); for (const p of mine()) if (p.pass) { const g = PMTour.gap(line, p.pass); if (g.d > p.pass.near + 10) l.push(t(`passes ${fmtDist(g.d)} from ${esc(called(p.pass))}`, `עובר במרחק ${fmtDist(g.d)} מ${esc(called(p.pass))}`)); } return l.join(', ');
  }

  // ---------- the sheet Pass and avoid ----------
  function tourHtml() {
    const pts = mine(), n = pts.length, line = E.line(), mid = pts.slice(1, -1);
    if (n < 2) return `<p>${t('Set a start and an end first. Then choose what the route passes and what it keeps out of.', 'סמן תחילה התחלה וסוף. לאחר מכן בחר במה הדרך עוברת וממה היא נמנעת.')}</p>${acts(btn('data-tv-plan="1"', t('Draw a route', 'ציור דרך'), true))}${avoidHtml()}`;
    const row = (p, i) => { const g = p.pass && !PL.busy ? PMTour.gap(line, p.pass) : null, far = g && g.d > p.pass.near + 10; return `<div class="tv-place"><span><b>${i + 1}. <bdi>${esc(p.pass ? called(p.pass) : t('A point you set', 'נקודה שסימנת'))}</bdi></b><small>${[p.pass?.name && p.pass.kind ? esc(p.pass.kind) : '', g ? `${far ? '<b class="tv-late">' : ''}${g.d < 5 ? t('right beside it', 'ממש לידו') : t(`passes ${fmtDist(g.d)} from it`, `עובר במרחק ${fmtDist(g.d)} ממנו`)}${far ? '</b>' : ''}` : ''].filter(Boolean).join(', ')}</small></span>${btn(`data-tr-up="${i}" aria-label="${t('Earlier', 'מוקדם יותר')}"${i ? '' : ' disabled'}`, '↑')}${btn(`data-tr-down="${i}" aria-label="${t('Later', 'מאוחר יותר')}"${i < mid.length - 1 ? '' : ' disabled'}`, '↓')}${btn(`data-tr-off="${i}"`, t('Remove', 'הסר'))}</div>`; };
    const r = PL.r, bad = warn();
    return `<p><b><bdi>${r ? fmtDist(r.m) : '…'}</bdi></b>${r ? `, <bdi>${fmtMin(r.sec)}</bdi>` : ''}${PL.busy ? ` ${t('working it out…', 'מחשב…')}` : ''}${bad ? ` <b class="tv-late">${bad}</b>` : ''}</p>
      <div class="tr-look" role="search"><input id="tr-word" type="search" enterkeyhint="search" autocomplete="off" aria-label="${t('What to pass or avoid', 'במה לעבור או ממה להימנע')}" placeholder="${t('A kind, a name or a street', 'סוג, שם או רחוב')}" value="${esc(Q.word)}">${btn(`id="tr-find" class="pri"${Q.busy ? ' disabled' : ''}`, Q.busy ? t('Looking…', 'מחפש…') : t('Find', 'חיפוש'))}</div><div class="fd-chips" id="tr-tips">${tipsHtml()}</div>
      ${Q.err ? late(Q.err) : ''}
      ${Q.l ? Q.l.length ? Q.l.map(foundHtml).join('') + `${Q.l.length > 1 && !Q.l.some(q => q.tags?.highway) ? acts(btn('data-tr-shunall="1"', t(`Avoid all ${Q.l.length}`, `להימנע מכל ה־${Q.l.length}`))) : ''}${Q.est === 'line' ? late(t('The roads did not come, so the added length is by straight lines.', 'הדרכים לא התקבלו, ולכן התוספת היא לפי קווים ישרים.')) : ''}${Q.part ? note(t('With no signal only the saved area was looked through.', 'ללא רשת נבדק רק האזור השמור.')) : ''}${Q.rest ? note(t(`${Q.rest} more are farther off and are not shown.`, `${Q.rest} נוספים רחוקים יותר ואינם מוצגים.`)) : ''}${Q.full ? note(t('There may be more than came. Look nearer to the route to get them all.', 'ייתכן שיש יותר ממה שהגיע. חפש קרוב יותר לדרך כדי לקבל את כולם.')) : ''}` : `<p role="status">${t('None on the map there.', 'אין במפה כאלה שם.')}</p>` : ''}
      <div class="tv-flds">${fld(t('Pass within, or keep away by', 'לעבור בתוך, או להתרחק'), sel('tr-near', Q.near = pick(NEAR(), Q.near), NEAR().map(m => [m, fmtDist(m)])))}${fld(t('Look this far from the route', 'לחפש עד מרחק זה מהדרך'), sel('tr-wide', Q.wide = pick(WIDE(), Q.wide), WIDE().map(m => [m, fmtDist(m)])))}</div>
      <h4>${t('The route passes', 'הדרך עוברת ב')}</h4>${mid.length ? mid.map(row).join('') : `<p>${t('Nothing chosen yet.', 'עדיין לא נבחר דבר.')}</p>`}
      ${mid.length > 1 ? `<div class="tv-seg" role="group" aria-label="${t('The order', 'הסדר')}">${btn(`data-tr-order="best" aria-pressed="${PL.order !== 'mine'}"`, t('Shortest order', 'הסדר הקצר'))}${btn(`data-tr-order="mine" aria-pressed="${PL.order === 'mine'}"`, t('My order', 'הסדר שלי'))}</div>` : ''}${Q.say ? late(Q.say) : ''}
      ${avoidHtml()}
      ${acts(btn('data-tv-drawer="ways"', t('Highways, tolls, trails', 'כבישים מהירים, אגרה, שבילים')), btn('data-tv-drawer="three"', t('Keep this route', 'שמירת הדרך')))}
      ${note(t('Places: OpenStreetMap contributors. What no one has entered there is not found. Distances are from the outline of a place to the route. By name, only the part of the map along the route is asked about.', 'מקומות: תורמי OpenStreetMap. מה שאיש לא הזין שם לא יימצא. המרחקים הם משפת המקום אל הדרך. בחיפוש לפי שם נשאל רק על חלק המפה שלאורך הדרך.'))}`;
  }
  // One place that was found, with what it adds
  function foundHtml(q, i) {
    const a = q.add, more = a ? [`+<bdi>${fmtDist(a.m)}</bdi>`, a.sec != null && a.sec >= 30 ? `+<bdi>${fmtMin(a.sec)}</bdi>` : ''].filter(Boolean).join(', ') : `<b class="tv-late">${t(`no road within ${fmtDist(Q.near)} of it`, `אין דרך במרחק ${fmtDist(Q.near)} ממנו`)}</b>`;
    return `<div class="tv-place"><span><b><bdi>${esc(called(q))}</bdi></b><small>${more}</small></span>${btn(`data-tr-show="${i}"`, t('Show', 'הצג'))}${btn(`data-tr-shun="${i}"`, t('Avoid', 'להימנע'))}${a ? btn(`data-tr-pass="${i}"`, t('Pass', 'לעבור'), true) : ''}</div>`;
  }
  // What is avoided
  function avoidHtml() {
    return `<h4>${t('The route avoids', 'הדרך נמנעת מ')}</h4>${avoid().map(q => `<div class="tv-place"><span><b><bdi>${esc(q.name)}</bdi></b><small>${q.kind === 'street' ? t('not along it; crossing it is allowed', 'לא לאורכו; חצייתו מותרת') : q.near ? t(`kept ${fmtDist(q.near)} away where it is small`, `מרחק ${fmtDist(q.near)} ממנו כשהוא קטן`) : t('nothing goes through it', 'אין מעבר בתוכו')}</small></span>${btn(`data-tr-unbar="${q.id}"`, t('Remove', 'הסר'))}</div>`).join('')}${acts(btn('data-tr-area="1"', t('Draw an area', 'ציור שטח')), btn('data-tr-street="1"', t('Tap a street', 'הקשה על רחוב')))}`;
  }

  // ---------- three routes ----------
  const SLOT = { p: () => t('Primary', 'ראשית'), a: () => t('Alternate', 'חלופית'), b: () => t('Backup', 'גיבוי') }, COL = { p: '#a8106b', a: '#1f77d0', b: '#d96b00' }, SAID = { p: 'primary', a: 'alternate', b: 'backup' };
  let K3 = E.load(LS, {}) || {};
  // Is this the route that is on the map now?
  const sameAs = q => { const a = q.pts, b = PL.pts, e = (x, y) => x && y && Math.abs(x.lat - y.lat) < 1e-5 && Math.abs(x.lon - y.lon) < 1e-5; return q.mode === PL.mode && a.length === b.length && a.every((p, i) => e(p, b[i]) && (p.via?.length || 0) === (b[i].via?.length || 0)); };
  // Keeps the route on the map under one of the three names
  function keep(k) { K3 = { ...K3, [k]: { pts: JSON.parse(JSON.stringify(PL.pts)), mode: PL.mode, snap: PL.snap, open: PL.open, like: PL.like || null, avoid: avoid(), order: PL.order || 'best', m: PL.r?.m ?? null, sec: PL.r?.sec ?? null, at: Date.now() } }; E.save(LS, K3); ST.now3 = k; E.render(); }
  // Takes one of them: as it is, or, on the way, from here on
  function use(k) {
    const q = K3[k]; if (!q) return; const go = PL.go != null, j = go ? PMTour.join(q.pts, E.spot()) : null, pts = j ? j.pts : JSON.parse(JSON.stringify(q.pts)); Object.assign(PL, { pts, mode: q.mode, snap: q.snap, open: q.open, like: q.like, avoid: q.avoid, order: q.order, alts: null, G: null, r: null }); ST.now3 = k; E.switched(go, SAID[k], j); ST.mapDrawer = ''; E.render();
  }
  // The sheet
  function threeHtml() {
    const has = PL.pts.length > 1 && !PL.busy, go = PL.go != null; return `<p>${t('Keep up to three routes side by side. On the way, one tap takes you from where you are onto another.', 'שמור עד שלוש דרכים זו לצד זו. בדרך, הקשה אחת מעבירה אותך מהמקום שבו אתה נמצא לדרך אחרת.')}</p>
      ${Object.keys(SLOT).map(k => { const q = K3[k], now = q && sameAs(q); return `<div class="tv-place"><span><b><i class="fd-dot" style="background:${COL[k]}"></i>${SLOT[k]()}</b><small>${q ? `${q.m != null ? `<bdi>${fmtDist(q.m)}</bdi>, <bdi>${fmtMin(q.sec)}</bdi>` : ''} ${q.mode === 'car' ? t('by car', 'ברכב') : q.mode === 'bike' ? t('by bicycle', 'באופניים') : t('on foot', 'ברגל')}${q.pts.some(p => p.pass) ? `, ${t('passes', 'עובר ב')} ${q.pts.filter(p => p.pass).map(p => esc(called(p.pass))).join(', ')}` : ''}${now ? `. ${t('On the map now', 'על המפה כעת')}` : ''}` : t('empty', 'ריק')}</small></span>${q && !now ? btn(`data-tr-use="${k}"`, go ? t('Switch to it', 'מעבר אליה') : t('Use', 'השתמש'), true) : ''}${has && !now ? btn(`data-tr-keep="${k}"`, q ? t('Replace with the route on the map', 'החלף בדרך שעל המפה') : t('Keep the route on the map here', 'שמור כאן את הדרך שעל המפה')) : ''}${q ? btn(`data-tr-drop="${k}"`, t('Delete', 'מחק')) : ''}</div>`; }).join('')}
      ${note(t('They stay on this phone and work with no signal. Traffic and closures on them are not watched until you switch.', 'הן נשמרות בטלפון ופועלות ללא רשת. עומסים וסגירות בהן אינם נבדקים עד שתעבור אליהן.'))}`;
  }
  // The others, as buttons among the details on the way
  const others = () => Object.keys(SLOT).filter(k => K3[k] && !sameAs(K3[k]) && ST.now3 !== k), switchHtml = () => { const l = PL.go != null ? others() : []; return l.length ? acts(...l.map(k => btn(`data-tr-use="${k}"`, `<i class="fd-dot" style="background:${COL[k]}"></i>${t('To', 'אל')}: ${SLOT[k]()}`))) : ''; };

  // ---------- on the map ----------
  function draw(g, toPx, w, h) {
    const poly = (r, closed) => { g.beginPath(); r.forEach(([a, b], i) => { const [x, y] = toPx(a, b); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); if (closed) g.closePath(); }, open = ST.mapDrawer === 'tour' || busy() || PL.on || PL.pts.length > 1; g.save(); g.lineJoin = 'round'; g.lineCap = 'round';
    if (open) for (const q of avoid()) { if (q.kind === 'street') { for (const r of q.polys) { const [x, y] = toPx((r[0][0] + r[2][0]) / 2, (r[0][1] + r[2][1]) / 2); if (x < -9 || y < -9 || x > w + 9 || y > h + 9) continue; for (const [c, lw] of [['#ffffff', 5], ['#b3261e', 2.6]]) { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.moveTo(x - 5, y - 5); g.lineTo(x + 5, y + 5); g.moveTo(x + 5, y - 5); g.lineTo(x - 5, y + 5); g.stroke(); } } continue; } for (const r of q.polys) { poly(r, true); g.fillStyle = 'rgba(179,38,30,.22)'; g.fill(); g.setLineDash([8, 5]); g.strokeStyle = '#ffffff'; g.lineWidth = 4; g.stroke(); g.strokeStyle = '#b3261e'; g.lineWidth = 2.4; g.stroke(); g.setLineDash([]); } }
    if (Q.draw?.length) { poly(Q.draw, Q.draw.length > 2); g.fillStyle = 'rgba(179,38,30,.22)'; if (Q.draw.length > 2) g.fill(); g.strokeStyle = '#b3261e'; g.lineWidth = 3; g.stroke(); for (const [a, b] of Q.draw) { const [x, y] = toPx(a, b); g.fillStyle = '#ffffff'; g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill(); g.fillStyle = '#b3261e'; g.beginPath(); g.arc(x, y, 4.5, 0, 7); g.fill(); } }
    // the places it passes, by their outline; those found and not chosen are thinner
    const place = (q, on) => { for (const r of q.shape) { if (r.length === 1) { const [x, y] = toPx(...r[0]); g.fillStyle = '#0e0e0d'; g.beginPath(); g.arc(x, y, on ? 8 : 6, 0, 7); g.fill(); g.fillStyle = '#ffd60a'; g.beginPath(); g.arc(x, y, on ? 5.5 : 4, 0, 7); g.fill(); continue; } poly(r, q.ring); for (const [c, lw] of [['#0e0e0d', on ? 6 : 4], ['#ffd60a', on ? 3 : 1.8]]) { g.strokeStyle = c; g.lineWidth = lw; g.stroke(); } } const [x, y] = toPx(q.lat, q.lon); if (x > 0 && y > 0 && x < w && y < h) E.pill(g, called(q), x, y, w, h); };
    for (const p of PL.pts) if (p.pass) place(p.pass, true); if (ST.mapDrawer === 'tour' && Q.l) for (const q of Q.l) if (q.add) place(q, false);
    // the other kept routes
    if (ST.mapDrawer === 'three' || PL.go != null) for (const k of Object.keys(SLOT)) { const q = K3[k]; if (!q || sameAs(q) || PL.go != null && ST.now3 === k) continue; const l = PMTour.strung(q.pts).line; for (const [c, lw, d] of [['#ffffff', 5.5, []], [COL[k], 3, [10, 6]]]) { g.strokeStyle = c; g.lineWidth = lw; g.setLineDash(d); poly(l.map(p => [p.lat, p.lon])); g.stroke(); } g.setLineDash([]); const m = l.find(p => { const [x, y] = toPx(p.lat, p.lon); return x > 50 && y > 90 && x < w - 50 && y < h - 30 && (s => Math.hypot(x - s[0], y - s[1]) > 90)(toPx(E.spot().lat, E.spot().lon)); }); if (m) E.pill(g, SLOT[k](), ...toPx(m.lat, m.lon), w, h); }
    g.restore();
  }

  // ---------- the buttons ----------
  function bind(el) {
    const all = (k, f) => el.querySelectorAll(`[data-tr-${k}]`).forEach(b => { b.onclick = () => f(b.getAttribute(`data-tr-${k}`), b); }), on = (id, ev, f) => { const b = el.querySelector(id); if (b) b[ev] = f; };
    on('#tr-near', 'onchange', e => { Q.near = +e.target.value; Q.l = null; keepQ(); E.render(); }); on('#tr-wide', 'onchange', e => { Q.wide = +e.target.value; Q.l = null; keepQ(); E.render(); });
    on('#tr-word', 'oninput', e => { Q.word = e.target.value; Q.kind = ''; const d = el.querySelector('#tr-tips'); if (d) d.innerHTML = tipsHtml(); }); on('#tr-tips', 'onclick', e => { const b = e.target.closest('[data-tr-k]'); if (!b) return; const T = KINDS.find(q => q.id === b.dataset.trK); if (T) { Q.kind = T.id; Q.word = word(T); } find(); });
    el.querySelectorAll('[data-tr-shun]').forEach(b => { b.onclick = () => shun([Q.l[b.dataset.trShun]]); }); on('[data-tr-shunall]', 'onclick', () => shun(Q.l)); on('#tr-word', 'onkeydown', e => { if (e.key === 'Enter') { e.preventDefault(); find(); } }); on('#tr-find', 'onclick', find);
    all('show', i => { const q = Q.l[i]; E.fit([...E.line(), ...q.shape.flat().map(x => ({ lat: x[0], lon: x[1] }))]); E.draw(); }); all('pass', i => pass(Q.l[i]));
    const mid = f => { const l = mine(), m = l.slice(1, -1); f(m); renew([l[0], ...m, l[l.length - 1]]); E.render(); }; all('off', i => mid(m => m.splice(i, 1))); all('up', i => { PL.order = 'mine'; mid(m => m.splice(i - 1, 2, m[i], m[i - 1])); }); all('down', i => { PL.order = 'mine'; i = +i; mid(m => m.splice(i, 2, m[i + 1], m[i])); });
    all('order', k => { PL.order = k; E.keep(); if (k === 'best') sort(); E.render(); });
    all('area', () => { Q.draw = []; Q.tap = false; ST.mapDrawer = ''; PL.on = false; E.render(); }); all('street', () => { Q.tap = true; Q.draw = null; ST.mapDrawer = ''; PL.on = false; E.render(); }); all('stop', () => { Q.draw = null; Q.tap = false; ST.mapDrawer = 'tour'; E.render(); }); all('back', () => { Q.draw.pop(); E.render(); });
    all('done', () => bar({ name: `${t('Area', 'אזור')} ${avoid().filter(q => q.kind === 'area').length + 1}`, kind: 'area', polys: [Q.draw] })); all('unbar', unbar);
    all('keep', keep); all('use', use); all('drop', (k, b) => { if (!b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = t('Delete?', 'למחוק?'); return; } K3 = { ...K3 }; delete K3[k]; E.save(LS, K3); E.render(); });
    // from the card of a point
    all('here', () => { const p = E.picked(), pts = mine(); if (pts.length < 2) { const s = E.spot(); pts.splice(0, pts.length, { lat: s.lat, lon: s.lon }, { lat: p.lat, lon: p.lon }); } else pts.splice(pts.length - 1, 0, { lat: p.lat, lon: p.lon, pass: { key: `here${p.lat},${p.lon}`, name: p.name || '', kind: t('A point you set', 'נקודה שסימנת'), near: Q.near, shape: [[[p.lat, p.lon]]], ring: false, lat: p.lat, lon: p.lon } }); ST.pick = null; ST.mapDrawer = 'tour'; renew(pts); if (PL.order !== 'mine') sort(); E.render(); }); all('notroad', () => street(E.picked()));
  }
  // The sheets and their titles
  const SHEETS = { tour: [() => t('Pass and avoid', 'לעבור ולהימנע'), tourHtml], three: [() => t('Three routes', 'שלוש דרכים'), threeHtml] };
  return { SHEETS, keepOff, bind, draw, touch, busy, dock, warn, switchHtml, others, avoid, state: Q, kept: () => K3 };
});
