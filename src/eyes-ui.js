/*
 * The sheet "What the camera sees" and the small picture of it over the map: the phone stands on a holder, its back camera looks ahead, and cars and people are drawn where they are, seen from above.
 * The arithmetic is in eyes-core.js, the detector in src/eyes/worker.js. Pictures are neither kept nor sent. Screen test: tools/ui-tests/eyes.py.
 */
(function (root, make) {
  // In Node, where the tests run, this file is a module; in the app it puts PMSee on the page
  if (typeof module === 'object' && module.exports) module.exports = { make }; else root.PMSee = { make };
})(typeof self !== 'undefined' ? self : this, function (E) {
  'use strict';
  const { t, esc, ST, fmtDist } = E, V = { on: false, err: '', cam: null, v: null, w: null, f: PMEyes.follow(), l: [], at: 0, ms: 0, ready: false, busy: false, lens: null, show: false, tick: 0, got: 0, heat: 0, heatAt: 0, frame: -1, frameAt: 0, again: 0, turn: 0 };
  const KIND = { car: () => t('Car', 'מכונית'), truck: () => t('Truck', 'משאית'), bus: () => t('Bus', 'אוטובוס'), person: () => t('Person', 'אדם'), bike: () => t('Bicycle', 'אופניים'), motor: () => t('Motorcycle', 'אופנוע'), light: () => t('Traffic light', 'רמזור'), stop: () => t('Stop sign', 'תמרור עצור') };
  const LAMP = { red: [() => t('red', 'אדום'), '#ff5a4d'], yellow: [() => t('yellow', 'צהוב'), '#f2c66d'], green: [() => t('green', 'ירוק'), '#4fd08a'] }, nameOf = q => `${KIND[q.kind]()}${q.kind === 'light' ? `: ${q.lamp ? LAMP[q.lamp][0]() : t('color not sure', 'הצבע אינו ודאי')}` : ''}`;
  const own = () => { const f = ST.fix; return f && !f.suspect && Date.now() - f.t < 3000 && Number.isFinite(f.speed) ? f.speed : null; }, now = () => (V.on && Date.now() - V.at < 1200 ? V.l : []);

  // ---------- the camera and the detector ----------
  async function start() {
    if (V.on) return; Object.assign(V, { on: true, err: '', l: [], ready: false, busy: false, got: 0, frame: -1, frameAt: Date.now() }); V.f.clear(); E.render(); let cam;
    try { cam = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false }); } catch (e) { V.on = false; V.err = 'cam'; return E.render(); }
    if (!V.on) { cam.getTracks().forEach(q => q.stop()); return; } V.cam = cam; const v = V.v = document.createElement('video'); v.muted = true; v.playsInline = true; v.srcObject = cam; v.play().catch(() => {}); E.lens().then(q => { V.lens = q; });
    V.w = new Worker('eyes/worker.js'); V.w.onerror = () => fail(); V.w.onmessage = ({ data: q }) => { if (q.bad) return fail(q.bad); if (q.ready) { V.ready = true; E.render(); return; } V.busy = false; V.ms = q.ms; take(q); }; clearInterval(V.tick); V.tick = setInterval(look, 60);
  }
  function fail(why) { stop(); V.err = why || 'model'; E.render(); }
  function stop() { V.on = false; clearInterval(V.tick); V.cam?.getTracks().forEach(q => q.stop()); V.w?.terminate(); V.cam = V.v = V.w = null; V.l = []; paint(); }
  // One picture at a time, at most eight a second and fewer when the phone is warm, and with pauses of half its own time, so that the phone stays cool
  // Warmth as Android tells it: from 2 (moderate) five pictures a second, from 3 (severe) two, from 4 (critical) the camera is switched off
  const REST = [120, 120, 200, 500]; async function warm() { V.heatAt = Date.now(); const h = await E.heat(); if (!V.on || !Number.isFinite(h)) return; V.heat = h; if (h >= 4) fail('hot'); }
  // Some phones' cameras stop on a long drive and say nothing: when no new picture came for three seconds the camera is opened again, and an old picture is never looked at twice
  function stuck(v) { const n = Date.now(); if (!v || document.hidden) { V.frameAt = n; return false; } if (v.currentTime !== V.frame) { V.frame = v.currentTime; V.frameAt = n; return false; } if (V.ready && n - V.frameAt > 3000) { V.again++; stop(); start(); } return true; }
  async function look() { if (Date.now() - V.heatAt > 5000) warm(); const v = V.v; if (stuck(v)) return; if (!V.ready || V.busy || document.hidden || !v?.videoWidth || Date.now() - V.got < Math.max(REST[V.heat] || 120, V.ms * 1.5)) return; V.busy = true; V.got = Date.now(); try { const b = await createImageBitmap(v); if (!V.w) return b.close(); V.w.postMessage({ bitmap: b, w: v.videoWidth, h: v.videoHeight, t: V.got, part: V.turn++ % 3 === 2 }, [b]); } catch (e) { V.busy = false; } }
  // What was found becomes what is there
  function take(q) { const z = PMEyes.lens(V.lens, q.w, q.h), b = q.boxes; V.z = z; V.size = [q.w, q.h]; V.l = V.f.step(b, q.t, { W: q.w, H: q.h, F: z.F, Fe: z.e, own: own() }); V.at = Date.now(); paint(); }

  // ---------- the picture from above ----------
  const FAR = 80, R = m => 262 * Math.sqrt(Math.min(m, FAR) / FAR), RINGS = () => (E.feet() ? [25, 50, 100, 250].map(v => v * .3048) : [10, 20, 40, 80]); // round numbers in the units that are shown
  const SHAPE = { car: [20, 30], truck: [24, 42], bus: [24, 46], motor: [10, 22], bike: [8, 20] };
  // Ahead is up, and the two lines are the edges of what the camera sees. Each thing stands at its distance and side; the bar through it is how far off the distance may be
  function picture(l, small) {
    const c = 160, b = 286, P = (m, a) => [c + R(m) * Math.sin(a * Math.PI / 180), b - R(m) * Math.cos(a * Math.PI / 180)], n = v => v.toFixed(1), half = V.size && V.z ? Math.min(45, Math.atan(V.size[0] / 2 / V.z.F) * 180 / Math.PI) : 32; let s = '';
    for (const m of RINGS()) { const [x0, y0] = P(m, -half), [x1, y1] = P(m, half); s += `<path class="ey-ring" d="M${n(x0)} ${n(y0)}A${n(R(m))} ${n(R(m))} 0 0 1 ${n(x1)} ${n(y1)}"/>`; if (!small) s += `<text class="ey-m" x="${n(x1 + 5)}" y="${n(y1 + 5)}">${esc(fmtDist(m))}</text>`; }
    for (const a of [-half, half]) { const [x, y] = P(FAR, a); s += `<path class="ey-ring" d="M${c} ${b}L${n(x)} ${n(y)}"/>`; }
    for (const q of [...l].reverse()) { const [x, y] = P(q.d.m, q.az), hot = q.way === 'comes' || q.sec && q.sec.m < 6 ? ' ey-hot' : '', [x0, y0] = P(Math.max(1, q.d.lo), q.az), [x1, y1] = P(q.d.hi, q.az); s += `<path class="ey-bar${hot}" d="M${n(x0)} ${n(y0)}L${n(x1)} ${n(y1)}"/>`; const k = SHAPE[q.kind]; s += q.kind === 'light' ? `<rect class="ey-box" x="${n(x - 6)}" y="${n(y - 15)}" width="12" height="30" rx="4"/>${['red', 'yellow', 'green'].map((c, i) => `<circle cx="${n(x)}" cy="${n(y - 9 + i * 9)}" r="3.6" fill="${q.lamp === c ? LAMP[c][1] : '#55554f'}"/>`).join('')}` : q.kind === 'stop' ? `<path class="ey-stop" d="M${n(x - 4)} ${n(y - 10)}h8l6 6v8l-6 6h-8l-6-6v-8z"/>` : k ? `<rect class="ey-it${hot}" x="${n(x - k[0] / 2)}" y="${n(y - k[1] / 2)}" width="${k[0]}" height="${k[1]}" rx="5"/>` : `<circle class="ey-it${hot}" cx="${n(x)}" cy="${n(y)}" r="9"/>`; }
    return `<svg class="ey-pic" viewBox="0 0 340 300" role="img" aria-label="${t('What is ahead, seen from above', 'מה שלפניך, במבט מלמעלה')}">${s}<path class="ar-me" d="M${c} ${b - 12} ${c + 9} ${b + 10} ${c} ${b + 5} ${c - 9} ${b + 10}z"/></svg>`;
  }
  const WAY = { comes: () => t('toward you', 'לקראתך'), goes: () => t('your way', 'בכיוונך'), stands: () => t('standing', 'עומד') };
  const pace = q => { const v = q.near; if (!v) return ''; if (v.lo > .7) return `${t('closing at', 'הפער קטן ב־')} <bdi>${E.speed(v.v)}</bdi>`; if (v.hi < -.7) return `${t('drawing away at', 'הפער גדל ב־')} <bdi>${E.speed(-v.v)}</bdi>`; return t('same distance', 'באותו מרחק'); };
  const line = q => `<div class="ar-l${q.way === 'comes' || q.sec && q.sec.m < 6 ? ' ar-hot' : ''}"><span><b>${nameOf(q)}</b><small>${[q.way && WAY[q.way](), pace(q), q.sec && q.sec.m < 30 ? `${t('here in', 'כאן בעוד')} <bdi>${Math.max(1, Math.round(q.sec.m))} ${t('s', 'שנ׳')}</bdi>` : ''].filter(Boolean).join(', ') || t('just seen', 'נראה זה עתה')}</small></span><span class="nr-m"><b><bdi>≈ ${fmtDist(q.d.m)}</bdi></b><small><bdi>${fmtDist(q.d.lo)}</bdi> ${t('to', 'עד')} <bdi>${fmtDist(q.d.hi)}</bdi></small></span></div>`;
  function live() { const l = now(); return `${picture(l)}${!V.ready ? `<p role="status">${t('Getting ready…', 'מתכונן…')}</p>` : l.length ? l.slice(0, 6).map(line).join('') : `<p>${t('Nothing seen ahead.', 'לא נראה דבר מלפנים.')}</p>`}`; }

  // ---------- the sheet, and the small picture over the map ----------
  const btn = (a, w, pri) => `<button type="button" ${a}${pri ? ' class="pri"' : ''}>${w}</button>`;
  function html() {
    const bad = V.err ? `<p><b class="tv-late">${V.err === 'cam' ? t('The camera could not be opened. Allow it in Android’s settings for this app.', 'לא ניתן לפתוח את המצלמה. אפשר אותה בהגדרות Android של היישום.') : V.err === 'hot' ? t('The phone became too hot, so the camera was switched off. Let it cool.', 'הטלפון התחמם מדי, ולכן המצלמה כובתה. הנח לו להתקרר.') : t('The part that recognizes cars could not start on this phone.', 'החלק שמזהה מכוניות לא הצליח לפעול בטלפון זה.')}</b></p>` : '';
    return `${V.on ? `<div id="ey-live">${live()}</div><div class="tv-acts">${btn('data-ey-stop="1"', t('Stop', 'עצור'), true)}${btn('data-ey-show="1"', V.show ? t('Hide the camera', 'הסתר את המצלמה') : t('Show the camera', 'הצג את המצלמה'))}</div>${V.show ? `<canvas id="ey-cam" role="img" aria-label="${t('The camera’s picture with a frame round each thing', 'תמונת המצלמה עם מסגרת סביב כל דבר')}"></canvas>` : ''}<p class="small dim">${t('Close this page and the small picture stays over the map.', 'סגור דף זה, והתמונה הקטנה תישאר מעל המפה.')}</p>` : `<p>${t('Put the phone in a holder so that its back camera looks at the road. Cars, trucks, buses, people, bicycles, traffic lights and stop signs ahead are drawn where they are, with how fast they come closer.', 'הנח את הטלפון במתקן כך שהמצלמה האחורית פונה אל הכביש. מכוניות, משאיות, אוטובוסים, אנשים, אופניים, רמזורים ותמרורי עצור שלפניך מצוירים במקומם, עם המהירות שבה הם מתקרבים.')}</p>${bad}<div class="tv-acts">${btn('data-ey-go="1"', t('Start the camera', 'הפעל את המצלמה'), true)}</div>`}
      <p><b class="tv-late">${t('It can miss a car, a person or a light, and a light that it reads may be for another lane. It sees only ahead, worse in the dark, in rain and against the sun, and nothing round a corner. Do not drive by it.', 'הוא עלול להחמיץ מכונית, אדם או רמזור, ורמזור שהוא קורא עשוי להיות של נתיב אחר. הוא רואה רק קדימה, פחות טוב בחושך, בגשם ומול השמש, ודבר מעבר לפינה. אל תנהג לפיו.')}</b></p>
      <p class="small dim">${t('Distance is by how high a thing of its kind usually is, so a low sports car is told too far and a high van too near; two in three lie within the bounds. Pictures stay on the phone and are not kept. It warms the phone: a charger and some air help.', 'המרחק נמדד לפי הגובה הרגיל של דבר מסוגו, ולכן מכונית נמוכה תיראה רחוקה מדי ורכב גבוה קרוב מדי; שניים מכל שלושה נמצאים בתוך הטווח. התמונות נשארות בטלפון ואינן נשמרות. הפעולה מחממת את הטלפון: מטען ואוורור עוזרים.')}${V.on && V.z?.guess ? ` ${t('The phone did not tell its lens, so the distances are less sure.', 'הטלפון לא מסר את נתוני העדשה, ולכן המרחקים ודאיים פחות.')}` : ''}${V.on && V.ms ? ` <bdi>${Math.round(V.ms)} ms</bdi>` : ''}</p>`;
  }
  function card() { if (!V.on || ST.mapDrawer || ST.pick || ST.bare) return ''; const l = now(), q = l.find(x => x.kind !== 'light' && x.kind !== 'stop' && x.sec && x.sec.m < 8) || l.find(x => x.kind === 'light' && x.lamp) || l[0]; return `<button type="button" class="ey-card" data-ey-open="1" aria-label="${t('What the camera sees', 'מה שהמצלמה רואה')}">${picture(l, true)}<span>${q ? `${nameOf(q)} <b><bdi>${fmtDist(q.d.m)}</bdi></b>` : V.ready ? t('Nothing seen ahead.', 'לא נראה דבר מלפנים.') : t('Getting ready…', 'מתכונן…')}</span></button>`; }
  function put(id, v) { const e = document.getElementById(id); if (e && e._h !== v) { e._h = v; e.innerHTML = v; } return e; }
  function paint() {
    if (ST.mapDrawer === 'eyes' && V.on) put('ey-live', live()); const e = put('tv-eyes', card()), b = e?.querySelector('[data-ey-open]'); if (b) b.onclick = open;
    const c = document.getElementById('ey-cam'); if (!c || !V.v?.videoWidth) return; const [w, h] = [V.v.videoWidth, V.v.videoHeight]; if (c.width !== w) { c.width = w; c.height = h; } const g = c.getContext('2d'); g.drawImage(V.v, 0, 0); g.lineWidth = 4; for (const q of now()) { g.strokeStyle = q.way === 'comes' ? '#f2c66d' : '#ffffff'; g.strokeRect(q.box.x, q.box.y, q.box.w, q.box.h); }
  }
  const open = () => { ST.mapDrawer = 'eyes'; E.render(); };
  function bind(el) { const on = (k, f) => { const b = el.querySelector(`[data-ey-${k}]`); if (b) b.onclick = f; }; on('open', open); on('go', start); on('stop', () => { stop(); E.render(); }); on('show', () => { V.show = !V.show; E.render(); paint(); }); }
  return { SHEETS: { eyes: [() => t('What the camera sees', 'מה שהמצלמה רואה'), html] }, bind, card, now, state: V, take };
});
