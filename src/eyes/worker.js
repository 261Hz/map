// The detector, apart from the page so that the map does not stutter. In: a picture {bitmap, w, h}; out: {d: its numbers, ms}. Read in eyes-core.js. Nothing leaves the phone: the model and the engine are files of the app itself, and the pictures are let go at once.
import * as ort from 'onnxruntime-web/wasm';
const S = 416, near = name => fetch(new URL(name, self.location.href)).then(r => { if (!r.ok) throw new Error(`${name} ${r.status}`); return r.arrayBuffer(); });
let run = null, g = null;
const x = new Float32Array(3 * S * S);
async function begin() {
  ort.env.wasm.numThreads = 1; ort.env.wasm.wasmBinary = await near('ort.wasm'); run = await ort.InferenceSession.create(new Uint8Array(await near('yolox_nano.onnx')), { executionProviders: ['wasm'] });
  g = new OffscreenCanvas(S, S).getContext('2d', { willReadFrequently: true });
}
const ready = begin().then(() => self.postMessage({ ready: true }), e => self.postMessage({ bad: String(e.message || e) }));
self.onmessage = async ({ data: q }) => {
  await ready; if (!run) return; const at = performance.now();
  try {
    // laid into the square from its upper left corner, the rest gray, blue before red: as it was taught
    const r = Math.min(S / q.w, S / q.h); g.fillStyle = 'rgb(114,114,114)'; g.fillRect(0, 0, S, S); g.drawImage(q.bitmap, 0, 0, q.w * r, q.h * r); q.bitmap.close(); const p = g.getImageData(0, 0, S, S).data, n = S * S;
    for (let i = 0, j = 0; i < n; i++, j += 4) { x[i] = p[j + 2]; x[i + n] = p[j + 1]; x[i + 2 * n] = p[j]; }
    const o = await run.run({ [run.inputNames[0]]: new ort.Tensor('float32', x, [1, 3, S, S]) }), d = new Float32Array(o[run.outputNames[0]].data); self.postMessage({ d, t: q.t, w: q.w, h: q.h, ms: performance.now() - at }, [d.buffer]);
  } catch (e) { self.postMessage({ bad: String(e.message || e) }); }
};
