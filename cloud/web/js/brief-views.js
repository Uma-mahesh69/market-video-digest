// How the brief is drawn: the money bar, one entry of the brief, and the question-and-answer sheet.
import { el, icon, safeUrl } from './ui.js';

// The member's money as one bar. flagged: tickers that need a look (dark). here: the one stock this page is about.
export function purse(blocks, { flagged = new Set(), here = null, links = true } = {}) {
  return el('.purse', { role: 'group', 'aria-label': 'Your money, one block per stock' }, blocks.map(b => {
    const on = here ? b.ticker === here : flagged.has(b.ticker) || (b.tickers || []).some(t => flagged.has(t)), w = Math.round(b.weight);
    const attrs = { class: on ? 'on' : '', style: { flexGrow: Math.max(b.weight, 1.5) }, title: `${b.name}: ${w}% of your money`, 'aria-label': `${b.name}, ${w}% of your money${on && !here ? ', needs a look' : ''}` };
    const inside = [el('b', { text: b.ticker || 'Rest' }), el('span', { text: w + '%' })];
    return links ? el('a.blk', { ...attrs, href: b.ticker ? '#/s/' + encodeURIComponent(b.ticker) : '#/stocks' }, inside) : el('span.blk', attrs, inside);
  }));
}

// One stock that needs a look: what happened, why it matters, where it comes from, and where to go next.
export function entry(i, { links = true } = {}) {
  const href = '#/s/' + encodeURIComponent(i.ticker), s = i.source;
  return el('article.look', {}, el('.look-t', {}, links ? el('a.badge', { href, text: i.ticker }) : el('span.badge', { text: i.ticker }), el('span.small', { text: i.owned ? 'You own it' : 'You watch it' })),
    el('.look-b', {}, el('h2', {}, el('i.mark.' + i.tone), links ? el('a', { href, text: i.what }) : i.what),
      i.why ? el('p', { text: i.why }) : null, i.also ? el('p.also', { text: 'Also: ' + i.also }) : null,
      el('.look-f', {}, links ? el('a.btn.sm', { href, text: i.next }) : el('span.btn.sm', { text: i.next }),
        s ? (safeUrl(s.href) ? el('a.small', { href: s.href, target: '_blank', rel: 'noopener' }, icon('play'), s.text) : el('span.small', { text: s.text })) : null)));
}

// Advice (the team's preview): the list for Today, one line a stock.
export function planList(rows) {
  return el('section.card.plan', {}, el('h2', { text: 'What we would do with your stocks' }),
    el('p.small', { text: 'Team preview. Members cannot see this until a lawyer has cleared it.' }),
    el('.plan-l', {}, rows.map(x => el('a', { href: '#/s/' + encodeURIComponent(x.ticker) }, el('b', { text: x.name }),
      el('span.do', {}, el('i.mark.' + x.tone), x.word), el('span.small', { text: x.because[0] || '' })))),
    el('p.plan-more', {}, el('a', { href: '#/advice', text: 'Every recommendation' }), el('a', { href: '#/follow', text: 'If you had followed the experts' })));
}

// Advice on one stock: what to do, why, what speaks against it, and what would change it.
export function adviceCard(v, track) {
  const list = (title, items) => items.length ? el('div', {}, el('h3', { text: title }), el('ul', {}, items.map(t => el('li', { text: t })))) : null;
  return el('section.card.advice', {}, el('p.small', { text: 'Team preview. Members cannot see this until a lawyer has cleared it.' }),
    el('h2', { text: 'What we would do' }), el('p.verdict', {}, el('i.mark.' + v.tone), v.word),
    el('.adv-g', {}, list('Why', v.because), list('What speaks against it', v.against), list('Watch out for', v.warnings)),
    v.change ? el('p', { text: v.change }) : null,
    el('p.small', { text: `Meant for money you will not need for at least a year. ${track}` }));
}

// Questions a person would ask, each with one short answer and one line under it: [question, answer, line, extra]
export function sheet(rows) {
  return el('.card.sheet', {}, rows.filter(Boolean).map(([q, a, line, extra]) => el('.qa', {}, el('h2', { text: q }),
    el('div', {}, el('.ans', {}, a), line ? el('p', { text: line }) : null, extra || null))));
}
