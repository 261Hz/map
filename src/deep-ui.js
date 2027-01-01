/*
 * Sheets for what lies deeper: Galileo's signature (osnma-core.js), direction from a line of hills (ridge-core.js), ways between houses (gaps-core.js), flat open ground where a helicopter might come down (terrain-core.js),
 * repeaters, airspace, GPS as the aircraft around have it (air-core.js), and recordings of a receiver played through the app's own checks (replay-core.js).
 * Each has its own small state, and nothing is asked for until its button is pressed.
 */
(function (root, make) {
  // In Node, where the tests run, this file is a module; in the app it puts PMDeep on the page
  if (typeof module === 'object' && module.exports) module.exports = make(); else root.PMDeep = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  /*
   * E is what travel-ui.js lends: its words t(English, Hebrew), its ways of writing, what it knows of the map, and what src/travel-host.js fetches.
   */
  function make(E) {
    const { t, esc, ST, fmtDist, cardinal } = E, H = () => E.host();
    // Draws the page anew and leaves the sheet where the finger had it; only while that sheet is open
    function again(name) { if (name && ST.mapDrawer !== name) return; const y = document.getElementById('tv-map-drawer')?.scrollTop || 0; E.render(); const d = document.getElementById('tv-map-drawer'); if (d) d.scrollTop = y; }
    const btn = (attr, name, pri) => `<button type="button" ${attr}${pri ? ' class="pri"' : ''}>${name}</button>`, acts = (...l) => `<div class="tv-acts">${l.join('')}</div>`, late = s => `<p class="tv-late" role="status"><b>${s}</b></p>`, dim = s => `<p class="small dim">${s}</p>`;
    const row = (name, sub, b = '') => `<div class="tv-help"><span><b>${name}</b>${sub.filter(Boolean).map(s => `<small>${s}</small>`).join('')}</span>${b}</div>`;
    const way = (s, p) => `<bdi>${fmtDist(PMTravel.meters(s, p))}</bdi> <bdi>${Math.round(PMTravel.bearingTo(s, p)) % 360}° ${cardinal(PMTravel.bearingTo(s, p))}</bdi>`;
    const NO_NET = () => t('No answer. Is there a signal?', 'לא התקבלה תשובה. האם יש רשת?'), LOOK = () => t('Looking…', 'מחפש…');
    // The point that a sheet speaks of: the middle of the map
    const mid = () => E.center(), far = (a, b, m) => !a || PMTravel.meters(a, b) > m;
    /** One question with its button: q keeps {busy, err, at: for which place, r}. */
    async function ask(q, name, f) { q.busy = true; q.err = ''; q.r = null; q.at = mid(); again(name); try { q.r = await f(q.at); } catch (e) { q.err = e.message === 'off' ? 'off' : e.message === 'far' ? 'far' : 'net'; } q.busy = false; again(name); E.draw(); }
    const go = (q, attr, name) => acts(btn(`${attr}="1"${q.busy ? ' disabled' : ''}`, q.busy ? LOOK() : name, true)) + (q.err ? late(q.err === 'far' ? t('Too large an area. Come closer.', 'האזור גדול מדי. יש להתקרב.') : NO_NET()) : '');

    // ---------- Galileo's signature ----------
    const S = { l: null, no: false, seen: 0, drawn: 0 };
    // A page of a satellite, from the phone's receiver
    function nav(d) {
      if (!d || d.type !== 0x0601 || !d.hex || typeof PMOsnma === 'undefined' || !globalThis.crypto?.subtle) return; S.l ||= PMOsnma.listener(); S.seen++; S.l.feed(d.id, PMOsnma.hex(d.hex), d.at || Date.now());
      if (ST.mapDrawer === 'signed' && Date.now() - S.drawn > 3000) { S.drawn = Date.now(); S.l.idle().then(() => again('signed')); }
    }
    const verdict = () => { if (!S.l) return null; const s = S.l.state(); return { s, v: PMOsnma.verdict(s) }; };
    // A warning for the map when the signature does not hold, or null
    function bad() { const q = verdict(); return q && (q.v.word === 'forged' || q.v.word === 'late') ? q.v.word : null; }
    const WORD = { forged: () => t('Galileo’s signature does not fit: false signals may be on the air', 'החתימה של Galileo אינה מתאימה: ייתכן שמשודרים אותות מזויפים'), late: () => t('Galileo’s signed time is not the phone’s: old signals may be played again', 'השעה החתומה של Galileo אינה שעת הטלפון: ייתכן שמושמעים מחדש אותות ישנים') };
    // The sheet "Signed by Galileo"
    function signedHtml() {
      const q = verdict(), s = q?.s, v = q?.v, say = !q ? `<p>${t('No page of Galileo has come yet. It needs the GPS on, the open sky, and a phone that hands these pages over; many do not.', 'עדיין לא הגיע דף של Galileo. נדרשים GPS פועל, שמיים פתוחים וטלפון שמוסר את הדפים האלה; רבים אינם מוסרים אותם.')}</p>`
        : v.word === 'signed' ? `<p role="status"><b>${t('The signature holds', 'החתימה תקפה')}</b>: ${t(`${v.good} satellites proved that their orbits and clocks come from Galileo itself.`, `${v.good} לוויינים הוכיחו שהמסלולים והשעונים שלהם באים מ־Galileo עצמה.`)}</p>`
        : v.word === 'forged' || v.word === 'late' ? late(WORD[v.word]()) : v.word === 'off' ? late(t('Galileo itself says not to use the signature now.', 'Galileo עצמה מודיעה שלא להסתמך כעת על החתימה.'))
        : `<p role="status"><b>${t('Not known yet', 'עדיין לא ידוע')}</b>. ${s.why === 'key' ? t('The signature is made with a new key. The satellites send it out every few hours; keep the app open under the sky.', 'החתימה נעשתה במפתח חדש. הלוויינים משדרים אותו אחת לכמה שעות; השאר את היישום פתוח תחת השמיים.') : s.why === 'kind' || s.why === 'form' ? t('Galileo signs in a way that this version does not know.', 'Galileo חותמת באופן שגרסה זו אינה מכירה.') : s.why === 'sign' ? t('The signature of the key does not fit.', 'החתימה על המפתח אינה מתאימה.') : s.blocks?.[1] ? t(`Gathering the key: ${s.blocks[0]} of ${s.blocks[1]} pieces.`, `אוסף את המפתח: ${s.blocks[0]} מתוך ${s.blocks[1]} חלקים.`) : t('Listening. It takes some minutes under the open sky.', 'מאזין. זה אורך כמה דקות תחת שמיים פתוחים.')}</p>`;
      return `${say}${s ? `${s.sats.map(x => row(`E${String(x.prn).padStart(2, '0')}`, [x.at && !(x.badAt > x.at) ? t('proved', 'הוכח') : `<b class="tv-late">${t('does not fit', 'אינו מתאים')}</b>`, `${t('times checked', 'מספר הבדיקות')}: <bdi>${x.ok + x.bad}</bdi>`])).join('')}
        ${row(t('Time in the signal', 'השעה שבאות'), [s.off == null ? t('not heard yet', 'עדיין לא נקלטה') : Math.abs(s.off) < 3 ? t('fits the phone’s clock', 'מתאימה לשעון הטלפון') : `<bdi>${Math.abs(s.off).toFixed(0)} ${t('s', 'שנ׳')}</bdi> ${t('away from the phone’s clock', 'הפרש משעון הטלפון')}`])}${row(t('Pages heard', 'דפים שנקלטו'), [`<bdi>${s.pages}</bdi>`])}` : ''}
        ${dim(t('Only Galileo signs its message. GPS, GLONASS and BeiDou are not proved by it, and true signals that are caught and sent again within seconds still pass.', 'רק Galileo חותמת על המסר שלה. GPS, GLONASS ו־BeiDou אינם מוכחים כך, ואותות אמיתיים שנקלטו ושודרו שוב בתוך שניות עדיין יעברו.'))}`;
    }

    // ---------- the test by turning round ----------
    const V = { t: null, r: null, tick: 0, from: 0 };
    // Two readings a second, for a minute and a half at most, until the turn is whole
    function turnGo() { V.t = PMTurn.test(); V.r = null; V.from = Date.now(); clearInterval(V.tick); V.tick = setInterval(() => { const h = E.heading(); V.t.add(h == null ? NaN : h, E.sats()); if (V.t.turned() >= 1 && V.t.count() > 60 || Date.now() - V.from > 90000 || ST.mapDrawer !== 'turn') { clearInterval(V.tick); V.r = V.t.read(); V.r.none = !V.t.count(); V.t = null; } again('turn'); }, 500); again('turn'); }
    // The sheet "Turn round once"
    function turnHtml() {
      const r = V.r; return `<p>${t('Your body shades the satellites behind you. Hold the phone upright close to your chest, screen toward you, and turn once about yourself, slowly, in some 40 seconds, under the open sky.', 'הגוף מסתיר את הלוויינים שמאחוריך. החזק את הטלפון זקוף קרוב לחזה, כשהמסך אליך, והסתובב פעם אחת סביב עצמך, לאט, במשך כ־40 שניות, תחת שמיים פתוחים.')}</p>
        ${V.t ? `<p role="status"><b><bdi>${Math.round(V.t.turned() * 100)}%</bdi></b> ${t('of the turn', 'מן הסיבוב')}</p>` : acts(btn('data-dp-turn="1"', r ? t('Once more', 'שוב') : t('Begin', 'התחל'), true))}
        ${r ? r.none ? late(t('The compass is off, so the turn cannot be followed.', 'המצפן כבוי, ולכן אי אפשר לעקוב אחר הסיבוב.')) : r.word === 'true' ? `<p role="status"><b>${t('The satellites stand where they should.', 'הלוויינים נמצאים במקומם.')}</b> ${t(`${r.sats} of them faded one after another as you turned.`, `${r.sats} מהם נחלשו זה אחר זה כשהסתובבת.`)}</p>` : r.word === 'one' ? `${late(t('All of them faded together: they come from one place, so they are not satellites.', 'כולם נחלשו יחד: הם באים ממקום אחד, ולכן אינם לוויינים.'))}<p>${t('It stands toward', 'הוא נמצא בכיוון')} <b><bdi>${Math.round(r.dir)}° ${cardinal(r.dir)}</bdi></b></p>` : `<p role="status"><b>${t('Not sure.', 'לא ודאי.')}</b> ${t('Too few satellites showed it clearly. Try again in a more open place, more slowly.', 'מעט מדי לוויינים הראו זאת בבירור. נסה שוב במקום פתוח יותר, ולאט יותר.')}</p>` : ''}
        ${dim(t('Made for false signals from one transmitter. Several of them around you would pass.', 'מיועד לאותות מזויפים ממשדר אחד. כמה משדרים סביבך יעברו את הבדיקה.'))}`;
    }

    // ---------- direction from a line of hills ----------
    const R = { r: null, busy: false, err: '', prof: null, at: null };
    // The edge of the land all round, from heights near by and farther ones
    async function ridgeProfile(p) { if (R.prof && !far(R.at, p, 150)) return R.prof; const ring = (from, to, n) => { const l = []; for (let d = from; d <= to; d *= 1.35) for (let a = 0; a < 360; a += n) l.push(PMCard.polar(p, a, d)); return [p, ...l]; }, h = await E.heights(ring(300, 6000, 20), 700), f = await E.heights(ring(6000, 40000, 12), 5000); R.prof = PMRidge.profile(p, h, f); R.at = p; if (!R.prof) throw new Error('none'); return R.prof; }
    // The camera over the whole screen, with one button. It is closed when the picture is taken, or by the cross
    async function ridgeGo() {
      const p = E.spot(); R.err = ''; R.r = null; R.busy = true; again('ridge'); let prof; try { prof = await ridgeProfile(p); } catch (e) { R.err = 'net'; R.busy = false; return again('ridge'); }
      let cam; try { cam = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } }, audio: false }); } catch (e) { R.err = 'cam'; R.busy = false; return again('ridge'); }
      const box = document.createElement('div'); box.className = 'dp-cam'; box.innerHTML = `<video playsinline muted autoplay></video><p>${t('Hold the phone upright. The whole line between hills and sky should be in the picture.', 'החזק את הטלפון זקוף. כל הקו שבין הגבעות לשמיים צריך להיות בתמונה.')}</p><div><button type="button" class="x">${t('Close', 'סגור')}</button><button type="button" class="pri">${t('Take it', 'צלם')}</button></div>`; document.body.append(box); const v = box.querySelector('video'); v.srcObject = cam; v.play?.().catch(() => {});
      const end = () => { cam.getTracks().forEach(q => q.stop()); box.remove(); R.busy = false; again('ridge'); }; box.querySelector('.x').onclick = end;
      box.querySelector('.pri').onclick = () => {
        const W = v.videoWidth, Hh = v.videoHeight; if (!W) return; const w = 180, h = Math.round(w * Hh / W), c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(v, 0, 0, w, h); const o = ST.ori, D = Math.PI / 180, on = Number.isFinite(o.tilt) && Number.isFinite(o.roll) && Number.isFinite(o.pitch), up = on ? Math.asin(Math.max(-1, Math.min(1, -Math.cos(o.tilt * D)))) / D : 0, lean = on ? Math.atan2(-Math.sin(o.roll * D), Math.sin(o.pitch * D)) / D : 0;
        const e = PMRidge.edge(g.getImageData(0, 0, w, h)), m = PMRidge.match(e.y, w, h, prof, { pitch: up, roll: lean }), hd = E.heading(); R.r = { ...m, weak: e.weak, lean: on, hd, sure: m.sure && e.weak < .35 }; end();
      };
    }
    // The sheet "Direction by the hills"
    function ridgeHtml() {
      const r = R.r, s = E.spot(), d = r && r.hd != null ? ((r.hd - r.az + 540) % 360) - 180 : null;
      return `<p>${t('Take a picture of the line between hills and sky. It is laid on the heights of the ground around you, and that gives the direction, with no magnet.', 'צלם את הקו שבין הגבעות לשמיים. הוא מונח על גובהי הקרקע סביבך, וכך מתקבל הכיוון, ללא מגנט.')}</p>${s.saved ? `<p class="tv-late">${t('Counted from a position that is not live', 'נמדד ממיקום שאינו חי')}: ${E.sourceSay(s)}</p>` : ''}
        ${acts(btn(`data-dp-ridge="1"${R.busy ? ' disabled' : ''}`, R.busy ? LOOK() : t('Open the camera', 'פתח את המצלמה'), true))}${R.err ? late(R.err === 'cam' ? t('The camera did not open. Allow it in Android’s settings for this app.', 'המצלמה לא נפתחה. אפשר אותה בהגדרות Android ליישום זה.') : t('The heights did not come.', 'הגבהים לא הגיעו.')) : ''}
        ${r ? r.sure ? `<p role="status">${t('The middle of the picture points to', 'אמצע התמונה פונה אל')} <b><bdi>${Math.round(r.az) % 360}° ${cardinal(r.az)}</bdi></b>.</p>${d == null ? '' : `<p>${Math.abs(d) < 4 ? t('The compass agrees, within 4°.', 'המצפן מסכים, עד 4°.') : `<b class="tv-late">${t('The compass is off by', 'המצפן שגוי ב־')} <bdi>${Math.round(Math.abs(d))}°</bdi>.</b>`}</p>${Math.abs(d) >= 4 && E.canHold() ? acts(btn('data-dp-hold="1"', t('Go by the hills and the gyroscope', 'לפי הגבעות והג׳ירוסקופ'))) : ''}`}`
          : late(t('Not sure. The line in the picture fits more than one direction, or trees and houses stand before the hills.', 'לא ודאי. הקו שבתמונה מתאים ליותר מכיוון אחד, או שעצים ובתים מסתירים את הגבעות.')) : ''}
        ${E.held() ? acts(btn('data-dp-free="1"', t('Back to the compass', 'חזרה למצפן'))) : ''}${dim(t('The picture stays on the phone and is not kept. It needs hills that stand out, and heights that are on the phone or a signal.', 'התמונה נשארת בטלפון ואינה נשמרת. נדרשות גבעות בולטות, וגבהים שבטלפון או רשת.'))}`;
    }

    // ---------- ways between houses ----------
    const G = { r: null, at: null, busy: false, err: '', on: false };
    const gapsGo = () => ask(G, 'gaps', async p => { const b = await H().houses(p, 450); let w = [], known = true; try { w = await E.osm(PMRoute.box([p], 500), PMRoute.box([p], 400)); } catch (e) { known = false; } G.on = true; return { l: PMGaps.gaps(b, p, w).filter(q => !q.drawn), n: b.length, known }; });
    // The sheet "Between houses"
    function gapsHtml() {
      const r = G.r; return `<p>${t('Narrow ways between buildings, near the middle of the map, that the map does not draw.', 'מעברים צרים בין בניינים, סמוך למרכז המפה, שהמפה אינה מציירת.')}</p>${go(G, 'data-dp-gaps', t('Look here', 'חפש כאן'))}
        ${r ? `${r.known ? '' : `<p>${t('The trails did not come, so some of these may be on the map already.', 'השבילים לא הגיעו, ולכן ייתכן שחלק מאלה כבר מופיעים במפה.')}</p>`}${r.l.length ? `<p><bdi>${r.l.length}</bdi> ${t('found, drawn in violet', 'נמצאו, מצוירים בסגול')}</p>${r.l.slice(0, 15).map((q, i) => row(`${fmtDist(q.m)}, ${t('wide', 'רוחב')} ${E.small(q.w)}`, [way(E.spot(), q.line[q.line.length >> 1]), q.open === 2 ? t('no house at either end', 'אין בית באף קצה') : t('a house stands at an end', 'בית עומד בקצה')], btn(`data-dp-gap="${i}"`, t('Show', 'הצג')))).join('')}` : `<p>${r.n ? t('None found here.', 'לא נמצאו כאן.') : t('No buildings are known here.', 'לא ידוע על בניינים כאן.')}</p>`}` : ''}
        ${dim(t('From the outlines of buildings alone (Overture Maps, OpenStreetMap). Fences, gates and steps are not known, and most such gaps are private.', 'לפי קווי המתאר של הבניינים בלבד (Overture Maps, OpenStreetMap). גדרות, שערים ומדרגות אינם ידועים, ורוב המעברים האלה פרטיים.'))}`;
    }

    // ---------- flat open ground ----------
    const L = { r: null, at: null, busy: false, err: '' };
    const landGo = () => ask(L, 'land', async p => {
      const b = PMRoute.box([p], 1500), ways = await E.osm(b, PMRoute.box([p], 1200)), h = await E.heights([p, ...[0, 90, 180, 270].map(a => PMCard.polar(p, a, 1500))], 800), g = PMTerrain.land(b, h, ways), sq = await H().squares(PMRoute.box([p], 1600)).catch(() => []); let wires = null;
      try { const q = b.map(v => v.toFixed(3)).join(','), j = await H().things(`[out:json][timeout:40];way[power~"^(line|minor_line)$"](${q});out geom;`); wires = (j.elements || []).map(w => w.geometry.map(x => ({ lat: x.lat, lon: x.lon }))); } catch (e) { /* told on the sheet */ }
      // Not under trees, on houses, on water or under a power line, as far as the map knows
      const inside = (r, u, v) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > v) !== (r[j][1] > v) && u < (r[j][0] - r[i][0]) * (v - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; }, block = ({ x, y, d }, q) => { const [X, Y] = PMTopo.tileXY(q.lat, q.lon, 14), u = X - x, v = Y - y; return u >= 0 && u < 1 && v >= 0 && v < 1 && [d.building, d.water, d.landcover.filter(f => f.p.class === 'wood')].some(l => l.some(f => f.type === 3 && f.g.filter(r => inside(r, u, v)).length % 2)); };
      const near = (q, g2, m) => g2.some((a, i) => i && PMRoute.dist(q, PMRoute.near ? PMRoute.near(q, g2[i - 1], a) : a) < m), ok = q => { const ring = [q, ...[0, 45, 90, 135, 180, 225, 270, 315].map(a => PMCard.polar(q, a, 20))]; return !ring.some(x => sq.some(s => block(s, x))) && !(wires || []).some(w => near(q, w, 60)); };
      return { l: PMTerrain.flats(g, p, { wide: 30, tilt: 5, far: 1500, ok }), wires: wires !== null, map: sq.length > 0 };
    });
    // The sheet "Flat open ground"
    function landHtml() {
      const r = L.r; return `<p>${t('Flat ground of 30 meters and more across, leaning 5° at most, with no house, wood, water or power line on the map. Crews on the ground are commonly taught to look for such a place for a rescue helicopter.', 'קרקע שטוחה ברוחב 30 מטרים ומעלה, בשיפוע של 5° לכל היותר, ללא בית, יער, מים או קו חשמל במפה. צוותים על הקרקע לומדים בדרך כלל לחפש מקום כזה למסוק חילוץ.')}</p>${go(L, 'data-dp-land', t('Look near the middle of the map', 'חפש סמוך למרכז המפה'))}
        ${r ? `${r.wires ? '' : late(t('Power lines were not read.', 'קווי החשמל לא נקראו.'))}${r.map ? '' : late(t('Woods and houses were not read.', 'יערות ובתים לא נקראו.'))}${r.l.length ? r.l.map((q, i) => row(`${i + 1}. ${t('some', 'כ־')} ${fmtDist(q.wide)} ${t('across', 'רוחב')}`, [way(E.spot(), q), `${t('leans', 'שיפוע')} <bdi>${q.tilt.toFixed(0)}°</bdi>`, `<bdi dir="ltr">${q.lat.toFixed(5)}, ${q.lon.toFixed(5)}</bdi>`], btn(`data-dp-flat="${i}"`, t('Show', 'הצג')))).join('') : `<p>${t('None found within a mile.', 'לא נמצא עד מרחק של כקילומטר וחצי.')}</p>`}` : ''}
        ${dim(t('The pilot decides, not this list. Single trees, wires to houses, fences, soft ground and parked cars are not known. Tell the rescuers the coordinates and what stands around.', 'הטייס מחליט, לא הרשימה הזאת. עצים בודדים, כבלים לבתים, גדרות, קרקע רכה ומכוניות חונות אינם ידועים. מסור לחילוץ את הקואורדינטות ואת מה שעומד מסביב.'))}`;
    }

    // ---------- repeaters ----------
    const Q = { r: null, at: null, busy: false, err: '' }, repGo = () => ask(Q, 'repeat', async p => { const q = await H().repeaters(); return { l: PMAir.repeaters(q.l, p), at: q.at }; }), mhz = v => `<bdi dir="ltr">${(v / 1e6).toFixed(4).replace(/0$/, '')} MHz</bdi>`;
    // The sheet "Radio repeaters"
    function repHtml() {
      const r = Q.r; return `<p>${t('Relays of radio amateurs: a hand radio that reaches one is heard far away. Listening is free; to speak you need a license, except when a life is in danger and nothing else works.', 'ממסרים של חובבי רדיו: מכשיר יד שמגיע לממסר נשמע למרחוק. ההאזנה חופשית; לדיבור נדרש רישיון, אלא אם יש סכנת חיים ושום אמצעי אחר אינו פועל.')}</p>${go(Q, 'data-dp-rep', r ? t('Look again', 'חפש שוב') : t('Get the list (about 12 MB)', 'הורד את הרשימה (כ־12 מ״ב)'))}
        ${r ? r.l.length ? r.l.map((q, i) => row(`${esc(q.call)} ${mhz(q.hz)}`, [`${way(Q.at, q)}${q.town ? ` · <bdi>${esc(q.town)}</bdi>` : ''}`, `${q.send !== q.hz ? `${t('send on', 'שידור ב־')} ${mhz(q.send)}` : t('send on the same', 'שידור באותו תדר')}${q.tone ? ` · ${t('tone', 'צליל')} <bdi>${esc(q.tone)}</bdi>` : ''}${q.mode ? ` · <bdi>${esc(q.mode)}</bdi>` : ''}`], btn(`data-dp-rsee="${i}"`, t('Show', 'הצג')))).join('') : `<p>${t('None within 150 km.', 'אין עד מרחק של 150 ק״מ.')}</p>` : ''}
        ${dim(t('From HearHam’s open list, written by amateurs themselves: some entries are old or wrong. Kept on the phone, so it works later with no signal.', 'מן הרשימה הפתוחה של HearHam, שכותבים החובבים עצמם: חלק מן הרשומות ישנות או שגויות. נשמרת בטלפון, ולכן פועלת אחר כך ללא רשת.'))}`;
    }

    // ---------- airspace ----------
    const A = { r: null, at: null, busy: false, err: '', on: false }, airGo = () => { A.on = true; return ask(A, 'airspace', p => H().airspace(p)); };
    const lev = (q, up) => (!q ? up ? t('up to what lies above', 'עד מה שמעליו') : t('the ground', 'הקרקע') : !q.ft && q.of === 'ground' ? t('the ground', 'הקרקע') : q.of === 'level' ? `FL${Math.round(q.ft / 100)}` : `<bdi>${q.ft.toLocaleString('en-US')} ft</bdi>${q.of === 'ground' ? ` ${t('over the ground', 'מעל הקרקע')}` : ''}`);
    const CLS = { A: () => t('instrument flight only', 'טיסת מכשירים בלבד'), B: () => t('a large airport: clearance needed', 'נמל תעופה גדול: נדרש אישור'), C: () => t('an airport with radar: radio contact needed', 'נמל תעופה עם מכ״ם: נדרש קשר רדיו'), D: () => t('an airport with a tower: radio contact needed', 'נמל תעופה עם מגדל: נדרש קשר רדיו'), E: () => t('controlled', 'מפוקח'), 'MODE C': () => t('a transponder is needed', 'נדרש משיבון'), P: () => t('prohibited', 'אסור'), R: () => t('restricted', 'מוגבל'), W: () => t('warning area over the sea', 'אזור אזהרה מעל הים'), MOA: () => t('military training', 'אימונים צבאיים'), A_: () => t('alert area: much training', 'אזור ערנות: אימונים רבים') };
    // The sheet "Airspace"
    function airHtml() {
      const s = mid(); if (!E.inUS(s)) return `<p>${t('Only the United States publish this with no key. For the rest of the world the free source, OpenAIP, needs a key of your own.', 'רק ארצות הברית מפרסמת זאת ללא מפתח. לשאר העולם המקור החינמי, OpenAIP, דורש מפתח אישי.')}</p>`; const r = A.r, l = r ? PMAir.over(r, s) : [];
      return `<p>${t('What lies over the middle of the map, from the ground up.', 'מה נמצא מעל מרכז המפה, מן הקרקע ומעלה.')}</p>${go(A, 'data-dp-air', r && !far(A.at, s, 25000) ? t('Look again', 'חפש שוב') : t('Look here', 'חפש כאן'))}${r ? `${l.length ? l.map(q => row(`${q.special ? '' : q.cls.length === 1 ? `${t('Class', 'סיווג')} ` : ''}<bdi>${esc(q.cls)}</bdi>: ${(q.special && q.cls === 'A' ? CLS.A_ : CLS[q.cls] || (() => ''))()}`, [`<bdi>${esc(q.name)}</bdi>`, `${lev(q.low)} – ${lev(q.high, true)}`, q.times ? `<bdi>${esc(q.times)}</bdi>` : ''])).join('') : `<p>${t('Nothing but free air is known here.', 'לא ידוע כאן אלא על מרחב חופשי.')}</p>`}<button type="button" class="tv-sw" data-dp-airon="1" aria-pressed="${A.on}"><span>${t('Draw the areas on the map', 'צייר את האזורים במפה')}</span><i></i></button>` : ''}
        ${dim(t('FAA. For knowing what flies over you, not for flying: temporary closures are not in it. For a drone ask B4UFLY or LAANC.', 'FAA. לידיעה מה טס מעליך, לא לטיסה: סגירות זמניות אינן כלולות. לרחפן יש לבדוק ב־B4UFLY או ב־LAANC.'))}`;
    }

    // ---------- GPS as the aircraft have it ----------
    const P = { r: null, at: null, busy: false, err: '', w: null, wind: null }, gpsGo = () => ask(P, 'skygps', async p => { const l = await H().planesWide(p.lat, p.lon); skyList(l, Date.now()); P.wind = PMPlanes.felt({ ac: l }, { lat: p.lat, lon: p.lon }, { far: 150, step: 1500, geoid: (a, b) => PMGeoid.at(a, b), blind: x => PMPlanes.blind(x) }); return P.w.now(); });
    // Each list of aircraft that the app gets anyway is listened to as well, so that it is known whose GPS was good before. A place far from the last one begins anew.
    function skyList(l, at) { if (typeof PMAir === 'undefined') return; if (!P.w || far(P.from, mid(), 300000)) { P.w = PMAir.watcher(); P.from = mid(); } P.w.add(l, at); }
    // The sheet "GPS in the sky around"
    function gpsHtml() {
      const r = P.r, w = r?.where; return `<p>${t('Every aircraft sends how well it knows its own place. Where many of them do not know it, GPS is likely being jammed or faked there.', 'כל כלי טיס משדר עד כמה מקומו ידוע לו. היכן שרבים מהם אינם יודעים, סביר שה־GPS שם משובש או מזויף.')}</p>${go(P, 'data-dp-gps', t('Look within 250 miles', 'חפש עד 400 ק״מ'))}
        ${r ? `<p role="status"><b class="${r.word === 'much' || r.word === 'some' ? 'tv-late' : ''}">${{ few: t('Too few aircraft to tell.', 'מעט מדי כלי טיס מכדי לקבוע.'), good: t('GPS looks good up there.', 'ה־GPS נראה תקין שם למעלה.'), some: t('Some have trouble with GPS.', 'לחלקם יש בעיה ב־GPS.'), much: t('Many have trouble with GPS.', 'לרבים יש בעיה ב־GPS.') }[r.word]}</b> ${t(`${r.bad.length} of ${r.n} aircraft fall short of what the rules ask, over the last half hour.`, `${r.bad.length} מתוך ${r.n} כלי טיס אינם עומדים בנדרש בתקנות, בחצי השעה האחרונה.`)} ${t('Last heard', 'נשמע לאחרונה')} <bdi>${E.clock(r.at)}</bdi>.</p>${r.leaps + r.heights >= 3 ? late(t(`Signs of false signals: ${r.leaps} leaped, ${r.heights} give a height that does not fit.`, `סימנים לאותות מזויפים: ${r.leaps} קפצו, ${r.heights} מוסרים גובה שאינו מתאים.`)) : ''}${w && r.word !== 'good' && r.word !== 'few' ? row(t('Where', 'היכן'), [way(E.spot(), w), `${t('within', 'בתוך')} ${fmtDist(w.m)}`], btn('data-dp-gsee="1"', t('Show', 'הצג'))) : ''}${P.wind?.levels.some(q => q.u != null) ? `<h4>${t('The wind up there, as they feel it', 'הרוח שם למעלה, כפי שהם מרגישים אותה')}</h4>${P.wind.levels.filter(q => q.u != null).slice(0, 8).map(q => row(E.height(q.z), [`${E.speed(Math.hypot(q.u, q.v))} ${t('from', 'מכיוון')} ${cardinal((Math.atan2(-q.u, -q.v) * 180 / Math.PI + 360) % 360)}${q.T != null ? ` · ${E.warm(q.T)}` : ''}`])).join('')}` : ''}` : ''}
        ${dim(t('From adsb.lol and adsb.fi, volunteers’ antennas. High up a jammer reaches much farther than on the ground, so trouble there does not mean trouble where you stand, and the other way round.', 'מ־adsb.lol ומ־adsb.fi, אנטנות של מתנדבים. בגובה רב משבש מגיע רחוק בהרבה מאשר על הקרקע, ולכן תקלה שם אינה אומרת תקלה במקום שבו אתה עומד, ולהפך.'))}`;
    }

    // ---------- recordings ----------
    const Y = { r: null, name: '', busy: false, err: '', rec: null }, EV = { leap: () => t('A jump that the speed does not explain', 'קפיצה שהמהירות אינה מסבירה'), stuck: () => t('The position froze', 'המיקום קפא'), jump: () => t('A jump farther than anyone can travel', 'קפיצה רחוקה מכפי שאפשר לנסוע'), jam: () => t('Something strong drowned the satellites', 'משהו חזק הטביע את הלוויינים'), spoof: () => t('Something strong took the place of the satellites', 'משהו חזק תפס את מקום הלוויינים'), gap: () => t('No position', 'אין מיקום'), weak: () => t('The satellites became much weaker', 'הלוויינים נחלשו מאוד'), 'told-jam': () => t('The receiver itself said: jammed', 'המקלט עצמו אמר: שיבוש'), 'told-spoof': () => t('The receiver itself said: faked', 'המקלט עצמו אמר: זיוף') };
    // Opens a recording and plays it at once
    async function playFile(f) { Y.busy = true; Y.err = ''; Y.r = null; Y.name = f.name; again('replay'); await new Promise(q => setTimeout(q, 30)); try { const rec = PMReplay.read(new Uint8Array(await f.arrayBuffer())); if (!rec) Y.err = 'kind'; else { Y.rec = rec; Y.r = PMReplay.play(rec); } } catch (e) { Y.err = 'kind'; } Y.busy = false; again('replay'); }
    const clock = (ms, from) => { const s = Math.round((ms - from) / 1000); return `<bdi>${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}</bdi>`; };
    // The sheet "Play a recording"
    function replayHtml() {
      const r = Y.r; return `<p>${t('Opens a recording of a GPS receiver, made elsewhere while GPS was jammed or faked, and plays it through the checks of this app: what would it have noticed, and when?', 'פותח הקלטה של מקלט GPS שנעשתה במקום אחר בזמן שיבוש או זיוף, ומריץ אותה דרך הבדיקות של היישום: מה היה מבחין, ומתי?')}</p><input type="file" id="dp-file" accept=".txt,.nmea,.ubx,.log,.csv" hidden aria-label="${t('A recording', 'הקלטה')}">${acts(btn(`data-dp-play="1"${Y.busy ? ' disabled' : ''}`, Y.busy ? t('Reading…', 'קורא…') : t('Open a recording', 'פתח הקלטה'), true))}${Y.err ? late(t('This is none of the kinds that are read: GnssLogger text, NMEA, or u-blox UBX.', 'זה אינו אחד מן הסוגים שנקראים: טקסט של GnssLogger, ‏NMEA או UBX של u-blox.')) : ''}
        ${r ? `<p><b><bdi>${esc(Y.name)}</bdi></b><br>${t(`${r.n} positions in`, `${r.n} מיקומים לאורך`)} ${clock(r.to, r.from)}, ${t('within', 'בתוך')} ${fmtDist(r.span)}</p>${r.events.length ? r.events.slice(0, 60).map(e => row(`${clock(e.t, r.from)} ${EV[e.k]()}`, [`${t('for', 'במשך')} ${clock(e.end, e.t)}`, e.k === 'leap' || e.k === 'jump' ? fmtDist(e.v) : ''])).join('') : `<p>${t('Nothing was noticed.', 'לא הובחן דבר.')}</p>`}` : ''}
        ${dim(t('Free recordings: Zenodo 15911589 (Jammertest 2024, u-blox; unpack it first) and Zenodo 22289148 (Android phones). Nothing of it touches your own position.', 'הקלטות חינמיות: Zenodo 15911589 ‏(Jammertest 2024, ‏u-blox; יש לפרוס תחילה) ו־Zenodo 22289148 (טלפוני Android). דבר מזה אינו נוגע במיקום שלך.'))}`;
    }

    // ---------- on the map ----------
    function draw(g, toPx) {
      const line = (l, color, w, dash = []) => { g.beginPath(); l.forEach((p, i) => { const q = toPx(p.lat, p.lon); if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); }); g.strokeStyle = color; g.lineWidth = w; g.setLineDash(dash); g.stroke(); }, D = ST.mapDrawer; g.save(); g.lineJoin = g.lineCap = 'round';
      if (A.r && (A.on || D === 'airspace')) for (const a of A.r) if (!/^(E|A|MODE C)$/.test(a.cls) || a.special) for (const P2 of a.polys) line(P2[0].map(q => ({ lat: q[1], lon: q[0] })), a.special ? '#b3261e' : a.cls === 'B' ? '#1f4fa3' : a.cls === 'C' ? '#8a1f6e' : '#1f4fa3', 2, a.cls === 'D' ? [7, 4] : []);
      if (G.r && (G.on || D === 'gaps') && ST.zoom >= 15) for (const q of G.r.l) { line(q.line, '#ffffff', 5); line(q.line, '#7a2fb0', 3, q.open === 2 ? [] : [4, 5]); }
      const dot = (p, s, c) => { const [x, y] = toPx(p.lat, p.lon); g.setLineDash([]); g.beginPath(); g.arc(x, y, 11, 0, 7); g.fillStyle = c; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); g.fillStyle = '#fff'; g.font = '600 12px Inter, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y); };
      if (D === 'land' || L.show) (L.r?.l || []).forEach((q, i) => dot(q, String(i + 1), '#17743a')); if (D === 'repeat' || Q.show) (Q.r?.l || []).forEach(q => dot(q, 'R', '#5b4a9e')); if (D === 'skygps' || P.show) for (const q of P.r?.bad || []) dot(q, '!', '#b3261e'); g.restore();
    }
    // Ties the buttons of these sheets
    function bind(el) {
      const all = (k, f) => el.querySelectorAll(`[data-dp-${k}]`).forEach(b => { b.onclick = () => f(b.getAttribute(`data-dp-${k}`), b); });
      all('turn', turnGo); all('ridge', ridgeGo); all('hold', () => { E.holdBy(R.r.az, R.r.hd); again('ridge'); }); all('free', () => { E.holdOff(); again(); }); all('gaps', gapsGo); all('gap', i => { const q = G.r.l[+i]; E.show(q.line[q.line.length >> 1], 18); }); all('land', landGo); all('flat', i => { L.show = true; E.show(L.r.l[+i], 17); }); all('rep', repGo); all('rsee', i => { Q.show = true; E.show(Q.r.l[+i], 13); });
      all('air', airGo); all('airon', () => { A.on = !A.on; again('airspace'); E.draw(); }); all('gps', gpsGo); all('gsee', () => { P.show = true; E.show(P.r.where, 8); }); all('play', () => el.querySelector('#dp-file').click()); const f = el.querySelector('#dp-file'); if (f) f.onchange = () => { if (f.files[0]) playFile(f.files[0]); };
      all('go', k => { ST.mapDrawer = k; E.render(); });
    }
    const SHEETS = { signed: [() => t('Signed by Galileo', 'חתום על ידי Galileo'), signedHtml], turn: [() => t('Turn round once', 'סיבוב אחד במקום'), turnHtml], ridge: [() => t('Direction by the hills', 'כיוון לפי הגבעות'), ridgeHtml], gaps: [() => t('Between houses', 'בין בתים'), gapsHtml], land: [() => t('Flat open ground', 'קרקע שטוחה ופתוחה'), landHtml], repeat: [() => t('Radio repeaters', 'ממסרי רדיו'), repHtml], airspace: [() => t('Airspace', 'מרחב אווירי'), airHtml], skygps: [() => t('GPS in the sky around', 'GPS בשמיים מסביב'), gpsHtml], replay: [() => t('Play a recording', 'השמעת הקלטה'), replayHtml] };
    return { SHEETS, bind, draw, nav, bad, skyList, warn: k => WORD[k](), state: { S, V, R, G, L, Q, A, P, Y }, play: playFile };
  }
  return { make };
});
