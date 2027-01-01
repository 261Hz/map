// Builds www/ from src/. Every script and style that src/index.html names is put into the page itself, so that the app opens with no signal.
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, readdirSync, rmSync } from 'node:fs';
import { Script } from 'node:vm';
import { createRequire } from 'node:module';
import { buildSync } from 'esbuild';
import { table, withArabic } from './arabic.mjs';

// Libraries: the page names them by their address on the web, and here is where npm put the same file
const LIBRARIES = {
  'https://cdn.jsdelivr.net/npm/astronomy-engine@2.1.19/astronomy.browser.min.js': 'node_modules/astronomy-engine/astronomy.browser.min.js',
  'https://cdn.jsdelivr.net/npm/@photostructure/tz-lookup@11.8.0/tz.js': 'node_modules/@photostructure/tz-lookup/tz.js',
  'https://cdn.jsdelivr.net/npm/@rapideditor/country-coder@6.1.0/dist/country-coder.iife.js': 'node_modules/@rapideditor/country-coder/dist/country-coder.iife.js',
};

// A module (.mjs) is joined with the libraries it names into one script, which puts its functions on the page under a name of its own
const MODULES = { 'airroads-entry.mjs': 'PMAirRoads' };
const ARABIC = table(), MISSING = []; // the third language, and the phrases that have none yet
const script = name => (MODULES[name] ? buildSync({ entryPoints: [`src/${name}`], bundle: true, format: 'iife', globalName: MODULES[name], minify: true, write: false, target: 'chrome100' }).outputFiles[0].text : LIBRARIES[name] ? readFileSync(LIBRARIES[name], 'utf8') : withArabic(readFileSync(`src/${name}`, 'utf8'), ARABIC, MISSING));

let html = readFileSync('src/index.html', 'utf8');
// Scripts. A "</script" inside one would end it too early, so it is written in a way that means the same.
html = html.replace(/<script src="([^"]+)"><\/script>/g, (_, name) => `<script>\n${script(name).replaceAll('</script', '<\\/script')}\n</script>`);
// Styles
html = html.replace(/<link rel="stylesheet" href="([^"]+)">/g, (_, name) => `<style>\n${readFileSync(`src/${name}`, 'utf8')}\n</style>`);
if (/<script src=|<link rel="stylesheet"/.test(html)) throw new Error('something was left outside the page');

// Words that stand in lists and not in t(...), for the third language: {English: Arabic}
const words = Object.fromEntries(createRequire(import.meta.url)('../src/find-core.js').THINGS.map(q => [q.en, ARABIC.get(q.en)]).filter(([k, v]) => v || (MISSING.push(k), false)));
html = html.replace('<script>', () => `<script>\nglobalThis.PM_AR = ${JSON.stringify(words)};\n</script>\n<script>`);

// The build's number and commit, shown under Diagnostics; "local" when it was not made on GitHub
const when = `${new Date().toISOString().slice(0, 16)}Z`;
const stamp = process.env.GITHUB_RUN_NUMBER ? `#${process.env.GITHUB_RUN_NUMBER} ${(process.env.GITHUB_SHA || '').slice(0, 7)} ${when}` : `local ${when}`;
if (!html.includes("'__BUILD__'")) throw new Error('no place for the build number');
html = html.replace("'__BUILD__'", JSON.stringify(stamp));

// A page whose scripts cannot be read is not built
let count = 0;
for (const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) {
  count++;
  try { new Script(m[1], { filename: `script-${count}.js` }); } catch (e) { throw new Error(`script ${count} cannot be read: ${e.message}`); }
}

// Fonts go beside the page, with their licenses
rmSync('www', { recursive: true, force: true });
mkdirSync('www/fonts/licenses', { recursive: true });
writeFileSync('www/index.html', html);
for (const f of readdirSync('src/fonts')) if (f.endsWith('.woff2')) copyFileSync(`src/fonts/${f}`, `www/fonts/${f}`);
for (const f of readdirSync('src/fonts/licenses')) copyFileSync(`src/fonts/licenses/${f}`, `www/fonts/licenses/${f}`);
// What recognizes cars in the camera's picture: a worker of its own with the engine and the model beside it, read from the phone when the camera is opened
mkdirSync('www/eyes', { recursive: true });
buildSync({ entryPoints: ['src/eyes/worker.js'], bundle: true, format: 'iife', minify: true, outfile: 'www/eyes/worker.js', target: 'chrome100', logLevel: 'error', define: { 'import.meta.url': 'self.location.href' } });
copyFileSync('node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm', 'www/eyes/ort.wasm');
for (const f of readdirSync('src/eyes')) if (f !== 'worker.js') copyFileSync(`src/eyes/${f}`, `www/eyes/${f}`);
console.log(`www/index.html ${(html.length / 1024).toFixed(0)} KB, ${count} scripts`);
const none = [...new Set(MISSING)]; console.log(`Arabic: ${ARABIC.size} phrases, ${none.length} missing${none.length ? `: ${none.slice(0, 5).map(k => JSON.stringify(k.slice(0, 60))).join(', ')}` : ''}`);
