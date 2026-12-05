// The portfolio mathematics. Run: node --test cloud/tests/portfolio.test.mjs   (no packages needed)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { align, covariance, correlation, variance, riskShares, minVariance, simplex, drawdown, quantile, analyse, readings } from '../web/js/portfolio-math.js';

const near = (a, b, d = 1e-6) => assert.ok(Math.abs(a - b) <= d, `${a} is not ${b}`);
const days = n => Array.from({ length: n }, (_, i) => new Date(Date.UTC(2026, 0, 1) + i * 86400000).toISOString().slice(0, 10));
// a chart from daily log changes
const chart = (steps, d = days(steps.length + 1)) => { let p = 100; return { d, c: [100, ...steps.map(x => (p *= Math.exp(x)))] }; };
// a repeatable wobble: two "independent" patterns and a mix
const wave = (n, k) => Array.from({ length: n }, (_, t) => 0.01 * Math.sin(t * k + k));

test('dates every series shares, and their daily changes', () => {
  const a = { d: ['d1', 'd2', 'd3', 'd4'], c: [1, 2, 4, 8] }, b = { d: ['d1', 'd3', 'd4'], c: [10, 10, 20] };
  const r = align([a, b]);
  assert.deepEqual(r.dates, ['d1', 'd3', 'd4']);
  near(r.returns[0][0], Math.log(4)); near(r.returns[1][1], Math.log(2));
});

test('a stock is perfectly correlated with itself, and twice the moves is four times the variance', () => {
  const x = wave(200, 0.7), cov = covariance([x, x.map(v => 2 * v)]);
  near(cov[1][1], 4 * cov[0][0], 1e-12);
  near(correlation(cov)[0][1], 1, 1e-12);
});

test('risk shares add up to one; equal and unrelated stocks share the risk equally', () => {
  const cov = [[0.04, 0], [0, 0.04]];
  const s = riskShares(cov, [0.5, 0.5]);
  near(s[0], 0.5); near(s[1], 0.5);
  const t = riskShares([[0.09, 0.01], [0.01, 0.01]], [0.5, 0.5]);
  near(t[0] + t[1], 1, 1e-12); assert.ok(t[0] > 0.8);
  near(variance(cov, [0.5, 0.5]), 0.02, 1e-12);
});

test('the steadiest mix of two unrelated stocks leans to the calmer one', () => {
  const w = minVariance([[0.04, 0], [0, 0.01]]);
  near(w[0], 0.2, 1e-3); near(w[1], 0.8, 1e-3);   // weights in proportion to 1/variance
  assert.deepEqual(simplex([2, 0]), [1, 0]);
  near(simplex([0.3, 0.3, 0.3]).reduce((a, b) => a + b, 0), 1, 1e-12);
});

test('drawdown and quantiles', () => {
  assert.deepEqual(drawdown([1, 2, 1, 3]), { pct: -0.5, peak: 1, low: 2 });
  near(quantile([1, 2, 3, 4, 5], 0.5), 3); near(quantile([0, 10], 0.25), 2.5);
});

test('the whole analysis: weights, a market, beta, diversification', () => {
  const n = 260, m = wave(n, 0.37), a = m.map(x => 2 * x), b = wave(n, 1.91);
  const d = days(n + 1), r = analyse([chart(a, d), chart(b, d)], chart(m, d), [3, 1]);
  near(r.weights[0], 0.75);
  near(r.shares[0] + r.shares[1], 1, 1e-9);
  assert.ok(r.beta > 1.2 && r.beta < 1.8, `beta ${r.beta}`);   // three quarters in a stock that moves twice the market
  assert.ok(r.diversification >= 1);
  assert.ok(r.effectiveByRisk >= 1 && r.effectiveByRisk <= 2);
  assert.equal(r.path.length, 253); near(r.path[0], 1, 1e-12);   // the latest year only: 252 daily changes
  assert.ok(r.minVariance.vol <= r.vol + 1e-12);
  assert.ok(readings(r, ['AAA', 'BBB']).length >= 3);
  assert.equal(analyse([chart(a.slice(0, 30))], null, [1]), null);   // too little history
});

test('the year at today\'s weights: a stock that doubled was a smaller part a year ago', () => {
  const n = 100, up = Array(n).fill(Math.log(2) / n), flat = Array(n).fill(0), d = days(n + 1);
  const r = analyse([chart(up, d), chart(flat, d)], null, [2, 1]);   // today 2/3 and 1/3: a year ago 1/2 and 1/2
  near(r.yearReturn, 50, 1e-6);   // worth 2/3 a year ago, 1 today
});
