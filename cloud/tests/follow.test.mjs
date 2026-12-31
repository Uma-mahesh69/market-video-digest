// The "if you had followed the experts" arithmetic (cloud/web/js/follow.js). node --test cloud/tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { run, read, MONEY } from '../web/js/follow.js';

const DAY = d => Math.round(Date.parse(d + 'T00:00:00Z') / 864e5);
// three weekly checks: stock 0 rises 10% then falls 10%, stock 1 falls 50% in the first week
const data = calls => ({ days: ['2026-06-01', '2026-06-08', '2026-06-15'], sp: [100, 101, 102], since: '2026-05-01', analysts: ['Ann', 'Bob'],
  px: [[10, 11, 9.9], [20, 10, 10]], calls, top: {} });
const call = (day, who, stock, sign) => [DAY(day), who, stock, sign];

test('holds what they were positive about, week by week, next to the market', () => {
  const r = run(data(call('2026-05-25', 0, 0, 1)), 2);
  assert.equal(Math.round(r.value), Math.round(MONEY * 1.1 * 0.9));
  assert.equal(Math.round(r.market), Math.round(MONEY * 1.02));
  assert.deepEqual([r.stocks, r.experts, r.cash, r.path.length], [1, 1, 0, 3]);
  assert.ok(Math.abs(r.fall - -10) < 0.01);
});

test('an opinion published on or after a check day is not used until the next one', () => {
  const r = run(data(call('2026-06-01', 0, 1, 1)), 2);   // said the day the money went in: the 50% fall that week is not theirs
  assert.equal(r.value, MONEY);
  assert.equal(r.cash, 1);
});

test('the latest opinion counts, and a negative one cancels another expert’s positive one', () => {
  assert.equal(run(data([...call('2026-05-20', 0, 0, 1), ...call('2026-05-25', 0, 0, -1)]), 2).cash, 2);
  assert.equal(run(data([...call('2026-05-25', 0, 0, 1), ...call('2026-05-25', 1, 0, -1)]), 2).cash, 2);
});

test('only the experts asked for', () => {
  const calls = [...call('2026-05-25', 0, 0, 1), ...call('2026-05-25', 1, 1, 1)];
  assert.equal(run(data(calls), 2, new Set(['Ann'])).stocks, 1);
  assert.equal(run(data(calls), 2).stocks, 2);
  assert.equal(run(data(calls), 2, new Set(['Nobody'])).value, MONEY);
});

test('an opinion older than 30 days is no longer held', () => {
  assert.equal(run(data(call('2026-04-01', 0, 0, 1)), 2).cash, 2);
});

test('a period our record does not reach says when it will, instead of a number', () => {
  const short = run({ ...data([]), since: '2026-06-10' }, 2);
  assert.equal(short.short, true);
  assert.equal(short.ready, '2026-07-01');
  assert.equal(run(data([]), 52).short, true);
});

test('a document that cannot be read says nothing', () => {
  assert.equal(read({ json: 'not json' }), null);
  assert.equal(read({ json: 'null' }), null);
});
