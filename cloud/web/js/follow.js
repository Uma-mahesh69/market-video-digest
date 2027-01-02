// "If you had followed the experts": what pretend $10,000 would have become, for the team's preview
// (see cloud/engine/follow.py, which gathers the calls and weekly prices). Pure functions, tested in
// cloud/tests/follow.test.mjs.
//
// The rule, once a week: hold, in equal parts, every stock the chosen experts were on balance positive about in the
// 30 days before; wait in cash when there is none. No costs, taxes or dividends.

export const MONEY = 10000;
export const PERIODS = [[4, '1 month'], [13, '3 months'], [26, '6 months'], [52, '1 year']];   // weeks
const WINDOW = 30;
const DAY = 864e5;
const dayNo = s => Math.round(Date.parse(s + 'T00:00:00Z') / DAY);
const isoDay = n => new Date(n * DAY).toISOString().slice(0, 10);

export function read(doc) {
  try { const d = JSON.parse(doc.json); return d && d.days && d.calls ? d : null; } catch { return null; }
}

// data: the engine's payload. weeks: how long ago the money went in. who: a Set of expert names, or null for everyone.
// { short: true, ready } when our record does not reach back that far.
export function run(data, weeks, who = null) {
  const end = data.days.length - 1, start = end - weeks;
  if (!data.since || start < 0 || data.since >= data.days[start]) return { short: true, ready: data.since ? isoDay(dayNo(data.since) + weeks * 7 + 7) : null };
  let value = MONEY, market = MONEY, cash = 0, peak = MONEY, fall = 0;
  const path = [{ d: data.days[start], v: value, m: market }], stocks = new Set(), experts = new Set(), c = data.calls;
  for (let i = start; i < end; i++) {
    const today = dayNo(data.days[i]), latest = new Map();
    for (let k = 0; k < c.length && c[k] < today; k += 4) {   // only what was published before this day
      if (c[k] < today - WINDOW || (who && !who.has(data.analysts[c[k + 1]]))) continue;
      latest.set(c[k + 1] + '|' + c[k + 2], [c[k + 1], c[k + 2], c[k + 3]]);
    }
    const net = new Map();
    for (const [, t, sign] of latest.values()) net.set(t, (net.get(t) || 0) + sign);
    const held = [...net].filter(([t, n]) => n > 0 && data.px[t][i] > 0 && data.px[t][i + 1] > 0).map(([t]) => t);
    if (held.length) {
      value *= 1 + held.reduce((s, t) => s + data.px[t][i + 1] / data.px[t][i] - 1, 0) / held.length;
      for (const t of held) stocks.add(t);
      for (const [a, t, sign] of latest.values()) if (sign > 0 && held.includes(t)) experts.add(a);
    } else cash++;
    market *= data.sp[i + 1] / data.sp[i];
    peak = Math.max(peak, value); fall = Math.min(fall, value / peak - 1);
    path.push({ d: data.days[i + 1], v: value, m: market });
  }
  return { value, market, path, weeks, cash, stocks: stocks.size, experts: experts.size, fall: fall * 100 };
}
