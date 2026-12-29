// The working behind the numbers, drawn: how a stock's view was computed, what its price patterns say, and the
// mathematics of a member's portfolio. Charts here are plain HTML positioned by percentages, so they stay legible
// at any width; every value is also written out in words or a table.
import { el, icon, pct, tone, money, num, day, lineChart, fold, SIGNAL, skeleton } from './ui.js';
import { data, portfolio } from './data.js';
import { analyse, readings } from './portfolio-math.js';
import { heavy, moneyBar } from './brief.js';
import { purse, sheet } from './brief-views.js';

const sgn = (x, d = 2) => x == null ? '—' : `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x).toFixed(d)}`;
const f2 = (x, d = 2) => x == null ? '—' : Number(x).toFixed(d);
const VIEW = { bullish: ['▲', 'up', 'Positive'], bearish: ['▼', 'down', 'Negative'] };

// ---------------------------------------------------------------- the number line: -1 bearish to +1 bullish
// marks: [{ label, letter, value, kind: 'main' | 'counted' | 'aside' }]. Each source is a lettered dot; only the
// main mark is labelled on the line (kept inside its ends), and a key below names every source with its value.
export function numberLine(marks, cut = 0.3) {
  const at = v => `${(Math.max(-1, Math.min(1, v)) + 1) * 50}%`;
  const line = el('.nline', { role: 'img', 'aria-label': marks.filter(m => m.value != null).map(m => `${m.label} ${sgn(m.value)}`).join(', ') },
    el('.nzone.bear', { style: { left: 0, width: at(-cut) } }), el('.nzone.split', { style: { left: at(-cut), width: `${cut * 100}%` } }),
    el('.nzone.bull', { style: { left: at(cut), right: 0 } }));
  const shown = marks.filter(m => m.value != null).sort((a, b) => (a.kind === 'main') - (b.kind === 'main'));   // the score on top
  for (const m of shown) {
    line.append(el('span.nmark.' + m.kind, { style: { left: at(m.value) }, title: `${m.label}: ${sgn(m.value)}`, text: m.letter }));
    if (m.kind === 'main') line.append(el('span.nlab', { style: { left: at(m.value), transform: m.value > 0.55 ? 'translateX(-100%)' : m.value < -0.55 ? 'none' : 'translateX(-50%)' } },
      el('b', { text: sgn(m.value) }), ' ' + m.label));
  }
  return el('.nwrap', {}, line, el('.nscale', {}, el('span', { text: '−1 Negative' }), el('span', { style: { left: at(-cut) }, text: `−${cut}` }),
    el('span', { style: { left: '50%' }, text: '0' }), el('span', { style: { left: at(cut) }, text: `+${cut}` }), el('span', { text: 'Positive +1' })),
    el('.nkey', {}, marks.map(m => el('span', { class: m.value == null ? 'mut' : '' }, el('i.nmark.' + m.kind, { text: m.letter }), m.label + ' ', el('b', { text: m.value == null ? 'none yet' : sgn(m.value) })))));
}

// A small gauge: a value on a scale, with zones. zones: [[from, to, cls]]
function gauge(value, lo, hi, zones, label) {
  const at = v => `${(Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo) * 100}%`;
  return el('.gauge', { role: 'img', 'aria-label': label },
    zones.map(([a, b, cls]) => el('i.' + cls, { style: { left: at(a), width: `calc(${at(b)} - ${at(a)})` } })),
    value == null ? null : el('b', { style: { left: at(value) } }));
}

// ---------------------------------------------------------------- how a stock's view was worked out
export function workingsCard(c, t) {
  const w = c.workings;
  if (!w) return null;
  const k = w.confidence, p = c.patterns;
  const view = c.signal === 'none' ? 'No view' : SIGNAL[c.signal];
  const step = (n, label, cls) => el('.pstep' + (cls ? '.' + cls : ''), {}, el('b', { text: n }), el('span', { text: label }));
  const arrow = () => el('span.parrow', { 'aria-hidden': 'true' }, icon('right'));
  const pipe = el('.pipe', {},
    step(w.calls, 'calls on it in 30 days'), arrow(), step(w.directional, 'positive or negative'), arrow(),
    step(w.voters, w.voters === 1 ? 'expert’s latest vote' : 'experts’ latest votes'), arrow(),
    step(`${f2(w.bull)} : ${f2(w.bear)}`, 'weighted bull : bear'), arrow(),
    step(sgn(w.video_lean), 'video lean'), arrow(),
    step(sgn(w.score), w.street != null ? 'blended with Wall St' : 'score'), arrow(),
    step(c.confidence_pct == null ? view : `${view} · ${c.confidence_pct}%`, 'view and strength', 'end ' + c.signal));
  const marks = [{ label: 'Experts in the videos', letter: 'E', value: w.video_lean, kind: 'counted' }, { label: 'Wall Street', letter: 'W', value: w.street, kind: 'counted' },
    { label: 'Price patterns (not counted)', letter: 'P', value: p ? p.lean : null, kind: 'aside' }, { label: 'Econova score', letter: '', value: w.score, kind: 'main' }];
  const against = p && w.score != null && Math.abs(p.lean) >= 0.3 && Math.abs(w.score) >= 0.3 && (p.lean > 0) !== (w.score > 0);

  // step 1: the votes
  const maxW = Math.max(0.0001, ...w.votes.map(v => v.weight));
  const body = el('tbody');
  for (const v of w.votes) {
    const [mark, cls, word] = VIEW[v.view] || ['·', 'mut', v.view];
    body.append(el('tr', {},
      el('td', {}, v.analyst ? el('a', { href: '#/a/' + encodeURIComponent(v.analyst), text: v.analyst }) : el('span', { text: v.channel || 'A video' })),
      el('td', { class: cls, text: `${mark} ${word}` }),
      el('td.r', {}, day(v.day), el('.small', { text: v.age === 0 ? 'today' : `${v.age} day${v.age === 1 ? '' : 's'} ago` })),
      el('td.r.hide-s', { text: '×' + f2(v.fade) }),
      el('td.r.hide-s', { text: '×' + f2(v.record, 1), title: v.record > 1 ? 'A good record: 3+ scored calls, right half the time or more, beating the S&P 500' : v.record < 1 ? 'Their calls have trailed the S&P 500' : 'Not enough record to weigh either way' }),
      el('td.r', {}, el('.vbar', {}, el('i', { class: cls, style: { width: `${v.weight / maxW * 100}%` } })), el('b', { text: f2(v.weight) }))));
  }
  const votes = el('div', {}, el('h3.wh', {}, el('span.wn', { text: '1' }), 'Each expert gets one vote: their latest call'),
    el('p.small', { text: `A vote fades by half every ${w.half_life} days (×½^(age÷${w.half_life})), and counts ×1.5 from an expert with a good record, ×0.6 from one whose calls have trailed the market.` }),
    w.votes.length ? el('.scroll', {}, el('table.compact.votes', {}, el('thead', {}, el('tr', {}, el('th', { text: 'Expert' }), el('th', { text: 'Latest call' }), el('th.r', { text: 'When' }),
      el('th.r.hide-s', { text: 'Fade' }), el('th.r.hide-s', { text: 'Record' }), el('th.r', { text: 'Vote weight' }))), body))
      : el('p.small', { text: 'No positive or negative call in the last 30 days.' }),
    w.voters > w.votes.length ? el('p.small', { text: `The ${w.votes.length} heaviest of ${w.voters} votes.` }) : null);

  // step 2: the blend
  const lines = [];
  if (w.video_lean != null) {
    lines.push(['Video lean', `(bull − bear) ÷ (bull + bear) = (${f2(w.bull)} − ${f2(w.bear)}) ÷ ${f2(w.bull + w.bear)}`, sgn(w.video_lean)]);
    lines.push(['Weight of the videos', `min(1, effective calls ÷ 3) = min(1, ${f2(w.n_eff)} ÷ 3)`, f2(w.video_w)]);
  }
  if (w.street != null) lines.push(['Wall Street', `${(c.street || {}).consensus || 'its rating'} on the same scale, weight ${f2(w.street_w)}`, sgn(w.street)]);
  if (w.score != null) lines.push(['Score', w.video_lean != null && w.street != null ? `(${sgn(w.video_lean)} × ${f2(w.video_w)} + ${sgn(w.street)} × ${f2(w.street_w)}) ÷ ${f2(w.video_w + w.street_w)}` : 'one source only', sgn(w.score)]);
  if (w.score != null) lines.push(['View', `${w.score >= w.yes_at ? `≥ +${w.yes_at}` : w.score <= -w.yes_at ? `≤ −${w.yes_at}` : `between −${w.yes_at} and +${w.yes_at}`}`, view]);
  const formula = rows => el('.formula', {}, rows.map(([a, b, r]) => el('div', {}, el('span', { text: a }), el('code', { text: b }), el('b', { text: '= ' + r }))));
  const blend = el('div', {}, el('h3.wh', {}, el('span.wn', { text: '2' }), 'The votes and Wall Street, blended into one score'), formula(lines));

  // step 3: confidence
  let conf = null;
  if (k) {
    const e = k.evidence, ev = e.calls + e.street + e.agree, rows = [
      ['Conviction', `min(1, |score| ÷ 0.7) = min(1, ${f2(Math.abs(w.score))} ÷ 0.7)`, f2(k.conviction)],
      ['Evidence', `calls ${f2(e.calls)} + Wall Street ${f2(e.street)} + agreeing ${f2(e.agree)}`, f2(ev)],
      k.split ? ['Base (split)', `0.9 × evidence × (1 − conviction ÷ 2)`, f2(k.base)] : ['Base', `conviction × (0.45 + 0.55 × evidence)`, f2(k.base)]];
    if (k.track !== 1) rows.push(['Earlier calls on it', `× (0.8 + 0.4 × share of them right)`, '×' + f2(k.track)]);
    if (k.disagree !== 1) rows.push(['Videos and Wall St disagree', '× 0.7', '×' + f2(k.disagree)]);
    rows.push(['Strength', 'kept between 5% and 95%', k.pct + '%']);
    conf = el('div', {}, el('h3.wh', {}, el('span.wn', { text: '3' }), 'How much stands behind it'),
      el('.evbar', { role: 'img', 'aria-label': `Evidence ${f2(ev)} of 1` }, el('i.e1', { style: { width: e.calls * 100 + '%' }, title: 'Calls' }), el('i.e2', { style: { width: e.street * 100 + '%' }, title: 'Wall Street' }),
        el('i.e3', { style: { width: e.agree * 100 + '%' }, title: 'Agreeing' })),
      el('.evkey.small', {}, el('span', {}, el('i.e1'), `Calls ${f2(e.calls)} of 0.50`), el('span', {}, el('i.e2'), `Wall Street ${f2(e.street)} of 0.30`), el('span', {}, el('i.e3'), `Agreeing ${f2(e.agree)} of 0.20`)),
      formula(rows));
  }
  return el('.card.workings', { style: { marginTop: '14px' } }, el('h2', {}, 'How this view was worked out', el('span.sp'), el('a.small', { href: '#/help', text: 'The rules' })),
    pipe, el('h3.wh', { style: { marginTop: '18px' } }, 'Where each source stands, from −1 to +1'), numberLine(marks, w.yes_at),
    el('p.small', { style: { marginTop: '6px' } }, 'The view comes from the experts and Wall Street. The price patterns are shown as a separate check and are not counted.',
      against ? el('b', { class: 'down', text: ' Here the price has been going the other way.' }) : ''),
    el('.wsteps', {}, votes, blend, conf));
}

// ---------------------------------------------------------------- what the price says
export function patternsCard(c, ch) {
  const p = c.patterns;
  if (!p) return null;
  const closes = (ch && ch.c) || [], dates = (ch && ch.d) || [];
  const avg = n => closes.map((_, i) => i + 1 >= n ? closes.slice(i + 1 - n, i + 1).reduce((a, b) => a + b, 0) / n : null);
  const span = Math.min(closes.length, 130), from = closes.length - span;
  const series = [{ name: 'Price', values: closes.slice(from), color: 'var(--brand)' }, { name: '50-day average', values: avg(50).slice(from), color: 'var(--ink-2)', dash: '5 3' }];
  if (closes.length >= 200) series.push({ name: '200-day average', values: avg(200).slice(from), color: 'var(--grey)', dash: '1.5 3.5' });
  const trendWord = p.trend > 0 ? 'Uptrend' : p.trend < 0 ? 'Downtrend' : 'No clear trend';
  const rows = [
    ['Trend', el('b', { class: p.trend > 0 ? 'up' : p.trend < 0 ? 'down' : '', text: trendWord }),
      `Price ${Math.abs(p.vs50).toFixed(1)}% ${p.vs50 >= 0 ? 'above' : 'below'} its 50-day average${p.vs200 != null ? ` and ${Math.abs(p.vs200).toFixed(1)}% ${p.vs200 >= 0 ? 'above' : 'below'} its 200-day` : ''}.`
      + (p.cross ? ` ${p.cross.kind === 'golden' ? 'Golden cross' : 'Death cross'} on ${day(p.cross.day)}: the 50-day average ${p.cross.kind === 'golden' ? 'rose above' : 'fell below'} the 200-day.` : ''), null],
    ['Momentum, 12 to 1 months', el('b', { class: tone(p.momentum), text: pct(p.momentum) }),
      p.relative != null ? `The S&P 500 did ${pct(p.market_momentum)} over the same months: ${Math.abs(p.relative).toFixed(1)} points ${p.relative >= 0 ? 'ahead' : 'behind'}. The latest month is left out, as is usual for this measure.` : 'The latest month is left out, as is usual for this measure.',
      p.relative != null ? gauge(p.relative, -50, 50, [[-50, 0, 'neg'], [0, 50, 'pos']], `Relative momentum ${sgn(p.relative, 1)} points`) : null],
    ['Stretch (z-score)', el('b', { text: sgn(p.z) + 'σ' }), `How far today's price is from its 50-day average, in standard deviations of those 50 days. Beyond ±2 is unusual: ${Math.abs(p.z) >= 2 ? 'it is there now' : 'it is not there now'}.`,
      gauge(p.z, -3, 3, [[-3, -2, 'warn'], [-2, 2, 'ok'], [2, 3, 'warn']], `Z-score ${sgn(p.z)}`)],
    ['RSI, 14 days', el('b', { text: p.rsi == null ? '—' : f2(p.rsi, 1) }), p.rsi == null ? '' : p.rsi >= 70 ? 'Above 70: often read as overbought, after a run of gains.' : p.rsi <= 30 ? 'Below 30: often read as oversold, after a run of falls.' : 'Between 30 and 70: neither stretched up nor down.',
      gauge(p.rsi, 0, 100, [[0, 30, 'warn'], [30, 70, 'ok'], [70, 100, 'warn']], `RSI ${f2(p.rsi, 1)}`)],
    ['Calm or turbulent', el('b', { text: p.calm == null ? '—' : `${f2(p.calm, 1)}×` }), p.calm == null ? '' : `The last month swung ${num(p.vol_month, 0)}% a year against ${num(p.vol_year, 0)}% over the year: ${p.calm >= 1.3 ? 'more turbulent than usual' : p.calm <= 0.75 ? 'calmer than usual' : 'about as usual'}.`,
      p.calm == null ? null : gauge(p.calm, 0, 3, [[0, 0.75, 'ok'], [0.75, 1.3, 'ok'], [1.3, 3, 'warn']], `${f2(p.calm, 1)} times the usual swing`)]];
  return el('.card.patterns', { style: { marginTop: '14px' } }, el('h2', {}, 'What the price says', el('span.sp'), el('span.small', { text: `Daily closes to ${day(p.as_of)}` })),
    closes.length > 60 ? lineChart(dates.slice(from), series, { format: v => v == null ? '—' : money(v, c.currency), zero: false }) : null,
    el('.prows', {}, rows.map(([k, v, text, g]) => el('.prow', {}, el('.pk', {}, el('span', { text: k }), v), el('.pv', {}, g, el('p.small', { text }))))),
    el('p.small', { style: { marginTop: '10px' } }, `Price-pattern lean: `, el('b', { text: sgn(p.lean) }),
      ` = the average of the trend (${sgn(p.trend, 0)}) and relative momentum squashed to ±1 (tanh(points ÷ 20)). Standard formulas on past prices: they describe, they do not predict.`));
}

// ---------------------------------------------------------------- the mathematics of a portfolio
// What a person wants to know about what they hold, in four answers. The mathematics is folded below it.
function plainAnswers(pf) {
  const owned = pf.rows.filter(r => r.value != null), cur = pf.currency || 'USD', biggest = [...owned].sort((x, y) => y.value - x.value)[0], big = heavy(pf.rows, pf.total, cur);
  const sectors = {};
  for (const r of owned) sectors[r.sector || 'Other'] = (sectors[r.sector || 'Other'] || 0) + r.value / pf.total * 100;
  const [[top, share]] = Object.entries(sectors).sort((x, y) => y[1] - x[1]);
  const rated = owned.filter(r => r.risk && r.risk.beta != null), rv = rated.reduce((a, r) => a + r.value, 0);
  const drop = rv >= pf.total * 0.5 ? -10 * rated.reduce((a, r) => a + r.value * r.risk.beta, 0) / rv : null;
  return sheet([
    ['What is it worth?', money(pf.total, cur), pf.gain_pct != null ? `${pf.gain_pct >= 0 ? 'Up' : 'Down'} ${Math.abs(pf.gain_pct).toFixed(1)}% since you bought.` : 'Add what you paid to see your gain or loss.'],
    ['Is too much in one stock?', big ? big.what.replace(/\.$/, '') : `No. The biggest, ${biggest.name || biggest.ticker}, is ${Math.round(biggest.weight)}%`, big ? big.why : 'One bad day in one company would not decide your year.'],
    ['Is it all in one industry?', share >= 50 ? `${Math.round(share)}% is in ${top}` : `No. The biggest, ${top}, is ${Math.round(share)}%`, share >= 50 ? 'If that industry has a bad year, most of your money feels it.' : 'Your money is spread over several industries.'],
    drop != null && drop <= -1 ? ['What if the whole market fell 10%?', `You might lose about ${money(Math.abs(drop) / 100 * pf.total, cur)}`, 'A guide from how your stocks moved with the market over the past year. It is not a forecast.'] : null]);
}

export async function portfolioPage(root) {
  root.append(el('.head', {}, el('div', {}, el('h1', { text: 'My portfolio' }), el('.sub', { text: 'Where your money is, and what could hurt it.' }))));
  const plain = el('div'), hold = el('div', {}, skeleton(320));
  const stocks = ((data.profile && data.profile.stocks) || []).slice(0, 20);
  if (stocks.length < 1) { root.append(el('.card.empty', {}, el('h3', { text: 'Add your stocks first' }), 'This page works on the stocks in your list.', el('div', {}, el('a.btn.primary', { href: '#/stocks', text: 'Go to my stocks' })))); return; }
  const everything = await data.cards(data.profile.stocks.map(s => s.t)), whole = portfolio(data.profile, everything);
  plain.append(...(whole.total ? [el('section.purse-w', {}, purse(moneyBar(whole.rows)), el('p.small', { text: 'Your money, one block per stock you own.' })), plainAnswers(whole)]
    : [el('.nudge', {}, el('p', { text: 'Tell us how many shares you own, and we can show where your money is and what could hurt it.' }), el('a.btn.sm', { href: '#/stocks', text: 'Go to my stocks' }))]));
  root.append(plain, el('.folds', {}, el('h2.more', { text: 'The detail, if you want it' }), fold('The full analysis', 'How your stocks move together, and where the risk is, with the mathematics', hold)));
  const cards = everything, pf = portfolio({ ...data.profile, stocks }, cards);
  const owned = pf.rows.filter(r => r.value != null), byValue = owned.length >= 2 && pf.total;   // one holding is not a mix: then the whole list, equally
  const rows = (byValue ? owned : pf.rows).filter(r => r.price != null);
  const [charts, market] = await Promise.all([Promise.all(rows.map(r => data.chart(r.ticker).catch(() => null))), data.chart('SPY').catch(() => null)]);
  const use = rows.map((r, i) => ({ r, ch: charts[i] })).filter(x => x.ch && x.ch.c && x.ch.c.length > 60);
  if (!use.length) { hold.replaceChildren(el('.card.empty', {}, el('h3', { text: 'Not enough price history yet' }), 'Prices for your stocks arrive within the hour.')); return; }
  const names = use.map(x => x.r.ticker), weights = use.map(x => byValue ? x.r.value : 1);
  const a = analyse(use.map(x => x.ch), market && market.c ? market : null, weights);
  if (!a) { hold.replaceChildren(el('.card.empty', {}, el('h3', { text: 'Not enough shared price history yet' }), 'Try again in a few days.')); return; }
  const P = x => `${Math.round(x * 100)}%`, value = byValue ? pf.total : null, cur = pf.currency || 'USD';
  const tile = (k, v, s, cls) => el('.card.tile', {}, el('.k', { text: k }), el('.v', { class: cls || '', text: v }), el('.s', { text: s || '' }));

  const intro = el('.card.tm-story', {}, ...readings(a, names).map(t => el('p', { text: t })),
    el('p.small', { text: `${byValue ? `Weighted by what you hold (${use.length} stock${use.length === 1 ? '' : 's'} with shares)` : `Your ${use.length} stocks, equally weighted: add your shares for your real mix`}. ${day(a.from)} to ${day(a.to)}, ${a.days} trading days.` }));
  const tiles = el('.grid.g4', { style: { marginTop: '14px' } },
    tile('How bumpy, per year', P(a.vol), a.marketVol ? `S&P 500 ${P(a.marketVol)}` : 'volatility of daily changes', a.marketVol && a.vol > a.marketVol * 1.3 ? 'down' : ''),
    tile('Moves with the market', a.beta == null ? '—' : a.beta.toFixed(2), 'beta: 1 moves like the S&P 500'),
    tile('Spread like', `${a.effectiveByRisk.toFixed(1)} stocks`, `of risk; ${a.effectiveByMoney.toFixed(1)} by money`),
    tile('1 day in 20', pct(a.worstDay95), value ? `was this bad or worse: about ${money(Math.abs(a.worstDay95) / 100 * value, cur)}` : 'was this bad or worse', 'down'));

  // money against risk
  const order = names.map((t, i) => i).sort((i, j) => a.shares[j] - a.shares[i]);
  const bars = el('.mrbars', {}, order.map(i => el('.mr', {}, el('b', { text: names[i] }),
    el('.mrb', {}, el('i.money', { style: { width: P(a.weights[i]) } }), el('i.risk', { style: { width: P(Math.max(0, a.shares[i])) } })),
    el('span.small', { text: `${P(a.weights[i])} · ${P(a.shares[i])}` }))));
  const riskCard = el('.card', {}, el('h2', { text: 'Your money against your risk' }),
    el('.legend', {}, el('span', {}, el('i.key.money'), 'Share of money'), el('span', {}, el('i.key.risk'), 'Share of risk')), bars,
    el('p.small', { style: { marginTop: '10px' }, text: 'Share of risk = weight × (covariance × weights) ÷ portfolio variance. A stock that moves a lot, and in step with the others, carries more risk than its money.' }));

  // correlation heatmap
  const n = names.length;
  const cell = r => { const x = Math.max(0, r) * 85; return { background: r >= 0 ? `color-mix(in srgb, var(--brand) ${x}%, var(--surface))` : `color-mix(in srgb, var(--grey) ${Math.abs(r) * 70}%, var(--surface))`, color: x > 45 ? 'var(--on-brand)' : 'var(--ink)' }; };
  const heat = n > 1 ? el('.scroll', {}, el('table.heat', {}, el('thead', {}, el('tr', {}, el('th'), names.map(t => el('th', { text: t })))),
    el('tbody', {}, names.map((t, i) => el('tr', {}, el('th', { text: t }), names.map((u, j) => el('td', { style: cell(a.corr[i][j]), title: `${t} and ${u}: ${f2(a.corr[i][j])}`, text: i === j ? '1' : f2(a.corr[i][j]) }))))))) : null;
  const corrCard = el('.card', {}, el('h2', { text: 'How your stocks move together' }),
    n > 1 ? [heat, el('p.small', { style: { marginTop: '10px' } }, 'Correlation of daily changes: 1 is in lockstep, 0 unrelated, below 0 opposite. ',
      a.mostTogether ? `Most alike: ${names[a.mostTogether.i]} and ${names[a.mostTogether.j]} (${f2(a.mostTogether.r)}). Least: ${names[a.leastTogether.i]} and ${names[a.leastTogether.j]} (${f2(a.leastTogether.r)}).` : '')]
      : el('p.small', { text: 'Add a second stock to see how they move together.' }));

  // risk against return
  const pts = names.map((t, i) => ({ t, x: a.vols[i] * 100, y: a.returns1y[i], cls: 'dot' }));
  pts.push({ t: 'Your mix', x: a.vol * 100, y: a.yearReturn, cls: 'dot mine' });
  if (a.marketVol != null) pts.push({ t: 'S&P 500', x: a.marketVol * 100, y: a.marketReturn, cls: 'dot mkt' });
  const xMax = Math.max(...pts.map(q => q.x)) * 1.12, yLo = Math.min(0, ...pts.map(q => q.y)), yHi = Math.max(0, ...pts.map(q => q.y)), ySpan = (yHi - yLo) * 1.15 || 1;
  const X = v => `${v / xMax * 100}%`, Y = v => `${(yHi + (yHi - yLo) * 0.075 - v) / ySpan * 100}%`;
  const scatter = el('.scatter', { role: 'img', 'aria-label': pts.map(q => `${q.t}: ${pct(q.y)} with ${num(q.x, 0)}% swings`).join('; ') },
    el('i.zero', { style: { top: Y(0) } }), el('span.ax.y', { text: 'Return, past year' }),
    ...[yHi, 0, yLo].filter((v, i, all) => all.indexOf(v) === i).map(v => el('span.tick.y', { style: { top: Y(v) }, text: pct(v, 0) })),
    ...[0, xMax / 2, xMax / 1.12].map(v => el('span.tick.x', { style: { left: X(v) }, text: num(v, 0) + '%' })), el('span.ax.x', { text: 'How bumpy (volatility per year) →' }),
    ...pts.flatMap(q => [el('span', { class: q.cls, style: { left: X(q.x), top: Y(q.y) }, title: `${q.t}: ${pct(q.y)}, ${num(q.x, 0)}% a year` }),
      el('span.dl', { style: { left: X(q.x), top: Y(q.y) }, text: q.t })]));
  const scatterCard = el('.card', {}, el('h2', { text: 'Risk against return, past year' }), scatter,
    el('p.small', { style: { marginTop: '8px' }, text: 'Up is a better year, right is a bumpier ride. Your mix usually sits left of its stocks: that is diversification at work.' }));

  // a typical month
  let histCard = null;
  if (a.monthly.length > 20) {
    const lo = Math.floor(Math.min(...a.monthly) / 2) * 2, hi = Math.ceil(Math.max(...a.monthly) / 2) * 2, bins = [];
    for (let b = lo; b < hi; b += 2) bins.push({ b, n: a.monthly.filter(m => m >= b && m < b + 2).length });
    const top = Math.max(...bins.map(x => x.n)), [q5, q95] = a.monthRange, at = v => `${(v - lo) / (hi - lo) * 100}%`;
    histCard = el('.card', {}, el('h2', { text: 'What a month has looked like' }),
      el('.mhist', { role: 'img', 'aria-label': `Monthly changes, 5th to 95th percentile ${pct(q5)} to ${pct(q95)}` },
        bins.map(x => el('i', { class: x.b + 2 <= 0 ? 'neg' : '', style: { height: `${x.n / top * 100}%` }, title: `${x.b}% to ${x.b + 2}%: ${x.n} days` })),
        el('span.q', { style: { left: at(q5) } }, el('b', { text: pct(q5, 0) })), el('span.q', { style: { left: at(q95) } }, el('b', { text: pct(q95, 0) }))),
      el('.axis', {}, el('span', { text: pct(lo, 0) }), el('span', { text: '0%' }), el('span', { text: pct(hi, 0) })),
      el('p.small', { style: { marginTop: '8px' }, text: `Every 21-trading-day stretch of the past year. Nine in ten were between ${pct(q5, 0)} and ${pct(q95, 0)}${value ? `: ${money(q5 / 100 * value, cur)} to ${money(q95 / 100 * value, cur)} on what you hold now` : ''}. The worst fall from a high was ${pct(a.drawdown.pct * 100, 0)}.` }));
  }

  // the year
  const months = a.dates, base = value || 10000;
  const yearCard = el('.card', { style: { marginTop: '14px' } }, el('h2', { text: value ? 'What you hold now, over the past year' : '$10,000 in your list, over the past year' }),
    lineChart(months, [{ name: 'Your mix', values: a.path.map(v => v * base), color: 'var(--brand)' },
      ...(a.marketPath ? [{ name: 'S&P 500', values: a.marketPath.map(v => v * base), color: 'var(--grey)', dash: '6 4' }] : [])], { format: v => v == null ? '—' : money(v, cur, true), zero: false }),
    el('p.small', { text: `As if bought a year ago in the proportions you hold today: ${pct(a.yearReturn)}${a.marketReturn != null ? ` against ${pct(a.marketReturn)} for the S&P 500` : ''}.` }));

  // three mixes of the same stocks
  const mixRow = (label, ws, vol, note) => el('tr', {}, el('td', {}, el('b', { text: label }), el('.small', { text: note })),
    ws.map(x => el('td.r', { text: P(x) })), el('td.r', {}, el('b', { text: P(vol) })));
  const mixes = n > 1 ? el('.card.flush', { style: { marginTop: '14px' } }, el('h2', { style: { padding: '16px 20px 0' }, text: 'Three mixes of the same stocks' }),
    el('.scroll', {}, el('table', {}, el('thead', {}, el('tr', {}, el('th', { text: 'Mix' }), names.map(t => el('th.r', { text: t })), el('th.r', { text: 'Bumpiness' }))),
      el('tbody', {}, mixRow(byValue ? 'Yours' : 'Equal (your list)', a.weights, a.vol, byValue ? 'what you hold' : 'no shares typed yet'),
        byValue ? mixRow('Equal', names.map(() => 1 / n), a.equal.vol, 'the same money in each') : null,
        mixRow('Steadiest', a.minVariance.weights, a.minVariance.vol, 'least swing over the past year')))),
    el('p.small', { style: { padding: '8px 20px 16px' }, text: 'The steadiest mix is the long-only set of weights with the lowest variance (wᵀΣw) over the past year, found by projected gradient descent. Past swings change; this is a look back, not a recommendation.' })) : null;

  hold.replaceChildren(...[intro, tiles, el('.grid.g2', { style: { marginTop: '14px' } }, riskCard, corrCard), el('.grid.g2', { style: { marginTop: '14px' } }, scatterCard, histCard || el('div')),
    yearCard, mixes,
    el('.card', { style: { marginTop: '14px' } }, el('h2', { text: 'How this is worked out' }), el('ul.small.notes', {}, ...[
      'Daily log changes over the past year, on the days every stock (and the S&P 500 fund, SPY) traded.',
      'Volatility = standard deviation of daily changes × √252. Beta = covariance with the S&P 500 ÷ its variance.',
      'Spread like N stocks = 1 ÷ Σ(share of risk)²: 1 when one stock carries all the risk, N when N carry it equally.',
      '1 day in 20 = the 5th percentile of daily changes (historical value at risk). It has been worse on some days.',
      'All of this describes the past year. It is not a forecast and not advice.'].map(x => el('li', { text: x }))))].filter(Boolean));
}
