/* GPX 1.1 tracks: read and write. Schema: https://www.topografix.com/GPX/1/1/gpx.xsd
 * No invented points: a file with no coordinates is refused. Tested in tests/gpx-core.test.js. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.PMGpx = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
  const iso = t => new Date(t).toISOString();

  function write(track) {
    const name = esc(track.name || 'track'), pts = track.pts || [];
    const body = pts.filter(p => Number.isFinite(p.lat) && Number.isFinite(p.lon)).map(p => {
      const ele = Number.isFinite(p.ele) ? `<ele>${p.ele.toFixed(2)}</ele>` : '';
      const time = Number.isFinite(p.t) ? `<time>${iso(p.t)}</time>` : '';
      const ext = [];
      if (Number.isFinite(p.acc)) ext.push(`<accuracy>${p.acc.toFixed(1)}</accuracy>`);
      if (Number.isFinite(p.speed)) ext.push(`<speed>${p.speed.toFixed(2)}</speed>`);
      if (Number.isFinite(p.course)) ext.push(`<course>${p.course.toFixed(1)}</course>`);
      return `      <trkpt lat="${p.lat.toFixed(7)}" lon="${p.lon.toFixed(7)}">${ele}${time}${ext.length ? `<extensions>${ext.join('')}</extensions>` : ''}</trkpt>`;
    }).join('\n');
    return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Paper Map" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata><name>${name}</name>${track.t0 ? `<time>${iso(track.t0)}</time>` : ''}</metadata>
  <trk><name>${name}</name><trkseg>
${body}
  </trkseg></trk>
</gpx>
`;
  }

  function attr(tag, name) {
    const m = new RegExp(`\\b${name}\\s*=\\s*["']([^"']+)["']`, 'i').exec(tag);
    return m ? m[1] : '';
  }
  function inner(block, name) {
    const m = new RegExp(`<${name}[^>]*>([^<]*)</${name}>`, 'i').exec(block);
    return m ? m[1].trim() : '';
  }

  function read(text) {
    const s = String(text || '');
    if (!/<gpx[\s>]/i.test(s) && !/<trkpt[\s>]/i.test(s)) return { ok: false, why: 'not a GPX file', pts: [] };
    const pts = [];
    const re = /<trkpt\b([^>]*)>([\s\S]*?)<\/trkpt>|<trkpt\b([^>]*)\/>/gi;
    let m;
    while ((m = re.exec(s))) {
      const tag = m[1] || m[3] || '', body = m[2] || '';
      const lat = +attr(tag, 'lat'), lon = +attr(tag, 'lon');
      if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) continue;
      const ele = +inner(body, 'ele'), t = Date.parse(inner(body, 'time'));
      const acc = +inner(body, 'accuracy'), speed = +inner(body, 'speed'), course = +inner(body, 'course');
      pts.push({ lat, lon, ele: Number.isFinite(ele) ? ele : undefined, t: Number.isFinite(t) ? t : undefined, acc: Number.isFinite(acc) ? acc : undefined, speed: Number.isFinite(speed) ? speed : undefined, course: Number.isFinite(course) ? course : undefined });
    }
    // waypoints if there is no track
    if (!pts.length) {
      const wr = /<wpt\b([^>]*)>([\s\S]*?)<\/wpt>|<wpt\b([^>]*)\/>/gi;
      while ((m = wr.exec(s))) {
        const tag = m[1] || m[3] || '', body = m[2] || '';
        const lat = +attr(tag, 'lat'), lon = +attr(tag, 'lon');
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
        const ele = +inner(body, 'ele'), t = Date.parse(inner(body, 'time'));
        pts.push({ lat, lon, ele: Number.isFinite(ele) ? ele : undefined, t: Number.isFinite(t) ? t : undefined });
      }
    }
    const name = inner(s, 'name') || 'imported';
    return { ok: pts.length > 0, why: pts.length ? '' : 'no points with coordinates', name, pts };
  }

  return { write, read };
});
