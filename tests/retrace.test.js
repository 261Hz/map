/* The way back by counting (src/retrace-core.js). */
const a = require('node:assert'), R = require('../src/retrace-core.js');
const c = R.counter(), go = (n, az, wave = 0) => { for (let i = 0; i < n; i++) c.step(az == null ? null : az + (i % 2 ? wave : -wave)); };
go(120, 10, 8); c.count('fence'); go(30, 10, 8); go(80, 100, 6); c.count('stream'); go(2, 190); go(20, 100); c.missed(40); go(50, 350, 10);
let l = c.legs(); a.strictEqual(l.length, 4); a.strictEqual(c.state.steps, 342); a.strictEqual(l.reduce((s, q) => s + q.n, 0), 342, 'no step is lost');
a.ok(Math.abs(l[0].az - 10) < 3 && Math.abs(l[1].az - 100) < 4 && l[2].az === null && l[2].n === 40); a.ok(Math.abs(l[0].n - 150) <= 1);
const b = R.back(l); a.ok(Math.abs(b[0].az - 170) < 4, 'the last leg comes first, turned round'); a.strictEqual(b[1].blind, true); a.ok(Math.abs(b[3].az - 190) < 3); a.ok(Math.abs(b[3].got[0].at - 30) <= 1 && b[3].got[0].k === 'fence');
let q = R.along(b, 0); a.strictEqual(q.i, 0); a.strictEqual(q.all, 342); q = R.along(b, 100); a.strictEqual(q.i, 2); a.strictEqual(q.left, 92); a.ok(Math.abs(q.turn + 90) < 6, `a left turn at its end: ${q.turn}`); a.strictEqual(R.along(b, 342), null);
c.uncount('stream'); a.strictEqual(c.state.tally.stream, undefined); a.strictEqual(c.legs()[1].got.length, 0);
const d = R.counter(JSON.parse(JSON.stringify(c.state))); d.step(350); a.strictEqual(d.state.steps, 343, 'it goes on after the app was closed');
