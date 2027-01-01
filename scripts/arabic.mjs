// The third language. In the code every phrase is written t('English', 'Hebrew'); the Arabic stands in a table of its own, src/lang/ar.txt, by its English.
// While the page is built each t(...) gets its Arabic as a third word, with the same values put in. A phrase that is not in the table stays English, and is counted.
// The table: one phrase in three lines: "en: ...", "ar: ...", and an empty one. A phrase that stands twice takes the later one. {1}, {2} are the values, in the order of the English phrase. A line that begins with # is a remark.
import { readFileSync } from 'node:fs';
import { parse } from 'acorn';
import { full } from 'acorn-walk';

// Reads the table
export function table(file = 'src/lang/ar.txt') {
  const m = new Map(); let en = null;
  for (const l of readFileSync(file, 'utf8').split('\n')) { if (l.startsWith('en: ')) en = JSON.parse(`"${l.slice(4)}"`); else if (l.startsWith('ar: ') && en != null) { const v = JSON.parse(`"${l.slice(4)}"`); if (v) m.set(en, v); en = null; } }
  return m;
}
// The phrase of a piece of code, with {1}, {2} for the values: null when it is not written out
const keyOf = n => (n.type === 'Literal' && typeof n.value === 'string' ? n.value : n.type === 'TemplateLiteral' ? n.quasis.map((q, i) => q.value.cooked + (i < n.expressions.length ? `{${i + 1}}` : '')).join('') : null);
// The phrases of one call, since some choose between two
const leaves = n => (n.type === 'ConditionalExpression' ? [...leaves(n.consequent), ...leaves(n.alternate)] : [n]);
// Every call of t with two phrases
function calls(src) { const out = []; full(parse(src, { ecmaVersion: 'latest', sourceType: 'script' }), n => { if (n.type === 'CallExpression' && n.callee.type === 'Identifier' && n.callee.name === 't' && n.arguments.length === 2 && leaves(n.arguments[0]).every(q => keyOf(q) != null)) out.push(n); }); return out; }
/** All phrases of a script */
export const phrases = src => calls(src).flatMap(n => leaves(n.arguments[0]).map(keyOf)).filter(k => k.trim());

/** The same script with the Arabic in it. miss: a list to which the phrases that have none are added */
export function withArabic(src, T, miss = []) {
  const put = calls(src).sort((a, b) => a.start - b.start);
  // A piece of the script, with every call inside it filled in
  const text = (a, z) => { let out = '', at = a; for (const c of put) { if (c.start < at || c.end > z) continue; out += src.slice(at, c.start) + call(c); at = c.end; } return out + src.slice(at, z); };
  // One phrase in Arabic, as code
  const arab = n => { const k = keyOf(n); if (!k.trim()) return text(n.start, n.end); const v = T.get(k); if (v == null) { miss.push(k); return null; } const say = s => s.replace(/[\\`]/g, '\\$&').replace(/\$\{/g, '\\${'); return `\`${v.split(/\{(\d+)\}/).map((s, i) => { if (!(i % 2)) return say(s); const e = n.expressions?.[s - 1]; return e ? `\${${text(e.start, e.end)}}` : `{${s}}`; }).join('')}\``; };
  // A choice between two phrases keeps its question
  const pick = n => { if (n.type !== 'ConditionalExpression') return arab(n); const a = pick(n.consequent), b = pick(n.alternate); return a == null && b == null ? null : `(${text(n.test.start, n.test.end)} ? ${a ?? text(n.consequent.start, n.consequent.end)} : ${b ?? text(n.alternate.start, n.alternate.end)})`; };
  const call = c => { const [e, h] = c.arguments, a = pick(e); return `t(${text(e.start, e.end)}, ${text(h.start, h.end)}${a == null ? '' : `, ${a}`})`; };
  return text(0, src.length);
}
