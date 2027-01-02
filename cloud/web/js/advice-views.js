// The team preview's two pages (only for accounts the database rules allow): every recommendation at a glance, and
// what pretend $10,000 would have become had it followed the experts. Views and reasons only: no weights or scores.
import { el, day, lineChart, fold, skeleton } from './ui.js';
import { data, portfolio } from './data.js';
import { verdict, trackLine } from './advice.js';
import { read, run, PERIODS, MONEY } from './follow.js';

const PREVIEW = 'Team preview. Members cannot see this until a lawyer has cleared it.';
const GROUPS = [['Sell some, or be careful', ['bad', 'warn']], ['Buy more, or look closer', ['good']], ['Keep, or no reason to buy', ['mixed']], ['Not enough to say', ['none']]];
const ASKED = ['What are experts saying about it?', 'Which way has its price been going?', 'Are its sales growing?', 'Does it make money?', 'Can it handle its debt?', 'Is it cheap or dear next to what Wall Street expects?'];
const go = hash => { location.hash = hash; };

function head(title, sub, on) {
  return [el('.head', {}, el('div', {}, el('h1', { text: title }), el('.sub', { text: sub }))),
    el('p.small', { text: PREVIEW }),
    el('.seg.tabs2', {}, [['#/advice', 'Recommendations'], ['#/follow', 'If you had followed them']].map(([h, label]) =>
      el('button', { 'aria-pressed': String(h === on), onclick: () => go(h) }, label)))];
}
const segment = (options, value, pick) => el('.seg', {}, options.map(([k, label]) => el('button', { 'aria-pressed': String(k === value), onclick: () => pick(k) }, label)));

export async function recommendations(root) {
  root.append(...head('Recommendations', 'What we would do, and the main reason.', '#/advice'));
  const hold = el('div.advp', {}, skeleton(320)); root.append(hold);
  const stocks = data.profile.stocks;
  const [docs, cards] = await Promise.all([data.allAdvice(), data.cards(stocks.map(s => s.t))]);
  const mine = new Map(portfolio(data.profile, cards).rows.map(r => [r.ticker, r])), listed = new Set(stocks.map(s => s.t));
  const all = Object.values(docs).filter(d => d.ticker).map(d => ({ ticker: d.ticker, name: d.name || d.ticker, listed: listed.has(d.ticker),
    weight: (mine.get(d.ticker) || {}).weight, ...verdict(d, mine.get(d.ticker) || {}) }))
    .sort((a, b) => (b.weight || 0) - (a.weight || 0) || b.listed - a.listed || a.name.localeCompare(b.name));
  let which = all.some(x => x.listed) ? 'mine' : 'all';
  const draw = () => {
    const rows = all.filter(x => which === 'all' || x.listed);
    const list = items => el('.plan-l', {}, items.map(x => el('a', { href: '#/s/' + encodeURIComponent(x.ticker) }, el('b', { text: x.name }),
      el('span.do', {}, el('i.mark.' + x.tone), x.word), el('span.small', { text: x.because[0] || '' }))));
    hold.replaceChildren(segment([['mine', 'My stocks'], ['all', 'All stocks']], which, k => { which = k; draw(); }),
      ...GROUPS.map(([title, tones]) => {
        const items = rows.filter(x => tones.includes(x.tone));
        if (!items.length) return null;
        return tones[0] === 'none' ? fold(`${title} (${items.length})`, 'Too little to go on', list(items))
          : el('section.card.plan', {}, el('h2', { text: `${title} (${items.length})` }), list(items));
      }).filter(Boolean),
      rows.length ? '' : el('.card.empty', {}, el('h3', { text: 'Nothing yet' }), 'This fills in after the next update.'),
      el('section.card.how', {}, el('h2', { text: 'How we decide' }), el('p', { text: 'We ask the same six questions of every stock.' }),
        el('ul', {}, ASKED.map(t => el('li', { text: t }))),
        el('p', { text: 'Some answers count for more than others. Very bad company news, such as bankruptcy, outweighs them all. And if too much of your money is in one stock, we say so.' }),
        el('p.small', { text: trackLine(docs._record) })));
  };
  draw();
}

const usd = v => `$${Math.round(v).toLocaleString('en-US')}`;   // whole dollars: cents would claim more than we know
const signed = v => `${Math.round(v) < 0 ? '−' : '+'}${usd(Math.abs(v))}`;
const change = v => { const p = Math.round((v / MONEY - 1) * 1000) / 10; return `${p > 0 ? '+' : p < 0 ? '−' : ''}${Math.abs(p).toFixed(1)}%`; };
const side = v => v >= MONEY ? 'up' : 'down';

export async function followed(root) {
  root.append(...head('If you had followed the experts', 'What $10,000 of pretend money would have become.', '#/follow'));
  const hold = el('div.advp', {}, skeleton(320)); root.append(hold);
  const doc = (await data.advice(['_follow']))._follow, got = doc && read(doc);
  if (!got) { hold.replaceChildren(el('.card.empty', {}, el('h3', { text: 'Nothing yet' }), 'This fills in after the next update.')); return; }
  let who = 'all', chosen = null;
  const follows = new Set(data.profile.follows || []);
  const result = weeks => {
    if (who === 'mine' && !follows.size) return { why: 'You follow no expert yet. Open an expert’s page to follow them.' };
    const top = (got.top[weeks] || {}), names = who === 'top' ? top.names : null;
    const r = run(got, weeks, who === 'mine' ? follows : names ? new Set(names) : null);
    if (r.short) return { why: r.ready ? `Our record does not go back that far yet. Ready by ${day(r.ready)} at the latest.` : 'No opinions recorded yet.' };
    if (who === 'top' && !names) return { why: `Not yet. Only ${top.ranked || 0} expert${top.ranked === 1 ? '' : 's'} had a long enough record when this period began, and we need 10.` };
    return { r, names };
  };
  const draw = () => {
    const all = PERIODS.map(([weeks, label]) => ({ weeks, label, ...result(weeks) }));
    const open = all.filter(x => x.r), pick = open.find(x => x.weeks === chosen) || open[open.length - 1];
    const body = el('tbody', {}, all.map(x => x.r
      ? el('tr.link', { tabindex: 0, class: x === pick ? 'on' : null, onclick: () => { chosen = x.weeks; draw(); }, onkeydown: e => { if (e.key === 'Enter') { chosen = x.weeks; draw(); } } },
        el('th', { text: x.label }),
        el('td.r', {}, el('b', { text: usd(x.r.value) }), el('span.small', { class: side(x.r.value), text: ' ' + change(x.r.value) })),
        el('td.r', {}, usd(x.r.market), el('span.small', { class: side(x.r.market), text: ' ' + change(x.r.market) })),
        el('td.r.hide-s', { class: x.r.value >= x.r.market ? 'up' : 'down', text: signed(x.r.value - x.r.market) }))
      : el('tr', {}, el('th', { text: x.label }), el('td.small', { colspan: 3, text: x.why }))));
    const table = el('.card.flush.follow', {}, el('.scroll', {}, el('table', {}, el('thead', {}, el('tr', {}, el('th', { text: 'Money put in' }),
      el('th.r', { text: 'Following them' }), el('th.r', { text: 'S&P 500' }), el('th.r.hide-s', { text: 'Difference' }))), body)));
    let story = null;
    if (pick) {
      const r = pick.r, few = r.stocks < 5;
      story = el('section.card.follow-s', {},
        el('h2', { text: `${usd(MONEY)} put in ${pick.label} ago would be ${usd(r.value)}` }),
        el('p', { text: `The same money in the S&P 500, an index of 500 large US companies, would be ${usd(r.market)}.` }),
        lineChart(r.path.map(p => p.d), [{ name: 'Following them', values: r.path.map(p => p.v), color: 'var(--brand)' },
          { name: 'S&P 500', values: r.path.map(p => p.m), color: 'var(--grey)', dash: '5 3' }], { format: usd, zero: false }),
        el('p.small', { text: [`${r.stocks} stock${r.stocks === 1 ? '' : 's'} named by ${r.experts} expert${r.experts === 1 ? '' : 's'}.`,
          r.fall < -0.05 ? `Worst drop on the way: ${Math.abs(r.fall).toFixed(1)}%.` : '', r.cash ? `In cash for ${r.cash} of ${r.weeks} weeks.` : '',
          few ? 'Too few stocks to tell you anything.' : '', r.weeks <= 4 ? 'One month is mostly luck.' : ''].filter(Boolean).join(' ') }),
        pick.names ? el('p.small', { text: `The ten: ${pick.names.join(', ')}.` }) : null);
    }
    hold.replaceChildren(segment([['all', 'All experts'], ['top', 'Top 10'], ['mine', 'Experts I follow']], who, k => { who = k; draw(); }), table, story || '',
      el('section.card.how', {}, el('h2', { text: 'Before you trust a number' }), el('ul', {}, [
        'This is pretend money, worked out afterwards. Nobody invested it.',
        'Once a week it holds, in equal parts, the stocks they were positive about, using only what had been said by then.',
        'Opinions come from finance videos and from Wall Street analysts’ published ratings. Some older videos were read later; each opinion still counts only from its own date.',
        '“Top 10” means the ten with the best record when the period began, not the ten who did best during it.',
        'No trading costs, taxes or dividends are counted. A real person would likely get less.',
        got.unpriced ? `${got.unpriced} stock${got.unpriced === 1 ? '' : 's'} they named had no price here and ${got.unpriced === 1 ? 'is' : 'are'} left out.` : '',
        'What happened before does not tell you what happens next.'].filter(Boolean).map(t => el('li', { text: t })))));
  };
  draw();
}
