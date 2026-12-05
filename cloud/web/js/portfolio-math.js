// The mathematics of a portfolio, worked out in the member's own browser: what they hold never leaves it.
// No page code here, so it can be tested on its own (cloud/tests/portfolio.test.mjs).
//
// Input: daily closes for each holding ({ d: [dates], c: [closes] }, as the engine stores charts/{ticker}), the same
// for the market (the SPY fund), and the weights (shares of the money, summing to 1). Everything is from the past year
// of daily changes: a description of how these stocks have moved, never a forecast.

const DAYS = 252;
const sum = a => a.reduce((s, x) => s + x, 0);
const mean = a => sum(a) / a.length;

// Daily log changes on the dates every series shares, newest DAYS + 1 closes at most: { dates, returns: [[...], ...] }.
export function align(charts, days = DAYS) {
  const maps = charts.map(ch => new Map(ch.d.map((d, i) => [d, ch.c[i]])));
  const dates = charts[0].d.filter(d => maps.every(m => m.get(d) > 0)).slice(-(days + 1));
  const returns = maps.map(m => dates.slice(1).map((d, i) => Math.log(m.get(d) / m.get(dates[i]))));
  return { dates, returns };
}

export function covariance(returns) {
  const n = returns.length, mu = returns.map(mean), T = returns[0].length;
  const cov = Array.from({ length: n }, () => Array(n).fill(0));
  for (let i = 0; i < n; i++) for (let j = i; j < n; j++) {
    let s = 0;
    for (let t = 0; t < T; t++) s += (returns[i][t] - mu[i]) * (returns[j][t] - mu[j]);
    cov[i][j] = cov[j][i] = s / (T - 1) * DAYS;   // per year
  }
  return cov;
}

export function correlation(cov) {
  return cov.map((row, i) => row.map((v, j) => cov[i][i] && cov[j][j] ? v / Math.sqrt(cov[i][i] * cov[j][j]) : 0));
}

const mul = (cov, w) => cov.map(row => sum(row.map((v, j) => v * w[j])));
export const variance = (cov, w) => sum(mul(cov, w).map((v, i) => v * w[i]));

// Each holding's share of the portfolio's risk (they sum to 1): w_i (Σw)_i / wᵀΣw.
export function riskShares(cov, w) {
  const m = mul(cov, w), v = sum(m.map((x, i) => x * w[i]));
  return m.map((x, i) => v ? w[i] * x / v : 0);
}

// The long-only mix with the least variance (projected gradient on the simplex): the steadiest these stocks have been.
export function minVariance(cov, steps = 4000) {
  const n = cov.length;
  let w = Array(n).fill(1 / n);
  const scale = Math.max(...cov.map((r, i) => r[i])) || 1, lr = 0.5 / scale;
  for (let k = 0; k < steps; k++) w = simplex(w.map((x, i) => x - lr * 2 * mul(cov, w)[i]));
  return w;
}
// The nearest point with every weight ≥ 0 and the weights summing to 1.
export function simplex(v) {
  const u = [...v].sort((a, b) => b - a);
  let css = 0, theta = 0;
  for (let i = 0; i < u.length; i++) { css += u[i]; const t = (css - 1) / (i + 1); if (u[i] - t > 0) theta = t; }
  return v.map(x => Math.max(0, x - theta));
}

// The deepest fall of a value path from a high: { pct, peak, low } as indexes.
export function drawdown(path) {
  let peak = 0, best = { pct: 0, peak: 0, low: 0 };
  path.forEach((v, i) => { if (v > path[peak]) peak = i; const f = v / path[peak] - 1; if (f < best.pct) best = { pct: f, peak, low: i }; });
  return best;
}

export function quantile(values, q) {
  const s = [...values].sort((a, b) => a - b), at = (s.length - 1) * q, lo = Math.floor(at), hi = Math.ceil(at);
  return s[lo] + (s[hi] - s[lo]) * (at - lo);
}

// The whole analysis. charts: one per holding; market: the SPY chart (or null); weights: same order, any scale.
export function analyse(charts, market, weights) {
  const all = market ? [...charts, market] : charts;
  const { dates, returns } = align(all);
  if (dates.length < 60) return null;
  const R = returns.slice(0, charts.length), M = market ? returns[charts.length] : null;
  const total = sum(weights), w = weights.map(x => x / total);
  const cov = covariance(R), corr = correlation(cov), vols = cov.map((r, i) => Math.sqrt(r[i]));
  const pv = variance(cov, w), vol = Math.sqrt(pv);
  const shares = riskShares(cov, w);
  // the portfolio held for the year at today's weights (bought in these proportions a year ago, not rebalanced)
  const growth = R.map(r => { let g = 1; return [1, ...r.map(x => (g *= Math.exp(x)))]; });
  const start = w.map((x, i) => x / growth[i][growth[i].length - 1]);   // today's weights, so the year started with these
  const s0 = sum(start), path = growth[0].map((_, t) => sum(growth.map((g, i) => g[t] * start[i])) / s0);
  const daily = path.slice(1).map((v, t) => v / path[t] - 1);
  const marketPath = M ? (g => [1, ...M.map(x => (g *= Math.exp(x)))])(1) : null;
  const pr = daily.map(x => Math.log(1 + x));
  let beta = null, marketVol = null, corrMarket = null;
  if (M) {
    const mm = mean(M), mp = mean(pr), vm = sum(M.map(x => (x - mm) ** 2)) / (M.length - 1);
    const c = sum(M.map((x, t) => (x - mm) * (pr[t] - mp))) / (M.length - 1);
    beta = c / vm; marketVol = Math.sqrt(vm * DAYS);
    corrMarket = c / Math.sqrt(vm * sum(pr.map(x => (x - mp) ** 2)) / (pr.length - 1));
  }
  const monthly = [];
  for (let t = 21; t < path.length; t++) monthly.push((path[t] / path[t - 21] - 1) * 100);
  const n = charts.length, pairs = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) pairs.push({ i, j, r: corr[i][j] });
  const minW = n > 1 ? minVariance(cov) : [1];
  const eq = Array(n).fill(1 / n);
  return {
    from: dates[0], to: dates[dates.length - 1], days: dates.length - 1, weights: w, vols, cov, corr, vol, shares,
    // diversification: the risk if every stock moved in lockstep, against the risk there actually is
    diversification: vol ? sum(w.map((x, i) => x * vols[i])) / vol : 1,
    effectiveByMoney: 1 / sum(w.map(x => x * x)), effectiveByRisk: 1 / sum(shares.map(x => x * x)),
    avgCorrelation: pairs.length ? mean(pairs.map(p => p.r)) : null,
    mostTogether: pairs.length ? pairs.reduce((a, b) => b.r > a.r ? b : a) : null,
    leastTogether: pairs.length ? pairs.reduce((a, b) => b.r < a.r ? b : a) : null,
    path, marketPath, dates, yearReturn: (path[path.length - 1] - 1) * 100,
    marketReturn: marketPath ? (marketPath[marketPath.length - 1] - 1) * 100 : null,
    drawdown: drawdown(path), beta, marketVol, corrMarket,
    worstDay95: quantile(daily, 0.05) * 100,   // one trading day in twenty has been this bad or worse
    monthly, monthRange: monthly.length > 20 ? [quantile(monthly, 0.05), quantile(monthly, 0.95)] : null,
    returns1y: growth.map(g => (g[g.length - 1] - 1) * 100),
    minVariance: { weights: minW, vol: Math.sqrt(variance(cov, minW)) },
    equal: { vol: Math.sqrt(variance(cov, eq)), shares: riskShares(cov, eq) },
  };
}

// A few sentences that read the numbers, most telling first. names: tickers in the same order.
export function readings(a, names) {
  const out = [], pct = x => `${Math.round(x * 100)}%`;
  const top = a.shares.map((s, i) => ({ s, w: a.weights[i], t: names[i] })).sort((x, y) => (y.s - y.w) - (x.s - x.w))[0];
  if (top && names.length > 1 && top.s - top.w >= 0.08) out.push(`${top.t} is ${pct(top.w)} of your money but ${pct(top.s)} of your risk: it moves more, and more in step with the rest.`);
  if (a.beta != null) out.push(`When the S&P 500 moved 1% in a day, this mix tended to move ${a.beta.toFixed(1)}% the same way${a.beta > 1.15 ? ': it amplifies the market' : a.beta < 0.85 ? ': it damps the market' : ''}.`);
  if (a.avgCorrelation != null) out.push(a.avgCorrelation >= 0.6 ? `Your stocks mostly move together (average correlation ${a.avgCorrelation.toFixed(2)}), so owning several of them spreads less risk than it seems.`
    : a.avgCorrelation <= 0.3 ? `Your stocks move fairly independently (average correlation ${a.avgCorrelation.toFixed(2)}), which spreads the risk well.`
      : `Your stocks move partly together (average correlation ${a.avgCorrelation.toFixed(2)}).`);
  if (names.length > 1) out.push(`Owning ${names.length} stocks in these amounts spreads risk like about ${a.effectiveByRisk.toFixed(1)} independent ones.`);
  if (names.length > 1 && a.minVariance.vol < a.vol * 0.85) out.push(`The steadiest mix of these same stocks over the past year would have swung ${pct(a.minVariance.vol)} a year instead of ${pct(a.vol)}. That is a look back, not a recommendation.`);
  return out;
}
