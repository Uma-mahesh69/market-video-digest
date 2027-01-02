// The brief: which of a member's stocks need a look today, and why, in one plain sentence each.
// Pure functions (no page, no network), so the wording and the rules can be tested: cloud/tests/brief.test.mjs.
// House rules: say what happened and why it matters to this person; never tell them to buy or sell; no jargon.

const DAY = 86400000;
export const BIG_MOVE = 4;      // % in a day
export const SOON = 7;          // days to company results
export const HEAVY = 30;        // % of the member's money in one stock

export const dollars = (x, cur) => Math.round(x).toLocaleString('en-US', cur && cur.length === 3 ? { style: 'currency', currency: cur, maximumFractionDigits: 0 } : {});
const VIEW = { yes: 'positive', wait: 'mixed', no: 'negative', none: 'without a view' };
const weekday = iso => new Date(iso + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long' });
const inDays = d => d <= 0 ? 'today' : d === 1 ? 'tomorrow' : `in ${d} days`;
const share = r => r.weight != null && r.weight >= 10 ? `It is ${Math.round(r.weight)}% of your money.` : '';
const join = (...parts) => parts.filter(Boolean).join(' ');

// What one stock has to say today, most pressing first. Each: { rank, tone, what, why, source, next }.
export function reasons(r, now = Date.now()) {
  const out = [], name = r.name || r.ticker, own = r.owned ? 10 : 0;
  const quote = side => { const b = (side || []).find(x => x.link); return b ? { text: `${b.analyst || b.channel} said why`, href: b.link } : null; };
  const c = r.changed;
  if (c && VIEW[c.to] && c.to !== 'none' && now - new Date(c.on + 'T00:00:00Z') < 4 * DAY) out.push({ rank: 90 + own, tone: c.to === 'no' ? 'bad' : c.to === 'yes' ? 'good' : 'warn',
    what: `Experts turned ${VIEW[c.to]} on ${name}`, why: join(c.from && c.from !== 'none' ? `They were ${VIEW[c.from]} before.` : 'They had no view before.', share(r)),
    source: quote(c.to === 'yes' ? r.bulls : r.bears), next: 'See both sides' });
  else if (r.owned && r.signal === 'no') out.push({ rank: 85, tone: 'bad', what: `Experts are negative on ${name}, and you own it`, why: join('Read their reasons and see if you agree.', share(r)), source: quote(r.bears), next: 'See both sides' });
  const d = r.days_to_earnings == null ? null : Math.round(r.days_to_earnings);
  if (d != null && d >= 0 && d <= SOON) out.push({ rank: 80 - d + own, tone: 'warn', what: `${name} reports its results ${inDays(d)}`, why: join('The price can jump or drop that day.', share(r)),
    source: { text: 'Date from TipRanks' }, next: 'See what experts say' });
  const m = r.change_pct_day, known = r.why && r.why.day === r.as_of ? r.why : null, cause = known && known.reasons.find(x => x.kind !== 'talk');
  if (m != null && Math.abs(m) >= BIG_MOVE) {
    const change = r.value != null ? r.value - r.value / (1 + m / 100) : null;
    out.push({ rank: 60 + Math.min(20, Math.abs(m)) + own, tone: m > 0 ? 'good' : 'bad', what: `${name} ${m > 0 ? 'rose' : 'fell'} ${Math.abs(m).toFixed(1)}%${r.as_of ? ' on ' + weekday(r.as_of) : ''}`,
      why: join(change != null ? `That is about ${dollars(Math.abs(change), r.currency || 'USD')} ${m > 0 ? 'more' : 'less'} for you.` : '', cause ? cause.text : known ? 'We found no clear reason for it.' : '', r.signal && r.signal !== 'none' ? `Experts are ${VIEW[r.signal]} on it.` : ''),
      source: { text: cause && cause.link ? 'Read the filing' : 'Closing prices', href: cause && cause.link }, next: 'See what experts say' });
  }
  return out.sort((a, b) => b.rank - a.rank);
}

// The whole brief: one entry per stock that needs a look (a second reason folds into the first), and the quiet rest.
export function brief(rows, now = Date.now()) {
  const items = [], quiet = [];
  for (const r of rows) {
    const [first, second] = reasons(r, now);
    if (first) items.push({ ...first, ticker: r.ticker, name: r.name || r.ticker, owned: !!r.owned, also: second ? second.what + '.' : '' });
    else quiet.push(r);
  }
  items.sort((a, b) => b.rank - a.rank);
  return { items, quiet };
}
export function headline(needing, total) {
  if (!needing) return total === 1 ? 'Nothing new on your stock today' : `Nothing new on your ${total} stocks today`;
  if (total === 1) return 'Your stock needs a look';
  return `${needing} of your ${total} stocks ${needing === 1 ? 'needs' : 'need'} a look`;
}

// The member's money as one bar: a block per stock they own, biggest first; small ones share the last block.
export function moneyBar(rows, max = 8) {
  const held = rows.filter(r => r.weight > 0).sort((a, b) => b.weight - a.weight);
  const main = held.length > max ? held.slice(0, max - 1) : held, rest = held.slice(main.length);
  const out = main.map(r => ({ ticker: r.ticker, name: r.name || r.ticker, weight: r.weight }));
  if (rest.length) out.push({ ticker: null, name: `${rest.length} smaller holdings`, weight: rest.reduce((a, r) => a + r.weight, 0), tickers: rest.map(r => r.ticker) });
  return out;
}
// What it would mean if the biggest holding fell by a fifth: a sum, not a forecast. Null when no one stock is heavy.
export function heavy(rows, total, currency = 'USD') {
  const top = rows.filter(r => r.weight >= HEAVY).sort((a, b) => b.weight - a.weight)[0];
  if (!top || !total) return null;
  return { ticker: top.ticker, what: `${Math.round(top.weight)}% of your money is in ${top.name || top.ticker}.`,
    why: `If it fell 20%, you would lose about ${dollars(top.value * 0.2, currency)}, or ${Math.round(top.weight * 0.2)}% of everything you hold.` };
}
