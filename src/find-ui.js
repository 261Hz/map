/*
 * The sheets More maps, Find things, My lists, What can be seen from here, and Search for someone.
 * The numbers are in atlas-core.js, find-core.js, view-core.js and search-core.js; here is what is seen of them. Screen test: tools/ui-tests/find.py.
 */
(function (root, make) {
  // In Node, where the tests run, this file is a module; in the app it puts PMFinder on the page
  if (typeof module === 'object' && module.exports) module.exports = { make };
  else root.PMFinder = { make };
})(typeof self !== 'undefined' ? self : this, function (E) {
  'use strict';
  // The words, and small pieces of the sheets: a button, a row of buttons, a warning, a note, a field
  const { t, esc, ST, PL, fmtDist } = E, btn = (a, s, pri) => `<button type="button" ${pri ? 'class="pri" ' : ''}${a}>${s}</button>`, acts = (...b) => `<div class="tv-acts">${b.filter(Boolean).join('')}</div>`, late = s => `<p role="status"><b class="tv-late">${s}</b></p>`, note = s => `<p class="small dim">${s}</p>`, fld = (name, input) => `<label class="tv-fld"><span>${name}</span>${input}</label>`;
  // A list to choose from, a switch, and a row of buttons of which one is pressed
  const sel = (id, now, l) => `<select id="${id}">${l.map(([v, w]) => `<option value="${v}"${String(v) === String(now) ? ' selected' : ''}>${w}</option>`).join('')}</select>`, sw = (attr, on, name) => `<button type="button" class="tv-sw" ${attr} aria-pressed="${!!on}"><span>${name}</span><i></i></button>`, seg = (attr, now, l) => `<div class="tv-seg" role="group">${l.map(([k, n]) => `<button type="button" ${attr}="${k}" aria-pressed="${now === k}">${n}</button>`).join('')}</div>`;
  // Draws the sheet again, if it is the one that is open
  const again = k => { if (ST.mapDrawer === k) E.render(); };
  // How far and in which direction from here
  const off = p => { const s = E.spot(), m = PMRoute.dist(s, p); return `<bdi>${fmtDist(m)} ${E.cardinal(PMRoute.bearing(s, p))}</bdi>`; };

  // ---------- more maps ----------
  const MINE = E.load('pm-maps', []); PMAtlas.mine(MINE);
  const AT = { err: '', test: null, name: '', url: '', z: '' };
  // The names of the kinds of maps
  const KIND = { trail: () => t('Trails and outdoors', 'שבילים וטבע'), map: () => t('Official maps', 'מפות רשמיות'), old: () => t('Old maps', 'מפות ישנות'), ground: () => t('Bare ground and height', 'פני השטח וגובה'), space: () => t('From space', 'מן החלל'), way: () => t('Sea, air and more', 'ים, אוויר ועוד') };
  // Asks the chosen map for the tile in the middle, to tell whether it answers at all
  function tryMap(id) {
    const L = PMTopo.LAYERS[id], c = E.center(), z = Math.max(L?.minZoom || 0, Math.min(L?.maxZoom || 16, Math.floor(ST.zoom))); if (!L?.more) return; const [x, y] = PMTopo.tileXY(c.lat, c.lon, z), key = `${id}/${z}/${x | 0}/${y | 0}`; if (AT.test?.key === key) return;
    AT.test = { key, ok: null }; if (navigator.onLine === false) { AT.test.ok = false; return; } const im = new Image(), end = ok => { if (AT.test.key === key && AT.test.ok === null) { AT.test.ok = ok; again('atlas'); } }; im.onload = () => end(true); im.onerror = () => end(false); setTimeout(() => end(false), 20000); im.src = PMTopo.urlOf(id, z, x | 0, y | 0);
  }
  // The sheet: what there is for the middle of the map
  function atlasHtml() {
    const c = E.center(), l = PMAtlas.at(c.lat, c.lon), now = E.base(), on = PMTopo.LAYERS[now]?.more; if (on) tryMap(now);
    const row = q => `<button type="button" class="tv-row fd-m" data-fd-map="${q.id}" aria-pressed="${q.id === now}"><span><b><bdi>${esc(q.nm)}</bdi></b><small><bdi>${esc(q.by || '')}</bdi></small></span></button>`;
    return `<p>${t('Everything that is published for the middle of the map. Move the map and the list changes.', 'כל מה שפורסם עבור מרכז המפה. הזזת המפה משנה את הרשימה.')}</p>
      ${on ? `<p role="status">${AT.test?.ok === false ? `<b class="tv-late">${navigator.onLine === false ? t('No internet now.', 'אין אינטרנט כעת.') : t('This map gave no picture for this spot. Another map lies under it.', 'המפה לא נתנה תמונה לנקודה זו. מפה אחרת מונחת תחתיה.')}</b>` : AT.test?.ok === null ? t('Asking…', 'שואל…') : t('In use now.', 'בשימוש כעת.')}</p>${acts(btn('data-fd-map=""', t('Back to the usual map', 'חזרה למפה הרגילה')))}` : ''}
      ${PMAtlas.KINDS.map(k => { const g = l.filter(q => q.kind === k); return g.length ? `<h4>${KIND[k]()} <small>${g.length}</small></h4>${g.map(q => row({ ...q, nm: PMAtlas.name(q) })).join('')}` : ''; }).join('')}
      <h4>${t('Your own map, by its address', 'מפה משלך, לפי כתובת')}</h4>
      ${MINE.map(q => `<div class="tv-place"><span><b><bdi>${esc(q.name)}</bdi></b><small><bdi>${esc(q.url.split('/')[2])}</bdi></small></span>${btn(`data-fd-map="${q.id}"`, q.id === now ? t('In use', 'בשימוש') : t('Use', 'השתמש'))}${btn(`data-fd-mapx="${q.id}"`, t('Delete', 'מחק'))}</div>`).join('')}
      <div class="tv-flds">${fld(t('Name', 'שם'), `<input id="fd-mn" value="${esc(AT.name)}" autocomplete="off">`)}${fld(t('Closest zoom', 'זום מרבי'), `<input id="fd-mz" inputmode="numeric" dir="ltr" value="${esc(AT.z)}" placeholder="18">`)}<label class="tv-fld" style="grid-column:1/-1"><span>${t('Address with {z}, {x} and {y}, or a WMS address', 'כתובת עם {z}, {x}, {y}, או כתובת WMS')}</span><input id="fd-mu" dir="ltr" inputmode="url" autocomplete="off" value="${esc(AT.url)}" placeholder="https://…/{z}/{x}/{y}.png"></label></div>${acts(btn('id="fd-madd"', t('Add this map', 'הוסף מפה')))}
      ${AT.err ? late(AT.err) : ''}
      ${note(t('List and outlines: Editor Layer Index, CC BY-SA 3.0, and the agencies named. Each map is fetched from its own server, which sees which part you look at.', 'הרשימה והתחומים: Editor Layer Index, CC BY-SA 3.0, והרשויות הנקובות. כל מפה נטענת מהשרת שלה, והוא רואה באיזה אזור אתה צופה.'))}`;
  }

  // ---------- find things ----------
  const COL = ['#ffd60a', '#5cc8ff', '#ff8c5a', '#8fe388', '#e0a3ff', '#ffffff'], MOST = 300;
  // What is not OpenStreetMap's things: an encyclopedia, photographs, and what people say is wrong on the map
  const SRC = [['wiki', 'Told of in Wikipedia', 'מסופר בוויקיפדיה'], ['photo', 'Photographs taken here', 'תצלומים שצולמו כאן'], ['note', 'Errors reported on the map', 'טעויות שדווחו במפה']].map(([id, en, he]) => ({ id, en, he, src: true, group: 'rare' }));
  // All kinds, and the groups they stand in
  const ALL = [...PMFind.THINGS, ...SRC], GROUP = { need: () => t('To use', 'לשימוש'), see: () => t('To see from afar', 'נראים מרחוק'), land: () => t('In the field', 'בשטח'), rare: () => t('Left off most maps', 'חסרים ברוב המפות') };
  // pick: the kinds chosen; where: screen | me | way; near: only where they stand together, so many meters apart
  const F = Object.assign({ pick: ['tap'], own: [], where: 'screen', near: false, far: 200, group: 'need' }, E.load('pm-find', {}), { l: null, g: null, busy: false, err: '', word: '', tips: null, full: false, at: 0, qs: [], kinds: [], ql: '' });
  // Keeps what was chosen
  const keepF = () => E.save('pm-find', { pick: F.pick, own: F.own, where: F.where, near: F.near, far: F.far, group: F.group });
  // The word for a kind, and the kinds chosen now
  const word = T => (T.all ? T.all.join(' ') : t(T.en, T.he, globalThis.PM_AR?.[T.en])), chosen = () => [...F.pick.map(id => ALL.find(q => q.id === id)).filter(Boolean), ...F.own];
  // The languages of Wikipedia that tell most of a country, beside that of the app
  const LANG = { FR: 'fr', BE: 'nl', DE: 'de', AT: 'de', CH: 'de', IT: 'it', ES: 'es', MX: 'es', AR: 'es', CL: 'es', CO: 'es', PE: 'es', PT: 'pt', BR: 'pt', NL: 'nl', PL: 'pl', CZ: 'cs', SK: 'sk', HU: 'hu', RO: 'ro', GR: 'el', TR: 'tr', RU: 'ru', UA: 'uk', SE: 'sv', NO: 'no', DK: 'da', FI: 'fi', JP: 'ja', CN: 'zh', TW: 'zh', KR: 'ko', TH: 'th', VN: 'vi', ID: 'id', IN: 'hi', IR: 'fa', IL: 'he', EG: 'ar', JO: 'ar', SA: 'ar', MA: 'ar', DZ: 'ar', TN: 'ar', IQ: 'ar', SY: 'ar', LB: 'ar', AE: 'ar', BG: 'bg', RS: 'sr', HR: 'hr', SI: 'sl', EE: 'et', LV: 'lv', LT: 'lt', GE: 'ka', AM: 'hy' };
  // The line of the planned way, or none
  const way = () => { const l = E.line(); return l.length > 1 ? l : null; };
  // The box that is asked about
  const box = () => (F.where === 'me' ? PMFind.around(E.spot(), 5000) : F.where === 'way' && way() ? PMFind.boxOf(way(), 500) : E.view());

  // Asks, and keeps the answer on the phone for when there is no signal
  async function search(ql) {
    const kinds = chosen(), b = box(), km = (b[2] - b[0]) * 111 * (b[3] - b[1]) * 111 * Math.cos(b[0] * Math.PI / 180); F.err = ''; if (!ql && !kinds.length) { F.err = t('Choose what to look for.', 'בחר מה לחפש.'); return again('objects'); }
    if (km > 30000) { F.err = t('This part of the map is too large. Come closer.', 'חלק המפה גדול מדי. התקרב.'); return again('objects'); } if (navigator.onLine === false) { F.err = t('No internet now. The last answer stays below.', 'אין אינטרנט כעת. התשובה האחרונה נשארת למטה.'); return again('objects'); }
    F.busy = true; again('objects'); const osm = kinds.filter(T => !T.src), src = ql ? [] : kinds.filter(T => T.src), H = E.host(), c = { lat: (b[0] + b[2]) / 2, lon: (b[1] + b[3]) / 2 }, r = Math.min(10000, Math.max(500, PMRoute.dist({ lat: b[0], lon: b[1] }, { lat: b[2], lon: b[3] }) / 2)), miss = []; let l = [], g = null, full = false;
    const tell = async (T, f) => { try { const x = await f(); l.push(...x.map(p => ({ ...p, k: kinds.indexOf(T) }))); } catch (e) { miss.push(word(T)); } };
    const jobs = src.map(T => tell(T, async () => { if (T.id === 'note') return PMFind.notes(await H.mapNotes(b)); if (T.id === 'photo') return PMFind.photos(await H.photosNear(c, r)); const langs = [...new Set([E.he() ? 'he' : 'en', LANG[E.land(c)] || 'en', 'en'])], got = (await Promise.all(langs.map(x => H.wikiNear(x, c, r).then(j => PMFind.wiki(j, x), () => null)))).filter(Boolean); if (!got.length) throw new Error('no answer'); const out = []; for (const p of got.flat()) if (!out.some(q => PMRoute.dist(p, q) < 60)) out.push(p); return out; }));
    if (osm.length || ql) jobs.push((async () => { try { const near = F.near && osm.length > 1 && !ql, els = await H.things(ql ? PMFind.raw(ql, b) : PMFind.ask(osm, b, near ? F.far : 0, MOST)), x = PMFind.read(els, ql ? null : osm); full = els.length >= MOST; if (near) g = PMFind.together(x, osm.length, F.far); l.push(...x.map(p => ({ ...p, k: ql ? 0 : kinds.indexOf(osm[p.k]) }))); } catch (e) { miss.push('OpenStreetMap'); } })());
    await Promise.all(jobs); const s = E.spot(); l = F.where === 'way' && way() ? PMFind.along(way(), l, 500) : l.sort((x, y) => PMRoute.dist(s, x) - PMRoute.dist(s, y)); if (F.where === 'me') l = l.filter(p => PMRoute.dist(s, p) <= 5000);
    if (miss.length) F.err = t(`No answer from: ${miss.join(', ')}. Try again in a minute.`, `אין מענה מאת: ${miss.join(', ')}. נסה שוב בעוד דקה.`); if (l.length || !miss.length) { Object.assign(F, { l, g, full, at: Date.now(), kinds: ql ? [{ all: [t('Your own question', 'שאלה משלך')] }] : kinds }); ST.ov.found = true; E.keep(); E.store.set('mapfound', { l, g, full, at: F.at, kinds: F.kinds }); } F.busy = false; again('objects'); E.draw();
  }

  // A word becomes a kind: one of those above, tags as typed, or what OpenStreetMap's own count of tags offers
  async function addWord() {
    const w = F.word.trim(); F.tips = null; F.err = ''; if (!w) return again('objects'); const low = w.toLowerCase(), hit = ALL.filter(q => q.en.toLowerCase().includes(low) || q.he.includes(w)); if (hit.length === 1) { if (!F.pick.includes(hit[0].id)) F.pick.push(hit[0].id); F.word = ''; keepF(); return again('objects'); }
    const own = PMFind.own(w); if (own && w.includes('=')) { F.own.push({ all: own }); F.word = ''; keepF(); return again('objects'); }
    F.tips = hit.map(q => ({ id: q.id, n: word(q) })); again('objects');
    try { const j = await E.host().tagsLike(w.replace(/\s+/g, '_')); F.tips.push(...(j.data || []).filter(q => q.count_all > 50).slice(0, 12).map(q => ({ tag: `${q.key}=${q.value}`, n: `${q.key}=${q.value}`, c: q.count_all }))); } catch (e) { F.err = t('The list of tags did not answer.', 'רשימת התגים לא ענתה.'); } again('objects');
  }
  // A name for something that has none: what kind it is
  const nameOf = (p, kinds = F.kinds) => p.name || (kinds[p.k] ? word(kinds[p.k]) : t('Place', 'מקום'));
  // One thing found
  function foundRow(p, i, kinds) {
    const T = kinds[p.k], more = [p.name && T ? word(T) : '', p.sub, p.day, p.tags?.opening_hours, p.tags?.ele ? `${p.tags.ele} m` : ''].filter(Boolean).map(esc).join(', ');
    return `<div class="tv-place">${p.pic ? `<img class="fd-pic" loading="lazy" alt="" src="${esc(p.pic)}">` : ''}<span><b><i class="fd-dot" style="background:${COL[p.k % COL.length]}"></i><bdi>${esc(nameOf(p, kinds))}</bdi></b><small>${more ? `<bdi>${more}</bdi><br>` : ''}${p.at != null ? `<bdi>${fmtDist(p.at)}</bdi> ${t('along the way', 'לאורך הדרך')}` : off(p)}${p.url ? ` <a href="${esc(p.url)}" target="_blank" rel="noopener">${p.cam ? t('See the picture', 'לראות את התמונה') : t('Read', 'קרא')}</a>` : ''}</small></span>${btn(`data-fd-show="${i}"`, t('Show', 'הצג'))}${btn(`data-fd-go="${i}"`, t('Go', 'נווט'))}</div>`;
  }
  // The sheet
  function objectsHtml() {
    const kinds = chosen(), osm = kinds.filter(T => !T.src), all = ALL.filter(q => q.group === F.group), g = F.near && F.g;
    return `${kinds.length ? `<div class="fd-chips">${kinds.map(T => `<button type="button" data-fd-off="${T.all ? `own${F.own.indexOf(T)}` : T.id}" aria-label="${esc(`${word(T)}: ${t('take away', 'הסר')}`)}"><i class="fd-dot" style="background:${COL[kinds.indexOf(T) % COL.length]}"></i><bdi>${esc(word(T))}</bdi> ×</button>`).join('')}</div>` : ''}
      ${seg('data-fd-group', F.group, Object.entries(GROUP).map(([k, n]) => [k, n()]))}<div class="fd-chips">${all.filter(q => !F.pick.includes(q.id)).map(q => `<button type="button" data-fd-on="${q.id}">${t(q.en, q.he, globalThis.PM_AR?.[q.en])}</button>`).join('')}</div>
      <div class="tv-flds"><label class="tv-fld" style="grid-column:1/-1"><span>${t('Another word, or a tag such as surface=sand', 'מילה אחרת, או תג כמו surface=sand')}</span><input id="fd-word" type="search" enterkeyhint="search" autocomplete="off" autocapitalize="off" value="${esc(F.word)}"></label>${btn('id="fd-add"', t('Add', 'הוסף'))}</div>
      ${F.tips ? F.tips.length ? `<div class="fd-chips">${F.tips.map((q, i) => `<button type="button" data-fd-tip="${i}"><bdi>${esc(q.n)}</bdi>${q.c ? ` <small>${q.c.toLocaleString('en-US')}</small>` : ''}</button>`).join('')}</div>` : `<p role="status">${t('No such thing is known by that word.', 'לא מוכר דבר כזה לפי המילה.')}</p>` : ''}
      ${fld(t('Where', 'היכן'), sel('fd-where', F.where === 'way' && !way() ? 'screen' : F.where, [['screen', t('On the part of the map that is open', 'בחלק המפה הפתוח')], ['me', t(`Up to ${fmtDist(5000)} from me`, `עד ${fmtDist(5000)} ממני`)], ...(way() ? [['way', t('Along my route', 'לאורך הדרך שלי')]] : [])]))}
      ${osm.length > 1 ? sw('id="fd-near"', F.near, t('Only where they stand together', 'רק היכן שהם עומדים יחד')) + (F.near ? fld(t('Not farther apart than', 'לא רחוקים זה מזה יותר מ־'), sel('fd-far', F.far, [50, 100, 200, 500, 1000, 2000].map(m => [m, fmtDist(m)]))) : '') : ''}
      ${acts(btn('id="fd-go"', F.busy ? t('Asking…', 'שואל…') : t('Search', 'חפש'), true), F.l ? btn('id="fd-clear"', t('Clear', 'נקה')) : '')}${F.err ? late(F.err) : ''}
      ${F.l ? `<h4>${g ? g.length === 1 ? t('One place where they stand together', 'מקום אחד שבו הם יחד') : t(`${g.length} places where they stand together`, `${g.length} מקומות שבהם הם יחד`) : t(`${F.l.length} found`, `נמצאו ${F.l.length}`)}</h4>${F.full ? note(t(`There are more than ${MOST}; only some came. Come closer to get them all.`, `יש יותר מ־${MOST}; רק חלקם הגיעו. התקרב כדי לקבל את כולם.`)) : ''}
      ${g ? `<p>${t('Do you see all of these around you? Then you may stand at one of these places. Others may look the same.', 'אתה רואה את כל אלה סביבך? ייתכן שאתה עומד באחד המקומות האלה. ייתכנו אחרים שנראים כך.')}</p>${g.slice(0, 40).map((q, i) => `<div class="tv-place"><span><b><bdi>${esc(nameOf(q.all[0]))}</bdi></b><small>${q.all.slice(1).map(p => `<bdi>${esc(nameOf(p))} ${fmtDist(p.m)} ${E.cardinal(PMRoute.bearing(q, p))}</bdi>`).join(', ')}<br>${off(q)}</small></span>${btn(`data-fd-gshow="${i}"`, t('Show', 'הצג'))}${btn(`data-fd-stand="${i}"`, t('I stand here', 'אני כאן'))}</div>`).join('')}` : F.l.slice(0, 60).map((p, i) => foundRow(p, i, F.kinds)).join('')}
      ${F.l.length ? acts(btn('id="fd-keep"', t('Keep as a list', 'שמור כרשימה'))) : ''}` : ''}
      <details class="fd-ql"${F.ql ? ' open' : ''}><summary>${t('Your own question in Overpass QL', 'שאלה משלך ב־Overpass QL')}</summary><textarea id="fd-ql" dir="ltr" rows="4" spellcheck="false" placeholder="nwr[natural=peak]({{bbox}});out;">${esc(F.ql)}</textarea>${acts(btn('id="fd-qlgo"', t('Ask', 'שאל')))}</details>
      ${note(t('Things: OpenStreetMap contributors. What no one has entered there is not found, so an empty answer does not mean that there is nothing. Around you, only a rounded place is sent.', 'נתונים: תורמי OpenStreetMap. מה שאיש לא הזין שם לא יימצא, ולכן תשובה ריקה אינה אומרת שאין דבר. סביבך נשלח רק מקום מעוגל.'))}`;
  }

  // ---------- lists ----------
  const LI = { l: null, text: '', name: '', bad: null, open: '' };
  let begun = false;
  // Takes what was kept on the phone, once the store is there
  function begin() {
    if (begun || !E.host()?.store) return; begun = true;
    E.store.get('maplists').then(q => { LI.l = [...LI.l || [], ...q || []]; E.draw(); again('lists'); }, () => { LI.l ||= []; }); E.store.get('mapfound').then(q => { if (q && !F.l) { Object.assign(F, q); E.draw(); again('objects'); } }, () => {});
  }
  // Keeps the lists on the phone
  const keepL = () => { E.store.set('maplists', LI.l); again('lists'); E.draw(); };
  // Adds a list, and shows it
  const addList = (name, pts) => { LI.l = [{ id: `l${Date.now()}`, name, on: true, at: Date.now(), pts }, ...LI.l || []]; keepL(); };
  // The sheet
  function listsHtml() {
    begin();
    return `<p>${t('Places you paste or keep from a search. They stay on this phone and need no signal.', 'מקומות שהדבקת או שמרת מחיפוש. הם נשארים בטלפון ואינם צריכים רשת.')}</p>
      ${(LI.l || []).map(q => `${sw(`data-fd-lon="${q.id}"`, q.on, `<bdi>${esc(q.name)}</bdi><small>${t(`${q.pts.length} places`, `${q.pts.length} מקומות`)}</small>`)}${acts(btn(`data-fd-lopen="${q.id}"`, LI.open === q.id ? t('Close', 'סגור') : t('Open', 'פתח')), btn(`data-fd-lfit="${q.id}"`, t('Show all', 'הצג הכול')), btn(`data-fd-lout="${q.id}"`, 'GPX'), btn(`data-fd-ldel="${q.id}"`, t('Delete', 'מחק')))}${LI.open === q.id ? q.pts.map((p, i) => ({ p, i, m: PMRoute.dist(E.spot(), p) })).sort((a, b) => a.m - b.m).slice(0, 100).map(({ p, i }) => `<div class="tv-place"><span><b><bdi>${esc(p.name || t('Place', 'מקום'))}</bdi></b><small>${p.what ? `<bdi>${esc(p.what)}</bdi><br>` : ''}${off(p)}</small></span>${btn(`data-fd-lshow="${q.id}:${i}"`, t('Show', 'הצג'))}${btn(`data-fd-lgo="${q.id}:${i}"`, t('Go', 'נווט'))}</div>`).join('') : ''}`).join('')}
      <h4>${t('Paste a list', 'הדבקת רשימה')}</h4>${fld(t('Name of the list', 'שם הרשימה'), `<input id="fd-ln" autocomplete="off" value="${esc(LI.name)}">`)}
      <label class="tv-fld"><span>${t('One place on each line: a name and its coordinates, or a link of another map', 'מקום אחד בכל שורה: שם וקואורדינטות, או קישור ממפה אחרת')}</span><textarea id="fd-lt" rows="5" spellcheck="false" placeholder="${esc(t('Camp', 'מחנה'))}, 12.34567, 45.67891">${esc(LI.text)}</textarea></label>${acts(btn('id="fd-ladd"', t('Add the list', 'הוסף רשימה'), true))}
      ${LI.bad ? LI.bad.length ? late(`${t('These lines were not understood:', 'השורות האלה לא הובנו:')} <bdi>${LI.bad.slice(0, 5).map(esc).join('; ')}</bdi>`) : '' : ''}${note(t('GPX, KML and GeoJSON files are opened under Files.', 'קובצי GPX, KML ו־GeoJSON נפתחים תחת קבצים.'))}`;
  }

  // ---------- what can be seen from here ----------
  const SH = { p: null, far: 5000, eye: 1.7, thing: 0, r: null, busy: false, err: '', poly: null };
  // Opens the sheet for a point of the map
  const shedFrom = p => { Object.assign(SH, { p: { lat: p.lat, lon: p.lon }, r: null, poly: null, err: '' }); ST.pick = null; ST.mapDrawer = 'shed'; E.render(); shedWork(); };
  // Fetches the heights and works it out
  async function shedWork() {
    if (SH.busy) return; SH.busy = true; SH.err = ''; SH.r = SH.poly = null; again('shed'); SH.p ||= { lat: E.spot().lat, lon: E.spot().lon };
    try { const h = await E.host().heights(PMView.needs(SH.p, SH.far), 200); SH.r = PMView.seen((a, b) => h(a, b), SH.p, { eye: SH.eye, thing: SH.thing, far: SH.far }); if (!SH.r) SH.err = t('The heights of this place did not come.', 'הגבהים של מקום זה לא הגיעו.'); else { const w = 180 / SH.r.rays; SH.poly = SH.r.seen.map(([az, a, b]) => [[az - w, a], [az - w, b], [az + w, b], [az + w, a]].map(([z, m]) => PMView.go(SH.p, z, m))); } } catch (e) { SH.err = t('The heights did not come.', 'הגבהים לא הגיעו.'); }
    SH.busy = false; again('shed'); E.draw();
  }
  // The sheet
  const shedHtml = () => `<p>${SH.r ? t(`Blue is in sight: ${Math.round(SH.r.part * 100)} of 100 parts of the ground within ${fmtDist(SH.far)}.`, `כחול נראה לעין: ${Math.round(SH.r.part * 100)} חלקים מתוך 100 של השטח בתוך ${fmtDist(SH.far)}.`) : SH.busy ? t('Reading the ground…', 'קורא את פני השטח…') : t('The ground that can be seen from a point.', 'השטח שנראה מנקודה.')}${SH.r?.holes ? ` ${t('Some heights are missing.', 'חלק מהגבהים חסרים.')}` : ''}</p>${SH.err ? late(SH.err) : ''}
      <div class="tv-flds">${fld(t('How far', 'עד כמה רחוק'), sel('fd-sfar', SH.far, [1000, 2000, 5000, 10000, 20000].map(m => [m, fmtDist(m)])))}${fld(t('Your eyes above the ground', 'גובה העיניים מעל הקרקע'), sel('fd-seye', SH.eye, [1, 1.7, 3, 10, 30, 100].map(m => [m, E.alt(m)])))}${fld(t('What you look for stands', 'גובה מה שמחפשים'), sel('fd-sthing', SH.thing, [0, 1.7, 5, 10, 30].map(m => [m, m ? E.alt(m) : t('on the ground', 'על הקרקע')])))}</div>
      ${acts(btn('id="fd-sme"', t('From where I am', 'מהמקום שלי')), btn('id="fd-soff"', t('Clear', 'נקה')))}${note(t('By the ground alone, with the curve of the earth. Trees, houses and haze hide more. To look from another place, hold a finger on the map there.', 'לפי פני השטח בלבד, עם עקמומיות כדור הארץ. עצים, בתים ואובך מסתירים עוד. למבט ממקום אחר, החזק עליו אצבע במפה.'))}`;

  // ---------- search for someone ----------
  const Q = Object.assign({ p: null, t: null, kmh: 3, kind: 'lines', gap: 30, long: 400, wide: 400, legs: 12, radius: 300, az: 0 }, E.load('pm-seek', {}));
  // Keeps the search and draws it
  const keepQ = () => { E.save('pm-seek', Q); again('seek'); E.draw(); };
  // The lines of the chosen pattern round the last place
  const pattern = () => (!Q.p ? [] : Q.kind === 'lines' ? PMSearch.lines(Q.p, { long: Q.long, wide: Q.wide, gap: Q.gap, az: Q.az }) : Q.kind === 'square' ? PMSearch.square(Q.p, { legs: Q.legs, gap: Q.gap, az: Q.az }) : PMSearch.sectors(Q.p, { radius: Q.radius, az: Q.az }));
  // How far over this ground: the squares that could be reached by now, worked out when asked for
  const SP = { L: null, t: null, busy: false, err: '', key: '' };
  // Fetches the land round the last place and works out the time to every square
  async function spreadWork() {
    if (SP.busy || !Q.p) return; const r = Math.min(8000, Math.max(600, PMSearch.reach(Q.t, Date.now(), Q.kmh) * 1.15)); SP.busy = true; SP.err = ''; again('seek');
    try { const b = PMFind.boxOf([Q.p], r), q = await E.ground(b), L = PMTerrain.land(b, q.h, q.ways); SP.t = PMTerrain.spread(L, Q.p, 2e5); SP.L = L; SP.miss = q.miss; SP.cut = r === 8000; if (!SP.t) SP.err = t('This place is in water, or its heights are missing.', 'המקום במים, או שחסרים גבהים.'); } catch (e) { SP.err = t('The heights did not come.', 'הגבהים לא הגיעו.'); } SP.busy = false; again('seek'); E.draw();
  }
  // Paints the squares within reach by now. A pace other than five km/h on the flat makes all times longer or shorter alike
  function drawSpread(g, toPx) { const { L, t: T } = SP; if (!L || !T || !Q.p) return; const now = (Date.now() - Q.t) / 1000 * Q.kmh / 5.04 / .6, a = toPx(...Object.values(L.P(0))), b = toPx(...Object.values(L.P(1))), c = toPx(...Object.values(L.P(L.nx))); g.save(); g.setTransform(g.getTransform().multiply(new DOMMatrix([b[0] - a[0], b[1] - a[1], c[0] - a[0], c[1] - a[1], a[0], a[1]]))); g.fillStyle = 'rgba(255,140,90,.3)'; for (let y = 0; y < L.ny; y++) for (let x = 0, s = -1; x <= L.nx; x++) { const ok = x < L.nx && T[y * L.nx + x] <= now; if (ok && s < 0) s = x; if (!ok && s >= 0) { g.fillRect(s - .5, y - .5, x - s, 1.02); s = -1; } } g.restore(); }
  // Opens the sheet with the last place
  const seekFrom = p => { Q.p = { lat: p.lat, lon: p.lon }; Q.t ||= Date.now(); SP.L = SP.t = null; ST.pick = null; ST.mapDrawer = 'seek'; ST.ov.split = false; keepQ(); E.render(); seekFit(); };
  // Brings the whole search on the screen: from far out neither the lines nor the ring could be seen
  const seekFit = () => { const r = PMSearch.reach(Q.t, Date.now(), Q.kmh), l = pattern(); if (!Q.p) return; E.fit([...l, ...[0, 90, 180, 270].map(a => PMView.go(Q.p, a, Math.max(60, r)))]); ST.mapDrawer = 'seek'; E.render(); }; // fitting closes a sheet; this one stays
  // A moment as the input for date and time wants it
  const local = ms => { const d = new Date(ms - new Date(ms).getTimezoneOffset() * 6e4); return d.toISOString().slice(0, 16); };
  // The sheet
  function seekHtml() {
    if (!Q.p) return `<p><b>${t('Call the emergency service first. This helps you search while they come.', 'קודם התקשר לשירות החירום. זה עוזר לחפש עד שיגיעו.')}</b></p><p>${t('Where was the person last seen? Move the map until that place is in its middle, or begin from where you are.', 'היכן נראה האדם לאחרונה? הזז את המפה עד שהמקום יהיה במרכזה, או התחל מהמקום שלך.')}</p>${acts(btn('id="fd-qmid"', t('From the middle of the map', 'ממרכז המפה'), true), btn('id="fd-qme"', t('From where I am', 'מהמקום שלי')))}${acts(btn('data-tv-drawer="help"', t('Whom to call', 'למי להתקשר')))}`;
    const l = pattern(), m = l.slice(1).reduce((s, p, i) => s + PMRoute.dist(l[i], p), 0), r = PMSearch.reach(Q.t, Date.now(), Q.kmh), done = PMSearch.passed(l, ST.rec.pts.filter(p => p.t >= Q.t), Q.gap / 2), num = (id, v, u) => `<input id="${id}" type="number" inputmode="numeric" min="0" dir="ltr" value="${v}" aria-label="${u}">`, M = t('meters', 'מטרים');
    return `<p><b>${t('Call the emergency service first. This helps you search while they come.', 'קודם התקשר לשירות החירום. זה עוזר לחפש עד שיגיעו.')}</b></p>${acts(btn('data-tv-drawer="help"', t('Whom to call', 'למי להתקשר')))}
      <div class="tv-flds">${fld(t('Last seen at', 'נראה לאחרונה בשעה'), `<input id="fd-qt" type="datetime-local" dir="ltr" value="${local(Q.t)}">`)}${fld(t('Could be moving at', 'יכול לנוע במהירות'), sel('fd-qk', Q.kmh, [1, 2, 3, 4, 5, 6, 10].map(k => [k, E.speed(k / 3.6)])))}</div>
      ${acts(...[[15, t('15 min ago', 'לפני 15 דק׳')], [60, t('1 h ago', 'לפני שעה')], [180, t('3 h ago', 'לפני 3 שעות')]].map(([k, n]) => btn(`data-fd-qago="${k}"`, n)))}
      <p class="tv-planline">${r < 20 ? `<b class="tv-late">${t('Say when the person was last seen: then the ring tells how far they can be.', 'ציין מתי נראה האדם לאחרונה: אז תראה הטבעת עד כמה הוא יכול להיות רחוק.')}</b></p><p class="tv-planline">` : ''}${t('Can be as far as', 'יכול להיות במרחק של עד')} <b><bdi>${fmtDist(r)}</bdi></b> ${t('in a straight line by now (the ring).', 'בקו ישר עד עכשיו (הטבעת).')}</p>
      ${SP.t ? `<p class="tv-planline">${t('Orange is within reach over this ground, round water and cliffs.', 'בכתום: השטח שאפשר להגיע אליו, סביב מים ומצוקים.')}${SP.miss ? ` <b class="tv-late">${t('Water and paths did not come.', 'מים ושבילים לא הגיעו.')}</b>` : ''}${SP.cut ? ` ${t(`Shown up to ${fmtDist(8000)}.`, `מוצג עד ${fmtDist(8000)}.`)}` : ''}</p>` : ''}${SP.err ? late(SP.err) : ''}${acts(btn('id="fd-qspread"', SP.busy ? t('Reading the ground…', 'קורא את פני השטח…') : t('How far over this ground', 'עד כמה בשטח הזה')))}
      <h4>${t('Lines to walk', 'קווים להליכה')}</h4>${seg('data-fd-qkind', Q.kind, [['lines', t('Side by side', 'זה לצד זה')], ['square', t('Growing square', 'ריבוע גדל')], ['sectors', t('Sectors', 'גזרות')]])}
      ${note(Q.kind === 'lines' ? t('For an area with no better hint, or for several people in a row.', 'לשטח בלי רמז טוב יותר, או לכמה אנשים בשורה.') : Q.kind === 'square' ? t('When the last place is known well.', 'כשהמקום האחרון ידוע היטב.') : t('For a small area round a known place: you pass the middle three times.', 'לשטח קטן סביב מקום ידוע: עוברים במרכז שלוש פעמים.'))}
      <div class="tv-flds">${Q.kind === 'sectors' ? fld(`${t('Length of a leg', 'אורך קטע')}, ${M}`, num('fd-qradius', Q.radius, M)) : fld(`${t('Between the lines', 'בין הקווים')}, ${M}`, num('fd-qgap', Q.gap, M))}${Q.kind === 'lines' ? fld(`${t('Length', 'אורך')}, ${M}`, num('fd-qlong', Q.long, M)) + fld(`${t('Width', 'רוחב')}, ${M}`, num('fd-qwide', Q.wide, M)) : Q.kind === 'square' ? fld(t('Number of legs', 'מספר קטעים'), num('fd-qlegs', Q.legs, '')) : ''}${fld(t('Direction of the first line, degrees', 'כיוון הקו הראשון, מעלות'), num('fd-qaz', Q.az, '°'))}</div>
      <p class="tv-planline"><bdi>${fmtDist(m)}</bdi> ${t('to walk', 'להליכה')}${done ? `. ${t(`Your track passed ${Math.round(done.part * 100)} of 100 parts of this area.`, `המסלול שלך עבר ${Math.round(done.part * 100)} חלקים מתוך 100 של השטח.`)}` : ''}</p>
      ${acts(btn('id="fd-quse"', t('Follow these lines', 'עקוב אחר הקווים'), true), btn('id="fd-qoff"', t('Clear', 'נקה')))}
      ${note(t('Choose the space between the lines so that you would see a person halfway. Record a track to know what was passed. Call out, stop and listen. Several phones see each other under Share with a group.', 'בחר מרווח שבו תראה אדם במחצית הדרך. הקלט מסלול כדי לדעת מה נבדק. קרא בקול, עצור והקשב. כמה טלפונים רואים זה את זה תחת שיתוף בקבוצה.'))}`;
  }

  // ---------- on the map ----------
  function draw(g, toPx, w, h) {
    begin();
    const near = ([x, y]) => x > -20 && y > -20 && x < w + 20 && y < h + 20; g.save(); g.setLineDash([]);
    if (SH.poly) { g.fillStyle = 'rgba(64,150,255,.34)'; g.beginPath(); for (const r of SH.poly) { const q = r.map(p => toPx(p.lat, p.lon)); if (!q.some(near) && !near([(q[0][0] + q[2][0]) / 2, (q[0][1] + q[2][1]) / 2])) continue; q.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); } g.fill(); ring(g, toPx, SH.p, SH.far, '#4096ff'); dot(g, toPx(SH.p.lat, SH.p.lon), '#4096ff', 6); }
    if (Q.p) { drawSpread(g, toPx); const l = pattern().map(p => toPx(p.lat, p.lon)); for (const [c, lw] of [['#0e0e0d', 5], ['#ff8c5a', 2.5]]) { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); l.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); } const r = PMSearch.reach(Q.t, Date.now(), Q.kmh); if (r > 20) ring(g, toPx, Q.p, r, '#ff8c5a'); dot(g, toPx(Q.p.lat, Q.p.lon), '#ff8c5a', 7); }
    const put = [], free = (x, y) => !put.some(q => Math.abs(q[0] - x) < 90 && Math.abs(q[1] - y) < 22), mark = (p, c, name) => { const q = toPx(p.lat, p.lon); if (!near(q)) return; dot(g, q, c, 6); if (ST.zoom >= 13 && name && free(q[0], q[1] - 16)) { put.push([q[0], q[1] - 16]); E.pill(g, `\u2068${name.slice(0, 26)}\u2069`, q[0], q[1] - 16, w, h); } };
    for (const L of LI.l || []) if (L.on) for (const p of L.pts) mark(p, '#f0efea', p.name);
    if (F.l && ST.ov.found !== false) for (const p of (F.near && F.g ? F.g.flatMap(q => q.all) : F.l)) mark(p, COL[p.k % COL.length], nameOf(p)); g.restore();
  }
  // A dot with a dark rim
  const dot = (g, [x, y], c, r) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = c; g.strokeStyle = '#0e0e0d'; g.lineWidth = 2.5; g.fill(); g.stroke(); };
  // A dashed ring of so many meters
  function ring(g, toPx, p, m, c) { const a = toPx(p.lat, p.lon), q = PMView.go(p, 0, m), b = toPx(q.lat, q.lon), r = Math.hypot(a[0] - b[0], a[1] - b[1]); g.setLineDash([8, 6]); for (const [k, lw] of [['#0e0e0d', 4.5], [c, 2]]) { g.strokeStyle = k; g.lineWidth = lw; g.beginPath(); g.arc(a[0], a[1], r, 0, Math.PI * 2); g.stroke(); } g.setLineDash([]); }

  // ---------- what the buttons do ----------
  function bind(el) {
    const on = (q, f, ev = 'onclick') => { const b = el.querySelector(q); if (b) b[ev] = f; }, all = (q, f) => el.querySelectorAll(q).forEach(b => { b.onclick = () => f(b); }), pick = id => LI.l.find(q => q.id === id), at = s => { const [id, i] = s.split(':'); return pick(id).pts[i]; };
    all('[data-fd-map]', b => E.setBase(b.dataset.fdMap)); all('[data-fd-mapx]', b => { const id = b.dataset.fdMapx; MINE.splice(MINE.findIndex(q => q.id === id), 1); E.save('pm-maps', MINE); if (E.base() === id) E.setBase(''); PMAtlas.mine(MINE); E.render(); });
    for (const [q, k] of [['#fd-mn', 'name'], ['#fd-mz', 'z'], ['#fd-mu', 'url']]) on(q, e => { AT[k] = e.target.value; }, 'oninput');
    on('#fd-madd', () => { const r = PMAtlas.address(AT.url), z = parseInt(AT.z, 10); AT.err = r.why === 'http' ? t('The address must begin with https.', 'הכתובת חייבת להתחיל ב־https.') : r.why ? t('This is not the address of a map: it needs {z}, {x} and {y}, or a WMS GetMap.', 'זו אינה כתובת של מפה: נדרשים {z}, {x}, {y}, או WMS GetMap.') : ''; if (!AT.err) { const q = { id: `my-${Date.now().toString(36)}`, name: AT.name.trim() || r.url.split('/')[2], url: r.url, z: z >= 1 && z <= 22 ? z : 18 }; MINE.push(q); E.save('pm-maps', MINE); PMAtlas.mine(MINE); Object.assign(AT, { name: '', url: '', z: '' }); return E.setBase(q.id); } E.render(); });
    all('[data-fd-group]', b => { F.group = b.dataset.fdGroup; keepF(); E.render(); }); all('[data-fd-on]', b => { F.pick.push(b.dataset.fdOn); keepF(); E.render(); }); all('[data-fd-off]', b => { const k = b.dataset.fdOff; if (k.startsWith('own')) F.own.splice(+k.slice(3), 1); else F.pick = F.pick.filter(x => x !== k); keepF(); E.render(); });
    on('#fd-word', e => { F.word = e.target.value; }, 'oninput'); on('#fd-word', e => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); addWord(); } }, 'onkeydown'); on('#fd-add', addWord); all('[data-fd-tip]', b => { const q = F.tips[b.dataset.fdTip]; if (q.id) { if (!F.pick.includes(q.id)) F.pick.push(q.id); } else F.own.push({ all: [q.tag] }); F.tips = null; F.word = ''; keepF(); E.render(); });
    on('#fd-where', e => { F.where = e.target.value; keepF(); }, 'onchange'); on('#fd-near', () => { F.near = !F.near; F.g = null; keepF(); E.render(); }); on('#fd-far', e => { F.far = +e.target.value; keepF(); }, 'onchange'); on('#fd-go', () => { if (!F.busy) search(); }); on('#fd-clear', () => { F.l = F.g = null; E.store.del('mapfound'); E.render(); }); on('#fd-ql', e => { F.ql = e.target.value; }, 'oninput'); on('#fd-qlgo', () => { if (F.ql.trim() && !F.busy) search(F.ql); });
    all('[data-fd-show]', b => { const p = F.l[b.dataset.fdShow]; E.show({ lat: p.lat, lon: p.lon, name: nameOf(p) }); }); all('[data-fd-go]', b => { const p = F.l[b.dataset.fdGo]; E.goTo({ lat: p.lat, lon: p.lon, name: nameOf(p) }); }); all('[data-fd-gshow]', b => E.show(F.g[b.dataset.fdGshow])); all('[data-fd-stand]', b => { const q = F.g[b.dataset.fdStand]; E.stand({ lat: q.lat, lon: q.lon }, F.far); });
    on('#fd-keep', () => { addList(F.kinds.map(word).join(', ').slice(0, 60), F.l.map(p => ({ lat: p.lat, lon: p.lon, name: nameOf(p), what: p.sub || '' }))); ST.mapDrawer = 'lists'; E.render(); });
    on('#fd-ln', e => { LI.name = e.target.value; }, 'oninput'); on('#fd-lt', e => { LI.text = e.target.value; }, 'oninput'); on('#fd-ladd', () => { const r = PMFind.paste(LI.text, q => E.host().coords(q)); LI.bad = r.l.length || r.bad.length ? r.bad : [LI.text.trim().slice(0, 40) || '…']; if (r.l.length) { const n = LI.name.trim() || t('List', 'רשימה'); LI.text = r.bad.join('\n'); LI.name = ''; addList(n, r.l); E.fit(r.l); } E.render(); });
    all('[data-fd-lon]', b => { const q = pick(b.dataset.fdLon); q.on = !q.on; keepL(); }); all('[data-fd-lopen]', b => { LI.open = LI.open === b.dataset.fdLopen ? '' : b.dataset.fdLopen; E.render(); }); all('[data-fd-lfit]', b => { const q = pick(b.dataset.fdLfit); q.on = true; ST.mapDrawer = ''; keepL(); E.fit(q.pts); E.render(); }); all('[data-fd-ldel]', b => { LI.l = LI.l.filter(q => q.id !== b.dataset.fdLdel); keepL(); });
    all('[data-fd-lout]', b => { const q = pick(b.dataset.fdLout); E.out(`${q.name.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'list'}.gpx`, 'application/gpx+xml', PMFiles.write('gpx', { points: q.pts, lines: [] })); }); all('[data-fd-lshow]', b => E.show(at(b.dataset.fdLshow))); all('[data-fd-lgo]', b => E.goTo(at(b.dataset.fdLgo)));
    for (const [q, k] of [['#fd-sfar', 'far'], ['#fd-seye', 'eye'], ['#fd-sthing', 'thing']]) on(q, e => { SH[k] = +e.target.value; shedWork(); }, 'onchange'); on('#fd-sme', () => shedFrom(E.spot())); on('#fd-soff', () => { Object.assign(SH, { p: null, r: null, poly: null }); ST.mapDrawer = ''; E.render(); });
    on('#fd-qme', () => seekFrom(E.spot())); on('#fd-qmid', () => seekFrom(E.center())); all('[data-fd-qago]', b => { Q.t = Date.now() - b.dataset.fdQago * 6e4; SP.L = SP.t = null; keepQ(); seekFit(); }); on('#fd-qspread', spreadWork); on('#fd-qoff', () => { Q.p = null; SP.L = SP.t = null; Q.t = null; ST.mapDrawer = ''; keepQ(); E.render(); }); on('#fd-qt', e => { const ms = Date.parse(e.target.value); if (ms) { Q.t = Math.min(ms, Date.now()); keepQ(); } }, 'onchange'); on('#fd-qk', e => { Q.kmh = +e.target.value; keepQ(); }, 'onchange'); all('[data-fd-qkind]', b => { Q.kind = b.dataset.fdQkind; keepQ(); });
    for (const [q, k, lo, hi] of [['#fd-qgap', 'gap', 2, 1000], ['#fd-qlong', 'long', 10, 20000], ['#fd-qwide', 'wide', 10, 20000], ['#fd-qlegs', 'legs', 2, 60], ['#fd-qradius', 'radius', 10, 10000], ['#fd-qaz', 'az', 0, 360]]) on(q, e => { const v = Math.round(+e.target.value); if (Number.isFinite(v)) Q[k] = Math.max(lo, Math.min(hi, v)); if (k !== 'az' && Q.wide / Q.gap > 100) Q.gap = Math.ceil(Q.wide / 100); keepQ(); }, 'onchange'); on('#fd-quse', () => E.follow(pattern()));
  }
  // The sheets and their titles
  const SHEETS = { atlas: [() => t('More maps', 'עוד מפות'), atlasHtml], objects: [() => t('Find things', 'חיפוש דברים'), objectsHtml], lists: [() => t('My lists', 'הרשימות שלי'), listsHtml], shed: [() => t('What can be seen', 'מה נראה מכאן'), shedHtml], seek: [() => t('Search for someone', 'חיפוש אדם'), seekHtml] };
  return { SHEETS, bind, draw, shedFrom, seekFrom, state: { F, LI, SH, Q, AT, MINE, SP } };
});
