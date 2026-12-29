// Advice (the team's preview): what the stock-level view means for one person's money. Run: node --test cloud/tests/advice.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { verdict, plan, trackLine, TOO_MUCH, BIG } from '../web/js/advice.js';

const c = (mark, text) => ({ key: text, mark, text });
const doc = (lean, over = {}) => ({ lean, warnings: [], change: 'We would change our mind if experts turn negative.',
  checks: [c('good', 'Experts are positive on it.'), c('good', 'Sales are growing.'), c('bad', 'Its debt is a worry.'), c('unknown', 'No price estimate.')], ...over });

test('the words follow the engine, and differ for a stock you own and one you watch', () => {
  assert.equal(verdict(doc('add'), { owned: true, weight: 10 }).word, 'Consider buying more');
  assert.equal(verdict(doc('keep'), { owned: true, weight: 10 }).word, 'Keep it');
  assert.equal(verdict(doc('reduce'), { owned: true, weight: 10 }).word, 'Consider selling some');
  assert.equal(verdict(doc('add'), {}).word, 'Worth a closer look');
  assert.equal(verdict(doc('reduce'), {}).word, 'Be careful with this one');
  assert.equal(verdict(doc('unsure'), { owned: true }).word, 'Not enough to say');
  assert.equal(verdict(undefined, {}), null);
});

test('reasons and what speaks against them', () => {
  const v = verdict(doc('add'), { owned: true, weight: 5 });
  assert.deepEqual(v.because, ['Experts are positive on it.', 'Sales are growing.']);
  assert.deepEqual(v.against, ['Its debt is a worry.']);
});

test('too much money in one stock outweighs how good it looks', () => {
  const v = verdict(doc('add'), { owned: true, weight: TOO_MUCH + 12 });
  assert.equal(v.word, 'Consider selling some');
  assert.match(v.because[0], /52% of your money/);
  assert.equal(v.change, '');
  assert.equal(verdict(doc('add'), { owned: true, weight: BIG }).word, 'Keep it');   // big already: no adding
  assert.equal(verdict(doc('add'), { owned: false, weight: 80 }).word, 'Worth a closer look');
});

test('a warning is shown once, as the reason or as a warning', () => {
  const w = 'The company filed for bankruptcy on 2026-12-28.';
  const v = verdict(doc('reduce', { checks: [], warnings: [w] }), { owned: true, weight: 3 });
  assert.deepEqual(v.because, [w]);
  assert.deepEqual(v.warnings, []);
});

test('the list puts what needs doing first', () => {
  const rows = [{ ticker: 'A', owned: true, weight: 10 }, { ticker: 'B', owned: true, weight: 60 }, { ticker: 'C', owned: false }, { ticker: 'D', owned: true, weight: 30 }, { ticker: 'E' }];
  const got = plan(rows, { A: doc('keep'), B: doc('add'), C: doc('reduce'), D: doc('reduce') });
  assert.deepEqual(got.map(x => x.ticker), ['B', 'D', 'C', 'A']);   // E has no view yet: left out
});

test('it says when nobody knows yet how often it is right', () => {
  assert.match(trackLine(undefined), /we do not know yet/);
  assert.match(trackLine(undefined), /no better than picking any large company/);
  assert.match(trackLine({ judged: 0, since: '2026-12-29' }), /checked three months later/);
  assert.match(trackLine({ judged: 5, add: { right: 2 }, reduce: { right: 1 } }), /Of 5 past .* 3 were right/);
});
