/*
 * The page "Passing cars": the microphone listens to the road, draws the pitches it hears, and tells how fast each car went by (src/doppler-core.js).
 * Under it, two counters of what passes (src/pass-core.js): the Wi-Fi that cars carry, and the sensors in their tires, by a receiver that the user runs on the phone.
 * It listens only while it is switched on and this page is seen. The last eight seconds of sound are held in memory, written over, and never saved or sent. No car is known or remembered: only a number and the minute, until the page is left.
 */
(function (root, f) { root.PMHear = f(); })(typeof self !== 'undefined' ? self : this, function () {
  // How many samples a second, how many seconds are kept, and all that belongs to one time of listening. The sound stays in this memory and is written over; it is never stored.
  const RATE = 16000, KEEP = 8, E = { on: false, run: 0, st: null, cx: null, buf: new Float32Array(RATE * KEEP), n: 0, t: 0, done: 0, l: [], msg: '', busy: false, cv: null, W: null, res: null }, host = () => window.PMTravelHost || {}, he = () => !!host().he, t = (e, h, a) => he() ? h : host().lang === 'ar' ? a ?? e : e, D = () => window.PMDoppler, col = v => { const k = Math.max(0, Math.min(1, v / 2.6)); return [Math.round(14 + 235 * k), Math.round(16 + 185 * k * k), Math.round(24 + 80 * k * (1 - k) * 2)]; };
  // The warmth of the air (15 °C when it is not known), speeds in the user's units, and whether this page is really in view
  const airT = () => { const T = host().airT; return T == null ? 15 : T; }, num = v => Math.round(host().us ? v * 2.23694 : v * 3.6), unit = () => host().us ? 'mph' : t('km/h', 'קמ״ש'), here = () => host().view === 'speed' && !document.hidden && document.getElementById('hr-c')?.offsetParent != null;
  const WHY = { tone: () => t('Something passed, but with no clear tone in it. No speed.', 'משהו עבר, אך בלי צליל ברור. אין מהירות.') };
  // ---------- the counters ----------
  const mk = o => ({ on: false, run: 0, c: null, t: 0, err: '', ...o }), WF = mk({ looks: 2, salt: '', min: 0 }), TR = mk({ looks: 0, ws: null, kPa: [], port: 8433 });
  // Why the counting of Wi-Fi or tires could not go on, in words
  const errW = { off: () => t('Wi-Fi is switched off on this phone.', 'ה־Wi-Fi כבוי בטלפון זה.'), permission: () => t('Android gives the Wi-Fi around only to an app that may know the place. That was not allowed.', 'Android מוסר את רשתות ה־Wi-Fi שבסביבה רק ליישום שמותר לו לדעת את המקום. לא ניתנה רשות.'), none: () => t('This works in the Android app only.', 'זה פועל רק ביישום Android.'), sdr: () => t('No receiver answers on this phone. See below what it needs.', 'אין מקלט שעונה בטלפון זה. ראו למטה מה נחוץ.') };
  // A bar for each of the last thirty minutes
  function bars(q, tires) { const l = q.c?.list() || []; if (!l.length) return ''; const v = l.slice(-30).map(x => PMPass.passed(x, tires)), top = Math.max(4, ...v.map(x => x || 0)), W = 340, H_ = 60; return `<svg viewBox="0 0 ${W} ${H_}" class="hr-bars" role="img" aria-label="${t('How many passed in each minute', 'כמה עברו בכל דקה')}">${v.map((x, i) => x == null ? '' : `<rect x="${W - (v.length - i) * 11.2}" y="${H_ - 1 - Math.max(1, x / top * (H_ - 4))}" width="9" height="${Math.max(1, x / top * (H_ - 4))}" fill="currentColor"/>`).join('')}</svg>`; }
  // One of the two counters: its switch, and what it has counted
  function countHtml(q, id, name, tires) {
    const l = q.c?.list() || [], z = l.at(-1), tr = q.c && PMPass.trend(l, tires), v = z && PMPass.passed(z, tires), soft = tires && q.kPa.filter(p => p < 180).length;
    return `<div class="hr-c" id="${id}"><button type="button" class="tv-sw" data-hr="${id}" aria-pressed="${q.on}"><span>${name}</span><i></i></button>
      ${q.err ? `<p><b class="tv-late">${errW[q.err]?.() || esc_(q.err)}</b></p>` : ''}
      ${q.on && !z ? `<p class="dim">${t('The first number comes when a whole minute is over.', 'המספר הראשון יבוא בתום דקה שלמה.')}</p>` : ''}
      ${z ? `<p class="hr-p"><b><bdi>${v == null ? '—' : tires ? (v < 1 && v > 0 ? '<1' : Math.round(v)) : v}</bdi></b> ${tires ? t('cars in the last minute, by their tires', 'מכוניות בדקה האחרונה, לפי הצמיגים') : t('came and went in the last minute', 'באו והלכו בדקה האחרונה')}${!tires && z.stay ? `, <bdi>${z.stay}</bdi> ${t('stayed', 'נשארו')}` : ''}${tr ? `. <b>${{ more: t('More than in the last half hour', 'יותר מבחצי השעה האחרונה'), less: t('Less than in the last half hour', 'פחות מבחצי השעה האחרונה'), same: t('As in the last half hour', 'כמו בחצי השעה האחרונה') }[tr.k]}</b>` : ''}</p>${bars(q, tires)}` : ''}
      ${soft ? `<p class="small">${t(`${soft} tire${soft > 1 ? 's' : ''} under 26 psi in this minute`, soft > 1 ? `${soft} צמיגים מתחת ל־26 psi בדקה זו` : 'צמיג אחד מתחת ל־26 psi בדקה זו')}</p>` : ''}</div>`;
  }
  // Outside words made harmless, and whether the page is in view
  const esc_ = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])), seenHere = () => host().view === 'speed' && !document.hidden && document.getElementById('hr-c')?.offsetParent != null;
  // Switches a counter off and forgets what it held
  function stopC(q, err = '') { q.run++; q.on = false; clearInterval(q.t); clearTimeout(q.t2); q.ws?.close?.(); q.ws = null; q.c?.stop(); q.err = err; if (q.kPa) q.kPa = []; again(); }
  // Counts Wi-Fi transmitters that come and go, after leave for the precise place was given
  async function wifiOn() {
    const P = host().CP?.Travel, run = ++WF.run; WF.err = ''; if (!P?.wifiLook) return stopC(WF, 'none'); WF.on = true; WF.c = PMPass.counter({ looks: 2 }); again(); try { const a = await P.askLocation(); if (WF.run !== run) return; if (!a?.fine) return stopC(WF, 'permission'); } catch (e) { return stopC(WF, 'permission'); }
    // the random word is new in every minute; an answer that comes after its minute is thrown away, since its names mean nothing in the next
    const look = async () => { if (WF.run !== run) return; if (!seenHere()) return stopC(WF); const now = Date.now(), m = Math.floor(now / 6e4); if (WF.min !== m) { WF.min = m; WF.salt = Array.from(crypto.getRandomValues(new Uint8Array(12)), x => x.toString(16)).join(''); } const salt = WF.salt; try { const q = await P.wifiLook({ salt }); if (WF.run !== run) return; if (Math.floor(Date.now() / 6e4) === m) { if (q.l.length || !q.old) WF.c.hear(q.l, Date.now()); } else WF.c.tick(Date.now()); again(); } catch (e) { if (WF.run === run) stopC(WF, errW[e.message] ? e.message : 'none'); } };
    // twice in a minute, at 5 and at 35 seconds: as often as Android allows
    const next = () => { if (WF.run !== run) return; const s = Date.now() % 3e4, w = (35e3 - s) % 3e4 || 3e4; WF.t2 = setTimeout(async () => { await look(); next(); }, w); }; next();
  }
  // Counts tires, through a radio receiver that the user connects and runs on this phone
  function tiresOn() {
    const run = ++TR.run; TR.err = ''; TR.on = true; TR.c = PMPass.counter(); TR.kPa = []; let open = false, m = 0; again();
    try { const w = TR.ws = new WebSocket(`ws://127.0.0.1:${TR.port}/ws`); w.onopen = () => { open = true; if (TR.run === run) TR.c.tick(Date.now()); }; w.onmessage = e => { if (TR.run !== run) return; let q = null; try { q = PMPass.tire(JSON.parse(e.data)); } catch (x) {} if (!q) return; const k = Math.floor(Date.now() / 6e4); if (k !== m) { m = k; TR.kPa = []; } if (q.kPa) TR.kPa.push(q.kPa); TR.c.hear([q.k], Date.now()); }; w.onclose = w.onerror = () => { if (TR.run === run) stopC(TR, 'sdr'); }; } catch (e) { return stopC(TR, 'sdr'); }
    TR.t = setInterval(() => { if (TR.run !== run) return; if (!seenHere()) return stopC(TR); if (open) { TR.c.tick(Date.now()); again(); } }, 15000);
  }
  // The page: the picture of the sound, the button, the cars heard, and the two counters
  function html() {
    const q = E.l[0], us = host().us, C = D().c(airT());
    return `<div class="hear"><canvas id="hr-c" width="680" height="320" role="img" aria-label="${t('The pitches that the phone hears, the last seven seconds', 'גובהי הצליל שהטלפון שומע בשבע השניות האחרונות')}"></canvas>
      <div class="hr-n" aria-live="polite">${q ? `<b><bdi>${num(q.v)}</bdi><small>${unit()}</small></b><span>${num(q.hi) - num(q.lo) > 1 ? `<bdi>${num(q.lo)}–${num(q.hi)}</bdi> · ` : ''}${t('pitch fell', 'הצליל ירד')} <bdi>${Math.round((1 - (1 - q.v / q.C) / (1 + q.v / q.C)) * 100)}%</bdi></span>` : `<b>—</b><span id="hr-m">${E.msg || t('Stand beside a road. One car at a time.', 'עמדו ליד כביש. מכונית אחת בכל פעם.')}</span>`}</div>
      <p class="btns"><button type="button" id="hr-b" class="${E.on ? '' : 'pri'}" aria-pressed="${E.on}">${E.on ? t('Stop', 'עצירה') : t('Listen', 'להקשיב')}</button></p>
      ${q && E.msg ? `<p class="small dim" id="hr-m">${E.msg}</p>` : ''}
      ${E.l.length > 1 ? `<div class="hr-l">${E.l.slice(1, 9).map(x => `<span><bdi>${num(x.v)}</bdi> <small>${unit()}</small></span>`).join('')}</div>` : ''}
      <details><summary>${t('How it is known', 'איך יודעים')}</summary>
        <p>${t('A car that comes toward you pushes its sound together, and the pitch is higher; when it goes away the sound is drawn out, and the pitch is lower. You hear it as a fall while it passes. How far it falls depends only on its speed and the speed of sound.', 'מכונית שמתקרבת דוחסת את הקול שלה והצליל גבוה יותר; כשהיא מתרחקת הקול נמתח והצליל נמוך יותר. שומעים זאת כירידה בזמן שהיא עוברת. גודל הירידה תלוי רק במהירותה ובמהירות הקול.')}</p>
        <p class="hr-f" dir="ltr"><span>after</span> ÷ <span>before</span> = (c − v) ÷ (c + v)</p>
        <p>${t(`c, the speed of sound, is ${Math.round(us ? C * 2.23694 : C * 3.6)} ${unit()} in air of ${us ? Math.round(airT() * 1.8 + 32) + '°F' : Math.round(airT()) + '°C'}${host().airT == null ? ' (no forecast at hand, so an ordinary day is taken)' : ', as the forecast has it for now'}.`, `c, מהירות הקול, היא ${Math.round(us ? C * 2.23694 : C * 3.6)} ${unit()} באוויר של ${us ? Math.round(airT() * 1.8 + 32) + '°F' : Math.round(airT()) + '°C'}${host().airT == null ? ' (אין תחזית בהישג יד, ולכן נלקח יום רגיל)' : ', לפי התחזית לעכשיו'}.`)}</p>
        <p>${t('The line drawn over the picture is the fall that fits best. The two numbers under the speed are how far it could be off.', 'הקו שעל התמונה הוא הירידה המתאימה ביותר. שני המספרים שמתחת למהירות הם טווח הטעות האפשרי.')}</p>
        <p>${t('It works for one car on a straight road that passes within some 15 yards. Two cars together, a bend, music or strong wind spoil it. So far it was tried on sounds made by a computer, not against a radar gun, so do not rely on it.', 'זה עובד למכונית אחת בכביש ישר שעוברת בטווח כ־15 מטר. שתי מכוניות יחד, עיקול, מוזיקה או רוח חזקה מקלקלים. עד כה נוסה בקולות שיצר מחשב ולא מול אקדח מכ״ם, ולכן אין לסמוך עליו.')}</p>
        <p>${t('The microphone runs only on this page, while you listen. Eight seconds of sound are held and written over; nothing is saved or sent.', 'המיקרופון פועל רק בדף זה, בזמן ההקשבה. שמונה שניות של קול מוחזקות ונדרסות; דבר אינו נשמר ואינו נשלח.')}</p>
      </details>
      <h3 class="lh">${t('How much passes', 'כמה עוברים')}</h3>
      ${countHtml(WF, 'hr-wifi', t('Wi-Fi of cars', 'ה־Wi-Fi של מכוניות'), false)}
      ${countHtml(TR, 'hr-tire', t('Tire sensors', 'חיישני צמיגים'), true)}
      <details class="hr-d2"><summary>${t('What these count', 'מה הם סופרים')}</summary>
        <p>${t('Many new cars carry a Wi-Fi hotspot. Standing beside a road, the phone listens twice a minute: what is there both times is a shop, a home or your own car, and what is there once came and went. Phones in pockets and buses are among them too, and many cars send nothing. So it is not a count of cars; it tells whether more goes by than before.', 'במכוניות חדשות רבות יש נקודה חמה של Wi-Fi. כשעומדים ליד כביש, הטלפון מקשיב פעמיים בדקה: מה שישנו בשתי הפעמים הוא חנות, בית או המכונית שלכם, ומה שישנו פעם אחת בא והלך. יש ביניהם גם טלפונים ואוטובוסים, ומכוניות רבות אינן משדרות דבר. לכן אין זו ספירת מכוניות; זה אומר אם עוברים יותר מקודם.')}</p>
        <p>${t('In most cars made for the United States since late 2007 each tire tells its pressure by radio, about once a minute while it turns, so a car that passes quickly is often missed. The phone cannot hear that by itself. It needs a USB radio receiver (RTL-SDR) and the free program rtl_433 running on this phone, for example in Termux:', 'ברוב המכוניות שיוצרו לארצות הברית מאז סוף 2007 כל צמיג מוסר את לחצו ברדיו, כפעם בדקה בזמן שהוא מסתובב, ולכן מכונית שעוברת מהר חומקת לעיתים קרובות. הטלפון לבדו אינו יכול לשמוע זאת. נחוצים מקלט רדיו ב־USB (RTL-SDR) והתוכנה החופשית rtl_433 הפועלת בטלפון זה, למשל ב־Termux:')}</p>
        <p dir="ltr"><code>rtl_433 -f 315M -F http:127.0.0.1:8433</code></p>
        <p>${t('Outside North America the tires speak at 433.92M. The four of one car are counted as one.', 'מחוץ לצפון אמריקה הצמיגים משדרים ב־433.92M. ארבעת הצמיגים של מכונית נספרים כאחת.')}</p>
        <p>${t('No car can be followed. What was heard is forgotten when its minute ends, and only the number stays, until you leave this page. Nothing is sent.', 'אי אפשר לעקוב אחרי מכונית. מה שנשמע נשכח בתום הדקה שלו, ורק המספר נשאר, עד שעוזבים את הדף. דבר אינו נשלח.')}</p>
      </details></div>`;
  }
  // Draws the page anew, and leaves open what was open
  const again = () => { const el = document.querySelector('#travelbox .hear'); if (!el || host().view !== 'speed') return; const op = [...el.querySelectorAll('details')].map(d => d.open), foc = el.contains(document.activeElement) ? document.activeElement.dataset?.hr || document.activeElement.id : '', c = el.querySelector('canvas'); el.outerHTML = html(); const n = document.querySelector('#travelbox .hear'); n.querySelectorAll('details').forEach((d, i) => { d.open = op[i]; }); n.querySelector('canvas').replaceWith(c); wire(n); if (foc) (n.querySelector(`[data-hr="${foc}"]`) || n.querySelector(`#${foc}`))?.focus({ preventScroll: true }); };
  // Ties the buttons to what they do
  function wire(el) { el.querySelector('#hr-b').onclick = () => E.on ? off() : on(); el.querySelectorAll('[data-hr]').forEach(b => { b.onclick = () => { const w = b.dataset.hr === 'hr-wifi'; const q = w ? WF : TR; q.on ? stopC(q) : w ? wifiOn() : tiresOn(); }; }); }
  // Puts the page to work after it was drawn
  function bind(el) { const c = el.querySelector('#hr-c'); if (!c) return; E.cv = c.getContext('2d'); if (E.pic) E.cv.drawImage(E.pic, 0, 0); else { E.cv.fillStyle = 'rgb(14,16,24)'; E.cv.fillRect(0, 0, c.width, c.height); } wire(el.querySelector('.hear')); }
  // Stops listening: the microphone is let go and the sound is wiped
  function off(say) { E.run++; E.on = false; clearInterval(E.t); E.st?.getTracks().forEach(q => q.stop()); E.cx?.close?.().catch?.(() => {}); E.st = E.cx = null; E.buf.fill(0); E.n = 0; E.done = 0; E.msg = say || ''; again(); }
  // sound in, brought down to about 16,000 numbers a second
  function feed(x, rate) { const k = Math.max(1, Math.round(rate / RATE)), m = Math.floor(x.length / k), b = E.buf, L = b.length; for (let i = 0; i < m; i++) { let s = 0; for (let j = 0; j < k; j++) s += x[i * k + j]; b[E.n++ % L] = s / k; } E.rate = rate / k; }
  // The last seconds of sound, in order
  const last = s => { const L = E.buf.length, m = Math.min(E.n, L, Math.round(s * E.rate)), o = new Float32Array(m); for (let i = 0; i < m; i++) o[i] = E.buf[(E.n - m + i) % L]; return o; };
  // Starts listening. Echo and noise removal are switched off, since they would change the very tones that are measured.
  async function on() {
    const run = ++E.run; E.on = true; E.msg = t('Listening…', 'מקשיב…'); again();
    try {
      const st = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }, video: false }); if (E.run !== run) { st.getTracks().forEach(q => q.stop()); return; }
      const cx = new AudioContext(), s = cx.createMediaStreamSource(st), p = cx.createScriptProcessor(4096, 1, 1), g = cx.createGain(); g.gain.value = 0; s.connect(p); p.connect(g); g.connect(cx.destination); await cx.resume(); if (E.run !== run) { st.getTracks().forEach(q => q.stop()); cx.close(); return; }
      Object.assign(E, { st, cx, node: p, n: 0, done: 0, t0: Date.now() }); p.onaudioprocess = e => { if (E.run === run) feed(e.inputBuffer.getChannelData(0), cx.sampleRate); };
      E.t = setInterval(() => { if (!here()) return off(); if (Date.now() - E.t0 > 18e5) return off(t('Stopped after 30 minutes.', 'נעצר אחרי 30 דקות.')); tick(); }, 250);
    } catch (e) { if (E.run === run) off(t('The microphone is not available or was not allowed.', 'המיקרופון אינו זמין או שלא ניתנה רשות.')); }
  }
  // the sum is heavy for a phone, so it runs beside the page where the phone lets it
  function reckon(x, rate, T) { return new Promise(ok => { const here_ = () => setTimeout(() => ok(D().speed(x, rate, T)), 30); try { if (!E.W) E.W = new Worker(URL.createObjectURL(new Blob([`const D=(${D().src})();onmessage=e=>postMessage(D.speed(...e.data))`], { type: 'text/javascript' }))); E.W.onmessage = e => ok(e.data); E.W.onerror = () => { E.W = null; here_(); }; E.W.postMessage([x, rate, T]); } catch (e) { E.W = null; here_(); } }); }
  // Four times a second: paints the picture, and when a car has just passed, reckons its speed
  function tick() {
    const x = last(7); if (x.length < E.rate * 1) return; const P = D().pictures(x, E.rate); paint(P); if (E.busy || x.length < E.rate * 3.4) return;
    // the loudest moment has to lie behind us, with enough before it and after it, and not be one that was reckoned already
    const k = D().peak(P.e, P.dt), s = k.at * P.dt + P.t0, when = E.n / E.rate - x.length / E.rate + s, left = x.length / E.rate - s; if (k.up < 6 || left < 1.7 || s < 1.2 || when < E.done + 1.5) return;
    E.done = when; E.busy = true; const run = E.run, T = airT(); reckon(x, E.rate, T).then(r => { E.busy = false; if (E.run !== run) return; if (r.why) { if (r.why === 'tone') { E.msg = WHY.tone(); again(); } return; } E.l.unshift({ ...r, C: D().c(T), at: Date.now() }); E.l.length = Math.min(9, E.l.length); E.msg = ''; E.res = { ...r, when, C: D().c(T) }; again(); });
  }
  // the picture: time to the right, pitch up; bright where a tone stands
  function paint(P) {
    const g = E.cv; if (!g) return; const c = g.canvas, W = c.width, Hh = c.height, B = D().BINS, n = P.f.length, all = Math.round(7 / P.dt), im = g.createImageData(all, B); for (let i = 0; i < all; i++) { const l = P.f[i - (all - n)]; for (let b = 0; b < B; b++) { const o = ((B - 1 - b) * all + i) * 4, [r, q, u] = col(l ? l[b] : 0); im.data[o] = r; im.data[o + 1] = q; im.data[o + 2] = u; im.data[o + 3] = 255; } }
    const o = E.off ||= document.createElement('canvas'); o.width = all; o.height = B; o.getContext('2d').putImageData(im, 0, 0); g.imageSmoothingEnabled = true; g.drawImage(o, 0, 0, W, Hh);
    const y = f => Hh * (1 - Math.log2(f / D().F0) * D().OCT / B), now = E.n / E.rate; g.font = '600 20px Inter, system-ui, sans-serif'; g.textBaseline = 'middle'; for (const f of [250, 500, 1000, 2000]) { g.fillStyle = 'rgba(240,238,230,.25)'; g.fillRect(0, y(f), W, 1); g.fillStyle = 'rgba(240,238,230,.8)'; g.fillText(`${f} Hz`, 8, y(f) - 13); }
    const r = E.res; if (r && now - r.when < 7) { g.strokeStyle = '#f2c66d'; g.lineWidth = 4; g.beginPath(); for (let k = -20; k <= 20; k++) { const s = k * .08, X = (7 - (now - r.when - s)) / 7 * W, m = r.v * s, f = 900 / (1 - r.v / r.C * (-m / Math.hypot(m, r.d))); k === -20 ? g.moveTo(X, y(f)) : g.lineTo(X, y(f)); } g.stroke(); }
    const z = E.pic ||= document.createElement('canvas'); z.width = W; z.height = Hh; z.getContext('2d').drawImage(c, 0, 0);
  }
  // The page was left: everything is switched off
  const leave = () => { if (E.on) off(); for (const q of [WF, TR]) { if (q.on) stopC(q); q.c = null; q.err = ''; } };
  return { html, bind, leave, E, WF, TR, feed, tick };
});
