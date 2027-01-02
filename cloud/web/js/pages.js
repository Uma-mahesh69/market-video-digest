// The pages other than Today, My stocks, Check a stock and the stock page, and two pieces they share with them: the stock table and the picker.
import { el, icon, logoMark, pct, tone, money, num, day, ago, sig, split, range, spark, stars, modal, toast, menu, skeleton, lineChart, fold, callWord, agreement } from './ui.js';
import { data, cleanTicker, tickersIn, friendly } from './data.js';
import { addMonths, monthsBetween, withLatest, simulate, together, holding, parsePicks } from './whatif.js';

export const go = hash => { location.hash = hash; };
export const has = t => !!(data.profile && data.profile.stocks.some(s => s.t === t));

// ---------------------------------------------------------------- the stock table
const COLS = [
  ['Stock', '', r => r.ticker], ['Price', 'r', r => r.change_pct_day, 'The latest close and the change on the day. Sorts by the day\'s change'],
  ['Experts', '', r => ({ yes: 3, wait: 2, no: 1, none: 0 })[r.signal] * 100 + (r.confidence_pct || 0), 'What experts on finance shows and Wall Street think of it'],
  ['3 months', 'c hide-x2', r => r.spark && r.spark.length > 1 ? r.spark[r.spark.length - 1] / r.spark[0] : null, 'The price over the last three months'], ['', 'c', null]];

// The performance view: the numbers a screener shows. It has more columns than a phone is wide, so it scrolls sideways.
const moved = (label, tip, get) => [label, 'r', get, tip, r => el('td.r', { class: tone(get(r)), text: pct(get(r)) })];
const since = (key, label, tip) => moved(label, tip, r => (r.perf || {})[key]);
const figure = (label, tip, get, show) => [label, 'r', get, tip, r => el('td.r', { class: get(r) == null ? 'mut' : '', text: get(r) == null ? '—' : show(get(r), r) })];
const PERF_COLS = [COLS[0], COLS[1],
  moved('1D', 'The change on the latest market day', r => r.change_pct_day),
  since('wtd', 'WTD', 'Week to date: the change since the last close of the week before'),
  since('m1', '1M', 'The change over one month'), since('m3', '3M', 'The change over three months'),
  since('ytd', 'YTD', 'Year to date: the change since the last close of the year before'), since('m12', '12M', 'The change over twelve months'),
  figure('RSI', '14-day relative strength index of daily closes. Above 70 is usually read as overbought, below 30 as oversold', r => r.rsi, v => v.toFixed(1)),
  figure('P/E', 'Price to earnings over the past twelve months (trailing, not forward)', r => r.pe, v => v.toFixed(1)),
  figure('Market cap', 'The company\'s market value, from TipRanks', r => r.market_cap, (v, r) => money(v, r.currency || 'USD', true)),
  COLS[COLS.length - 1]];
const sorts = {};

// rows: cards (with shares/weight when they are the user's). action(row) gives the last cell.
export function stockTable(id, rows, action, view) {
  const perf = view === 'performance', cols = perf ? PERF_COLS : COLS;
  if (perf) id += '-performance';   // each view remembers its own sorting
  const wrap = el('.scroll');
  const draw = () => {
    wrap.textContent = '';
    const sort = sorts[id];
    const list = sort ? [...rows].sort((a, b) => { const g = cols[sort.col][2], x = g(a), y = g(b); return x == null ? 1 : y == null ? -1 : (x > y ? 1 : x < y ? -1 : 0) * sort.dir; }) : rows;
    const head = el('tr');
    cols.forEach(([label, cls, get, tip], i) => {
      const th = el('th', { class: cls + (get ? ' sort' : ''), text: label, title: tip ? tip + '. Click to sort.' : null });
      if (get) {
        if (sort && sort.col === i) th.setAttribute('aria-sort', sort.dir > 0 ? 'ascending' : 'descending');
        th.onclick = () => { if (sort && sort.col === i) { if (sort.dir < 0) sorts[id] = { col: i, dir: 1 }; else delete sorts[id]; } else sorts[id] = { col: i, dir: -1 }; draw(); };
      }
      head.append(th);
    });
    const body = el('tbody');
    for (const r of list) {
      const tr = el('tr.link', { tabindex: 0, onclick: () => go('#/s/' + encodeURIComponent(r.ticker)), onkeydown: e => { if (e.key === 'Enter') go('#/s/' + encodeURIComponent(r.ticker)); } });
      const names = el('div', {}, el('.n', { text: r.name || r.ticker, title: r.name || '' }));
      if (r.owned) names.append(el('.o', {}, r.weight != null ? [`${Math.round(r.weight)}%`, el('span.hide-s', { text: ' of your money' })] : 'You own it'));
      else if (r.pending) names.append(el('.o', { text: 'Fetching…' }));
      const stock = el('td', {}, el('.sym', {}, el('span.badge', { text: r.ticker }), names));
      const price = el('td.r', {}, r.price == null ? '—' : money(r.price, r.currency),
        !perf && r.change_pct_day != null ? el('.small', { class: tone(r.change_pct_day), text: pct(r.change_pct_day) }) : null);
      const last = el('td.c', { onclick: e => e.stopPropagation() }, action ? action(r) : el('span.mut', {}, icon('right')));
      if (perf) tr.append(stock, price, ...cols.slice(2, -1).map(c => c[4](r)), last);
      else tr.append(stock, price,
        el('td', {}, sig(r.signal), el('.small', { text: agreement(r.signal, r.confidence_pct) })),
        el('td.c.hide-x2', {}, r.spark && r.spark.length > 1 ? spark(r.spark) : '—'), last);
      body.append(tr);
    }
    wrap.append(el('table', {}, el('thead', {}, head), body));
    wrap.querySelectorAll('td:last-child>span svg').forEach(s => { s.style.width = '16px'; s.style.height = '16px'; });
  };
  draw();
  return wrap;
}
export function addButton(r, after) {
  if (has(r.ticker)) return el('span.chip.good', {}, 'In my list');
  return el('button.btn.sm', { onclick: async e => { e.stopPropagation(); await addStocks([r.ticker]); toast(`${r.ticker} added to your stocks`); if (after) after(); } }, icon('plus'), 'Add');
}
export async function addStocks(tickers) {
  const have = new Set(data.profile.stocks.map(s => s.t));
  const fresh = tickers.map(cleanTicker).filter(t => t && !have.has(t));
  if (!fresh.length) return 0;
  await data.save({ stocks: [...data.profile.stocks, ...fresh.map(t => ({ t }))].slice(0, 60), onboarded: true });
  return fresh.length;
}

// ---------------------------------------------------------------- choosing stocks: starter lists, search, paste
export function picker(chosen, onChange) {
  const box = el('div'), picked = el('.picked'), results = el('.results', { hidden: true }), input = el('input.input', { placeholder: 'Search a company or ticker, like Apple or AAPL', autocomplete: 'off', 'aria-label': 'Search a stock' });
  const packs = el('.packs');
  const set = list => { chosen.splice(0, chosen.length, ...[...new Set(list)].slice(0, 60)); draw(); onChange(chosen); };
  function draw() {
    picked.textContent = '';
    if (!chosen.length) picked.append(el('span.small', { text: 'Nothing chosen yet.' }));
    for (const t of chosen) picked.append(el('span.chip.brand', {}, t, el('button', { 'aria-label': 'Remove ' + t, onclick: () => set(chosen.filter(x => x !== t)) }, '×')));
    packs.querySelectorAll('.pack').forEach(p => p.classList.toggle('on', p._t.every(t => chosen.includes(t))));
  }
  data.market('meta').then(meta => {
    for (const p of (meta && meta.packs) || FALLBACK_PACKS) {
      const b = el('button.pack', { type: 'button', onclick: () => set(b.classList.contains('on') ? chosen.filter(t => !p.tickers.includes(t)) : [...chosen, ...p.tickers]) },
        el('b', { text: p.name }), el('span', { text: p.tickers.slice(0, 3).join(' · ') + (p.tickers.length > 3 ? ` +${p.tickers.length - 3}` : '') }));
      b._t = p.tickers; packs.append(b);
    }
    draw();
  }).catch(() => {});
  let timer;
  input.oninput = () => { clearTimeout(timer); timer = setTimeout(async () => {
    const q = input.value.trim().toUpperCase(); results.textContent = '';
    if (!q) { results.hidden = true; return; }
    const hits = search(await data.symbols(), q);
    const typed = cleanTicker(q);
    if (typed && !hits.some(h => h[0] === typed)) hits.push([typed, 'Add this ticker']);
    for (const [t, name] of hits.slice(0, 8)) results.append(el('button', { type: 'button', onclick: () => { set([...chosen, t]); input.value = ''; results.hidden = true; input.focus(); } },
      el('span.badge', { text: t }), el('span.nm', { text: name }), chosen.includes(t) ? el('span.small', { text: 'chosen' }) : icon('plus')));
    results.querySelectorAll('svg').forEach(s => { s.style.width = '16px'; s.style.height = '16px'; s.style.color = 'var(--muted)'; });
    results.hidden = !hits.length;
  }, 120); };
  input.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); const b = results.querySelector('button'); if (b && !results.hidden) b.click(); } };
  const paste = el('textarea.input', { placeholder: 'Paste here', 'aria-label': 'Paste your list' });
  const pasteBox = el('div', { hidden: true }, el('p.small', { style: { margin: '10px 0 6px' }, text: 'On google.com/finance (or your broker), select the whole page with Ctrl+A, copy with Ctrl+C, and paste it here. We pick out the tickers.' }),
    paste, el('div', { style: { marginTop: '8px' } }, el('button.btn.sm', { type: 'button', onclick: async () => {
      const found = tickersIn(paste.value, await data.symbols());
      if (!found.length) { toast('No tickers found in that text'); return; }
      set([...chosen, ...found]); paste.value = ''; pasteBox.hidden = true; toast(`${found.length} stock${found.length === 1 ? '' : 's'} found`);
    } }, 'Find my stocks')));
  box.append(el('.eyebrow', { text: 'Start with a list', style: { marginBottom: '8px' } }), packs,
    el('.eyebrow', { text: 'Or search', style: { margin: '18px 0 8px' } }), el('div', { style: { position: 'relative' } }, input, results),
    el('button.btn.ghost.sm', { type: 'button', style: { marginTop: '8px', marginLeft: '-8px', color: 'var(--brand)' }, onclick: () => { pasteBox.hidden = !pasteBox.hidden; if (!pasteBox.hidden) paste.focus(); } }, 'Or paste a list from Google Finance or a broker'),
    pasteBox, el('.eyebrow', { text: 'Your stocks', style: { margin: '18px 0 8px' } }), picked);
  draw();
  return box;
}
const FALLBACK_PACKS = [{ name: 'Big Tech', tickers: ['AAPL', 'MSFT', 'NVDA', 'GOOGL', 'AMZN', 'META', 'TSLA'] }];
export function search(symbols, q) {
  const exact = [], starts = [], named = [];
  for (const s of symbols) {
    if (s[0] === q) exact.push(s); else if (s[0].startsWith(q)) starts.push(s); else if (q.length > 1 && s[1].toUpperCase().includes(q)) named.push(s);
    if (starts.length > 40) break;
  }
  named.sort((a, b) => a[1].toUpperCase().indexOf(q) - b[1].toUpperCase().indexOf(q));
  return [...exact, ...starts, ...named].slice(0, 8);
}
export function addModal(after) {
  const chosen = [];
  let save;
  const close = modal('Add stocks', picker(chosen, c => { if (save) save.disabled = !c.length; }), done => {
    save = el('button.btn.primary', { disabled: true, onclick: async () => { save.disabled = true; try { const n = await addStocks(chosen); done(); toast(n ? `${n} stock${n === 1 ? '' : 's'} added` : 'Already in your list'); after(); } catch (e) { toast(friendly(e)); save.disabled = false; } } }, 'Add to my stocks');
    return [el('button.btn', { onclick: done }, 'Cancel'), save];
  });
  return close;
}
export function holdingModal(row, after) {
  const s = data.profile.stocks.find(x => x.t === row.ticker) || { t: row.ticker };
  const shares = el('input.input', { type: 'number', min: 0, step: 'any', inputmode: 'decimal', value: s.shares || '', placeholder: 'Leave empty if you only watch it' });
  const cost = el('input.input', { type: 'number', min: 0, step: 'any', inputmode: 'decimal', value: s.cost || '', placeholder: 'Optional: shows your gain' });
  modal(`${row.ticker}: what you hold`, el('div', { style: { marginTop: '12px' } },
    el('.field', {}, el('label', { text: 'Shares you own' }), shares), el('.field', {}, el('label', { text: `Average price you paid${row.currency ? ' (' + row.currency + ')' : ''}` }), cost),
    el('p.small', { text: 'Only you can see this. It is used to show your value, gain and how much of your portfolio it is.' })),
  done => [el('button.btn.danger', { style: { marginRight: 'auto' }, onclick: async () => { await data.save({ stocks: data.profile.stocks.filter(x => x.t !== row.ticker) }); done(); toast(`${row.ticker} removed`); after(); } }, 'Remove from my stocks'),
    el('button.btn', { onclick: done }, 'Cancel'),
    el('button.btn.primary', { onclick: async () => {
      const next = { t: row.ticker, shares: Number(shares.value) || undefined, cost: Number(cost.value) || undefined };
      await data.save({ stocks: has(row.ticker) ? data.profile.stocks.map(x => x.t === row.ticker ? next : x) : [...data.profile.stocks, next] });
      done(); toast('Saved'); after();
    } }, 'Save')]);
}
export function rowMenu(row, after) {
  const b = el('button.icon-btn', { 'aria-label': `Options for ${row.ticker}`, onclick: e => { e.stopPropagation(); menu(b.parentElement, [
    ['Edit what I hold', 'edit', () => holdingModal(row, after)],
    ['Remove', 'trash', async () => { await data.save({ stocks: data.profile.stocks.filter(x => x.t !== row.ticker) }); toast(`${row.ticker} removed`); after(); }, 'danger']]); } }, icon('more'));
  return b;
}

// ---------------------------------------------------------------- first visit: choose your stocks
export function welcome(root, done) {
  const chosen = data.profile.stocks.map(s => s.t);
  const next = el('button.btn.primary.lg', { disabled: !chosen.length, onclick: async () => {
    next.disabled = true;
    try { await data.save({ stocks: chosen.map(t => data.profile.stocks.find(s => s.t === t) || { t }), onboarded: true }); done(); }
    catch (e) { toast(friendly(e)); next.disabled = false; }
  } }, 'Show my brief');
  const first = (data.profile.name || '').split(' ')[0];
  root.append(el('.onb', {}, el('.row', { style: { marginBottom: '28px' } }, el('a.logo', { href: '#/', style: { padding: 0 } }, logoMark(), el('span', { text: 'Econova' })), el('span.sp'),
      el('span.small', { text: data.profile.email || '' }), el('button.btn.ghost.sm', { onclick: () => data.signOut() }, 'Not you?')),
    el('h1', { text: first ? `Welcome, ${first}. Which stocks do you follow?` : 'Which stocks do you follow?' }),
    el('p.mut', { style: { margin: '6px 0 22px', fontSize: '15px' }, text: 'Pick a list, search, or paste your watchlist. You can change this any time, and add how many shares you own later.' }),
    el('.card', {}, picker(chosen, c => { next.disabled = !c.length; })),
    el('.row', { style: { marginTop: '18px' } }, next, el('span.small', { text: 'Free during the beta. No card needed.' }))));
}

// ---------------------------------------------------------------- ideas
export async function ideas(root, refresh) {
  root.append(el('.head', {}, el('div', {}, el('h1', { text: 'Ideas' }), el('.sub', { text: 'What the experts are saying about stocks beyond your list.' }))));
  const hold = el('div', {}, skeleton(320)); root.append(hold);
  const o = await data.market('overview'); hold.textContent = '';
  if (!o) { hold.append(el('.card.empty', {}, el('h3', { text: 'Nothing here yet' }), 'This fills in after the first videos are read.')); return; }
  const tabs = [['yes', 'Most liked'], ['no', 'Most doubted'], ['discussed', 'Most discussed'], ['split', 'Experts disagree'], ['changed', 'Just changed']];
  let tab = sessionStorage.getItem('md.ideas') || 'yes';
  if (!(o.lists[tab] || []).length) tab = (tabs.find(([k]) => (o.lists[k] || []).length) || tabs[0])[0];   // open on a list that has something
  const seg = el('.seg', { role: 'group', 'aria-label': 'Which ideas' }), card = el('.card.flush');
  if (!o.videos) hold.append(el('.banner', { style: { marginBottom: '14px' } }, 'No videos have been read yet. For now the signals come from Wall Street’s ratings alone; analysts’ calls appear here as the videos are read.'));
  const draw = () => {
    seg.textContent = ''; card.textContent = '';
    for (const [k, label] of tabs) seg.append(el('button', { 'aria-pressed': String(k === tab), onclick: () => { tab = k; sessionStorage.setItem('md.ideas', k); draw(); } }, label, el('span.mut', { text: ' ' + (o.lists[k] || []).length })));
    const rows = (o.lists[tab] || []).map(t => o.rows[t]).filter(Boolean);
    if (!rows.length) card.append(el('.empty', { text: tab === 'changed' ? 'No signal changed in the last week.' : 'Nothing in this list right now.' }));
    else card.append(stockTable('ideas-' + tab, rows, r => addButton(r, draw)));
  };
  hold.append(el('.grid.g4', { style: { marginBottom: '14px' } },
    tile('Videos read', o.videos, `${o.channels} channel${o.channels === 1 ? '' : 's'}, last 30 days`),
    tile('Analyst mood', o.mood_pct == null ? '—' : o.mood_pct + '% positive', `${o.views.bullish} positive, ${o.views.bearish} negative calls`, o.mood_pct == null ? '' : o.mood_pct >= 50 ? 'up' : 'down'),
    tile('Positive calls that beat the market', o.scorecard.bullish.hit_pct == null ? '—' : o.scorecard.bullish.hit_pct + '%', o.scorecard.bullish.scored ? `${o.scorecard.bullish.right} of ${o.scorecard.bullish.scored} scored calls` : 'Scored after 3 trading days'),
    tile('Negative calls that proved right', o.scorecard.bearish.hit_pct == null ? '—' : o.scorecard.bearish.hit_pct + '%', o.scorecard.bearish.scored ? `${o.scorecard.bearish.right} of ${o.scorecard.bearish.scored} scored calls` : 'Scored after 3 trading days')),
    el('.row', { style: { marginBottom: '12px' } }, seg), card);
  if (o.top_calls && o.top_calls.length) hold.append(el('.card', { style: { marginTop: '14px' } }, el('h2', { text: 'Fresh positive calls from the best-rated analysts' }),
    el('.list', {}, o.top_calls.map(c => el('div', { style: { alignItems: 'center' } }, el('span.when', { text: day(c.day) }), el('a.badge', { href: '#/s/' + encodeURIComponent(c.ticker), text: c.ticker }),
      el('.body', {}, el('a', { href: '#/a/' + encodeURIComponent(c.analyst), style: { fontWeight: 600 }, text: c.analyst }), ' ', stars(c.stars), el('.small', { text: c.reason })),
      sig(c.signal), el('a.icon-btn', { href: c.link, target: '_blank', rel: 'noopener', title: 'Watch this moment', 'aria-label': 'Watch this moment' }, icon('play')))))));
  if (o.themes && o.themes.length) hold.append(el('.card', { style: { marginTop: '14px' } }, el('h2', { text: "Today's themes" }), o.themes.map(t => el('.theme', {}, el('b', { text: t.theme }), el('span', { text: t.detail })))));
  draw();
}
export const tile = (k, v, s, cls) => el('.card.tile', {}, el('.k', { text: k }), el('.v', { class: cls || '', text: v }), el('.s', { text: s || '' }));

// ---------------------------------------------------------------- analysts
// What a call did to the analyst's view of the stock, against their call before it
export const ACTION = { upgraded: ['Upgraded', 'up'], downgraded: ['Downgraded', 'down'], reiterated: ['Reiterated', 'mut'], new: ['New', 'mut'] };
const action = a => ACTION[a] ? el('span.act', { class: 'act ' + ACTION[a][1], text: ACTION[a][0] }) : null;
function outcome(o, said, checked) {
  if (!o && checked === false) return el('span.small', { text: 'not scored', title: 'Read before Econova began separating opinions from news, so it does not count towards anyone\u2019s record' });
  if (!o) {
    const when = said ? new Date(new Date(said + 'T12:00:00').getTime() + 91 * 86400000).toISOString().slice(0, 10) : null;
    return el('span.small', { text: when ? `judged ${day(when)}` : 'too early', title: 'A call is judged three months after it is made, against the S&P 500' });
  }
  return el('span', { class: o.right ? 'up' : 'down', title: `Stock ${pct(o.stock_pct)}, S&P 500 ${pct(o.sp500_pct)} since the call`, text: `${o.right ? 'Right' : 'Wrong'} · ${o.edge > 0 ? '+' : ''}${o.edge} pts` });
}
export function callsTable(calls, withStock) {
  const body = el('tbody');
  for (const c of calls) {
    body.append(el('tr', {}, el('td', { class: 'small', style: { whiteSpace: 'nowrap' }, text: day(c.day) }),
      withStock ? el('td', {}, el('a.badge', { href: '#/s/' + encodeURIComponent(c.ticker), text: c.ticker })) :
        el('td', {}, c.analyst ? el('a', { href: '#/a/' + encodeURIComponent(c.analyst), style: { fontWeight: 600 }, text: c.analyst }) : el('span', { text: c.channel }), c.analyst_stars != null ? el('div', {}, stars(c.analyst_stars)) : null),
      el('td', {}, el('span.pill.' + c.view, { text: callWord(c.view) }), c.action ? el('div', {}, action(c.action)) : null), el('td.hide-s', { style: { maxWidth: '380px' }, text: c.reason || '' }),
      el('td.r', {}, outcome(c.outcome, c.day, c.checked)),
      el('td.c', {}, el('a.icon-btn', { href: c.link, target: '_blank', rel: 'noopener', title: 'Watch this moment', 'aria-label': 'Watch this moment' }, icon('play')))));
  }
  return el('.scroll', {}, el('table', {}, el('thead', {}, el('tr', {}, el('th', { text: 'Date' }), el('th', { text: withStock ? 'Stock' : 'Analyst' }), el('th', { text: 'Call' }),
    el('th.hide-s', { text: 'Reason' }), el('th.r', { text: 'Result vs S&P 500' }), el('th.c', { text: 'Video' }))), body));
}
export async function analysts(root) {
  root.append(el('.head', {}, el('div', {}, el('h1', { text: 'Experts' }), el('.sub', { text: 'Who makes the calls on air, and how often they have been right. Each call is judged three months after it is made, against the S&P 500.' }))));
  const hold = el('div', {}, skeleton(360)); root.append(hold);
  const a = await data.market('analysts'); hold.textContent = '';
  if (!a || !a.rows.length) { hold.append(el('.card.empty', {}, el('h3', { text: 'No analysts yet' }), 'This fills in after the first videos are read.')); return; }
  const body = el('tbody');
  a.rows.forEach((r, i) => body.append(el('tr.link', { tabindex: 0, onclick: () => go('#/a/' + encodeURIComponent(r.analyst)), onkeydown: e => { if (e.key === 'Enter') go('#/a/' + encodeURIComponent(r.analyst)); } },
    el('td.c.mut.hide-s', { text: i + 1 }),
    el('td', {}, el('div', { style: { fontWeight: 700 } }, r.analyst, data.follows(r.analyst) ? el('span.chip.info', { style: { marginLeft: '6px' }, text: 'Following' }) : null), el('.small', { text: r.role || '' })),
    el('td', {}, stars(r.stars) || el('span.small', { text: 'Not rated yet', title: 'Needs at least 3 calls old enough to judge' })),
    el('td.r', {}, r.scored ? el('b', { text: r.hit_pct + '%' }) : '—'),
    el('td.r.hide-s', { class: tone(r.edge), text: r.edge == null ? '—' : `${r.edge > 0 ? '+' : ''}${r.edge} pts` }),
    el('td.hide-m', {}, r.stocks.slice(0, 4).map(t => el('span.badge', { style: { marginRight: '4px' }, text: t }))))));
  hold.append(el('.card.flush', {}, el('.scroll', {}, el('table', {}, el('thead', {}, el('tr', {}, el('th.c.hide-s', { text: '#' }), el('th', { text: 'Analyst' }), el('th', { text: 'Rating' }),
    el('th.r', { text: 'Calls right' }), el('th.r.hide-s', { text: 'Beat the market by', title: 'On average, in percentage points, judged three months after each call' }), el('th.hide-m', { text: 'Talks about' }))), body))),
  el('p.small', { style: { marginTop: '10px' }, text: 'A call is right when the stock then did better than the S&P 500 (positive) or worse (negative), judged three months after the video. The rating needs 3 judged calls. Open an expert to follow them.' }));
  const rec = await data.market('record').catch(() => null);
  if (rec && rec.shows && rec.shows.length) hold.append(showsCard(rec.shows));
}

// Which shows' guests are right most often: is it worth watching?
export function showsCard(shows) {
  const body = el('tbody');
  for (const r of shows) body.append(el('tr', {}, el('td', {}, el('b', { text: r.channel })),
    el('td.r', {}, r.scored ? el('b', { text: r.hit_pct + '%' }) : '—'),
    el('td.r', { class: tone(r.edge), text: r.edge == null ? '—' : `${r.edge > 0 ? '+' : ''}${r.edge} pts` })));
  return el('.card.flush.shows', { style: { marginTop: '14px' } }, el('h2', { style: { padding: '16px 20px 0' }, text: 'Shows: whose guests are right most often' }),
    el('.scroll', {}, el('table', {}, el('thead', {}, el('tr', {}, el('th', { text: 'Show' }), el('th.r', { text: 'Calls right' }), el('th.r', { text: 'Beat the market by' }))), body)),
    el('p.small', { style: { padding: '0 20px 16px' }, text: 'Calls made on the show in the last year, judged the same way as the experts’ calls. A show with fewer than 5 scored calls is listed last.' }));
}
export async function analyst(root, name) {
  root.append(el('a.crumb', { href: '#/analysts' }, icon('left'), 'Experts'));
  const hold = el('div', {}, skeleton(300)); root.append(hold);
  const a = await data.market('analysts'), r = a && a.rows.find(x => x.analyst === name); hold.textContent = '';
  if (!r) { hold.append(el('.card.empty', {}, el('h3', { text: name }), 'No recent calls from this analyst.')); return; }
  const followBtn = el('span.follow');
  const drawFollow = () => followBtn.replaceChildren(data.example || !data.profile ? el('span') : data.follows(r.analyst)
    ? el('button.btn', { onclick: async () => { await data.follow(r.analyst, false); toast(`You no longer follow ${r.analyst}`); drawFollow(); } }, icon('check'), 'Following')
    : el('button.btn.primary', { onclick: async () => { await data.follow(r.analyst, true); toast(`Following ${r.analyst}: their new calls show on Today and in your emails`); drawFollow(); } }, icon('plus'), 'Follow'));
  drawFollow();
  hold.append(el('.head', {}, el('div', {}, el('h1', {}, r.analyst, ' ', stars(r.stars)), el('.sub', { text: (r.role || 'Analyst') + (r.rank ? ` · #${r.rank} of ${r.of} rated experts` : '') })), el('.sp'), followBtn),
    el('.grid.g4', { style: { marginBottom: '14px' } }, tile('Calls right', r.scored ? r.hit_pct + '%' : '—', r.scored ? `${r.right} of ${r.scored} scored calls` : 'Not enough scored calls yet'),
      tile('Average vs S&P 500', r.edge == null ? '—' : `${r.edge > 0 ? '+' : ''}${r.edge} pts`, 'per call, since it was made', tone(r.edge)),
      tile('Talks about', r.stocks.slice(0, 3).join(', ') || '—', 'most often')),
    (r.coverage || []).length ? coverageCard(r.coverage) : null,
    el('.card.flush', { style: { marginTop: '14px' } }, el('h2', { style: { padding: '16px 20px 0' }, text: 'Latest calls' }), callsTable(r.recent, true)));
}
// An analyst's stocks: the latest call on each, and how their calls on it turned out
function coverageCard(rows) {
  const body = el('tbody');
  for (const x of rows) body.append(el('tr.link', { tabindex: 0, onclick: () => go('#/s/' + encodeURIComponent(x.ticker)) },
    el('td', {}, el('span.badge', { text: x.ticker })), el('td', {}, el('span.pill.' + x.view, { text: callWord(x.view) }), ' ', action(x.action)),
    el('td.small', { style: { whiteSpace: 'nowrap' }, text: day(x.day) }), el('td.r.hide-s', { text: x.calls }),
    el('td.r', {}, x.scored ? el('b', { text: x.hit_pct + '%' }) : '—', x.scored ? el('.small', { text: `${x.right} of ${x.scored}` }) : null),
    el('td.r', { class: tone(x.edge), text: x.edge == null ? '—' : `${x.edge > 0 ? '+' : ''}${x.edge} pts` })));
  return el('.card.flush.coverage', {}, el('h2', { style: { padding: '16px 20px 0' }, text: 'Stocks covered' }),
    el('.scroll', {}, el('table', {}, el('thead', {}, el('tr', {}, el('th', { text: 'Stock' }), el('th', { text: 'Latest call' }), el('th', { text: 'Date' }),
      el('th.r.hide-s', { text: 'Calls' }), el('th.r', { text: 'Right on it' }), el('th.r', { text: 'Avg vs S&P 500' }))), body)));
}

// ---------------------------------------------------------------- calendar and videos
export async function calendar(root) {
  root.append(el('.head', {}, el('div', {}, el('h1', { text: 'Calendar' }), el('.sub', { text: 'Earnings dates, market events and the latest videos read.' }))));
  const hold = el('div', {}, skeleton(300)); root.append(hold);
  const [cal, vids, odds] = await Promise.all([data.market('calendar'), data.market('videos'), data.market('odds').catch(() => null)]); hold.textContent = '';
  const oc = oddsCard(odds);
  if (oc) { oc.style.marginBottom = '14px'; hold.append(oc); }
  const mine = new Set((data.profile.stocks || []).map(s => s.t));
  let all = sessionStorage.getItem('md.cal') === 'all';
  const earn = el('.list');
  const draw = () => {
    earn.textContent = '';
    const rows = ((cal && cal.earnings) || []).filter(e => all || mine.has(e.ticker)).slice(0, 40);
    if (!rows.length) earn.append(el('p.small', { text: all ? 'No earnings dates known yet.' : 'No earnings in the next six weeks for your stocks.' }));
    for (const e of rows) earn.append(el('a', { href: '#/s/' + encodeURIComponent(e.ticker), style: { color: 'inherit', alignItems: 'center' } },
      el('span.when', { text: day(e.date) }), el('span.badge', { text: e.ticker }), el('span.body', { style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, text: e.name || '' }),
      el('span.small', { text: e.days === 0 ? 'today' : e.days === 1 ? 'tomorrow' : `in ${e.days} days` }), sig(e.signal)));
  };
  const seg = el('.seg', {}, ...[['mine', 'My stocks'], ['all', 'All covered']].map(([k, label]) => { const b = el('button', { 'aria-pressed': String((k === 'all') === all), onclick: () => { all = k === 'all'; sessionStorage.setItem('md.cal', k); seg.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b))); draw(); } }, label); return b; }));
  draw();
  const events = el('.list');
  if (!cal || !cal.events.length) events.append(el('p.small', { text: 'No dated events were mentioned in the videos.' }));
  for (const e of (cal && cal.events) || []) events.append(el('div', {}, el('span.when', { text: e.date ? day(e.date) : (e.when || 'Soon') }), el('a.body', { href: e.link, target: '_blank', rel: 'noopener', text: e.event })));
  const videos = el('.list');
  if (!vids || !vids.rows.length) videos.append(el('p.small', { text: 'No videos read yet.' }));
  for (const v of ((vids && vids.rows) || []).slice(0, 25)) videos.append(el('div', {}, el('span.when', { text: day(v.day) }),
    el('.body', {}, el('a', { href: v.link, target: '_blank', rel: 'noopener', style: { fontWeight: 600 }, text: v.title }), el('.small', { text: [v.channel, ...(v.speakers || [])].join(' · ') }),
      el('div', { style: { marginTop: '4px', display: 'flex', gap: '4px', flexWrap: 'wrap' } }, (v.stocks || []).map(s => el('a.chip.' + (s.view === 'bullish' ? 'good' : s.view === 'bearish' ? 'bad' : 'info'), { href: '#/s/' + encodeURIComponent(s.ticker), text: s.ticker }))))));
  hold.append(el('.grid.g2', {}, el('.card', {}, el('h2', {}, 'Earnings', el('span.sp'), seg), earn), el('.card', {}, el('h2', { text: 'Market events' }), events)),
    el('.card', { style: { marginTop: '14px' } }, el('h2', { text: 'Latest videos read' }), videos));
}

// ---------------------------------------------------------------- how to read it
const WORDS = [
  ['Experts: Positive / Mixed / Negative', 'Where the experts\u2019 views on a stock add up. POSITIVE: they clearly favour it. NEGATIVE: they are clearly against it. MIXED: they disagree. A dash means nobody has given a view yet. It describes what the experts think, the same for everyone; it is not a recommendation to you and does not know your finances.'],
  ['Strength', 'How one-sided the views are, and how much stands behind them. It is not the chance of being right.'],
  ['How calls are counted', 'Each expert counts once, with their latest view. Newer views and experts with a better record count for more. Wall Street\u2019s rating is added, where a plain Buy is only a mild plus.'],
  ['Positive, negative', 'A positive view expects the stock to rise; a negative view expects it to fall. Finance shows, and our emails for now, call these bullish and bearish.'],
  ['Expert rating (stars)', 'How an expert\u2019s past calls did: how often they were right, and by how much they beat the market. It needs 3 calls old enough to judge (three months). A call counts more toward the signal when it comes from a well-rated expert.'],
  ['Right or wrong, vs S&P 500', 'Calls are judged on the long term only: three months after the call (and for up to a year), the stock\u2019s move is compared with the S&P 500\u2019s over the same days (an index of 500 large US companies: the usual yardstick for "the market"). A positive call is right when the stock did better; a negative call, when it did worse. "+4 pts" means the call was right by 4 percentage points.'],
  ['Wall Street rating', 'The consensus of professional analysts at banks and brokers, from TipRanks: Strong Buy, Moderate Buy, Hold, Moderate Sell or Strong Sell.'],
  ['Price target', 'The price those analysts expect in about 12 months. "+18%" means 18% above today\u2019s price.'],
  ['Smart Score', 'TipRanks\u2019 own 1 to 10 score from eight factors. 8 and above is good; 3 and below is poor.'],
  ['52-week range', 'Where today\u2019s price sits between the lowest and the highest price of the past year.'],
  ['P/E', 'Price divided by a year\u2019s profit per share. Higher usually means more growth is expected.'],
  ['Market cap', 'What the whole company is worth at today\u2019s share price.'],
  ['Dividend yield', 'The yearly dividend as a share of the price. 2% means 2 back each year for every 100 invested, on top of any price change.'],
  ['Earnings', 'The day a company reports its results, four times a year. The price often moves a lot that day.'],
  ['Track record', 'How Econova\u2019s own signal has done: when it said Positive, did the stock then beat the S&P 500 over the next three months? Replayed over the months of videos already read, and followed live since the rules last changed.'],
  ['Shows', 'Each channel\u2019s calls, scored the same way as the analysts\u2019: whose guests are right most often.'],
  ['Upgraded, downgraded, reiterated', 'What a call did to the analyst\u2019s view of the stock, against their call before it: more positive (upgraded), more negative (downgraded), the same (reiterated), or their first call on it we know of (new).'],
  ['Who has been right about a stock', 'On each stock page: every expert who called it in the last year, ranked by how their calls on that stock turned out. Their stars are their record on every stock, so a lucky streak on one stock is seen next to the whole record.'],
  ['Following', 'Follow an analyst from their page. Their new calls show on Today and in your daily email, on any stock.'],
];
export const WHY = [
  ['Google Finance', 'Tells you the price and the news. Not which of the people talking about a stock to believe.'],
  ['TipRanks', 'Rates Wall Street analysts on their written reports. Not what is said on finance TV and YouTube, where most investors actually listen.'],
  ['An AI assistant (Claude, ChatGPT)', 'Answers when you ask, from what it can find. It keeps no record of who said what on air, or of who turned out right.'],
  ['Econova', 'Listens to videos from finance shows, keeps the stock calls with who made them, judges each months later against the market, and shows where those experts stand on your stocks.']];
const FAQ = [
  ['What is Econova?', 'Econova keeps score of what market experts say on TV and YouTube. It notes who gave a view on which stock, checks months later how that turned out against the market, and shows where those experts stand on your stocks. Expert records are still being collected.'],
  ['Where do the signals come from?', 'Every day we go through a selection of new videos from a few finance channels and note the calls analysts make on stocks, with the reason and the moment it was said. We add Wall Street\u2019s rating from TipRanks and the price. Code, not opinion, turns that into the signal, and the same rules apply to every stock.'],
  ['How fresh is it?', 'Videos are read through the day. Prices are daily closing prices. Wall Street\u2019s ratings are refreshed every few days, the stocks in people\u2019s lists first. The side menu shows when the last update ran.'],
  ['Why does my stock say "Fetching\u2026" or show a dash?', 'A stock nobody followed before is picked up within the hour. A dash under Experts means no analyst has made a call on it lately and there is no Wall Street rating yet; smaller and non-US companies are covered less.'],
  ['Why not just use Google Finance, TipRanks or an AI assistant?', 'They answer different questions. Google Finance shows the price and news; TipRanks rates Wall Street\u2019s written research; an AI assistant answers what you ask. Econova keeps score of what named people say about stocks on finance TV and YouTube, and judges each call months later against the market, so that in time you can see who has been worth listening to.'],
  ['Is this financial advice?', 'No. It describes what market experts said and how they have done, for everyone alike. It never tells you to buy or sell. Analysts are often wrong, and the reading of videos is automatic and can mishear. Use it to decide what to look at, then make your own decision or talk to a licensed adviser.'],
  ['What is the practice portfolio?', 'Pretend money ($10,000) to try your ideas at real prices before you risk your own. Nothing real is bought or sold. It shows how your picks do against simply holding the S&P 500.'],
  ['What is "What the money says"?', 'Odds from prediction markets (Kalshi, a US exchange regulated by the CFTC), where people bet real money on events like the Fed\u2019s next decision. A second opinion next to the experts on TV; it can be wrong too.'],
  ['Can my AI assistant use Econova?', 'Soon. We are building a connection so that an assistant like Claude or ChatGPT can read Econova\u2019s evidence when you ask it about your stocks. It only reads; it never trades.'],
  ['What do you know about me?', 'Your Google name and email, your list, and the shares and prices you choose to type. Nothing else, and it is never sold. You can download or delete it under Account.'],
];
export function help(root) {
  const channels = el('p.small', { text: 'CNBC Television, Bloomberg Television, Yahoo Finance, Schwab Network, Fox Business and TheStreet.' });
  data.market('meta').then(m => { if (m && (m.channels || []).length) channels.textContent = m.channels.join(', ') + '.'; }).catch(() => {});
  root.append(el('.head', {}, el('div', {}, el('h1', { text: 'How it works' }), el('.sub', { text: 'Why Econova, where its views come from, and what every word means.' }))),
    el('.card.why', {}, el('h2', { text: 'Why Econova, when there is Google Finance, TipRanks and AI?' }),
      el('.why-g', {}, WHY.map(([who, what], i) => el('div', { class: i === WHY.length - 1 ? 'us' : '' }, el('b', { text: who }), el('p', { text: what }))))),
    el('.card', { style: { marginTop: '14px' } }, el('h2', { text: 'The shows we watch' }), channels,
      el('p.small', { style: { marginTop: '6px' }, text: 'New videos are read every hour. Each call is kept with the expert, the stock, the view, the reason and the moment, and judged three months later against the S&P 500.' })),
    el('h2.more', { style: { marginTop: '22px' }, text: 'Questions' }), el('.folds', {}, FAQ.map(([q, a]) => fold(q, '', el('p', { text: a })))),
    el('h2.more', { style: { marginTop: '22px' }, text: 'The words' }), el('.folds', {}, WORDS.map(([w, d]) => fold(w, '', el('p', { text: d })))));
}

// ---------------------------------------------------------------- more: everything beyond the four main pages, by what it is for
export function more(root) {
  const group = (title, items) => el('section.more-s', {}, el('h2', { text: title }), el('.card.links', {}, items.map(([href, ic, name, text]) =>
    el('a.toolc', { href }, icon(ic), el('span', {}, el('b', { text: name }), el('span', { text })), el('span.go', {}, icon('right'))))));
  root.append(el('.head', {}, el('div', {}, el('h1', { text: 'More' }), el('.sub', { text: 'For when you have more than a minute.' }))), el('.more-g', {},
    data.preview ? group('Team preview', [['#/advice', 'check', 'Recommendations', 'What we would do with every stock'], ['#/follow', 'trophy', 'If you had followed the experts', 'What $10,000 of pretend money would have become']]) : null,
    group('Look around', [['#/ideas', 'bulb', 'Ideas', 'What experts like, doubt and disagree on, beyond your list'], ['#/calendar', 'cal', 'Calendar', 'Company results, market events and the latest videos']]),
    group('Try it without risk', [['#/practice', 'wallet', 'Practice portfolio', '$10,000 of pretend money at real prices'], ['#/whatif', 'rewind', 'Time machine', 'What if you had invested years ago?']]),
    group('Who to believe', [['#/analysts', 'users', 'Experts', 'Who gives the opinions, and how often they have been right'], ['#/record', 'trophy', 'Track record', 'How often Econova itself has been right, misses included']]),
    group('Help', [['#/help', 'info', 'How it works', 'Where the opinions come from, and what the words mean'], ['#/account', 'user', 'Account', 'Your emails, your data, light or dark']])));
}
export function setTheme(t) {
  if (t) { document.documentElement.dataset.theme = t; localStorage.setItem('md.theme', t); }
  else { delete document.documentElement.dataset.theme; localStorage.removeItem('md.theme'); }
}

// ---------------------------------------------------------------- how the engine is doing (for whoever runs the service)
export async function status(root) {
  root.append(el('.head', {}, el('div', {}, el('h1', { text: 'Service status' }), el('.sub', { text: 'How the last run of the engine went.' }))));
  const s = await data.market('status');
  if (!s) { root.append(el('.card.empty', {}, el('h3', { text: 'The engine has not run yet' }), 'It runs every hour once it is set up.')); return; }
  const tr = s.tipranks || {};
  root.append(el('.grid.g4', {}, tile('Last run', new Date(s.last_run).toLocaleString(), s.ok ? 'Finished without errors' : 'Finished with errors', s.ok ? 'up' : 'down'),
    tile('Videos read today', s.videos_today, `${s.videos_kept} kept, up to a year old`), tile('Stocks covered', s.stocks, `prices as of ${day(s.prices_as_of)}`),
    tile('TipRanks calls left', tr.remaining == null ? '—' : tr.remaining, tr.limit ? `of ${tr.limit} this month · ${tr.today || 0} used today` : 'No key, or not read yet')),
    el('.grid.g4', { style: { marginTop: '14px' } }, pastTile(s.past_videos),
      tile('Analyst ratings', s.analyst_stocks == null ? '—' : s.analyst_stocks, 'stocks whose named analysts are being collected')),
    el('.card', { style: { marginTop: '14px' } }, el('h2', { text: 'Problems in the last run' }), s.errors && s.errors.length ? el('.list', {}, s.errors.map(e => el('div', {}, el('span.body', { text: e })))) : el('p.small', { text: 'None.' })),
    el('.grid.g4', { style: { marginTop: '14px' } }, tile('Members', s.users, 'with an account'),
      tile('Active this week', s.active ? s.active.week : '—', s.active ? `${s.active.today} today · ${s.active.month} this month` : 'Counted from the next run'),
      tile('Using the features', s.following == null ? '—' : `${s.following} follow`, s.practising == null ? '' : `${s.practising} practising`),
      tile('Asking to join', s.waitlist == null ? '—' : s.waitlist, 'requests for an invitation')));
}

// older videos, read a few a day: how far back it has got
function pastTile(p) {
  if (!p) return tile('Past videos', '—', 'Shown from the next run');
  if (!p.on) return tile('Past videos', 'Off', 'Add the YOUTUBE_API_KEY secret to start');
  return tile('Past videos', p.back_to ? day(p.back_to) : 'Starting', `read back to this day · aiming for ${day(p.goal)}`);
}

// ---------------------------------------------------------------- account
export function account(root, refresh) {
  const p = data.profile, u = data.user;
  root.append(el('.head', {}, el('div', {}, el('h1', { text: 'Account' }), el('.sub', { text: 'Your emails and your data.' }))));
  if (data.example) { root.append(el('.card.empty', {}, el('h3', { text: 'This is the example' }), 'Sign in to save your stocks and get your emails.', el('div', {}, el('button.btn.primary', { onclick: () => data.signIn().catch(e => toast(e.message)) }, 'Continue with Google')))); return; }
  const save = async patch => { try { await data.save({ prefs: { ...data.profile.prefs, ...patch } }); toast('Saved'); } catch (e) { toast(friendly(e)); } };
  const daily = [['every', 'Every weekday', 'A short table of your stocks after the US market closes.'], ['changes', 'Only when something changes', 'Nothing unless one of your stocks turns Positive, Negative or Mixed, or an analyst you follow makes a call.'], ['off', 'Never', 'No daily email.']];
  root.append(el('.grid.g2', {},
    el('.card', {}, el('h2', { text: 'Profile' }), el('.row', {}, u.photoURL ? el('img.avatar', { src: u.photoURL, alt: '', referrerpolicy: 'no-referrer', style: { width: '44px', height: '44px' } }) : el('.avatar', { style: { width: '44px', height: '44px' }, text: (p.name || p.email || '?')[0].toUpperCase() }),
      el('div', {}, el('b', { text: p.name || 'You' }), el('.small', { text: p.email }))),
      el('p.small', { style: { margin: '14px 0' }, text: `${p.stocks.length} stock${p.stocks.length === 1 ? '' : 's'} in your list. Free during the beta.` }),
      el('.eyebrow', { text: 'Appearance', style: { marginBottom: '8px' } }),
      (() => { const now = localStorage.getItem('md.theme') || ''; const seg = el('.seg', { style: { marginBottom: '16px' } });
        for (const [k, label] of [['', 'Match my device'], ['light', 'Light'], ['dark', 'Dark']]) seg.append(el('button', { 'aria-pressed': String(k === now), onclick: e => { setTheme(k); seg.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget))); } }, label));
        return seg; })(),
      el('.row', { style: { flexWrap: 'wrap' } }, el('button.btn', { onclick: () => feedbackModal() }, icon('chat'), 'Send feedback'), el('button.btn', { onclick: () => data.signOut() }, icon('out'), 'Sign out'))),
    el('.card', {}, el('h2', { text: 'Emails' }), el('p.small', { style: { marginBottom: '12px' }, text: `Sent to ${p.email}. Nothing else to set up.` }),
      el('.eyebrow', { text: 'Daily brief', style: { marginBottom: '8px' } }),
      daily.map(([k, label, hint]) => el('label.opt', {}, el('input', { type: 'radio', name: 'daily', checked: (p.prefs.daily || 'every') === k, onchange: () => save({ daily: k }) }), el('div', {}, el('b', { text: label }), el('span', { text: hint })))),
      el('label.switch', { style: { marginTop: '14px' } }, el('input', { type: 'checkbox', checked: p.prefs.weekly !== false, onchange: e => save({ weekly: e.target.checked }) }), el('div', {}, el('b', { text: 'Weekly summary' }), el('.small', { text: 'Every Saturday: the week on your stocks.' })))),
    el('.card', {}, el('h2', { text: 'Your data' }), el('p.small', { style: { marginBottom: '12px' }, text: 'We keep your email, your list of stocks, the shares and prices you typed, the analysts you follow, and your email choices. Nothing else.' }),
      el('.row', { style: { flexWrap: 'wrap' } }, el('button.btn', { onclick: () => {
        const blob = new Blob([JSON.stringify({ email: p.email, name: p.name, stocks: p.stocks, follows: p.follows || [], emails: p.prefs, created: p.created }, null, 2)], { type: 'application/json' });
        const a = el('a', { href: URL.createObjectURL(blob), download: 'econova-my-data.json' }); a.click(); URL.revokeObjectURL(a.href);
      } }, 'Download my data'), el('button.btn.danger', { onclick: () => modal('Delete your account?', el('p', { style: { marginTop: '8px' }, text: 'Your list, your holdings and your email choices are deleted now and cannot be brought back. The emails stop.' }),
        done => [el('button.btn', { onclick: done }, 'Keep my account'), el('button.btn.danger', { onclick: async () => { try { await data.deleteAccount(); done(); } catch (e) { toast(friendly(e)); } } }, 'Delete everything')]) }, 'Delete my account'))),
    el('.card', {}, el('h2', { text: 'How the signals work' }),
      el('p.small', { style: { lineHeight: 1.6 }, text: 'We read new videos from the finance channels every day and note analysts’ calls on stocks. A stock is Positive when the calls and Wall Street’s rating clearly favour it, Negative when they are clearly against it, and Mixed when they disagree. Each analyst gets one vote (their latest call), recent calls count most, and a call counts more from an analyst whose past calls beat the market. Strength (5% to 95%, not the chance of being right) is mostly how one-sided the views are, then how many there are and how earlier calls on that stock turned out.' }),
      el('p.small', { style: { marginTop: '10px', lineHeight: 1.6 }, text: 'Econova describes what market experts said and how they have done. It is not personal financial advice, and experts are often wrong. For decisions that matter, talk to a licensed adviser.' }),
      el('p.small', { style: { marginTop: '10px' } }, el('a', { href: '#/help', text: 'How it works, in full' }), ' · ', el('a', { href: '#/record', text: 'Track record' }), ' · ', el('a', { href: '/privacy.html', text: 'Privacy' }), ' · ', el('a', { href: '/terms.html', text: 'Terms' }), ' · ', el('a', { href: '#/status', text: 'Service status' })))));
}

// ---------------------------------------------------------------- the feedback box (members, during the beta)
export function feedbackModal() {
  if (!data.user || data.example) { toast('Sign in to send feedback'); return; }
  const text = el('textarea.input', { rows: 6, maxlength: 2000, placeholder: 'What is confusing, missing or wrong? What would make you open Econova every day?' });
  modal('Send feedback', el('div', { style: { marginTop: '10px' } }, text,
    el('p.small', { style: { marginTop: '8px' }, text: 'It goes straight to the team, with your email so we can reply. Thank you: the beta is shaped by these notes.' })),
  done => {
    const send = el('button.btn.primary', { onclick: async () => {
      if (!text.value.trim()) { text.focus(); return; }
      send.disabled = true;
      try { await data.feedback(text.value.trim(), location.hash || '#/'); done(); toast('Thank you. Your note is on its way to the team.'); }
      catch (e) { send.disabled = false; toast(friendly(e)); }
    } }, 'Send');
    return [el('button.btn', { onclick: done }, 'Cancel'), send];
  });
}

// ---------------------------------------------------------------- Econova's own track record
// Every figure here reads the same way: above zero means the signal was right (a Negative call is right when the stock
// trails the market, so its figure is turned round). Signals are judged three months after they are given.
const pts = x => x == null ? '—' : `${x > 0 ? '+' : ''}${x} pts`;
const favour = (s, signal) => s.favour != null ? s.favour : s.excess == null ? null : Math.round((signal === 'no' ? -s.excess : s.excess) * 10) / 10;
export async function record(root) {
  root.append(el('.head', {}, el('div', {}, el('h1', { text: 'Track record' }),
    el('.sub', { text: 'When Econova said Positive or Negative, was it right? Each signal is judged three months later, against the S&P 500. Misses included.' }))));
  const hold = el('div', {}, skeleton(360)); root.append(hold);
  const r = await data.market('record'); hold.textContent = '';
  if (!r) { hold.append(el('.card.empty', {}, el('h3', { text: 'No record yet' }), 'This fills in after the next update.')); return; }
  const rp = r.replay || {}, y = rp.yes || {}, n = rp.no || {}, lv = r.live || {}, all = r.calls || {};
  const cb = all.bullish || {}, cr = all.bearish || {};
  const callsRight = (cb.scored || 0) + (cr.scored || 0) ? Math.round(100 * ((cb.right || 0) + (cr.right || 0)) / ((cb.scored || 0) + (cr.scored || 0))) : null;
  const checks = (rp.checks || []).slice().reverse();
  if (!checks.length) hold.append(el('.banner', { style: { marginBottom: '14px' } }, 'The first results arrive three months after the first calls were read: until then there is nothing fair to judge.'));
  hold.append(el('.grid.g4', {},
    tile('Positive signals right', y.hit_pct == null ? '—' : y.hit_pct + '%', y.n ? 'beat the S&P 500 over the next three months' : 'Not enough history yet', y.hit_pct == null ? '' : y.hit_pct >= 50 ? 'up' : 'down'),
    tile('Negative signals right', n.hit_pct == null ? '—' : n.hit_pct + '%', n.n ? 'trailed the S&P 500 over the next three months' : 'Not enough history yet', n.hit_pct == null ? '' : n.hit_pct >= 50 ? 'up' : 'down'),
    tile('Expert calls right', callsRight == null ? '—' : callsRight + '%', callsRight == null ? 'None old enough to judge yet' : 'of every expert call, judged three months later', callsRight == null ? '' : callsRight >= 50 ? 'up' : 'down')));

  // what $10,000 would have become
  const g = rp.growth;
  if (g) hold.append(el('.card.growth', { style: { marginTop: '14px' } }, el('h2', { text: 'What $10,000 would have become' }),
    el('.grid.g2', { style: { gap: '8px 28px' } },
      el('div', {}, el('.small', { text: 'Following the Positive signals' }), el('.big', { class: tone(g.value - g.start), text: money(g.value, 'USD') }), el('span', { class: tone(g.value - g.start), text: pct((g.value / g.start - 1) * 100) })),
      el('div', {}, el('.small', { text: 'Left in the S&P 500' }), el('.big', { class: tone(g.sp500 - g.start), text: money(g.sp500, 'USD') }), el('span', { class: tone(g.sp500 - g.start), text: pct((g.sp500 / g.start - 1) * 100) }))),
    el('p.small', { style: { marginTop: '10px' }, text: `${day(g.from)} to ${day(g.to)}: split across the Positive stocks, held three months, then moved to the next ones. No costs or taxes. A short history: a first look, not proof.` })));

  // the detail, folded
  const bar = v => { if (v == null) return el('span.small', { text: '—' });
    const w = Math.min(50, Math.abs(v) * 2);
    return el('.rbar', {}, el('span.rtrack', {}, el('i', { style: { width: w + '%', [v >= 0 ? 'left' : 'right']: '50%', background: v >= 0 ? 'var(--green)' : 'var(--red)' } })), el('b', { class: tone(v), text: pts(v) })); };
  const body = el('tbody');
  for (const c of checks) body.append(el('tr', {}, el('td', { class: 'small', style: { whiteSpace: 'nowrap' }, text: `${day(c.d)} → ${day(c.e)}` }),
    el('td', {}, bar(c.yes), el('.small', { text: c.n_yes ? `${c.n_yes} stock${c.n_yes === 1 ? '' : 's'}: ${c.picks.slice(0, 6).join(', ')}${c.n_yes > 6 ? '…' : ''}` : 'none' })),
    el('td', {}, bar(c.no == null ? null : Math.round(-c.no * 10) / 10), el('.small', { text: c.n_no ? `${c.n_no} stock${c.n_no === 1 ? '' : 's'}` : 'none' })),
    el('td.r.hide-s', { class: tone(c.sp500), text: pct(c.sp500) })));
  const replay = checks.length ? el('.scroll', {}, el('table', {}, el('thead', {}, el('tr', {}, el('th', { text: 'Signal given → judged' }), el('th', { text: 'Positive signals, vs the S&P 500' }), el('th', { text: 'Negative signals, in their favour' }), el('th.r.hide-s', { text: 'S&P 500' }))), body))
    : el('p.small', { text: 'No signal is three months old yet.' });
  const lrows = (lv.rows || []).slice(0, 20), lbody = el('tbody');
  for (const x of lrows) lbody.append(el('tr.link', { tabindex: 0, onclick: () => go('#/s/' + encodeURIComponent(x.t)) }, el('td', {}, el('span.badge', { text: x.t })), el('td', {}, sig(x.s)),
    el('td', { class: 'small', text: `${day(x.from)} → ${x.to ? day(x.to) : 'now'}` }),
    el('td.r', {}, x.excess == null ? el('span.small', { text: 'under three months' }) : el('span', { class: x.right ? 'up' : 'down', text: `${x.right ? 'Right' : 'Wrong'} · ${pts(Math.round((x.s === 'no' ? -x.excess : x.excess) * 10) / 10)}` }))));
  const live = lrows.length ? el('.scroll', {}, el('table', {}, el('thead', {}, el('tr', {}, el('th', { text: 'Stock' }), el('th', { text: 'Signal' }), el('th', { text: 'Held' }), el('th.r', { text: 'Result' }))), lbody)) : el('p.small', { text: 'No Positive or Negative signal yet.' });
  const line = p => el('a', { href: '#/s/' + encodeURIComponent(p.t), style: { color: 'inherit', alignItems: 'center' } }, el('span.badge', { text: p.t }), el('span.body.small', { text: `${day(p.d)} → ${day(p.e)}` }), el('b', { class: tone(p.excess), text: pts(p.excess) }));
  hold.append(el('.folds', { style: { marginTop: '14px' } },
    fold('Signal by signal', checks.length ? `${day(rp.from)} to ${day(rp.to)}` : 'Not three months of history yet', replay),
    fold('Live signals', 'The real signals, each judged once it is three months old', live),
    r.shows && r.shows.length ? fold('Shows: whose guests are right most often', r.shows.slice(0, 3).map(s => `${s.channel} ${s.hit_pct == null ? '—' : s.hit_pct + '%'}`).join(' · '), showsCard(r.shows)) : null,
    (rp.best || []).length ? fold('Best and worst Positive signals', `Best: ${rp.best[0].t} ${pts(rp.best[0].excess)}`, el('.grid.g2', {}, el('div', {}, el('h3.wh', { text: 'Best' }), el('.list', {}, rp.best.map(line))),
      el('div', {}, el('h3.wh', { text: 'Worst' }), (rp.worst || []).length ? el('.list', {}, rp.worst.map(line)) : el('p.small', { text: 'None trailed the market.' })))) : null,
    fold('How this is worked out', 'The same rules as the live signal, no hindsight', el('ul.small.notes', {}, ...[
      'Every week, the signal is worked out from the video calls of the 30 days before (one vote an expert, fresh calls count most), then judged on the three months after.',
      'A Positive signal is right when the stock beat the S&P 500 over those three months; a Negative one, when it trailed it. Every figure here reads the same way: above zero means right.',
      'Wall Street’s rating and the experts’ stars are left out of the replay: using today’s values for past weeks would be hindsight.',
      'A few months is a small sample. The record grows by itself every day.'].map(t => el('li', { text: t }))))));
}

// ---------------------------------------------------------------- what the money says (prediction markets)
export function oddsCard(o, compact) {
  if (!o || !(o.events || []).length) return null;
  const when = d => d ? new Date(d + 'T12:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: d.slice(0, 4) !== String(new Date().getFullYear()) ? 'numeric' : undefined }) : '';
  const ev = e => el('.odds-ev', {}, el('.row', { style: { justifyContent: 'space-between', alignItems: 'baseline' } }, el('b', { text: e.what }), el('span.small', { text: (e.key === 'recession' ? 'settles ' : 'by ') + when(e.closes) })),
    (compact ? e.rows.slice(0, 2) : e.rows).map(r => el('.odds-row', {}, el('span', { text: r.label }), el('span.odds-bar', {}, el('i', { style: { width: r.pct + '%' } })), el('b', { text: r.pct + '%' }))));
  return el('.card.odds', {}, el('h2', {}, 'What the money says', el('span.sp'), el('a.small', { href: 'https://kalshi.com/', target: '_blank', rel: 'noopener', text: o.source || 'Kalshi' })),
    el('p.small', { style: { marginBottom: '8px' }, text: 'Odds from people betting real money on what happens next. A second opinion next to the experts on TV: it can be wrong too.' }),
    (compact ? o.events.slice(0, 3) : o.events).map(ev),
    el('p.small', { style: { marginTop: '8px' }, text: `Read ${ago(o.at)}. Kalshi is a US exchange regulated by the CFTC.` }));
}

// ---------------------------------------------------------------- the practice portfolio: $10,000 of pretend money
const PRINCIPLES = [
  ['Start with the market as your yardstick', 'An S&P 500 index fund owns 500 large companies at once. Any stock you pick has to beat that to be worth the extra risk. This page shows how your picks compare.'],
  ['Spread your money', 'One stock can fall by half on bad news. Many investors keep any single stock to a small part of their money, so one mistake cannot sink the rest.'],
  ['Think in years, not days', 'Prices jump around every day for no lasting reason. A plan you would keep through a 20% fall is a plan you can actually follow.'],
  ['Write down why, before you buy', 'One line: why this stock, and what would make you sell. It stops the news of the day from deciding for you.'],
  ['Check who is saying it', 'A confident voice on TV is not a record. Look at how the expert’s past calls turned out before you act on their view.'],
];
export async function practice(root, refresh) {
  root.append(el('.head', {}, el('div', {}, el('h1', { text: 'Practice portfolio' }), el('.sub', { text: 'Try your ideas with $10,000 of pretend money at real prices, before you risk your own.' }))));
  if (data.example) { root.append(el('.card.empty', {}, el('h3', { text: 'Sign in to practise' }), 'Your practice portfolio is saved with your account.')); return; }
  const hold = el('div', {}, skeleton(300)); root.append(hold);
  const overview = await data.market('overview').catch(() => null), sp = overview && overview.sp500 && overview.sp500.price;
  const P = data.profile.paper;
  const principles = el('.card', {}, el('h2', { text: 'Five principles many investors start from' }), PRINCIPLES.map(([h, t]) => el('.theme', {}, el('b', { text: h }), el('span', { text: t }))),
    el('p.small', { style: { marginTop: '8px' }, text: 'General principles, not advice for you. Econova lays out the evidence; the decision is yours.' }));
  if (!P) {
    hold.replaceChildren(el('.grid.g2', {}, el('.card', {}, el('h2', { text: 'How it works' }),
      el('ul.small.notes', {}, ...['You get $10,000 of pretend money. Nothing real is bought or sold.', 'Buy and sell any stock Econova covers, at its latest closing price.',
        'See how your picks do against simply holding the S&P 500, and against what the experts said.', 'Start again whenever you like.'].map(t => el('li', { text: t }))),
      el('div', { style: { marginTop: '14px' } }, el('button.btn.primary', { onclick: async e => { e.currentTarget.disabled = true; await data.paperStart(sp); refresh(); } }, icon('plus'), 'Start with $10,000'))), principles));
    return;
  }
  const tickers = P.positions.map(x => x.t), cards = tickers.length ? await data.cards(tickers) : {};
  const priced = P.positions.map(x => { const c = cards[x.t] || {}, px = c.price != null ? c.price : x.cost; return { ...x, c, px, value: x.sh * px }; });
  const invested = priced.reduce((a, x) => a + x.value, 0), total = P.cash + invested, gain = (total / P.start_cash - 1) * 100;
  const market = sp && P.sp0 ? (sp / P.sp0 - 1) * 100 : null;
  const money0 = v => money(v, 'USD');

  // the trade box
  const input = el('input.input', { placeholder: 'Stock, e.g. NVDA', autocomplete: 'off', 'aria-label': 'Stock to buy' }), results = el('.results', { hidden: true });
  const amount = el('input.input', { type: 'number', min: 1, step: 'any', inputmode: 'decimal', placeholder: 'Amount in $', 'aria-label': 'Amount in dollars' });
  const note = el('p.small', { style: { marginTop: '8px', minHeight: '18px' } });
  let chosen = '';
  input.oninput = async () => { chosen = ''; const q = input.value.trim().toUpperCase(); results.textContent = ''; if (!q) { results.hidden = true; return; }
    const hits = search(await data.symbols(), q).slice(0, 6);
    for (const [t, nm] of hits) results.append(el('button', { onclick: () => { chosen = t; input.value = t; results.hidden = true; amount.focus(); } }, el('span.badge', { text: t }), el('span.nm', { text: nm })));
    results.hidden = !hits.length; };
  const buy = el('button.btn.primary', { onclick: async () => {
    const t = cleanTicker(chosen || input.value), dollars = Number(amount.value);
    if (!t) { note.textContent = 'Choose a stock first.'; return; }
    if (!(dollars > 0)) { note.textContent = 'Type how many dollars to put in.'; return; }
    if (dollars > P.cash + 0.005) { note.textContent = `You have ${money0(P.cash)} of pretend cash left.`; return; }
    const c = await data.card(t);
    if (!c || c.price == null) { note.textContent = `We do not have a price for ${t} yet. Look it up once so we start covering it.`; data.request(t); return; }
    buy.disabled = true;
    try { await data.paperTrade(t, 'buy', dollars / c.price, c.price, c.as_of); toast(`Bought ${money0(dollars)} of ${t} at ${money(c.price, c.currency)} (pretend)`); refresh(); }
    catch (e) { buy.disabled = false; note.textContent = e.message || friendly(e); }
  } }, 'Buy');
  const tradeCard = el('.card', {}, el('h2', { text: 'Buy' }), el('.paper-buy', {}, el('.search', {}, icon('search'), input, results), amount, buy), note,
    el('p.small', { text: 'At the latest closing price. Pretend money: nothing real is bought.' }));

  // positions
  const body = el('tbody');
  for (const x of priced.sort((a, b) => b.value - a.value)) {
    const w = total ? x.value / total * 100 : 0;
    body.append(el('tr', {}, el('td', {}, el('a.badge', { href: '#/s/' + encodeURIComponent(x.t), text: x.t })), el('td.r', { text: num(x.sh, 3) }),
      el('td.r.hide-s', { text: money0(x.cost) }), el('td.r', { text: money0(x.px) }), el('td.r', { text: money0(x.value) }),
      el('td.r', { class: tone(x.px / x.cost - 1), text: pct((x.px / x.cost - 1) * 100) }), el('td.r.hide-s', { class: w > 25 ? 'down' : '', text: Math.round(w) + '%' }),
      el('td.c', {}, sig(x.c.signal || 'none')),
      el('td.c', {}, el('button.btn.sm', { onclick: () => sellModal(x, refresh) }, 'Sell'))));
  }
  const biggest = priced.length ? Math.max(...priced.map(x => x.value)) / total * 100 : 0;
  hold.replaceChildren(...[
    el('.grid.g4', {}, tile('Portfolio value', money0(total), `${money0(P.cash)} in cash`),
      tile('Your result', pct(gain), `since ${day(P.start)}`, tone(gain)),
      tile('The S&P 500 over the same days', market == null ? '—' : pct(market), 'the yardstick', tone(market)),
      (() => { const d = market == null ? null : Math.round((gain - market) * 10) / 10;
        return tile('You vs the market', d == null ? '—' : `${d > 0 ? '+' : ''}${(d === 0 ? 0 : d).toFixed(1)} pts`, d == null ? '' : d > 0 ? 'ahead of the S&P 500' : d < 0 ? 'behind the S&P 500' : 'level with the S&P 500', d == null ? '' : tone(d)); })()),
    biggest > 25 ? el('.banner', { style: { marginTop: '14px' } }, `One stock is ${Math.round(biggest)}% of this portfolio. Many investors keep any one stock much smaller, so a single bad day cannot do much harm.`) : null,
    el('.cols', { style: { marginTop: '14px' } }, el('.stack', {}, tradeCard,
      el('.card.flush', {}, el('h2', { style: { padding: '16px 20px 0' }, text: 'Holdings' }), priced.length ? el('.scroll', {}, el('table', {}, el('thead', {}, el('tr', {},
        el('th', { text: 'Stock' }), el('th.r', { text: 'Shares' }), el('th.r.hide-s', { text: 'Paid' }), el('th.r', { text: 'Price' }), el('th.r', { text: 'Value' }), el('th.r', { text: 'Gain' }),
        el('th.r.hide-s', { text: 'Weight' }), el('th.c', { text: 'Experts' }), el('th.c', { text: '' }))), body)) : el('.empty', { text: 'Nothing bought yet. Pick a stock above.' })),
      (P.trades || []).length ? el('.card', {}, el('h2', { text: 'Your trades' }), el('.list', {}, P.trades.slice(-12).reverse().map(tr => el('div', { style: { alignItems: 'center' } },
        el('span.when', { text: day(tr.d) }), el('span.pill.' + (tr.side === 'buy' ? 'bullish' : 'bearish'), { text: tr.side }), el('span.badge', { text: tr.t }),
        el('span.body.small', { text: `${num(tr.sh, 3)} shares at ${money0(tr.px)}` }))))) : null),
      el('.stack', {}, principles, el('.card', {}, el('h2', { text: 'Start again' }), el('p.small', { style: { marginBottom: '10px' }, text: 'Sell everything and go back to $10,000 of pretend cash.' }),
        el('button.btn.danger', { onclick: () => modal('Start the practice portfolio again?', el('p', { style: { marginTop: '8px' }, text: 'Your pretend holdings and trades are cleared. Your real list of stocks is not touched.' }),
          done => [el('button.btn', { onclick: done }, 'Keep it'), el('button.btn.danger', { onclick: async () => { await data.paperStart(sp); done(); toast('Back to $10,000'); refresh(); } }, 'Start again')]) }, 'Start again'))))].filter(Boolean));
}
function sellModal(x, refresh) {
  const shares = el('input.input', { type: 'number', min: 0, step: 'any', inputmode: 'decimal', value: String(Math.round(x.sh * 1e4) / 1e4) });
  modal(`Sell ${x.t} (pretend)`, el('div', { style: { marginTop: '10px' } }, el('.field', {}, el('label', { text: `Shares to sell (you hold ${num(x.sh, 4)})` }), shares),
    el('p.small', { text: `At the latest close, ${money(x.px, 'USD')}.` })),
  done => [el('button.btn', { onclick: done }, 'Cancel'), el('button.btn.primary', { onclick: async () => {
    const n = Math.min(Number(shares.value) || 0, x.sh);
    if (n <= 0) return;
    try { await data.paperTrade(x.t, 'sell', n, x.px, (x.c && x.c.as_of) || null); done(); toast(`Sold ${num(n, 3)} ${x.t} (pretend)`); refresh(); } catch (e) { toast(e.message || friendly(e)); }
  } }, 'Sell')]);
}

// ---------------------------------------------------------------- the time machine: what if you had invested back then?
// Real month-end prices since each stock listed (history/{ticker}), pretend money. Once or every month, in dollars or
// rupees, one stock or several side by side, against the S&P 500. The arithmetic is in whatif.js.
const TM_YEARS = [[1, '1Y'], [3, '3Y'], [5, '5Y'], [10, '10Y'], [20, '20Y']];
const TM_DEFAULT = { USD: { once: 10000, monthly: 500 }, INR: { once: 100000, monthly: 10000 } };
const monthName = m => new Date(m + '-15T12:00:00').toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
const thisMonth = () => new Date().toISOString().slice(0, 7);
export async function timeMachine(root, arg) {
  root.append(el('.head', {}, el('div', {}, el('h1', { text: 'Time machine' }),
    el('.sub', { text: 'What if you had invested back then? Real past prices, pretend money.' }))));
  let picks = parsePicks(arg).slice(0, 6);
  if (!picks.length) {
    const mine = (data.profile && data.profile.stocks) || [];
    picks = [{ t: (mine.find(s => s.shares) || mine[0] || { t: 'NVDA' }).t, w: null }];
  }
  const st = { cur: 'USD', mode: 'once', amount: null, years: 5, start: null, div: true, focus: null, log: false };
  const hist = {}, cards = {};
  const form = el('.card.tm-form'), out = el('div', { style: { marginTop: '14px' } }, skeleton(360));
  root.append(form, out);

  const load = async () => {
    const want = [...picks.map(p => p.t), 'SPY', ...(st.cur === 'INR' ? ['INR=X'] : [])].filter(t => !(t in hist));
    const got = await Promise.all(want.map(t => data.history(t).catch(() => null)));
    want.forEach((t, i) => { hist[t] = got[i]; });
    Object.assign(cards, await data.cards([...picks.map(p => p.t), 'SPY']).catch(() => ({})));
    for (const p of picks) if (!hist[p.t] && !cards[p.t]) data.request(p.t);
  };
  const latest = t => { const h = hist[t], c = cards[t]; return h && c && c.price != null ? withLatest(h, c.price, c.as_of) : h; };
  const redo = async () => { location.hash = '#/whatif/' + picks.map(p => p.t + (p.w ? ':' + p.w : '')).join(','); };

  // ---- the questions
  const drawForm = () => {
    const amount = st.amount != null ? st.amount : TM_DEFAULT[st.cur][st.mode];
    const input = el('input', { placeholder: picks.length < 6 ? 'Add a stock to compare' : 'Six at most', autocomplete: 'off', 'aria-label': 'Add a stock', disabled: picks.length >= 6 });
    const results = el('.results', { hidden: true });
    input.oninput = async () => { const q = input.value.trim().toUpperCase(); results.textContent = ''; if (!q) { results.hidden = true; return; }
      const hits = search(await data.symbols(), q).slice(0, 6), typed = cleanTicker(q);
      if (typed && !hits.some(h => h[0] === typed)) hits.push([typed, 'This ticker']);
      for (const [t, nm] of hits) results.append(el('button', { onclick: () => { if (!picks.some(p => p.t === t)) picks.push({ t, w: null }); redo(); } }, el('span.badge', { text: t }), el('span.nm', { text: nm })));
      results.hidden = !hits.length; };
    input.onblur = () => setTimeout(() => { results.hidden = true; }, 180);
    const segOf = (opts, now, set) => el('.seg', {}, opts.map(([k, label]) => el('button', { 'aria-pressed': String(k === now), onclick: async () => { await set(k); drawForm(); drawResult(); } }, label)));
    const amountBox = el('input.input.tm-amount', { type: 'number', min: 1, step: 'any', inputmode: 'decimal', value: amount, 'aria-label': 'Amount' });
    amountBox.onchange = () => { const v = Number(amountBox.value); st.amount = v > 0 ? v : null; drawResult(); };
    const first = picks.map(p => hist[p.t] && hist[p.t].m0).filter(Boolean).sort().pop();
    const when = el('input.input', { type: 'month', 'aria-label': 'Start month', value: st.start || addMonths(thisMonth(), -12 * st.years), min: first || null, max: thisMonth() });
    when.onchange = () => { if (/^\d{4}-\d{2}$/.test(when.value)) { st.start = when.value; drawForm(); drawResult(); } };
    form.replaceChildren(
      el('.tm-row', {}, el('label', { text: 'Stocks' }), el('.tm-picks', {}, picks.map(p => el('span.chip', {}, el('b', { text: p.t }), p.w ? ` ${Math.round(p.w)}%` : null,
        picks.length > 1 ? el('button', { 'aria-label': 'Remove ' + p.t, onclick: () => { picks = picks.filter(x => x !== p); redo(); } }, '×') : null)),
        el('.search', {}, icon('search'), input, results))),
      el('.tm-row', {}, el('label', { text: 'Money' }), amountBox,
        segOf([['USD', '$ Dollars'], ['INR', '₹ Rupees']], st.cur, async k => { if (k !== st.cur) { st.cur = k; st.amount = null; await load(); } }),
        segOf([['once', 'One time'], ['monthly', 'Every month']], st.mode, k => { if (k !== st.mode) { st.mode = k; st.amount = null; } })),
      el('.tm-row', {}, el('label', { text: 'Starting' }),
        segOf(TM_YEARS, st.start ? null : st.years, n => { st.years = n; st.start = null; }), el('span.small', { text: 'ago, or from' }), when),
      el('.tm-row', {}, el('label', { text: '' }), el('label.small', { style: { display: 'inline-flex', gap: '6px', alignItems: 'center', color: 'var(--ink-2)' } },
        el('input', { type: 'checkbox', checked: st.div, onchange: e => { st.div = e.target.checked; drawResult(); } }), 'Dividends reinvested (how a long-term holder is usually paid)')));
  };

  // ---- the answer
  const drawResult = () => {
    const amount = st.amount != null ? st.amount : TM_DEFAULT[st.cur][st.mode], cur = st.cur, fx = cur === 'INR' ? hist['INR=X'] : null, M = v => money(v, cur);
    const ready = picks.filter(p => hist[p.t]), missing = picks.filter(p => !hist[p.t]);
    const notes = [];
    if (missing.length) notes.push(`We do not have the long history of ${missing.map(p => p.t).join(', ')} yet: it is fetched within a day or two of a stock first being looked at.`);
    if (cur === 'INR' && !fx) { out.replaceChildren(el('.card.empty', {}, el('h3', { text: 'The rupee’s history is not ready yet' }), 'Try dollars for now.')); return; }
    if (!ready.length) { out.replaceChildren(el('.card.empty', {}, el('h3', { text: 'No long history yet' }), notes[0] || 'Add a stock above.')); return; }
    let start = st.start || addMonths(thisMonth(), -12 * st.years);
    const first = ready.map(p => hist[p.t].m0).sort().pop();
    if (start < first) { notes.push(`${ready.find(p => hist[p.t].m0 === first).t}’s prices start in ${monthName(first)}, so this starts there.`); start = first; }
    if (fx && start <= fx.m0) { notes.push(`Rupee prices start in ${monthName(fx.m0)}, so this starts the month after.`); start = addMonths(fx.m0, 1); }
    if (start > thisMonth()) start = thisMonth();
    const opts = share => ({ start, amount: st.mode === 'once' ? amount * share : 0, monthly: st.mode === 'monthly' ? amount * share : 0, dividends: st.div, fx });
    const name = t => { const c = cards[t]; return (c && c.name) || t; };
    const rows = ready.map(p => ({ key: p.t, label: p.t, name: name(p.t), run: simulate(latest(p.t), opts(1)) })).filter(r => r.run && !r.run.noFx);
    if (!rows.length) { out.replaceChildren(el('.card.empty', {}, el('h3', { text: 'Nothing to replay from then' }), 'Pick a later start.')); return; }
    const weighted = ready.some(p => p.w), wsum = ready.reduce((s, p) => s + (p.w || 0), 0);
    if (rows.length > 1) {
      const share = r => weighted ? (ready.find(p => p.t === r.key).w || 0) / wsum : 1 / rows.length;
      const mix = together(rows.map(r => simulate(latest(r.key), opts(share(r)))));
      if (mix) rows.push({ key: 'mix', label: weighted ? 'Your mix' : 'All together', name: weighted ? 'your mix of these stocks' : `these ${rows.length} stocks, split equally`, run: mix, mix: true });
    }
    const spH = latest('SPY'), spRun = spH ? simulate(spH, opts(1)) : null, sp = spRun && !spRun.noFx ? spRun : null;
    if (!sp && hist.SPY) notes.push(`The S&P 500 comparison starts in ${monthName(addMonths(hist.SPY.m0, 1))}.`);
    const focus = rows.find(r => r.key === st.focus) || rows.find(r => r.mix) || rows[0], f = focus.run;

    // in words
    const story = [];
    story.push(st.mode === 'once'
      ? `If you had put ${M(amount)} into ${focus.name} at the start of ${monthName(f.start)}, it would be worth ${M(f.value)} today: ${pct(f.gainPct)}${f.perYear != null ? `, or ${pct(f.perYear)} a year` : ''}.`
      : `If you had put ${M(amount)} into ${focus.name} every month since ${monthName(f.start)} (${M(f.invested)} in all), it would be worth ${M(f.value)} today: ${pct(f.gainPct)} on the money put in${f.perYear != null ? `, like earning ${pct(f.perYear)} a year` : ''}.`);
    if (sp) story.push(`The same money in the S&P 500 would be ${M(sp.value)} (${pct(sp.gainPct)}).`);
    const lines = [el('p', { text: story.join(' ') })];
    if (f.fall && f.fall.pct <= -20) lines.push(el('p', { text: `The hard part: on the way it fell ${Math.abs(f.fall.pct).toFixed(0)}% from its high in ${monthName(f.fall.peak)} to its low in ${monthName(f.fall.low)}, ${f.fall.back ? `and was back above that high by ${monthName(f.fall.back)}` : 'and has not been back to that high since'}. This result is only for someone who held on through that.` }));
    if (fx) {
      const r0 = fx.c[Math.max(0, Math.min(fx.c.length - 1, monthsBetween(fx.m0, f.from)))], r1 = fx.c[fx.c.length - 1], d = (r1 / r0 - 1) * 100;
      lines.push(el('p.small', { text: `In rupees: a dollar went from ₹${num(r0, 1)} to ₹${num(r1, 1)} over this time. That ${d >= 0 ? 'added' : 'took'} about ${Math.abs(d).toFixed(0)}% ${d >= 0 ? 'to' : 'from'} a rupee investor’s result, on top of what the stock did in dollars.` }));
    }
    const storyCard = el('.card.tm-story', {}, ...lines);

    // the numbers for the one in focus
    const tiles = el('.grid.g4', { style: { marginTop: '14px' } },
      tile('Value today', M(f.value), `from ${M(f.invested)} put in`),
      tile('Gain', pct(f.gainPct), `${f.gain >= 0 ? '+' : '−'}${M(Math.abs(f.gain))}`, tone(f.gainPct)),
      tile('Per year', f.perYear == null ? '—' : pct(f.perYear), f.perYear == null ? 'needs a year or more' : st.mode === 'once' ? 'compounded' : 'on the money as it went in', tone(f.perYear)),
      tile('Worst fall on the way', f.fall ? pct(f.fall.pct) : 'None', f.fall ? `${monthName(f.fall.peak)} → ${monthName(f.fall.low)}` : 'it never fell below a past high', f.fall && f.fall.pct <= -20 ? 'down' : ''));

    // over time
    const months = f.path.map(x => x.m), spBy = new Map((sp ? sp.path : []).map(x => [x.m, x.v]));
    const series = [{ name: focus.label, values: f.path.map(x => x.v), color: 'var(--brand)' }];
    if (sp) series.push({ name: 'S&P 500', values: months.map(m => spBy.has(m) ? spBy.get(m) : null), color: 'var(--grey)', dash: '6 4' });
    if (st.mode === 'monthly') series.push({ name: 'Money put in', values: f.path.map(x => x.in), color: 'var(--muted)', dash: '1.5 3.5' });
    const scale = el('.seg', {}, [[false, 'Linear'], [true, 'Log']].map(([k, l]) => el('button', { 'aria-pressed': String(k === st.log), onclick: () => { st.log = k; drawResult(); } }, l)));
    const chartCard = el('.card', { style: { marginTop: '14px' } }, el('h2', {}, `What ${M(amount)}${st.mode === 'monthly' ? ' a month' : ''} became`, el('span.sp'), scale),
      lineChart(months, series, { format: v => v == null ? '—' : v === 0 ? '0' : money(v, cur, true), log: st.log }));

    // side by side
    const body = el('tbody');
    for (const r of [...rows, ...(sp ? [{ key: 'sp', label: 'S&P 500', name: 'the S&P 500', run: sp, bench: true }] : [])]) {
      const x = r.run, vs = r.bench || !sp ? null : x.perYear != null && sp.perYear != null ? x.perYear - sp.perYear : x.gainPct - sp.gainPct;
      body.append(el('tr' + (r.bench ? '' : '.link'), { class: r === focus ? 'on' : '', tabindex: r.bench ? null : 0, onclick: r.bench ? null : () => { st.focus = r.key; drawResult(); },
        onkeydown: r.bench ? null : e => { if (e.key === 'Enter') { st.focus = r.key; drawResult(); } } },
        el('td', {}, r.mix || r.bench ? el('b', { text: r.label }) : el('span.badge', { text: r.label }), el('.small', { text: r.mix || r.bench ? '' : r.name })),
        el('td.r', { text: M(x.value) }), el('td.r', { class: tone(x.gainPct), text: pct(x.gainPct) }), el('td.r', { class: tone(x.perYear), text: x.perYear == null ? '—' : pct(x.perYear) }),
        el('td.r.hide-s', { class: x.fall && x.fall.pct <= -20 ? 'down' : '', text: x.fall ? pct(x.fall.pct) : '—' }),
        el('td.r.hide-s', { class: tone(vs), text: vs == null ? '' : `${vs > 0 ? '+' : ''}${vs.toFixed(1)} pts` })));
    }
    const table = el('.card.flush', { style: { marginTop: '14px' } }, el('h2', { style: { padding: '16px 20px 0' }, text: 'Side by side' }),
      el('p.small', { style: { padding: '4px 20px 0' }, text: `${st.mode === 'once' ? M(amount) + ' once' : M(amount) + ' every month'} from ${monthName(start)}. Click a row to chart it.` }),
      el('.scroll', {}, el('table', {}, el('thead', {}, el('tr', {}, el('th', { text: 'Investment' }), el('th.r', { text: 'Value today' }), el('th.r', { text: 'Gain' }), el('th.r', { text: 'Per year' }),
        el('th.r.hide-s', { text: 'Worst fall' }), el('th.r.hide-s', { text: 'vs S&P 500', title: 'Per year, or gain under a year, minus the S&P 500’s, in percentage points' }))), body)));

    // what history says about holding it, for one stock in focus
    let holdCard = null;
    if (!focus.mix) {
      const h = latest(focus.key), hb = hist.SPY ? latest('SPY') : null, hb_ = n => hb ? holding(hb, n, st.div) : null;
      const hbody = el('tbody');
      for (const n of [1, 3, 5, 10]) {
        const r = holding(h, n, st.div), b = hb_(n);
        if (!r) continue;
        hbody.append(el('tr', {}, el('td', { style: { whiteSpace: 'nowrap' }, text: `${n} year${n > 1 ? 's' : ''}` }), el('td.r.hide-s', { text: r.n }),
          el('td.r', {}, el('b', { class: r.up >= 50 ? 'up' : 'down', text: r.up + '%' }), b ? el('.small', { text: `S&P 500: ${b.up}%` }) : null),
          el('td.r', { class: tone(r.worst.r), text: pct(r.worst.r) }, el('.small', { text: 'from ' + monthName(r.worst.m) })),
          el('td.r', { class: tone(r.typical), text: pct(r.typical) }, b ? el('.small', { text: `S&P 500: ${pct(b.typical)}` }) : null),
          el('td.r.hide-s', { class: tone(r.best.r), text: pct(r.best.r) }, el('.small', { text: 'from ' + monthName(r.best.m) }))));
      }
      if (hbody.children.length) holdCard = el('.card.flush', { style: { marginTop: '14px' } }, el('h2', { style: { padding: '16px 20px 0' }, text: `What history says about holding ${focus.label}` }),
        el('p.small', { style: { padding: '4px 20px 0' }, text: `Every start month since ${monthName(h.m0)}, held for each length of time${hb ? ` (the S&P 500 since ${monthName(hb.m0)})` : ''}. Returns are per year. Timing matters less the longer the hold: that is what this shows.` }),
        el('.scroll', {}, el('table', {}, el('thead', {}, el('tr', {}, el('th', { text: 'Held for' }), el('th.r.hide-s', { text: 'Times' }), el('th.r', { text: 'Made money' }), el('th.r', { text: 'Worst' }),
          el('th.r', { text: 'Typical' }), el('th.r.hide-s', { text: 'Best' }))), hbody)));
    }

    out.replaceChildren(...[storyCard, notes.length ? el('.banner', { style: { marginTop: '14px' } }, notes.join(' ')) : null, tiles, chartCard, table, holdCard,
      el('.card', { style: { marginTop: '14px' } }, el('h2', { text: 'How this is worked out' }), el('ul.small.notes', {}, ...[
        'Real month-end prices, adjusted for share splits. Money goes in at the start of a month (the close of the month before); today’s value uses the latest close.',
        st.div ? 'Dividends reinvested: each payout buys more shares, as a fund does. Untick it to see the price alone.' : 'Price alone: dividends paid out are left out.',
        'Pretend money: no trading costs, taxes or currency fees, which would all take something off.',
        '"Per year" for one sum is its compound growth; for money every month it is the steady yearly return that would end at the same value.',
        'Past prices do not promise future ones. This is a look back, not advice.'].map(x => el('li', { text: x }))),
        el('div', { style: { marginTop: '12px' } }, el('a.btn', { href: '#/practice', style: { whiteSpace: 'normal' } }, icon('wallet'), 'Try your ideas from today, with pretend money')))].filter(Boolean));
  };

  drawForm();
  await load();
  drawForm();
  drawResult();
}
