// The phone's own barometer: what the change of the last three hours means.
// Three hours is the span in which weather stations report pressure. The words are the Met Office's, from its marine glossary:
// up to 1.5 hPa slowly, 1.6 to 3.5 falling, 3.6 to 6.0 quickly, more than 6.0 very rapidly.
// A phone also goes up and down with its owner: some 8 meters up take off 1 hPa. Weather falls hour after hour; a climb falls at once.
// So when most of the fall came within three quarters of an hour it is taken for a climb and there is no warning. Between two readings further apart, only the share of three quarters of an hour is counted.
// The same rule works while the app is closed, in Fall.java; tests/baro.test.js tries both on the same numbers.
(function (root, factory) { if (typeof module === 'object' && module.exports) module.exports = factory(); else root.PMBaro = factory(); })(typeof self !== 'undefined' ? self : this, function () {
  const H = 36e5, WARN = 3; // hPa in three hours
  // l: [{t: ms, p: hPa}], in order. The reading nearest to three hours before the last one.
  function from(l) {
    const e = l[l.length - 1]; let b = -1;
    l.forEach((q, i) => { const ago = e.t - q.t; if (ago >= 2.5*H && ago <= 4*H && (b < 0 || Math.abs(ago - 3*H) < Math.abs(e.t - l[b].t - 3*H))) b = i; });
    return b;
  }
  // How much the pressure rose or fell in three hours, in hPa. null when there is no reading old enough to say.
  function trend(l) { const o = l.length ? from(l) : -1, e = l[l.length - 1]; return o < 0 ? null : (e.p - l[o].p)/((e.t - l[o].t)/(3*H)); }
  // Did the phone itself go up or down? A jump too quick for any weather is a hill or an elevator.
  function climb(l) {
    const o = l.length ? from(l) : -1; if (o < 0) return false; let most = 0;
    for (let i = o; i < l.length; i++) for (let j = i + 1; j < l.length; j++) { const g = l[j].t - l[i].t; if (j === i + 1 || g <= .75*H) most = Math.max(most, (l[i].p - l[j].p)*Math.min(1, .75*H/g)); }
    return most > .6*(l[o].p - l[l.length - 1].p);
  }
  // A fall that announces bad weather, and is not a hill
  const storm = l => { const d = trend(l); return d != null && d <= -WARN && !climb(l); };
  // The same words in Arabic
  const arab = s => s && s.replace('steady', 'ثابت').replace('rising', 'صاعد').replace('falling', 'هابط').replace('very rapidly', 'بسرعة كبيرة جداً').replace('slowly', 'ببطء').replace('quickly', 'بسرعة');
  // The change in words, by the Met Office's terms. lang: 'en', 'he' or 'ar'
  function say(d, lang) {
    const he = lang === true || lang === 'he'; if (lang === 'ar') return arab(say(d, 'en'));
    if (d == null || !Number.isFinite(d)) return null;
    const a = Math.round(Math.abs(d)*10)/10, up = d > 0; if (a < .1) return he ? 'יציב' : 'steady';
    const w = he ? up ? 'עולה' : 'יורד' : up ? 'rising' : 'falling';
    return a <= 1.5 ? he ? `${w} לאט` : `${w} slowly` : a <= 3.5 ? w : a <= 6 ? he ? `${w} מהר` : `${w} quickly` : he ? `${w} מהר מאוד` : `${w} very rapidly`;
  }
  // two lists of readings as one, without doubles
  const join = (a, b) => [...a, ...b].sort((x, y) => x.t - y.t).filter((q, i, l) => !i || q.t - l[i - 1].t > 6e4);
  return { trend, climb, storm, say, join, WARN };
});
