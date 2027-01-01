/*
 * Sheets of the map that stand for themselves, each with its own small state:
 *   a place by a junction (junction-core.js), files of other programs and a photographed map (files-core.js, paper-core.js), an outside receiver (nmea-core.js, ReceiverPlugin.java),
 *   "Back by" (CheckinPlugin.java), places shared in a group (team-core.js, TeamPlugin.java), calls that cities publish (calls-core.js), and roads seen from the air (airroads-entry.mjs).
 */
(function (root, make) {
  // In Node, where the tests run, this file is a module; in the app it puts PMTools on the page
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.PMTools = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  /*
   * E is what travel-ui.js lends: its words t(English, Hebrew), its ways of writing, what it knows of the map, and the phone's plugins.
   */
  function make(E) {
    const { t, esc, ST, PL, fmtDist, cardinal } = E, HOUR = 3600000;
    // Draws the page anew and leaves the sheet where the finger had it; only while that sheet is open
    function again(name) { if (name && ST.mapDrawer !== name) return; const y = document.getElementById('tv-map-drawer')?.scrollTop || 0; E.render(); const d = document.getElementById('tv-map-drawer'); if (d) d.scrollTop = y; }
    // A switch, a button, a field, and a line that warns
    const sw = (attr, on, name) => `<button type="button" class="tv-sw" ${attr} aria-pressed="${!!on}"><span>${name}</span><i></i></button>`, btn = (attr, name, pri) => `<button type="button" ${attr}${pri ? ' class="pri"' : ''}>${name}</button>`, acts = (...l) => `<div class="tv-acts">${l.filter(Boolean).join('')}</div>`, late = s => `<p class="tv-late" role="status">${s}</p>`, fld = (name, input) => `<label class="tv-fld"><span>${name}</span>${input}</label>`;
    // "1 line", "2 lines"
    const count = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
    // How far and which way from where one stands
    const way = p => { const s = E.spot(); return `<bdi>${fmtDist(PMTravel.meters(s, p))}</bdi> <bdi>${cardinal(PMTravel.bearingTo(s, p))}</bdi>`; };

    // ---------- where am I, by a junction ----------
    const J = { dirs: [], name: '', round: false, trust: true, l: null, n: 0, busy: false, err: '' };
    // Looks among the junctions of the part of the map in view
    async function junctionGo() {
      J.busy = true; J.err = ''; J.l = null; again(); const b = E.view();
      try { if (PMRoute.boxKm2(b) > 400) throw new Error('far'); const ways = await E.osm(b), all = PMJunction.junctions(ways).filter(q => q.lat >= b[0] && q.lat <= b[2] && q.lon >= b[1] && q.lon <= b[3]); J.n = all.length; J.l = PMJunction.find(all, J.dirs, { compass: J.trust ? 20 : 180, name: J.name, round: J.round }); J.like = PMJunction.alike(J.l); J.l = J.l.slice(0, 20); } catch (e) { J.err = e.message === 'far' ? 'far' : 'net'; }
      J.busy = false; again('junction'); E.draw();
    }
    // The sheet "By a junction"
    function junctionHtml() {
      const h = E.heading(), sorted = [...J.dirs].sort((a, b) => a - b);
      return `<p>${t('Stand where roads meet. Point the top of the phone along each road that leaves, and press the button for each.', 'עמוד במקום שבו נפגשות דרכים. כוון את ראש הטלפון לאורך כל דרך שיוצאת ממנו, ולחץ על הכפתור עבור כל אחת.')}</p>
        ${acts(btn('data-tl-jadd="1"', h == null ? t('The compass is off', 'המצפן כבוי') : `${t('Take this road', 'קח דרך זו')}: <bdi id="tl-jh">${Math.round(h) % 360}°</bdi>`, true), J.dirs.length ? btn('data-tl-jclear="1"', t('Begin anew', 'התחל מחדש')) : '')}
        ${J.dirs.length ? `<p class="tl-dirs">${sorted.map(d => `<button type="button" data-tl-jdrop="${d}" aria-label="${t('Remove', 'הסר')} ${Math.round(d)}°"><bdi>${Math.round(d)}° ${cardinal(d)}</bdi> ✕</button>`).join('')}</p>` : ''}
        <div class="tv-flds">${fld(t('Or type a direction from true north', 'או הקלד כיוון מן הצפון האמיתי'), '<input id="tl-jtype" type="number" inputmode="decimal" min="0" max="360" placeholder="°">')}${fld(t('A street name or road number you can read', 'שם רחוב או מספר כביש שאתה רואה'), `<input id="tl-jname" type="text" value="${esc(J.name)}">`)}</div>
        ${sw('data-tl-jround="1"', J.round, t('It is a roundabout', 'זו כיכר תנועה'))}${sw('data-tl-jtrust="1"', !J.trust, t('I do not trust the compass: use only the angles between the roads', 'איני סומך על המצפן: השתמש רק בזוויות שבין הדרכים'))}
        ${J.dirs.length > 1 ? acts(btn('data-tl-jgo="1"', J.busy ? t('Looking…', 'מחפש…') : t('Look in this part of the map', 'חפש בחלק זה של המפה'), true)) : `<p class="small dim">${t('Two roads at least; three or more tell much more.', 'לפחות שתי דרכים; שלוש ויותר אומרות הרבה יותר.')}</p>`}
        ${J.err ? late(J.err === 'far' ? t('The map shows too large an area. Come closer.', 'המפה מציגה שטח גדול מדי. יש להתקרב.') : t('The roads of this area are not on the phone, and OpenStreetMap did not answer.', 'הדרכים באזור זה אינן בטלפון, ו־OpenStreetMap לא ענה.')) : ''}
        ${J.l ? J.l.length ? `<h4>${J.like === 1 ? t('One junction fits clearly better than the rest', 'צומת אחד מתאים בבירור יותר מהשאר') : t(`${J.like} junctions fit about equally`, `${J.like} צמתים מתאימים במידה דומה`)}</h4>${J.l.map((q, i) => `<div class="tv-place"><span><b><bdi>${i + 1}. ${esc(q.names.slice(0, 3).join(' / ') || t('no street names', 'ללא שמות רחובות'))}</bdi></b><small>${t('off by', 'סטייה')} <bdi>${q.err.toFixed(1)}°</bdi>${Math.abs(q.off) >= 3 ? `, ${t('compass turned by', 'המצפן מוסט ב־')} <bdi>${Math.round(q.off)}°</bdi>` : ''}${q.missed ? `, ${t('has one more road', 'יש בו דרך נוספת')}` : ''}<br>${way(q)}</small></span>${btn(`data-tl-jshow="${i}"`, t('Show', 'הצג'))}${btn(`data-tl-jhere="${i}"`, t('I am here', 'אני כאן'))}</div>`).join('')}` : `<p>${t(`None of the ${J.n} junctions here fits. Look in another part of the map, or take the directions again away from cars and steel.`, `אף אחד מ־${J.n} הצמתים כאן אינו מתאים. חפש בחלק אחר של המפה, או מדוד שוב את הכיוונים הרחק ממכוניות ומברזל.`)}</p>` : ''}
        <p class="small dim">${t('Works with no GPS, and with no signal where the area was saved. Many junctions look alike, and the map may lack a road: make sure by something else you see.', 'פועל ללא GPS, וללא קליטה באזור שנשמר. צמתים רבים דומים זה לזה, וייתכן שחסרה דרך במפה: ודא לפי דבר נוסף שאתה רואה.')}</p>`;
    }

    // ---------- files of other programs, and a photographed map ----------
    const F = { l: null, msg: '', bad: false, pic: null, img: null, pin: null, zoom: 1 };
    // What is kept: the layers that were opened, and the picture
    async function filesLoad() { if (F.l) return; F.l = []; F.l = await E.store.get('maplayers') || []; F.pic = await E.store.get('mappaper') || null; if (F.pic) await picture(); again('files'); E.draw(); }
    // Makes the kept picture ready for drawing
    function picture() { return new Promise(r => { const i = new Image(); i.onload = () => { F.img = i; r(); }; i.onerror = () => { F.img = null; r(); }; i.src = URL.createObjectURL(F.pic.blob); }); }
    // How the picture lies by its pins
    const lie = () => (F.pic ? PMPaper.lay(F.pic.pins) : null);
    // Opens a file: places go to My places, lines become a layer
    async function openFile(f) {
      try { const d = await PMFiles.read(new Uint8Array(await f.arrayBuffer())); if (d.points.length) E.addPlaces(d.points); if (d.lines.length) { F.l = [{ id: `f${Date.now()}`, name: f.name.replace(/\.[^.]+$/, ''), on: true, lines: d.lines }, ...F.l]; await E.store.set('maplayers', F.l); }
        F.bad = false; F.msg = [d.points.length ? t(`${count(d.points.length, 'place')} added to My places`, `${d.points.length} מקומות נוספו למקומות שלי`) : '', d.lines.length ? t(`${count(d.lines.length, 'line')} on the map`, `${d.lines.length} קווים במפה`) : ''].filter(Boolean).join(', '); const p = d.lines[0]?.pts || d.points; E.fit(p); } catch (e) { F.bad = true; F.msg = e.message === 'empty' ? t('There is no place and no line in this file.', 'אין בקובץ מקומות או קווים.') : t('This is no GPX, KML, KMZ or GeoJSON file, or it is broken.', 'זה אינו קובץ GPX, KML, KMZ או GeoJSON, או שהוא פגום.'); }
      again('files');
    }
    // All that is one's own, for a file: places, the track, the route, and the layers that are on
    const mine = () => ({ points: ST.waypoints.map(w => ({ name: w.name, lat: w.lat, lon: w.lon, ele: w.ele })), lines: [ST.rec.pts.length > 1 ? { name: t('Track', 'מסלול'), pts: ST.rec.pts } : null, PL.pts.length > 1 ? { name: t('Route', 'דרך'), pts: E.line() } : null, ...(F.l || []).filter(l => l.on).flatMap(l => l.lines)].filter(Boolean) });
    // Takes a picture, made smaller so that the phone can turn and draw it
    async function openPicture(f) {
      try { const im = await createImageBitmap(f), k = Math.min(1, 3000 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); const blob = await new Promise(r => { c.toBlob(r, 'image/jpeg', .88); }); F.pic = { blob, w: c.width, h: c.height, pins: [], on: true, see: .7 }; F.pin = null; F.zoom = 1; await E.store.set('mappaper', F.pic); await picture(); ST.mapDrawer = 'paper'; E.render(); } catch (e) { F.bad = true; F.msg = t('This picture cannot be read.', 'לא ניתן לקרוא תמונה זו.'); again('files'); }
    }
    // The sheet "Files and your own map"
    function filesHtml() {
      filesLoad(); const m = mine(), some = m.points.length || m.lines.length;
      return `${acts(btn('data-tl-open="1"', t('Open a file', 'פתח קובץ'), true), btn('data-tl-pic="1"', t('Photo of a map', 'תמונה של מפה')))}<input type="file" id="tl-file" accept=".gpx,.kml,.kmz,.geojson,.json,application/*,text/*" hidden aria-label="${t('A map file', 'קובץ מפה')}"><input type="file" id="tl-pic" accept="image/*" hidden aria-label="${t('A picture', 'תמונה')}">
        <p class="small dim">${t('GPX, KML, KMZ or GeoJSON. Places go to My places, lines become a layer. Your recorded track stays as it is.', 'GPX, KML, KMZ או GeoJSON. מקומות נכנסים למקומות שלי, וקווים נעשים שכבה. המסלול שהקלטת נשאר כמו שהוא.')}</p>${F.msg ? F.bad ? late(F.msg) : `<p role="status">${F.msg}</p>` : ''}
        ${F.pic ? `<h4>${t('Your map picture', 'תמונת המפה שלך')}</h4>${acts(btn('data-tl-paper="1"', F.pic.pins.length > 1 ? t('Change how it lies', 'שינוי ההתאמה') : t('Lay it on the map', 'הנח על המפה'), true), btn('data-tl-picdrop="1"', t('Remove', 'הסר')))}` : ''}
        ${F.l?.length ? `<h4>${t('Layers you opened', 'שכבות שפתחת')}</h4>${F.l.map(l => `<div class="tv-place"><span><b><bdi>${esc(l.name)}</bdi></b><small>${t(`Lines: ${l.lines.length}`, `${l.lines.length} קווים`)}</small></span>${btn(`data-tl-lon="${esc(l.id)}" aria-pressed="${l.on}"`, l.on ? t('Hide', 'הסתר') : t('Show', 'הצג'))}${btn(`data-tl-lgo="${esc(l.id)}"`, t('Go there', 'עבור לשם'))}${btn(`data-tl-ldrop="${esc(l.id)}" aria-label="${t('Remove', 'הסר')} ${esc(l.name)}"`, '✕')}</div>`).join('')}` : ''}
        <h4>${t('Share your places, track, route and layers', 'שתף מקומות, מסלול, דרך ושכבות')}</h4>${some ? acts(...[['gpx', 'GPX'], ['kml', 'KML'], ['geojson', 'GeoJSON']].map(([k, n]) => btn(`data-tl-out="${k}"`, n))) : `<p>${t('There is nothing of yours to share yet.', 'עדיין אין מה לשתף.')}</p>`}`;
    }
    // The sheet where the picture is pinned to the map: a spot on the picture, then the same spot under the cross of the map
    function paperHtml() {
      if (!F.pic) { filesLoad(); return `<p>${t('No picture was chosen.', 'לא נבחרה תמונה.')}</p>${acts(btn('data-tv-open="files"', t('Files', 'קבצים')))}`; } const q = lie(), n = F.pic.pins.length;
      return `<p>${F.pin ? t('Now move the map until the cross is on the same spot, and press the button.', 'כעת הזז את המפה עד שהצלב נמצא על אותו מקום, ולחץ על הכפתור.') : t('Tap a spot on the picture that you can also find on the map: a crossing, a bridge, a corner.', 'הקש על מקום בתמונה שתוכל למצוא גם במפה: צומת, גשר, פינה.')}</p>
        ${F.pin ? acts(btn('data-tl-pin="1"', t('The cross is on it', 'הצלב נמצא עליו'), true), btn('data-tl-pinoff="1"', t('Another spot', 'מקום אחר'))) : ''}
        <div class="tl-pic" id="tl-box"><div style="width:${F.zoom * 100}%"><img id="tl-img" src="${esc(F.img?.src || '')}" alt="${t('Your picture of a map', 'תמונת המפה שלך')}">${[...F.pic.pins, ...(F.pin ? [{ ...F.pin, now: true }] : [])].map((p, i) => `<i class="${p.now ? 'now' : ''}" style="left:${p.px / F.pic.w * 100}%;top:${p.py / F.pic.h * 100}%">${p.now ? '+' : i + 1}</i>`).join('')}</div></div>
        ${acts(btn(`data-tl-zoom="-1"${F.zoom <= 1 ? ' disabled' : ''}`, t('Smaller', 'הקטן')), btn(`data-tl-zoom="1"${F.zoom >= 6 ? ' disabled' : ''}`, t('Larger', 'הגדל')))}
        ${n < 2 ? `<p class="small dim">${t('Two spots are enough to begin, far from each other. Three or more make up for a slanted photo.', 'שני מקומות רחוקים זה מזה מספיקים להתחלה. שלושה ויותר מתקנים תמונה שצולמה באלכסון.')}</p>` : !q ? late(t('These spots are too close to each other, or in one place.', 'המקומות קרובים מדי זה לזה.')) : `<p>${q.checked ? `${t('The spots agree to within', 'המקומות מתאימים עד כדי')} <bdi>${fmtDist(q.worst)}</bdi>` : t('It lies on the map. One more spot would show how exact it is.', 'התמונה מונחת על המפה. מקום נוסף יראה עד כמה היא מדויקת.')}</p>`}
        ${F.pic.pins.map((p, i) => `<div class="tv-help"><span><b>${i + 1}</b> <small><bdi dir="ltr">${p.lat.toFixed(5)}, ${p.lon.toFixed(5)}</bdi>${q?.checked ? ` · <bdi>${fmtDist(q.errs[i])}</bdi>` : ''}</small></span>${btn(`data-tl-unpin="${i}" aria-label="${t('Remove', 'הסר')} ${i + 1}"`, '✕')}</div>`).join('')}
        ${n > 1 ? `${sw('data-tl-picon="1"', F.pic.on, t('Show it on the map', 'הצג על המפה'))}${fld(t('How much it covers', 'מידת הכיסוי'), `<input id="tl-see" type="range" min="0.2" max="1" step="0.05" value="${F.pic.see}">`)}` : ''}`;
    }

    // ---------- an outside receiver ----------
    const R = { r: null, l: null, off: false, on: '', busy: '', err: '', at: 0, last: null, host: E.load('pm-receiver-net', ''), ear: false };
    // Opens a paired device or an address in the network
    async function receiverOpen(name, how) {
      const P = E.cp()?.Receiver; if (!P) return; R.busy = name; R.err = ''; again(); R.r = PMNmea.reader(); R.last = null; R.at = 0;
      if (!R.ear) { R.ear = true; await P.addListener('text', q => { for (const f of R.r.feed(q.text, Date.now())) { R.last = f; R.at = Date.now(); E.fix({ ...f, ext: true }); } if (!R.shown || Date.now() - R.shown > 1000) { R.shown = Date.now(); again('receiver'); } }); await P.addListener('end', q => { R.on = ''; R.err = q.why; again('receiver'); E.say(t('The outside receiver is gone. The phone’s own GPS is used.', 'המקלט החיצוני נותק. נעשה שימוש ב־GPS של הטלפון.')); }); }
      try { await P.open(how); R.on = name; } catch (e) { R.err = String(e.message || e); } R.busy = ''; again('receiver');
    }
    // Is a position from outside fresh? Then the phone's own is not taken
    const outside = () => !!R.on && Date.now() - R.at < 5000;
    const KIND = { gps: () => t('plain GPS', 'GPS רגיל'), dgps: () => t('corrected (DGPS)', 'מתוקן (DGPS)'), rtk: () => t('RTK, fixed', 'RTK, קבוע'), float: () => t('RTK, not yet fixed', 'RTK, עדיין לא קבוע'), other: () => t('another kind', 'סוג אחר') };
    // The sheet "Outside receiver"
    function receiverHtml() {
      const P = E.cp()?.Receiver; if (!E.isNative() || !P) return `<p>${t('Only in the Android app.', 'רק ביישום Android.')}</p>`; if (R.l === null) { R.l = []; P.paired().then(r => { R.l = r.list || []; R.off = r.off; }, e => { R.err = String(e.message || e); }).then(() => again('receiver')); } const q = R.last;
      return `${R.on ? `<p><b><bdi>${esc(R.on)}</bdi></b></p>${q && outside() ? `<div class="gd-where"><div class="gd-row"><span>${t('Kind of position', 'סוג המיקום')}</span><b>${KIND[q.kind]()}</b></div><div class="gd-row"><span>${q.accBy === 'receiver' ? t('Its own estimate of its error', 'אומדן הטעות של המקלט') : t('Rough error, by how the satellites stand', 'טעות גסה, לפי מצב הלוויינים')}</span><b><bdi>${q.acc == null ? '—' : q.acc < 1 ? `±${Math.round(q.acc * 100)} ${t('cm', 'ס״מ')}` : `±${fmtDist(q.acc)}`}</bdi></b></div><div class="gd-row"><span>${t('Satellites', 'לוויינים')}</span><b><bdi>${q.sats ?? '—'}</bdi></b></div></div>` : `<p>${R.r?.state.lines ? t('It speaks, but has no position yet.', 'המקלט משדר, אך עדיין אין לו מיקום.') : t('Connected; nothing was heard yet.', 'מחובר; עדיין לא נקלט דבר.')}</p>`}${acts(btn('data-tl-rstop="1"', t('Disconnect', 'נתק'), true))}` : ''}
        ${R.err ? late(R.err === 'permission' ? t('The app was not allowed to use Bluetooth.', 'לא ניתנה ליישום הרשאה ל־Bluetooth.') : `${t('No connection', 'אין חיבור')}: <bdi>${esc(R.err)}</bdi>`) : ''}
        ${R.on ? '' : `<h4>${t('Paired by Bluetooth', 'מותאמים ב־Bluetooth')}</h4>${R.off ? `<p>${t('Bluetooth is off.', 'Bluetooth כבוי.')}</p>` : R.l.length ? R.l.map((d, i) => `<div class="tv-place"><span><b><bdi>${esc(d.name)}</bdi></b></span>${btn(`data-tl-ropen="${i}"${R.busy ? ' disabled' : ''}`, R.busy === d.name ? t('Connecting…', 'מתחבר…') : t('Connect', 'התחבר'))}</div>`).join('') : `<p>${t('None. Pair the receiver in Android’s settings first.', 'אין. התאם תחילה את המקלט בהגדרות Android.')}</p>`}${acts(btn('data-tl-rlook="1"', t('Look again', 'בדוק שוב')))}
        <h4>${t('Or by the network', 'או דרך הרשת')}</h4><div class="tv-flds">${fld(t('Address and port', 'כתובת ופורט'), `<input id="tl-rhost" type="text" dir="ltr" inputmode="url" placeholder="192.168.4.1:2947" value="${esc(R.host)}">`)}${btn(`id="tl-rnet"${R.busy ? ' disabled' : ''}`, t('Connect', 'התחבר'))}</div>`}
        <p class="small dim">${t('For receivers that send NMEA text by Bluetooth’s serial port or by TCP. USB and Bluetooth LE are not supported. While it gives a position, the phone’s own is not used.', 'למקלטים ששולחים טקסט NMEA דרך הפורט הטורי של Bluetooth או ב־TCP. אין תמיכה ב־USB וב־Bluetooth LE. כל עוד הוא נותן מיקום, זה של הטלפון אינו בשימוש.')}</p>`;
    }

    // ---------- back by ----------
    const B = { s: null, asked: false, time: '', grace: 30, to: E.load('pm-back-to', ''), text: '', auto: false, err: '', via: E.load('pm-back-via', 'sms'), has: {} };
    // The apps a message can go by. Only a text message can go out by itself: the others open with the message in them, and one presses Send
    const VIA = { sms: () => t('Text message', 'הודעת טקסט'), whatsapp: () => 'WhatsApp', telegram: () => 'Telegram', signal: () => 'Signal', any: () => t('Another app', 'יישום אחר') }, toNumber = v => !/^(signal|any)$/.test(v);
    let told = 0;
    // Asks the phone how it stands
    function backLook() { const P = E.cp()?.Checkin; if (!P) return; P.state().then(s => { B.s = s; again('back'); }, () => {}); P.apps?.().then(r => { B.has = r || {}; if (B.has[B.via] === false) B.via = 'sms'; again('back'); }, () => {}); }
    // Gives the phone the last place once a minute, while a time is set
    function seen(fix) { if (!B.s || !/^(on|asked)$/.test(B.s.stage) || fix.suspect || Date.now() - told < 60000) return; told = Date.now(); E.cp()?.Checkin?.seen({ lat: fix.lat, lon: fix.lon, acc: fix.acc || 0, t: fix.t }).catch?.(() => {}); }
    // The next time that the clock shows this hour
    const next = s => { const [h, m] = s.split(':').map(Number), d = new Date(); d.setHours(h, m, 0, 0); if (d.getTime() <= Date.now() + 60000) d.setDate(d.getDate() + 1); return d.getTime(); };
    // Sets it
    async function backSet() {
      B.err = ''; if (!B.time) B.err = t('Choose an hour.', 'בחר שעה.'); else if (/^(whatsapp|telegram)$/.test(B.via) && !/^(\+|00)[\d\s()-]{7,}$/.test(B.to.trim())) B.err = t('Write the number with its country code, beginning with +.', 'כתוב את המספר עם קידומת המדינה, החל ב־+.'); else if (toNumber(B.via) && !/^[+\d][\d\s()-]{3,}$/.test(B.to.trim())) B.err = t('Write the telephone number that should get the message.', 'כתוב את מספר הטלפון שיקבל את ההודעה.'); if (B.err) return again(); const at = next(B.time), f = E.spot(), auto = B.auto && B.via === 'sms';
      try { B.s = await E.cp().Checkin.set({ at, grace: B.grace * 60000, to: toNumber(B.via) ? B.to.trim() : '', via: B.via, text: B.text.trim() || backWords(at), auto, he: E.he() }); B.barred = auto && !B.s.auto; E.save('pm-back-to', B.to.trim()); E.save('pm-back-via', B.via); told = 0; if (!f.saved) seen({ ...f, t: f.t || Date.now() }); } catch (e) { B.err = e.message === 'notes' ? t('It was not set: without notifications the phone cannot ask you.', 'לא הוגדר: ללא התראות הטלפון לא יוכל לשאול אותך.') : t('It was not set.', 'לא הוגדר.'); } again('back');
    }
    // The message, when one wrote none
    const backWords = at => t(`I went out and planned to be back by ${E.time(at)}. I have not answered my phone’s question since then. Please try to reach me.`, `יצאתי והתכוונתי לחזור עד ${E.time(at)}. מאז לא עניתי לשאלת הטלפון שלי. נא לנסות ליצור איתי קשר.`);
    // Android keeps text messages from apps that did not come from a store, until the user allows it in the settings. What to press there
    const barred = () => `<div class="tl-note"><b class="tv-late">${t('Android did not let the app send texts.', 'Android לא התיר ליישום לשלוח הודעות.')}</b><p>${t('It does this to apps that did not come from Google Play. To allow it: open the app’s page in Settings, tap ⋮ at the top, then “Allow restricted settings”. After that go to Permissions, SMS, Allow, and set “Back by” again.', 'כך הוא נוהג ביישומים שלא הגיעו מ־Google Play. כדי להתיר: פתח את דף היישום בהגדרות, הקש ⋮ למעלה ואז ״התרת הגדרות מוגבלות״. אחר כך הרשאות, SMS, אישור, והגדר שוב ״חזרה עד״.')}</p>${acts(btn('data-tl-bsettings="1"', t('Open the app’s settings', 'פתח את הגדרות היישום')))}</div>`;
    // The sheet "Back by"
    function backHtml() {
      if (!E.isNative() || !E.cp()?.Checkin) return `<p>${t('Only in the Android app.', 'רק ביישום Android.')}</p>`; if (!B.asked) { B.asked = true; backLook(); } const s = B.s, on = s && /^(on|asked|late|sending|failed|sent)$/.test(s.stage);
      if (on) return `<p>${s.stage === 'on' ? `${t('You said you would be back by', 'אמרת שתחזור עד')} <b><bdi>${esc(E.time(s.at))}</bdi></b>. ${t('Then the phone asks, and waits until', 'אז הטלפון ישאל, וימתין עד')} <b><bdi>${esc(E.time(s.at + s.grace))}</bdi></b>.` : s.stage === 'asked' ? `<b class="tv-late">${t('Are you back?', 'חזרת?')}</b> ${t('The message goes out at', 'ההודעה תצא בשעה')} <bdi>${esc(E.time(s.at + s.grace))}</bdi>.` : s.stage === 'sent' ? `<b>${t('The message was sent.', 'ההודעה נשלחה.')}</b> ${t('Tell them that you are fine.', 'הודע להם שאתה בסדר.')}` : s.stage === 'sending' ? t('The message is on its way.', 'ההודעה בדרך.') : `<b class="tv-late">${t('The message was not sent. Tap the notification to send it, or call.', 'ההודעה לא נשלחה. הקש על ההתראה כדי לשלוח, או התקשר.')}</b>`}</p>
        <p class="small">${s.auto ? t('Without an answer, this phone sends a text message by itself to', 'ללא מענה, הטלפון ישלח מעצמו הודעת טקסט אל') : t('Without an answer, a message waits on this phone for a tap. It does NOT go out by itself.', 'ללא מענה, הודעה תמתין בטלפון להקשה. היא לא תצא מעצמה.')} ${VIA[s.via] ? VIA[s.via]() : ''} <bdi>${esc(s.to)}</bdi>. ${s.t ? `${t('Last place kept', 'המיקום האחרון שנשמר')}: <bdi>${esc(E.time(s.t))}</bdi>.` : t('No place is kept yet.', 'עדיין לא נשמר מיקום.')}</p>${B.barred && !s.auto ? barred() : ''}${/^(late|failed)$/.test(s.stage) ? acts(btn('data-tl-bhand="1"', t('Open the message', 'פתח את ההודעה'))) : ''}${acts(btn('data-tl-bclear="1"', t('I’m back', 'חזרתי'), true))}`;
      return `<div class="tv-flds">${fld(t('Back by', 'חזרה עד'), `<input id="tl-btime" type="time" value="${esc(B.time)}">`)}${fld(t('Wait for my answer', 'המתן לתשובתי'), `<select id="tl-bgrace">${[10, 30, 60, 120].map(m => `<option value="${m}"${m === B.grace ? ' selected' : ''}>${m} ${t('min', 'דק׳')}</option>`).join('')}</select>`)}${fld(t('Then send by', 'ואז שלח דרך'), `<select id="tl-bvia">${Object.entries(VIA).filter(([k]) => k === 'sms' || k === 'any' || B.has[k]).map(([k, n]) => `<option value="${k}"${k === B.via ? ' selected' : ''}>${n()}</option>`).join('')}</select>`)}${toNumber(B.via) ? fld(t('To this number', 'למספר'), `<input id="tl-bto" type="tel" dir="ltr" value="${esc(B.to)}">`) : ''}</div>
        ${fld(t('What to say (empty: a plain message)', 'מה לומר (ריק: הודעה פשוטה)'), `<textarea id="tl-btext" rows="2" placeholder="${esc(t('Which way you go, who is with you', 'לאן אתה הולך, מי איתך'))}">${esc(B.text)}</textarea>`)}
        ${B.via === 'sms' ? sw('data-tl-bauto="1"', B.auto, t('Send the text message by itself', 'שלח את הודעת הטקסט אוטומטית')) : `<p class="tl-note"><b>${t('This app cannot send by itself.', 'יישום זה אינו יכול לשלוח מעצמו.')}</b> ${toNumber(B.via) ? t('The phone shows a notification; a tap opens the chat with the message written, and you press Send.', 'הטלפון מציג התראה; הקשה פותחת את השיחה עם ההודעה כתובה, ואתה לוחץ על שליחה.') : t('The phone shows a notification; a tap opens the app with the message, and you choose the person and press Send.', 'הטלפון מציג התראה; הקשה פותחת את היישום עם ההודעה, ואתה בוחר את האדם ולוחץ על שליחה.')} ${t('If you cannot reach your phone, nobody is told. Only a text message can go out without you.', 'אם אינך יכול להגיע לטלפון, איש לא ידע. רק הודעת טקסט יכולה לצאת בלעדיך.')}</p>`}${B.err ? late(B.err) : ''}${acts(btn('data-tl-bset="1"', t('Set', 'הגדר'), true))}
        <p class="small dim">${t('The last known place is added to the message. It works with the app closed. It cannot work when the phone is off, has no battery or has no signal, so also tell someone where you are going. A text message may cost money.', 'המיקום האחרון הידוע מצורף להודעה. פועל גם כשהיישום סגור. אינו יכול לפעול כשהטלפון כבוי, ללא סוללה או ללא קליטה, ולכן אמור גם למישהו לאן אתה הולך. הודעת טקסט עשויה לעלות כסף.')}</p>`;
    }

    // ---------- a group on one Wi-Fi ----------
    const G = { on: false, name: E.load('pm-team-name', ''), word: '', hours: 4, until: 0, k: null, g: null, me: '', err: '', tick: 0, ear: false, to: null, sent: 0 };
    // Closes a message and sends it
    async function teamSend(m) { if (!G.on) return; try { const r = await E.cp().Team.send({ data: await PMTeam.seal(G.k, { id: G.me, name: G.name, t: Date.now(), ...m }) }); G.to = r.to; } catch (e) { G.to = 0; } }
    // Every ten seconds: one's own place, if it is a live one, and who has not been heard of for long
    function teamTick() { if (!G.on) return; if (Date.now() > G.until) { teamStop(); return; } const f = E.spot(); if (!f.saved && !f.suspect && f.t && Date.now() - f.t < 120000) { teamSend({ k: 'at', lat: +f.lat.toFixed(6), lon: +f.lon.toFixed(6), acc: f.acc == null ? null : Math.round(f.acc), t: f.t }); G.sent = Date.now(); } G.g.tidy(Date.now()); again('team'); E.draw(); }
    // Begins to share
    async function teamStart() {
      G.err = ''; if (!G.name.trim() || G.word.trim().length < 6) { G.err = t('Write your name, and a word of at least six letters that the whole group uses.', 'כתוב את שמך, ומילה של שש אותיות לפחות שבה משתמשת כל הקבוצה.'); return again(); } const P = E.cp()?.Team; if (!P) return;
      try { G.k = await PMTeam.key(G.word); G.me = [...crypto.getRandomValues(new Uint8Array(6))].map(b => b.toString(16).padStart(2, '0')).join(''); G.g = PMTeam.group(G.me); if (!G.ear) { G.ear = true; await P.addListener('packet', async q => { if (!G.on) return; const came = Date.now(), m = await PMTeam.open(G.k, q.data); if (m) E.packet?.(m, came); const w = m && G.g.hear(m, Date.now()); if (w) { again('team'); E.draw(); } }); } await P.start(); G.on = true; G.until = Date.now() + G.hours * HOUR; E.save('pm-team-name', G.name.trim()); clearInterval(G.tick); G.tick = setInterval(teamTick, 10000); teamTick(); } catch (e) { G.err = e.message === 'permission' ? t('Android did not allow the app to reach phones near by.', 'Android לא התיר ליישום לגשת לטלפונים בסביבה.') : String(e.message || e); } again('team');
    }
    // Ends it, and says so to the others
    async function teamStop() { if (!G.on) return; await teamSend({ k: 'bye' }); G.on = false; clearInterval(G.tick); try { await E.cp().Team.stop(); } catch (e) { /* it is closed already */ } again('team'); E.draw(); }
    // Sends places, each of them three times, since nobody answers that it came
    async function teamMarks(l) { for (let n = 0; n < 3; n++) { for (const w of l) await teamSend({ k: 'mark', mid: w.id, what: w.name, lat: w.lat, lon: w.lon }); await new Promise(r => { setTimeout(r, 400); }); } E.say(t('Sent to those who are on this Wi-Fi now.', 'נשלח למי שנמצא כעת ברשת זו.')); }
    // The sheet "Share with a group"
    function teamHtml() {
      if (!E.isNative() || !E.cp()?.Team) return `<p>${t('Only in the Android app.', 'רק ביישום Android.')}</p>`; const now = Date.now();
      if (!G.on) return `<p>${t('Phones on the same Wi-Fi, or on the hotspot of one of you, see each other on the map. No internet, no account, no server.', 'טלפונים באותה רשת Wi-Fi, או בנקודה החמה של אחד מכם, רואים זה את זה במפה. ללא אינטרנט, ללא חשבון, ללא שרת.')}</p><div class="tv-flds">${fld(t('Your name', 'שמך'), `<input id="tl-tname" type="text" maxlength="24" value="${esc(G.name)}">`)}${fld(t('The word of the group', 'מילת הקבוצה'), `<input id="tl-tword" type="text" autocomplete="off" autocapitalize="none" value="${esc(G.word)}">`)}${fld(t('For how long', 'למשך'), `<select id="tl-thours">${[1, 4, 8].map(h => `<option value="${h}"${h === G.hours ? ' selected' : ''}>${h} ${t('h', 'שע׳')}</option>`).join('')}</select>`)}</div>${G.err ? late(G.err) : ''}${acts(btn('data-tl-tgo="1"', t('Share my place', 'שתף את מיקומי'), true))}
        <p class="small dim">${t('Whoever knows the word sees where you are, so choose one that is hard to guess and tell it only to the group. It works while the app is open on the screen, as far as the Wi-Fi reaches.', 'מי שיודע את המילה רואה היכן אתה, לכן בחר מילה שקשה לנחש ומסור אותה רק לקבוצה. פועל כל עוד היישום פתוח על המסך, ובטווח ה־Wi-Fi.')}</p>`;
      const l = [...G.g.who.values()].sort((a, b) => a.name.localeCompare(b.name)), m = [...G.g.marks.values()];
      return `<p><b>${t('Your place is shared until', 'מיקומך משותף עד')} <bdi>${esc(E.time(G.until))}</bdi></b>${G.to === 0 ? `<br><span class="tv-late">${t('This phone is in no Wi-Fi and has no hotspot on.', 'הטלפון אינו מחובר ל־Wi-Fi ואין לו נקודה חמה פעילה.')}</span>` : !G.sent ? `<br>${t('No live position yet, so nothing is sent.', 'עדיין אין מיקום חי, ולכן דבר אינו נשלח.')}` : ''}</p>${acts(btn('data-tl-tstop="1"', t('Stop', 'עצור'), true), ST.waypoints.length ? btn('data-tl-tmarks="1"', t('Send my places', 'שלח את המקומות שלי')) : '')}
        <h4>${t('In the group', 'בקבוצה')}</h4>${l.length ? l.map(q => `<div class="tv-help"><span><b><bdi>${esc(q.name)}</bdi></b><small>${way(q)}${q.acc != null ? ` · <bdi>±${fmtDist(q.acc)}</bdi>` : ''}</small><small class="${now - q.t > 60000 ? 'tv-late' : ''}">${t('measured', 'נמדד')} <bdi>${esc(ago(now - q.t))}</bdi></small></span>${btn(`data-tl-tshow="${esc(q.id)}"`, t('Show', 'הצג'))}</div>`).join('') : `<p>${t('No one else yet.', 'עדיין אין איש.')}</p>`}
        ${m.length ? `<h4>${t('Places that were sent to you', 'מקומות שנשלחו אליך')}</h4>${m.map(q => `<div class="tv-help"><span><b><bdi>${esc(q.name || t('a place', 'מקום'))}</bdi></b><small>${t('from', 'מאת')} <bdi>${esc(q.from)}</bdi>, ${way(q)}</small></span>${btn(`data-tl-ttake="${esc(q.key)}"`, t('Keep', 'שמור'))}</div>`).join('')}` : ''}`;
    }
    // A length of time, short
    const ago = ms => (ms < 60000 ? t(`${Math.max(0, Math.round(ms / 1000))} s ago`, `לפני ${Math.max(0, Math.round(ms / 1000))} שנ׳`) : t(`${Math.round(ms / 60000)} min ago`, `לפני ${Math.round(ms / 60000)} דק׳`));

    // ---------- calls that cities publish ----------
    const C = { q: undefined, at: 0, busy: false, err: false, by: '' };
    // Asks again every three minutes, and when the map goes to another city
    function callsSoon() { if (ST.quiet) return; const p = E.center(), c = PMCalls.city(p); if (!c) { C.q = null; C.by = ''; return; } if (C.busy || C.by === c.name && Date.now() - C.at < 180000) return; C.busy = true; if (C.by !== c.name) C.q = undefined; C.by = c.name; C.at = Date.now(); E.calls(p).then(q => { C.q = q; C.err = false; }, () => { C.err = true; }).then(() => { C.busy = false; E.draw(); again('layers'); again('calls'); }); }
    // How the layer does, in a line
    const callsState = () => { callsSoon(); return !C.by ? t('Only Seattle, Austin and San Francisco publish them in a way the app reads', 'רק סיאטל, אוסטין וסן פרנסיסקו מפרסמות אותן באופן שהיישום קורא') : C.err ? `<b class="tv-late">${t('No answer', 'אין מענה')}</b>` : C.q ? t(`${C.q.l.length} in the last two hours`, `${C.q.l.length} בשעתיים האחרונות`) : t('Asking…', 'שואל…'); };
    const CALL = { fire: ['F', '#b3261e'], road: ['!', '#a85f00'], police: ['P', '#1f3f8f'] };
    // The list of calls
    function callsHtml() { callsSoon(); return `<p>${callsState()}${C.q ? `. <bdi>${esc(C.q.by)}</bdi>` : ''}</p>${(C.q?.l || []).slice(0, 60).map((q, i) => `<div class="tv-help"><span><b><bdi>${esc(q.what)}</bdi></b><small><bdi>${esc(q.where || '')}</bdi></small><small>${esc(ago(Date.now() - q.t))}, ${way(q)}</small></span>${btn(`data-tl-cshow="${i}"`, t('Show', 'הצג'))}</div>`).join('')}<p class="small dim">${t('Where the city sent someone, not where the vehicles are now. No public source gives that. Medical calls are left out.', 'לאן העירייה שלחה כוחות, ולא היכן הרכבים נמצאים כעת. אין מקור ציבורי שמוסר זאת. קריאות רפואיות אינן מוצגות.')}</p>`; }

    // ---------- roads seen from the air ----------
    const A = { l: null, b: null, iso: '', size: 0, list: null, file: null, meta: null, busy: '', err: '', all: 0, cmp: false };
    // First only the end of the country's file is read, which tells how much would have to come for this part of the map
    async function airAsk() {
      A.err = ''; A.list = null; const b = E.view(), c = PMCountry.at((b[0] + b[2]) / 2, (b[1] + b[3]) / 2); if (!c?.iso3) { A.err = 'none'; return again(); } if (PMRoute.boxKm2(b) > 2500) { A.err = 'far'; return again(); } A.busy = 'ask'; again();
      try { if (A.iso !== c.iso3 || !A.meta) { A.iso = c.iso3; A.meta = null; A.file = await E.parts(PMAirRoads.urlOf(c.iso3)); A.meta = await PMAirRoads.head(A.file); } A.list = PMAirRoads.pieces(A.meta, b); A.want = b; A.size = A.list.reduce((s, p) => s + p.bytes, 0); if (!A.list.length) A.err = 'empty'; } catch (e) { A.err = /HTTP 40[34]/.test(e.message) ? 'none' : 'net'; A.meta = null; A.iso = ''; } A.busy = ''; again('airroads');
    }
    // Then the roads themselves; those that OpenStreetMap has are left out, when its roads come
    async function airGet() {
      A.busy = 'get'; A.err = ''; again(); try { const all = await PMAirRoads.roads(A.file, A.meta, A.list, A.want); let ways = null; if (PMRoute.boxKm2(A.want) <= 400) try { ways = await E.osm(A.want); } catch (e) { /* then all are shown, and it is said */ } A.all = all.length; A.cmp = !!ways; A.l = ways ? PMAirRoads.missing(all, ways) : all; A.b = A.want; A.list = null; ST.ov.airroads = true; E.keep(); await E.store.set('mapairroads', { l: A.l, b: A.b, iso: A.iso, all: A.all, cmp: A.cmp }); } catch (e) { A.err = 'net'; } A.busy = ''; again('airroads'); E.draw();
    }
    // What was fetched last is there again when the app is opened
    async function airLoad() { if (A.asked) return; A.asked = true; const q = await E.store.get('mapairroads'); if (q && !A.l) { Object.assign(A, { l: q.l, b: q.b, all: q.all, cmp: q.cmp }); E.draw(); again('airroads'); } }
    // The sheet "Roads seen from the air"
    function airHtml() {
      airLoad(); const mb = v => `${Math.max(.1, v / 1e6).toFixed(1)} MB`;
      return `<p>${t('Where OpenStreetMap is thin, Microsoft traced roads from aerial photographs by machine. Nobody checked whether they are there or can be driven.', 'במקומות שבהם OpenStreetMap דליל, Microsoft סימנה דרכים מתצלומי אוויר באופן ממוכן. איש לא בדק אם הן קיימות או עבירות.')}</p>
        ${A.list?.length ? `<p>${t('For this part of the map', 'לחלק זה של המפה')}: <b><bdi>${mb(A.size)}</bdi></b></p>${acts(btn(`data-tl-aget="1"${A.busy ? ' disabled' : ''}`, A.busy === 'get' ? t('Fetching…', 'מוריד…') : t('Fetch them', 'הורד אותן'), true))}` : acts(btn(`data-tl-aask="1"${A.busy ? ' disabled' : ''}`, A.busy ? t('Asking…', 'שואל…') : t('Look for this part of the map', 'חפש בחלק זה של המפה'), true))}
        ${A.err ? late({ none: t('There are none for this country. Mainland China, Japan and Korea are not in this collection.', 'אין נתונים למדינה זו. סין היבשתית, יפן וקוריאה אינן באוסף.'), far: t('The map shows too large an area. Come closer.', 'המפה מציגה שטח גדול מדי. יש להתקרב.'), empty: t('There are none here.', 'אין כאן.'), net: t('The collection did not answer.', 'האוסף לא ענה.') }[A.err]) : ''}
        ${A.l ? `${sw('data-tl-aon="1"', ST.ov.airroads, t('Show on the map', 'הצג במפה'))}<p>${A.cmp ? t(`${A.l.length} of ${A.all} are missing from OpenStreetMap, and are drawn in purple.`, `${A.l.length} מתוך ${A.all} חסרות ב־OpenStreetMap, ומסומנות בסגול.`) : t(`${count(A.l.length, 'road')}, drawn in purple. They were not compared with OpenStreetMap.`, `${A.l.length} דרכים, מסומנות בסגול. הן לא הושוו ל־OpenStreetMap.`)}</p>${acts(btn('data-tl-ago="1"', t('Go there', 'עבור לשם')), btn('data-tl-adrop="1"', t('Remove', 'הסר')))}` : ''}
        <p class="small dim">${t('Microsoft Road Detections, ODbL, by way of Source Cooperative. Routes do not use them.', 'Microsoft Road Detections, ODbL, דרך Source Cooperative. הניווט אינו משתמש בהן.')}</p>`;
    }

    // ---------- on the map ----------
    // A line on the map: white below, its color above
    function stroke(g, pts, toPx, col, w, dash) { g.beginPath(); pts.forEach((p, i) => { const [x, y] = toPx(p.lat, p.lon); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.setLineDash([]); g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = w + 2.5; g.stroke(); g.setLineDash(dash || []); g.strokeStyle = col; g.lineWidth = w; g.stroke(); g.setLineDash([]); }
    // The picture lies over the base map and under everything else
    function drawUnder(g, toPx) { if (!F.l) filesLoad(); const q = F.pic?.on && F.img && lie(); if (!q) return; const at = (x, y) => { const p = PMPaper.where(q.m, x, y); return toPx(p.lat, p.lon); }, { w, h } = F.pic, o = at(0, 0), a = at(w, 0), b = at(0, h); g.save(); g.globalAlpha = F.pic.see; g.transform((a[0] - o[0]) / w, (a[1] - o[1]) / w, (b[0] - o[0]) / h, (b[1] - o[1]) / h, o[0], o[1]); g.drawImage(F.img, 0, 0, w, h); g.restore(); }
    // The rest, over the map
    function drawOver(g, toPx, w, h) {
      const inside = ([x, y]) => x > -20 && y > -20 && x < w + 20 && y < h + 20; g.save(); g.lineJoin = 'round'; g.lineCap = 'round';
      if (ST.ov.airroads) { airLoad(); if (A.l && ST.zoom >= 10) for (const r of A.l) if (r.g.some(p => inside(toPx(p.lat, p.lon)))) stroke(g, r.g, toPx, '#8a4fd0', 2.6, [7, 5]); }
      for (const l of F.l || []) if (l.on) for (const k of l.lines) { if (k.area) { g.beginPath(); k.pts.forEach((p, i) => { const [x, y] = toPx(p.lat, p.lon); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.closePath(); g.fillStyle = 'rgba(217,107,0,.16)'; g.fill(); } stroke(g, k.pts, toPx, '#d96b00', 3); }
      g.textAlign = 'center'; g.textBaseline = 'middle';
      if (ST.ov.calls) { callsSoon(); if (ST.zoom >= 11) for (const q of C.q?.l || []) { const [x, y] = toPx(q.lat, q.lon); if (!inside([x, y])) continue; const [s, col] = CALL[q.k]; g.fillStyle = col; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y - 12); g.lineTo(x + 12, y); g.lineTo(x, y + 12); g.lineTo(x - 12, y); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.font = '700 12px Inter, sans-serif'; g.fillText(s, x, y + .5); if (ST.zoom >= 14) E.pill(g, String(q.what).slice(0, 28), x, y + 22, w, h); } }
      if (ST.mapDrawer === 'junction' || !ST.mapDrawer && J.show) for (const [i, q] of (J.l || []).entries()) { const [x, y] = toPx(q.lat, q.lon); if (!inside([x, y])) continue; g.fillStyle = i < J.like ? '#17743a' : '#55534c'; g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.beginPath(); g.arc(x, y, 13, 0, Math.PI * 2); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.font = '700 13px Inter, sans-serif'; g.fillText(String(i + 1), x, y + .5); }
      if (ST.mapDrawer === 'paper' && F.pin) { const x = w / 2, y = h / 2; for (const [c, lw] of [['#fff', 5], ['#c2185b', 2.4]]) { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.moveTo(x - 18, y); g.lineTo(x + 18, y); g.moveTo(x, y - 18); g.lineTo(x, y + 18); g.stroke(); } }
      if (G.on) for (const q of G.g.who.values()) { const [x, y] = toPx(q.lat, q.lon), old = Date.now() - q.t > 60000; if (!inside([x, y])) continue; g.globalAlpha = old ? .6 : 1; g.fillStyle = '#00796b'; g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.beginPath(); g.arc(x, y, 9, 0, Math.PI * 2); g.fill(); g.stroke(); g.globalAlpha = 1; E.pill(g, `\u2068${q.name}\u2069${old ? ` ${ago(Date.now() - q.t)}` : ''}`, x, y + 20, w, h); }
      g.restore();
    }

    // ---------- the buttons ----------
    function bind(el) {
      // One thing to do for all buttons of a kind, and for one field
      const all = (s, f) => el.querySelectorAll(s).forEach(b => { b.onclick = () => f(b); }), one = (s, e, f) => { const b = el.querySelector(s); if (b) b[e] = () => f(b); }, go = p => { E.show(p); };
      // The junction
      all('[data-tl-jadd]', () => { const h = E.heading(); if (h == null) { E.compass(); return; } if (!J.dirs.some(d => Math.abs(PMJunction.turn(d, h)) < 12)) J.dirs.push((h % 360 + 360) % 360); J.l = null; again(); }); all('[data-tl-jclear]', () => { J.dirs = []; J.l = null; J.err = ''; again(); E.draw(); }); all('[data-tl-jdrop]', b => { J.dirs = J.dirs.filter(d => String(d) !== b.dataset.tlJdrop); J.l = null; again(); });
      one('#tl-jtype', 'onchange', b => { const v = Number(b.value); if (b.value !== '' && v >= 0 && v <= 360) J.dirs.push(v % 360); J.l = null; again(); }); one('#tl-jname', 'onchange', b => { J.name = b.value; }); all('[data-tl-jround]', () => { J.round = !J.round; again(); }); all('[data-tl-jtrust]', () => { J.trust = !J.trust; again(); }); all('[data-tl-jgo]', junctionGo);
      all('[data-tl-jshow]', b => go(J.l[+b.dataset.tlJshow])); all('[data-tl-jhere]', b => { const q = J.l[+b.dataset.tlJhere]; E.stand(q, 25); J.show = false; ST.mapDrawer = ''; go(q); });
      all('[data-tl-open]', () => el.querySelector('#tl-file').click()); all('[data-tl-pic]', () => el.querySelector('#tl-pic').click()); one('#tl-file', 'onchange', b => { if (b.files[0]) openFile(b.files[0]); }); one('#tl-pic', 'onchange', b => { if (b.files[0]) openPicture(b.files[0]); });
      // The files and the layers that came from them
      const keepLayers = () => { E.store.set('maplayers', F.l); again(); E.draw(); }; all('[data-tl-lon]', b => { const l = F.l.find(q => q.id === b.dataset.tlLon); l.on = !l.on; keepLayers(); }); all('[data-tl-ldrop]', b => { F.l = F.l.filter(q => q.id !== b.dataset.tlLdrop); keepLayers(); }); all('[data-tl-lgo]', b => { const l = F.l.find(q => q.id === b.dataset.tlLgo); ST.mapDrawer = ''; E.fit(l.lines.flatMap(k => k.pts)); E.render(); });
      // One's own things as a file
      all('[data-tl-out]', b => { const k = b.dataset.tlOut; E.out(`paper-map-${new Date().toISOString().slice(0, 10)}.${k}`, { gpx: 'application/gpx+xml', kml: 'application/vnd.google-earth.kml+xml', geojson: 'application/geo+json' }[k], PMFiles.write(k, mine())); });
      // The picture and its pins
      const keepPic = () => { E.store.set('mappaper', F.pic); again(); E.draw(); }; all('[data-tl-paper]', () => { ST.mapDrawer = 'paper'; E.render(); }); all('[data-tl-picdrop]', () => { F.pic = null; F.img = null; F.pin = null; E.store.del('mappaper'); again(); E.draw(); });
      one('#tl-img', 'onclick', () => {}); { const im = el.querySelector('#tl-img'); if (im) im.onclick = e => { const r = im.getBoundingClientRect(); F.pin = { px: (e.clientX - r.left) / r.width * F.pic.w, py: (e.clientY - r.top) / r.height * F.pic.h }; ST.follow = false; const box = document.getElementById('tl-box'), at = [box.scrollLeft, box.scrollTop]; again(); const n = document.getElementById('tl-box'); if (n) [n.scrollLeft, n.scrollTop] = at; }; }
      all('[data-tl-pin]', () => { const c = E.center(); F.pic.pins.push({ ...F.pin, lat: c.lat, lon: c.lon }); F.pin = null; keepPic(); }); all('[data-tl-pinoff]', () => { F.pin = null; again(); E.draw(); }); all('[data-tl-unpin]', b => { F.pic.pins.splice(+b.dataset.tlUnpin, 1); keepPic(); }); all('[data-tl-zoom]', b => { F.zoom = Math.max(1, Math.min(6, F.zoom * (b.dataset.tlZoom === '1' ? 1.5 : 1 / 1.5))); again(); }); all('[data-tl-picon]', () => { F.pic.on = !F.pic.on; keepPic(); }); one('#tl-see', 'oninput', b => { F.pic.see = +b.value; E.draw(); }); one('#tl-see', 'onchange', () => E.store.set('mappaper', F.pic));
      all('[data-tl-ropen]', b => { const d = R.l[+b.dataset.tlRopen]; receiverOpen(d.name, { addr: d.addr }); }); all('[data-tl-rlook]', () => { R.l = null; R.err = ''; again(); }); all('[data-tl-rstop]', async () => { R.on = ''; R.last = null; await E.cp().Receiver.close(); again(); });
      // A receiver in the network
      one('#tl-rnet', 'onclick', () => { const v = el.querySelector('#tl-rhost').value.trim(), m = /^\[?([^\s\]]+?)\]?:(\d{2,5})$/.exec(v); if (!m) { R.err = t('write it as address:port', 'כתוב כתובת:פורט'); return again(); } R.host = v; E.save('pm-receiver-net', v); receiverOpen(v, { host: m[1], port: +m[2] }); });
      one('#tl-btime', 'onchange', b => { B.time = b.value; }); one('#tl-bgrace', 'onchange', b => { B.grace = +b.value; }); one('#tl-bvia', 'onchange', b => { B.via = b.value; B.err = ''; again(); }); all('[data-tl-bhand]', () => E.cp().Checkin.hand().catch(() => E.say(t('No app took the message.', 'אף יישום לא קיבל את ההודעה.')))); one('#tl-bto', 'onchange', b => { B.to = b.value; }); one('#tl-btext', 'onchange', b => { B.text = b.value; }); all('[data-tl-bauto]', () => { B.auto = !B.auto; again(); }); all('[data-tl-bset]', backSet); all('[data-tl-bsettings]', () => E.cp().Apps?.settings?.()); all('[data-tl-bclear]', async () => { B.s = await E.cp().Checkin.clear(); again(); });
      one('#tl-tname', 'onchange', b => { G.name = b.value; }); one('#tl-tword', 'onchange', b => { G.word = b.value; }); one('#tl-thours', 'onchange', b => { G.hours = +b.value; }); all('[data-tl-tgo]', teamStart); all('[data-tl-tstop]', teamStop); all('[data-tl-tmarks]', () => teamMarks(ST.waypoints.slice(0, 50))); all('[data-tl-tshow]', b => go(G.g.who.get(b.dataset.tlTshow))); all('[data-tl-ttake]', b => { const q = G.g.marks.get(b.dataset.tlTtake); E.addPlaces([{ name: q.name, lat: q.lat, lon: q.lon }]); G.g.marks.delete(q.key); again(); });
      all('[data-tl-cshow]', b => go(C.q.l[+b.dataset.tlCshow])); all('[data-tl-aask]', airAsk); all('[data-tl-aget]', airGet); all('[data-tl-aon]', () => { ST.ov.airroads = !ST.ov.airroads; E.keep(); again(); E.draw(); }); all('[data-tl-ago]', () => { ST.mapDrawer = ''; E.fit([{ lat: A.b[0], lon: A.b[1] }, { lat: A.b[2], lon: A.b[3] }]); E.render(); }); all('[data-tl-adrop]', () => { A.l = null; E.store.del('mapairroads'); again(); E.draw(); });
    }
    // The sheets by their names: what stands above each, and what fills it
    const SHEETS = { junction: [() => t('Where am I, by a junction', 'היכן אני, לפי צומת'), junctionHtml], files: [() => t('Files and your own map', 'קבצים ומפה משלך'), filesHtml], paper: [() => t('Lay a picture on the map', 'הנחת תמונה על המפה'), paperHtml], receiver: [() => t('Outside GPS receiver', 'מקלט GPS חיצוני'), receiverHtml], back: [() => t('Back by', 'חזרה עד'), backHtml], team: [() => t('Share with a group', 'שיתוף בקבוצה'), teamHtml], calls: [() => t('Fire and police calls', 'קריאות כיבוי ומשטרה'), callsHtml], airroads: [() => t('Roads seen from the air', 'דרכים שנראו מן האוויר'), airHtml] };
    backLook(); return { SHEETS, bind, drawUnder, drawOver, seen, outside, callsState, sharing: () => G.on, send: m => teamSend(m), state: { J, F, R, B, G, C, A } };
  }
  return { make };
});
