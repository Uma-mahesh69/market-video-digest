// The daily brief: which stocks need a look, and the words used. Run: node --test cloud/tests/brief.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { brief, headline, heavy, moneyBar, reasons } from '../web/js/brief.js';

const NOW = Date.parse('2026-12-29T12:00:00Z');
const row = (ticker, more = {}) => ({ ticker, name: ticker + ' Inc', signal: 'wait', change_pct_day: 0.5, currency: 'USD', as_of: '2026-12-28', ...more });

test('a quiet stock stays quiet, and the headline says so', () => {
  const b = brief([row('A'), row('B')], NOW);
  assert.equal(b.items.length, 0); assert.equal(b.quiet.length, 2);
  assert.equal(headline(0, 2), 'Nothing new on your 2 stocks today');
  assert.equal(headline(1, 8), '1 of your 8 stocks needs a look'); assert.equal(headline(3, 8), '3 of your 8 stocks need a look');
});
test('results soon: today, tomorrow, in a week, and not after that', () => {
  assert.match(reasons(row('A', { days_to_earnings: 0 }), NOW)[0].what, /results today$/);
  assert.match(reasons(row('A', { days_to_earnings: 1 }), NOW)[0].what, /results tomorrow$/);
  assert.match(reasons(row('A', { days_to_earnings: 7 }), NOW)[0].what, /in 7 days$/);
  assert.equal(reasons(row('A', { days_to_earnings: 8 }), NOW).length, 0);
  assert.equal(reasons(row('A', { days_to_earnings: -1 }), NOW).length, 0);
});
test('a big move is told in the member\'s own money when they own it', () => {
  const r = reasons(row('A', { change_pct_day: -5, owned: true, value: 950 }), NOW)[0];
  assert.equal(r.what, 'A Inc fell 5.0% on Monday'); assert.match(r.why, /about \$50 less for you/);
  assert.doesNotMatch(reasons(row('A', { change_pct_day: 5 }), NOW)[0].why, /for you/);
});
test('a change of view counts for four days, and is not said twice with "you own it"', () => {
  const c = { on: '2026-12-28', from: 'wait', to: 'no' };
  const r = reasons(row('A', { changed: c, signal: 'no', owned: true }), NOW);
  assert.equal(r.length, 1); assert.equal(r[0].what, 'Experts turned negative on A Inc'); assert.match(r[0].why, /were mixed before/);
  assert.equal(reasons(row('A', { changed: { ...c, on: '2026-12-20' } }), NOW).length, 0);
});
test('one entry a stock: the second reason folds into the first; what you own comes before what you watch', () => {
  const b = brief([row('W', { days_to_earnings: 2 }), row('O', { days_to_earnings: 2, owned: true, change_pct_day: 6, value: 100 })], NOW);
  assert.deepEqual(b.items.map(i => i.ticker), ['O', 'W']); assert.match(b.items[0].also, /rose 6\.0%/);
});
test('it never tells anyone what to do with their money, and uses no trading words', () => {
  const all = [];
  for (const signal of ['yes', 'no', 'wait', 'none']) for (const owned of [true, false]) for (const to of ['yes', 'no', 'wait'])
    all.push(...reasons(row('A', { signal, owned, value: 100, weight: 60, days_to_earnings: 1, change_pct_day: -9, changed: { on: '2026-12-28', from: 'none', to } }), NOW));
  for (const r of all) assert.doesNotMatch([r.what, r.why, r.next].join(' '), /\b(buy|sell|trim|hold|bullish|bearish|volatil|P\/E)/i);
});
test('the money bar: biggest first, small ones together, and it adds up', () => {
  const rows = Array.from({ length: 12 }, (_, i) => row('T' + i, { weight: i + 1 })).concat(row('X', { weight: null }));
  const bar = moneyBar(rows, 8);
  assert.equal(bar.length, 8); assert.equal(bar[0].ticker, 'T11'); assert.equal(bar[7].tickers.length, 5);
  assert.equal(bar.reduce((a, b) => a + b.weight, 0), 78);
});
test('one heavy stock is put as a sum; a spread-out list is left alone', () => {
  const h = heavy([row('A', { weight: 50, value: 5000 }), row('B', { weight: 50, value: 5000 })], 10000);
  assert.match(h.why, /\$1,000, or 10% of everything/);
  assert.equal(heavy([row('A', { weight: 20, value: 1 })], 5), null);
});

test('a big move says why when we know, and says so when we do not', () => {
  const row = { ticker: 'AAA', name: 'Acme', as_of: '2026-12-28', change_pct_day: -6, signal: 'none' };
  const why = reasons => ({ day: '2026-12-28', reasons });
  const filed = brief([{ ...row, why: why([{ kind: 'filing', text: 'The company published its results that day.', link: 'https://www.sec.gov/x' }]) }]).items[0];
  assert.match(filed.why, /published its results/);
  assert.equal(filed.source.href, 'https://www.sec.gov/x');
  assert.match(brief([{ ...row, why: why([{ kind: 'talk', text: 'Ann was negative on it' }]) }]).items[0].why, /no clear reason/);
  assert.doesNotMatch(brief([{ ...row, why: { day: '2026-12-01', reasons: [] } }]).items[0].why, /reason/);   // an old day says nothing
});
