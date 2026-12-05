// The time machine's arithmetic. Run: node cloud/tests/whatif.test.mjs   (no packages needed)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addMonths, monthsBetween, withLatest, worstFall, irr, simulate, together, holding, parsePicks } from '../web/js/whatif.js';

const near = (a, b, d = 1e-6) => assert.ok(Math.abs(a - b) <= d, `${a} is not ${b}`);
const flat = (n, v = 100) => Array(n).fill(v);

test('months', () => {
  assert.equal(addMonths('2021-12', 1), '2022-01');
  assert.equal(addMonths('2022-01', -13), '2020-12');
  assert.equal(monthsBetween('2021-11', '2026-12'), 61);
});

test('one sum doubles: value, gain and growth per year', () => {
  // 25 months from 2024-01: 100 for a year, then 200
  const h = { m0: '2024-01', c: [...flat(13, 100), ...flat(12, 200)], a: [...flat(13, 100), ...flat(12, 200)] };
  const r = simulate(h, { start: '2024-02', amount: 1000 });   // bought at the close of 2024-01
  assert.equal(r.from, '2024-01');
  near(r.value, 2000); near(r.gainPct, 100); assert.equal(r.months, 24);
  near(r.perYear, (Math.SQRT2 - 1) * 100, 1e-9);
  assert.equal(r.path[0].m, '2024-02');
});

test('dividends reinvested count only when asked', () => {
  const h = { m0: '2020-01', c: flat(25), a: Array.from({ length: 25 }, (_, i) => 100 * Math.pow(1.002, i)) };
  near(simulate(h, { start: '2020-02', amount: 100, dividends: false }).value, 100);
  assert.ok(simulate(h, { start: '2020-02', amount: 100 }).value > 104);
});

test('every month: money put in, and a return per year that matches the flows', () => {
  const h = { m0: '2020-01', c: flat(37), a: flat(37) };
  const r = simulate(h, { start: '2020-02', monthly: 100 });
  near(r.invested, 3600); near(r.value, 3600); near(r.perYear, 0, 1e-6);
  const up = { m0: '2020-01', c: Array.from({ length: 37 }, (_, i) => 100 * Math.pow(1.01, i)) };
  up.a = up.c;
  near(simulate(up, { start: '2020-02', monthly: 100 }).perYear, (Math.pow(1.01, 12) - 1) * 100, 1e-6);
});

test('the worst fall and when it came back', () => {
  assert.deepEqual(worstFall([100, 120, 60, 90, 130], '2021-01'), { pct: -50, peak: '2021-02', low: '2021-03', back: '2021-05' });
  assert.equal(worstFall([1, 2, 3], '2021-01'), null);
  assert.equal(worstFall([100, 50, 80], '2021-01').back, null);
});

test('in rupees: a falling rupee adds to a dollar gain', () => {
  const h = { m0: '2019-12', c: flat(14), a: flat(14) };
  const fx = { m0: '2019-06', c: [...flat(7, 70), ...flat(13, 84)] };   // 70 rupees a dollar until 2019-12, then 84
  const r = simulate(h, { start: '2020-01', amount: 70000, fx });   // bought at the close of 2019-12, at 70
  near(r.value, 84000); near(r.gainPct, 20);
  assert.ok(simulate(h, { start: '2020-01', amount: 1, fx: { m0: '2020-06', c: [80] } }).noFx);
});

test('a zero or negative price leaves nothing to replay', () => {
  assert.equal(simulate({ m0: '2020-01', c: flat(5), a: [100, -1, 100, 100, 100] }, { start: '2020-02', amount: 1 }), null);
  assert.ok(simulate({ m0: '2020-01', c: flat(5), a: [100, -1, 100, 100, 100] }, { start: '2020-04', amount: 1 }));
});

test('before a stock listed there is nothing to replay', () => {
  assert.equal(simulate({ m0: '2020-01', c: flat(5), a: flat(5) }, { start: '2019-06', amount: 1 }), null);
});

test('the latest daily close extends or replaces the last month', () => {
  const h = { m0: '2026-10', c: [10, 20], a: [11, 22] };
  assert.deepEqual(withLatest(h, 30, '2026-11-30'), { m0: '2026-10', c: [10, 30], a: [11, 33] });
  assert.deepEqual(withLatest(h, 30, '2026-12-04'), { m0: '2026-10', c: [10, 20, 30], a: [11, 22, 33] });
  assert.equal(withLatest(h, 30, '2026-10-05'), h);
});

test('together: money split across stocks adds up', () => {
  const a = { m0: '2020-01', c: [...flat(13, 100), 200], a: [...flat(13, 100), 200] };
  const b = { m0: '2020-01', c: flat(14, 50), a: flat(14, 50) };
  const t = together([simulate(a, { start: '2020-02', amount: 500 }), simulate(b, { start: '2020-02', amount: 500 })]);
  near(t.invested, 1000); near(t.value, 1500); near(t.gainPct, 50);
  assert.equal(t.fall, null);
});

test('irr of a simple loan', () => {
  near(irr([['2020-01', -100], ['2021-01', 110]]), 0.1, 1e-9);
});

test('holding periods: how often a hold made money', () => {
  const h = { m0: '2000-01', c: [100, 50, 100, 200, 100], a: [100, 50, 100, 200, 100] };
  const r = holding({ ...h, c: h.c, a: h.a }, 0.25);   // 3-month holds: 100->200, 50->100
  assert.equal(r.n, 2); assert.equal(r.up, 100);
  assert.equal(holding(h, 1), null);
});

test('picks from a link', () => {
  assert.deepEqual(parsePicks('nvda:40, AAPL,,bad ticker!,NVDA'), [{ t: 'NVDA', w: 40 }, { t: 'AAPL', w: null }]);
});
