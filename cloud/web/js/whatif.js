// The time machine's arithmetic: what pretend money put into a stock in the past would be worth today.
// No page code here, so it can be tested on its own (cloud/tests/whatif.test.mjs).
//
// A history is what the engine stores for each stock (history/{ticker}): { m0: 'YYYY-MM', c: [...], a: [...] }, one
// price a month from m0: c is the month-end close (adjusted for splits), a the same with dividends reinvested. The last
// value is the latest price. Money goes in at the start of a month, which is the close of the month before.

export const addMonths = (m, n) => { const k = +m.slice(0, 4) * 12 + (+m.slice(5, 7) - 1) + n; return `${Math.floor(k / 12)}-${String(k % 12 + 1).padStart(2, '0')}`; };
export const monthsBetween = (a, b) => (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(5, 7) - +a.slice(5, 7));
export const lastMonth = h => addMonths(h.m0, h.a.length - 1);

// The history brought up to the latest daily close (the stored one is refreshed weekly).
export function withLatest(h, price, asOf) {
  if (!h || !(price > 0) || !asOf) return h;
  const c = h.c.slice(), a = h.a.slice(), at = monthsBetween(h.m0, asOf.slice(0, 7)), L = c.length - 1;
  if (at < L) return h;
  while (c.length - 1 < at) { c.push(c[c.length - 1]); a.push(a[a.length - 1]); }
  a[at] = a[at] * price / c[at]; c[at] = price;
  return { ...h, c, a };
}

// The deepest fall from a high to a later low in a run of values: { pct, peak, low, back } (months); null if none.
export function worstFall(values, m0) {
  let peak = 0, best = null;
  values.forEach((v, i) => {
    if (v > values[peak]) peak = i;
    const fall = values[peak] ? v / values[peak] - 1 : 0;
    if (fall < 0 && (!best || fall < best.fall)) best = { fall, p: peak, lo: i };
  });
  if (!best) return null;
  let back = null;
  for (let j = best.lo + 1; j < values.length; j++) if (values[j] >= values[best.p]) { back = j; break; }
  return { pct: Math.round(best.fall * 1000) / 10, peak: addMonths(m0, best.p), low: addMonths(m0, best.lo), back: back == null ? null : addMonths(m0, back) };
}

// Return per year of money going in and out over time: flows = [[month, amount]] (in negative, out positive).
export function irr(flows) {
  const t0 = flows[0][0], f = r => flows.reduce((s, [m, v]) => s + v / Math.pow(1 + r, monthsBetween(t0, m) / 12), 0);
  let lo = -0.9999, hi = 100;
  if (f(lo) * f(hi) > 0) return null;
  for (let k = 0; k < 200; k++) { const mid = (lo + hi) / 2; if (f(lo) * f(mid) <= 0) hi = mid; else lo = mid; }
  return (lo + hi) / 2;
}

const rateAt = (fx, month) => {
  if (!fx) return 1;
  const i = monthsBetween(fx.m0, month);
  return i < 0 ? null : fx.c[Math.min(i, fx.c.length - 1)];
};

// What money put into one stock from `start` would be worth: once (amount), every month (monthly), or both.
// fx: a history of the investor's currency per dollar (rupees), to put money in and measure it in that currency.
// Returns null when the stock has no price that early, { noFx } when the currency's history does not reach back.
export function simulate(h, { start, amount = 0, monthly = 0, dividends = true, fx = null }) {
  const p = h[dividends ? 'a' : 'c'], L = p.length - 1, s = monthsBetween(h.m0, start);
  if (s < 0 || s > L) return null;
  const buy = i => Math.max(0, i - 1), month = i => addMonths(h.m0, i), from = buy(s);
  for (let i = from; i <= L; i++) if (!(p[i] > 0)) return null;   // a zero or negative (adjusted) price: nothing sound to replay
  if (rateAt(fx, month(from)) == null) return { noFx: true, first: fx.m0 };
  let units = 0, invested = 0;
  const flows = [], path = [];
  for (let i = s; i <= L; i++) {
    const put = (i === s ? amount : 0) + monthly;
    if (put > 0) { const b = buy(i), r = rateAt(fx, month(b)); units += put / (p[b] * r); invested += put; flows.push([month(b), -put]); }
    path.push({ m: month(i), v: units * p[i] * rateAt(fx, month(i)), in: invested });
  }
  const value = path[path.length - 1].v;
  flows.push([month(L), value]);
  // the stock itself in the investor's money, from the first purchase: its falls are the ones a holder sat through
  const index = [];
  for (let i = from; i <= L; i++) index.push(p[i] * rateAt(fx, month(i)) / (p[from] * rateAt(fx, month(from))));
  return summarise({ start: month(s), from: month(from), invested, value, path, flows, index, months: L - from, once: !monthly });
}

function summarise(r) {
  const years = r.months / 12;
  r.gain = r.value - r.invested;
  r.gainPct = r.invested ? (r.value / r.invested - 1) * 100 : null;
  // per year: compound growth for one sum held a year or more; for monthly money, the return that matches its flows
  r.perYear = !r.invested || years < 1 ? null : r.once ? (Math.pow(r.value / r.invested, 1 / years) - 1) * 100 : (v => v == null ? null : v * 100)(irr(r.flows));
  r.fall = worstFall(r.index, r.from);
  return r;
}

// Several runs put together, money split by weight (each run already made with its share of the money). The runs
// must start in the same month; the path is cut to the shortest one.
export function together(runs) {
  const ok = runs.filter(r => r && !r.noFx);
  if (!ok.length) return null;
  const n = Math.min(...ok.map(r => r.path.length)), total = ok.reduce((s, r) => s + r.invested, 0);
  const path = Array.from({ length: n }, (_, i) => ({ m: ok[0].path[i].m, v: ok.reduce((s, r) => s + r.path[i].v, 0), in: ok.reduce((s, r) => s + r.path[i].in, 0) }));
  const value = path[n - 1].v, byMonth = new Map();
  for (const r of ok) for (const [m, v] of r.flows.slice(0, -1)) byMonth.set(m, (byMonth.get(m) || 0) + v);
  const flows = [...byMonth.entries()].sort((a, b) => a[0] < b[0] ? -1 : 1).concat([[path[n - 1].m, value]]);
  const k = Math.min(...ok.map(r => r.index.length));
  const index = Array.from({ length: k }, (_, i) => ok.reduce((s, r) => s + r.index[i] * r.invested / total, 0));
  return summarise({ start: ok[0].start, from: ok[0].from, invested: total, value, path, flows, index, months: ok[0].months, once: ok.every(r => r.once) });
}

// What history says about holding it for `years`: every start month there is, the return per year to the end of the
// hold. { n, up (% of holds that made money), worst, typical (median), best } with the start month of worst and best.
export function holding(h, years, dividends = true) {
  const p = h[dividends ? 'a' : 'c'], k = years * 12, out = [];
  for (let s = 0; s + k < p.length; s++) if (p[s] > 0 && p[s + k] > 0) out.push({ r: (Math.pow(p[s + k] / p[s], 1 / years) - 1) * 100, m: addMonths(h.m0, s) });
  if (!out.length) return null;
  const sorted = out.map(x => x.r).sort((a, b) => a - b), mid = sorted.length >> 1;
  const worst = out.reduce((a, b) => b.r < a.r ? b : a), best = out.reduce((a, b) => b.r > a.r ? b : a);
  return { n: out.length, up: Math.round(100 * out.filter(x => x.r > 0).length / out.length), worst, best,
    typical: sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2 };
}

// "NVDA:40,AAPL" -> [{ t: 'NVDA', w: 40 }, { t: 'AAPL', w: null }]
export function parsePicks(text) {
  return String(text || '').split(',').map(x => x.trim()).filter(Boolean).map(x => {
    const [t, w] = x.split(':'); return { t: t.toUpperCase(), w: w != null && +w > 0 ? +w : null };
  }).filter((x, i, all) => /^\^?[A-Z0-9][A-Z0-9.\-]{0,14}$/.test(x.t) && all.findIndex(y => y.t === x.t) === i);
}
