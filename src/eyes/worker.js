// The detector, apart from the page so that the map does not stutter. In: a picture {bitmap, w, h, t, part: look at the part that eyes-core.js names}; out: {boxes, t, w, h, ms}. Nothing leaves the phone: the model and the engine are files of the app itself, and the pictures are let go at once.
import * as ort from 'onnxruntime-web/wasm';
import E from '../eyes-core.js';
const S = E.SIDE, near = name => fetch(new URL(name, self.location.href)).then(r => { if (!r.ok) throw new Error(`${name} ${r.status}`); return r.arrayBuffer(); });
let run = null, g = null, lens = null;
const x = new Float32Array(3 * S * S);
async function begin() {
  ort.env.wasm.numThreads = 1; ort.env.wasm.wasmBinary = await near('ort.wasm'); run = await ort.InferenceSession.create(new Uint8Array(await near('yolox_nano.onnx')), { executionProviders: ['wasm'] });
  g = new OffscreenCanvas(S, S).getContext('2d', { willReadFrequently: true }); lens = new OffscreenCanvas(96, 96).getContext('2d', { willReadFrequently: true });
}
const ready = begin().then(() => self.postMessage({ ready: true }), e => self.postMessage({ bad: String(e.message || e) }));
// The lit lamp of each traffic light, read from the picture at its own sharpness and not from the small one
function lamps(boxes, q) { for (const b of boxes) { if (b.kind !== 'light' || b.h < 9) continue; const X = Math.max(0, Math.round(b.x)), Y = Math.max(0, Math.round(b.y)), w = Math.min(q.w - X, Math.round(b.w)), h = Math.min(q.h - Y, Math.round(b.h)); if (w < 4 || h < 9) continue; const k = Math.min(1, 96 / Math.max(w, h)), W = Math.max(1, Math.round(w * k)), H = Math.max(1, Math.round(h * k)); lens.drawImage(q.bitmap, X, Y, w, h, 0, 0, W, H); b.lamp = E.lamp(lens.getImageData(0, 0, W, H).data, W, H).c; } }
self.onmessage = async ({ data: q }) => {
  await ready; if (!run) return; const at = performance.now();
  try {
    // laid into the square from its upper left corner, the rest gray, blue before red: as it was taught
    const R = q.part ? E.part(q.w, q.h) : { x: 0, y: 0, w: q.w, h: q.h }, r = E.fit(R.w, R.h); g.fillStyle = 'rgb(114,114,114)'; g.fillRect(0, 0, S, S); g.drawImage(q.bitmap, R.x, R.y, R.w, R.h, 0, 0, R.w * r, R.h * r); const p = g.getImageData(0, 0, S, S).data, n = S * S;
    for (let i = 0, j = 0; i < n; i++, j += 4) { x[i] = p[j + 2]; x[i + n] = p[j + 1]; x[i + 2 * n] = p[j]; }
    const o = await run.run({ [run.inputNames[0]]: new ort.Tensor('float32', x, [1, 3, S, S]) }), boxes = E.read(o[run.outputNames[0]].data, q.w, q.h, undefined, q.part ? R : null); lamps(boxes, q); self.postMessage({ boxes, t: q.t, w: q.w, h: q.h, ms: performance.now() - at });
  } catch (e) { self.postMessage({ bad: String(e.message || e) }); } finally { q.bitmap.close(); }
};
