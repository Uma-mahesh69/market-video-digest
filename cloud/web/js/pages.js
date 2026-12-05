// The pages other than Home and the stock page, and two pieces they share with them: the stock table and the picker.
import { el, icon, logoMark, pct, tone, money, num, day, ago, sig, confidence, split, range, spark, stars, modal, toast, menu, skeleton, SIGNAL, COLOR } from './ui.js';
import { data, cleanTicker, tickersIn, friendly } from './data.js';

export const go = hash => { location.hash = hash; };
export const has = t => !!(data.profile && data.profile.stocks.some(s => s.t === t));

// ---------------------------------------------------------------- the stock table
const COLS = [
  ['Stock', '', r => r.ticker], ['Price', 'r', r => r.price, 'The latest closing price'], ['Today', 'r hide-s', r => r.change_pct_day, 'The change on the latest market day'],
  ['Experts', 'c', r => ({ yes: 3, wait: 2, no: 1, none: 0 })[r.signal], 'Where the experts\' views add up: Bullish, Bearish, or Split when they disagree'],
  ['Confidence', 'conf-h', r => r.confidence_pct, 'How much stands behind the signal, from 5% to 95%'],
  ['Analysts', 'hide-x4', r => (r.calls.bullish || 0) - (r.calls.bearish || 0), 'Bullish and bearish calls in the videos, last 30 days'],
  ['Wall St', 'hide-x3', r => (r.street || {}).consensus || '', 'The consensus of professional analysts, from TipRanks'],
  ['Target', 'r hide-x4', r => (r.street || {}).upside_pct, 'How far Wall Street\'s 12-month price target is from today\'s price'],
  ['3 months', 'c hide-x2', r => r.spark && r.spark.length > 1 ? r.spark[r.spark.length - 1] / r.spark[0] : null, 'The price over the last three months'],
  ['52-week range', 'c hide-x1', r => r.high_52w > r.low_52w ? (r.price - r.low_52w) / (r.high_52w - r.low_52w) : null, 'Where the price sits between the year\'s low (left) and high (right)'], ['', 'c', null]];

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
      const st = r.street || {};
      const tr = el('tr.link', { tabindex: 0, onclick: () => go('#/s/' + encodeURIComponent(r.ticker)), onkeydown: e => { if (e.key === 'Enter') go('#/s/' + encodeURIComponent(r.ticker)); } });
      const names = el('div', {}, el('.n', { text: r.name || r.ticker, title: r.name || '' }));
      if (r.owned) names.append(el('.o', {}, 'You own', r.weight != null ? el('span.hide-s', { text: ` · ${r.weight}%` }) : null));
      else if (r.pending) names.append(el('.o', { text: 'Fetching…' }));
      const stock = el('td', {}, el('.sym', {}, el('span.badge', { text: r.ticker }), names));
      const price = el('td.r', {}, r.price == null ? '—' : money(r.price, r.currency),
        !perf && r.change_pct_day != null ? el('.day2', { class: tone(r.change_pct_day), text: pct(r.change_pct_day) }) : null);
      const last = el('td.c', { onclick: e => e.stopPropagation() }, action ? action(r) : el('span.mut', {}, icon('right')));
      if (perf) tr.append(stock, price, ...cols.slice(2, -1).map(c => c[4](r)), last);
      else tr.append(stock, price,
        el('td.r.hide-s', { class: tone(r.change_pct_day), text: pct(r.change_pct_day) }),
        el('td.c', {}, sig(r.signal)), el('td', {}, confidence(r)), el('td.hide-x4', {}, split(r.calls)),
        el('td.hide-x3', { text: st.consensus || '—', class: st.consensus ? '' : 'mut', style: { whiteSpace: 'nowrap' } }),
        el('td.r.hide-x4', { class: tone(st.upside_pct), text: pct(st.upside_pct) }),
        el('td.c.hide-x2', {}, r.spark && r.spark.length > 1 ? spark(r.spark) : '—'), el('td.c.hide-x1', {}, range(r)), last);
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
  } }, 'Show my dashboard');
  const first = (data.profile.name || '').split(' ')[0];
  root.append(el('.onb', {}, el('.row', { style: { marginBottom: '28px' } }, el('a.logo', { href: '#/', style: { padding: 0 } }, logoMark(), el('span', { text: 'Econova' })), el('span.sp'),
      el('span.small', { text: data.profile.email || '' }), el('button.btn.ghost.sm', { onclick: () => data.signOut() }, 'Not you?')),
    el('.eyebrow', { text: 'One step to your dashboard' }), el('h1', { text: first ? `Welcome, ${first}. Which stocks do you follow?` : 'Which stocks do you follow?' }),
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
  const tabs = [['yes', 'Most bullish'], ['no', 'Most bearish'], ['discussed', 'Most discussed'], ['split', 'Experts split'], ['changed', 'Just changed']];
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
    tile('Analyst mood', o.mood_pct == null ? '—' : o.mood_pct + '% bullish', `${o.views.bullish} bullish, ${o.views.bearish} bearish calls`, o.mood_pct == null ? '' : o.mood_pct >= 50 ? 'up' : 'down'),
    tile('Bullish calls that beat the market', o.scorecard.bullish.hit_pct == null ? '—' : o.scorecard.bullish.hit_pct + '%', o.scorecard.bullish.scored ? `${o.scorecard.bullish.right} of ${o.scorecard.bullish.scored} scored calls` : 'Scored after 3 trading days'),
    tile('Bearish calls that proved right', o.scorecard.bearish.hit_pct == null ? '—' : o.scorecard.bearish.hit_pct + '%', o.scorecard.bearish.scored ? `${o.scorecard.bearish.right} of ${o.scorecard.bearish.scored} scored calls` : 'Scored after 3 trading days')),
    el('.row', { style: { marginBottom: '12px' } }, seg), card);
  if (o.top_calls && o.top_calls.length) hold.append(el('.card', { style: { marginTop: '14px' } }, el('h2', { text: 'Fresh bullish calls from the best-rated analysts' }),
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
function outcome(o) {
  if (!o) return el('span.small', { text: 'too early' });
  return el('span', { class: o.right ? 'up' : 'down', title: `Stock ${pct(o.stock_pct)}, S&P 500 ${pct(o.sp500_pct)} since the call`, text: `${o.right ? 'Right' : 'Wrong'} · ${o.edge > 0 ? '+' : ''}${o.edge} pts` });
}
export function callsTable(calls, withStock) {
  const body = el('tbody');
  for (const c of calls) {
    body.append(el('tr', {}, el('td', { class: 'small', style: { whiteSpace: 'nowrap' }, text: day(c.day) }),
      withStock ? el('td', {}, el('a.badge', { href: '#/s/' + encodeURIComponent(c.ticker), text: c.ticker })) :
        el('td', {}, c.analyst ? el('a', { href: '#/a/' + encodeURIComponent(c.analyst), style: { fontWeight: 600 }, text: c.analyst }) : el('span', { text: c.channel }), c.analyst_stars != null ? el('div', {}, stars(c.analyst_stars)) : null),
      el('td', {}, el('span.pill.' + c.view, { text: c.view }), c.action ? el('div', {}, action(c.action)) : null), el('td.hide-s', { style: { maxWidth: '380px' }, text: c.reason || '' }),
      el('td.r', {}, outcome(c.outcome)),
      el('td.c', {}, el('a.icon-btn', { href: c.link, target: '_blank', rel: 'noopener', title: 'Watch this moment', 'aria-label': 'Watch this moment' }, icon('play')))));
  }
  return el('.scroll', {}, el('table', {}, el('thead', {}, el('tr', {}, el('th', { text: 'Date' }), el('th', { text: withStock ? 'Stock' : 'Analyst' }), el('th', { text: 'Call' }),
    el('th.hide-s', { text: 'Reason' }), el('th.r', { text: 'Result vs S&P 500' }), el('th.c', { text: 'Video' }))), body));
}
export async function analysts(root) {
  root.append(el('.head', {}, el('div', {}, el('h1', { text: 'Experts' }), el('.sub', { text: 'Who makes the calls on air, and how often they have been right over the last four months.' }))));
  const hold = el('div', {}, skeleton(360)); root.append(hold);
  const a = await data.market('analysts'); hold.textContent = '';
  if (!a || !a.rows.length) { hold.append(el('.card.empty', {}, el('h3', { text: 'No analysts yet' }), 'This fills in after the first videos are read.')); return; }
  const body = el('tbody');
  a.rows.forEach((r, i) => body.append(el('tr.link', { tabindex: 0, onclick: () => go('#/a/' + encodeURIComponent(r.analyst)), onkeydown: e => { if (e.key === 'Enter') go('#/a/' + encodeURIComponent(r.analyst)); } },
    el('td.c.mut.hide-s', { text: i + 1 }),
    el('td', {}, el('div', { style: { fontWeight: 700 } }, r.analyst, data.follows(r.analyst) ? el('span.chip.info', { style: { marginLeft: '6px' }, text: 'Following' }) : null), el('.small', { text: r.role || '' })),
    el('td', {}, stars(r.stars) || el('span.small', { text: 'Not rated yet', title: 'Needs at least 3 calls old enough to judge' })),
    el('td.r', {}, r.scored ? el('b', { text: r.hit_pct + '%' }) : '—', r.scored ? el('.small', { text: `${r.right} of ${r.scored}` }) : null),
    el('td.r', { class: tone(r.edge), text: r.edge == null ? '—' : `${r.edge > 0 ? '+' : ''}${r.edge} pts` }),
    el('td.r.hide-s', { text: r.calls }), el('td.hide-m', {}, split({ bullish: r.bullish, bearish: r.bearish, neutral: Math.max(0, r.calls - r.bullish - r.bearish) })),
    el('td.hide-m', {}, r.stocks.slice(0, 4).map(t => el('span.badge', { style: { marginRight: '4px' }, text: t }))))));
  hold.append(el('.card.flush', {}, el('.scroll', {}, el('table', {}, el('thead', {}, el('tr', {}, el('th.c.hide-s', { text: '#' }), el('th', { text: 'Analyst' }), el('th', { text: 'Rating' }),
    el('th.r', { text: 'Calls right' }), el('th.r', { text: 'Avg vs S&P 500' }), el('th.r.hide-s', { text: 'Calls' }), el('th.hide-m', { text: 'Bull / bear' }), el('th.hide-m', { text: 'Talks about' }))), body))),
  el('p.small', { style: { marginTop: '10px' }, text: 'A call is right when the stock then did better than the S&P 500 (bullish) or worse (bearish), from the next close after the video. The rating needs at least 3 scored calls. Open an analyst to follow them.' }));
  const rec = await data.market('record').catch(() => null);
  if (rec && rec.shows && rec.shows.length) hold.append(showsCard(rec.shows));
}

// Which shows' guests are right most often: is it worth watching?
export function showsCard(shows) {
  const body = el('tbody');
  for (const r of shows) body.append(el('tr', {}, el('td', {}, el('b', { text: r.channel }), el('.small', { text: `${r.analysts} analyst${r.analysts === 1 ? '' : 's'}` })),
    el('td.r', {}, r.scored ? el('b', { text: r.hit_pct + '%' }) : '—', r.scored ? el('.small', { text: `${r.right} of ${r.scored}` }) : null),
    el('td.r', { class: tone(r.edge), text: r.edge == null ? '—' : `${r.edge > 0 ? '+' : ''}${r.edge} pts` }),
    el('td.r.hide-s', { text: r.calls }), el('td.hide-m', {}, split({ bullish: r.bullish, bearish: r.bearish, neutral: Math.max(0, r.calls - r.bullish - r.bearish) }))));
  return el('.card.flush.shows', { style: { marginTop: '14px' } }, el('h2', { style: { padding: '16px 20px 0' }, text: 'Shows: whose guests are right most often' }),
    el('.scroll', {}, el('table', {}, el('thead', {}, el('tr', {}, el('th', { text: 'Show' }), el('th.r', { text: 'Calls right' }), el('th.r', { text: 'Avg vs S&P 500' }),
      el('th.r.hide-s', { text: 'Calls' }), el('th.hide-m', { text: 'Bull / bear' }))), body)),
    el('p.small', { style: { padding: '0 20px 16px' }, text: 'Every call made on the show in the last four months, scored the same way as the analysts’ calls. A show with fewer than 5 scored calls is listed last.' }));
}
export async function analyst(root, name) {
  root.append(el('a.crumb', { href: '#/analysts' }, icon('left'), 'Experts'));
  const hold = el('div', {}, skeleton(300)); root.append(hold);
  const a = await data.market('analysts'), r = a && a.rows.find(x => x.analyst === name); hold.textContent = '';
  if (!r) { hold.append(el('.card.empty', {}, el('h3', { text: name }), 'No recent calls from this analyst.')); return; }
  const followBtn = el('span.follow');
  const drawFollow = () => followBtn.replaceChildren(data.example || !data.profile ? el('span') : data.follows(r.analyst)
    ? el('button.btn', { onclick: async () => { await data.follow(r.analyst, false); toast(`You no longer follow ${r.analyst}`); drawFollow(); } }, icon('check'), 'Following')
    : el('button.btn.primary', { onclick: async () => { await data.follow(r.analyst, true); toast(`Following ${r.analyst}: their new calls show on Home and in your emails`); drawFollow(); } }, icon('plus'), 'Follow'));
  drawFollow();
  hold.append(el('.head', {}, el('div', {}, el('h1', {}, r.analyst, ' ', stars(r.stars)), el('.sub', { text: (r.role || 'Analyst') + (r.rank ? ` · #${r.rank} of ${r.of} rated experts` : '') })), el('.sp'), followBtn),
    el('.grid.g4', { style: { marginBottom: '14px' } }, tile('Calls right', r.scored ? r.hit_pct + '%' : '—', r.scored ? `${r.right} of ${r.scored} scored calls` : 'Not enough scored calls yet'),
      tile('Average vs S&P 500', r.edge == null ? '—' : `${r.edge > 0 ? '+' : ''}${r.edge} pts`, 'per call, since it was made', tone(r.edge)),
      tile('Calls', r.calls, `${r.bullish} bullish, ${r.bearish} bearish`), tile('Talks about', r.stocks.slice(0, 3).join(', ') || '—', 'most often')),
    (r.coverage || []).length ? coverageCard(r.coverage) : null,
    el('.card.flush', { style: { marginTop: '14px' } }, el('h2', { style: { padding: '16px 20px 0' }, text: 'Latest calls' }), callsTable(r.recent, true)));
}
// An analyst's stocks: the latest call on each, and how their calls on it turned out
function coverageCard(rows) {
  const body = el('tbody');
  for (const x of rows) body.append(el('tr.link', { tabindex: 0, onclick: () => go('#/s/' + encodeURIComponent(x.ticker)) },
    el('td', {}, el('span.badge', { text: x.ticker })), el('td', {}, el('span.pill.' + x.view, { text: x.view }), ' ', action(x.action)),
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
  ['Experts: Bullish / Split / Bearish', 'Where the experts\u2019 views on a stock add up. BULLISH: they clearly favour it. BEARISH: they are clearly against it. SPLIT: they disagree. A dash means nobody has given a view yet. It describes what the experts think, the same for everyone; it is not a recommendation to you and does not know your finances.'],
  ['Confidence', 'How much stands behind the signal, from 5% to 95%. Above all it measures how one-sided the views are: many calls split 55/45 is not a confident Bullish. It also rises with the number of analysts, when the video analysts and Wall Street clearly agree, and when earlier calls on that stock turned out right. For SPLIT, it is how sure we are that the views really are divided.'],
  ['How calls are counted', 'Each analyst gets one vote on a stock: their latest call. Recent calls count most (a call loses half its weight every ten days), and calls from analysts with a good record count more. Wall Street’s rating is weighed in, but a plain Buy is only a mild plus, because most large companies are rated Buy; only Strong Buy makes a stock Bullish on its own.'],
  ['Bullish, bearish', 'A bullish call expects the stock to rise; a bearish call expects it to fall.'],
  ['Analyst rating (stars)', 'How an analyst\u2019s past calls did: how often they were right, and by how much they beat the market. It needs at least 3 calls old enough to judge. A call counts more toward the signal when it comes from a well-rated analyst.'],
  ['Right or wrong, vs S&P 500', 'A bullish call is right when the stock then did better than the S&P 500 (an index of 500 large US companies: the usual yardstick for "the market"); a bearish call, when it did worse. "+4 pts" means it beat the market by 4 percentage points.'],
  ['Wall Street rating', 'The consensus of professional analysts at banks and brokers, from TipRanks: Strong Buy, Moderate Buy, Hold, Moderate Sell or Strong Sell.'],
  ['Price target', 'The price those analysts expect in about 12 months. "+18%" means 18% above today\u2019s price.'],
  ['Smart Score', 'TipRanks\u2019 own 1 to 10 score from eight factors. 8 and above is good; 3 and below is poor.'],
  ['52-week range', 'Where today\u2019s price sits between the lowest and the highest price of the past year.'],
  ['P/E', 'Price divided by a year\u2019s profit per share. Higher usually means more growth is expected.'],
  ['Market cap', 'What the whole company is worth at today\u2019s share price.'],
  ['Dividend yield', 'The yearly dividend as a share of the price. 2% means 2 back each year for every 100 invested, on top of any price change.'],
  ['Earnings', 'The day a company reports its results, four times a year. The price often moves a lot that day.'],
  ['Track record', 'How Econova\u2019s own signal has done: when it said Bullish, did the stock then beat the S&P 500 over the next month? Replayed over the months of videos already read, and followed live since the rules last changed.'],
  ['Shows', 'Each channel\u2019s calls, scored the same way as the analysts\u2019: whose guests are right most often.'],
  ['Upgraded, downgraded, reiterated', 'What a call did to the analyst\u2019s view of the stock, against their call before it: more bullish (upgraded), more bearish (downgraded), the same (reiterated), or their first call on it we know of (new).'],
  ['Who has been right about a stock', 'On each stock page: every expert who called it in the last four months, ranked by how their calls on that stock turned out. Their stars are their record on every stock, so a lucky streak on one stock is seen next to the whole record.'],
  ['Following', 'Follow an analyst from their page. Their new calls show on Home and in your daily email, on any stock.'],
];
const FAQ = [
  ['What is Econova?', 'Econova keeps score of what market experts say on TV and YouTube. It notes every stock call, checks how each one turned out against the market, and tells you where the experts worth listening to stand on your stocks.'],
  ['Where do the signals come from?', 'Every day we go through new videos on the main finance channels and note each call an analyst makes on a stock, with the reason and the moment it was said. We add Wall Street\u2019s rating from TipRanks and the price. Code, not opinion, turns that into the signal, and the same rules apply to every stock.'],
  ['How fresh is it?', 'Videos are read through the day. Prices are daily closing prices. Wall Street\u2019s ratings are refreshed every few days, the stocks in people\u2019s lists first. The side menu shows when the last update ran.'],
  ['Why does my stock say "Fetching\u2026" or show a dash?', 'A stock nobody followed before is picked up within the hour. A dash under Experts means no analyst has made a call on it lately and there is no Wall Street rating yet; smaller and non-US companies are covered less.'],
  ['Is this financial advice?', 'No. It describes what market experts said and how they have done, for everyone alike. It never tells you to buy or sell. Analysts are often wrong, and the reading of videos is automatic and can mishear. Use it to decide what to look at, then make your own decision or talk to a licensed adviser.'],
  ['What is the practice portfolio?', 'Pretend money ($10,000) to try your ideas at real prices before you risk your own. Nothing real is bought or sold. It shows how your picks do against simply holding the S&P 500.'],
  ['What is "What the money says"?', 'Odds from prediction markets (Kalshi, a US exchange regulated by the CFTC), where people bet real money on events like the Fed\u2019s next decision. A second opinion next to the experts on TV; it can be wrong too.'],
  ['Can my AI assistant use Econova?', 'Soon. We are building a connection so that an assistant like Claude or ChatGPT can read Econova\u2019s evidence when you ask it about your stocks. It only reads; it never trades.'],
  ['What do you know about me?', 'Your Google name and email, your list, and the shares and prices you choose to type. Nothing else, and it is never sold. You can download or delete it under Account.'],
];
export function help(root) {
  root.append(el('.head', {}, el('div', {}, el('h1', { text: 'How it works' }), el('.sub', { text: 'What every number on Econova means, in plain words.' }))),
    el('.grid.g2', {}, el('.card', {}, el('h2', { text: 'Questions' }), FAQ.map(([q, a]) => el('.theme', {}, el('b', { text: q }), el('span', { text: a })))),
      el('.card', {}, el('h2', { text: 'The words' }), WORDS.map(([w, d]) => el('.theme', {}, el('b', { text: w }), el('span', { text: d }))))));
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
    tile('Videos read today', s.videos_today, `${s.videos_kept} kept from the last four months`), tile('Stocks covered', s.stocks, `prices as of ${day(s.prices_as_of)}`),
    tile('TipRanks calls left', tr.remaining == null ? '—' : tr.remaining, tr.limit ? `of ${tr.limit} this month · ${tr.today || 0} used today` : 'No key, or not read yet')),
    el('.card', { style: { marginTop: '14px' } }, el('h2', { text: 'Problems in the last run' }), s.errors && s.errors.length ? el('.list', {}, s.errors.map(e => el('div', {}, el('span.body', { text: e })))) : el('p.small', { text: 'None.' })),
    el('.grid.g4', { style: { marginTop: '14px' } }, tile('Members', s.users, 'with an account'),
      tile('Active this week', s.active ? s.active.week : '—', s.active ? `${s.active.today} today · ${s.active.month} this month` : 'Counted from the next run'),
      tile('Using the features', s.following == null ? '—' : `${s.following} follow`, s.practising == null ? '' : `${s.practising} practising`),
      tile('Asking to join', s.waitlist == null ? '—' : s.waitlist, 'requests for an invitation')));
}

// ---------------------------------------------------------------- account
export function account(root, refresh) {
  const p = data.profile, u = data.user;
  root.append(el('.head', {}, el('div', {}, el('h1', { text: 'Account' }), el('.sub', { text: 'Your emails and your data.' }))));
  if (data.example) { root.append(el('.card.empty', {}, el('h3', { text: 'This is the example' }), 'Sign in to save your stocks and get your emails.', el('div', {}, el('button.btn.primary', { onclick: () => data.signIn().catch(e => toast(e.message)) }, 'Continue with Google')))); return; }
  const save = async patch => { try { await data.save({ prefs: { ...data.profile.prefs, ...patch } }); toast('Saved'); } catch (e) { toast(friendly(e)); } };
  const daily = [['every', 'Every weekday', 'A short table of your stocks after the US market closes.'], ['changes', 'Only when something changes', 'Nothing unless one of your stocks turns Bullish, Bearish or Split, or an analyst you follow makes a call.'], ['off', 'Never', 'No daily email.']];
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
      el('p.small', { style: { lineHeight: 1.6 }, text: 'We read the finance channels every day and note each analyst call on a stock. A stock is Bullish when the calls and Wall Street’s rating clearly favour it, Bearish when they are clearly against it, and Split when they disagree. Each analyst gets one vote (their latest call), recent calls count most, and a call counts more from an analyst whose past calls beat the market. Confidence (5% to 95%) is mostly how one-sided the views are, then how many there are and how earlier calls on that stock turned out.' }),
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
const pts = x => x == null ? '—' : `${x > 0 ? '+' : ''}${x} pts`;
export async function record(root) {
  root.append(el('.head', {}, el('div', {}, el('h1', { text: 'Track record' }),
    el('.sub', { text: 'How Econova’s own signal has done. We score ourselves the way we score the experts, misses included.' }))));
  const hold = el('div', {}, skeleton(360)); root.append(hold);
  const r = await data.market('record'); hold.textContent = '';
  if (!r) { hold.append(el('.card.empty', {}, el('h3', { text: 'No record yet' }), 'This fills in after the next update.')); return; }
  const rp = r.replay || {}, y = rp.yes || {}, n = rp.no || {}, all = rp.all || {}, lv = r.live || {};
  const spread = y.excess != null && n.excess != null ? Math.round((y.excess - n.excess) * 10) / 10 : null;
  hold.append(el('.grid.g4', {},
    tile('Bullish signals that beat the S&P 500', y.hit_pct == null ? '—' : y.hit_pct + '%', y.n ? `${y.right} of ${y.n} picks, over the next month` : 'Not enough history yet', y.hit_pct == null ? '' : y.hit_pct >= 50 ? 'up' : 'down'),
    tile('Bullish picks vs the S&P 500', pts(y.excess), 'on average, the month after', tone(y.excess)),
    tile('Bearish picks vs the S&P 500', pts(n.excess), n.n ? `average of ${n.n} picks; below zero means right` : 'No bearish picks yet', tone(n.excess == null ? null : -n.excess)),
    tile('Bullish minus Bearish', pts(spread), `Every stock discussed: ${pts(all.excess)}`, tone(spread))));

  // what $10,000 would have become
  const g = rp.growth;
  if (g) hold.append(el('.card.growth', { style: { marginTop: '14px' } }, el('h2', { text: 'What $10,000 would have become' }),
    el('.grid.g2', { style: { gap: '8px 28px' } },
      el('div', {}, el('.small', { text: 'Following the Bullish picks' }), el('.big', { class: tone(g.value - g.start), text: money(g.value, 'USD') }), el('span', { class: tone(g.value - g.start), text: pct((g.value / g.start - 1) * 100) })),
      el('div', {}, el('.small', { text: 'Left in the S&P 500' }), el('.big', { class: tone(g.sp500 - g.start), text: money(g.sp500, 'USD') }), el('span', { class: tone(g.sp500 - g.start), text: pct((g.sp500 / g.start - 1) * 100) }))),
    el('.list', { style: { marginTop: '10px' } }, g.path.map(x => el('div', {}, el('span.small', { style: { flex: 1 }, text: `${day(x.d)} → ${day(x.e)}: split across ${x.n} Bullish stock${x.n === 1 ? '' : 's'}` }),
      el('b', { text: money(x.v, 'USD') }), el('span.small', { text: `S&P 500 ${money(x.sp, 'USD')}` })))),
    el('p.small', { style: { marginTop: '10px', lineHeight: 1.6 }, text: `From ${day(g.from)} to ${day(g.to)}: at each step the money is split equally across the stocks the signal called Bullish, held for a month, then moved to the next month’s picks. No trading costs or taxes. A few months is a small sample: treat it as a first look, not a promise.` }),
    el('p.small', {}, 'Want to try your own picks? ', el('a', { href: '#/practice', text: 'Open the practice portfolio' }), '.')));

  // the replay, check by check
  const checks = (rp.checks || []).slice().reverse();
  const bar = v => { if (v == null) return el('span.small', { text: '—' });
    const w = Math.min(50, Math.abs(v) * 4);
    return el('.rbar', {}, el('span.rtrack', {}, el('i', { style: { width: w + '%', [v >= 0 ? 'left' : 'right']: '50%', background: v >= 0 ? 'var(--green)' : 'var(--red)' } })), el('b', { class: tone(v), text: pts(v) })); };
  const body = el('tbody');
  for (const c of checks) body.append(el('tr', {}, el('td', { class: 'small', style: { whiteSpace: 'nowrap' }, text: `${day(c.d)} → ${day(c.e)}` }),
    el('td', {}, bar(c.yes), el('.small', { text: c.n_yes ? `${c.n_yes} stock${c.n_yes === 1 ? '' : 's'}: ${c.picks.slice(0, 6).join(', ')}${c.n_yes > 6 ? '…' : ''}` : 'none' })),
    el('td', {}, bar(c.no), el('.small', { text: c.n_no ? `${c.n_no} stock${c.n_no === 1 ? '' : 's'}` : 'none' })),
    el('td.r.hide-s', { class: tone(c.sp500), text: pct(c.sp500) })));
  hold.append(el('.card.flush.replay', { style: { marginTop: '14px' } }, el('h2', { style: { padding: '16px 20px 0' }, text: 'The signal, replayed week by week' }),
    el('p.small', { style: { padding: '4px 20px 0' }, text: 'At each weekly check: the stocks the signal called Bullish and Bearish from the 30 days of calls before it, and how they did over the next month against the S&P 500.' }),
    checks.length ? el('.scroll', {}, el('table', {}, el('thead', {}, el('tr', {}, el('th', { text: 'Check → a month later' }), el('th', { text: 'Bullish picks vs S&P 500' }), el('th', { text: 'Bearish picks vs S&P 500' }), el('th.r.hide-s', { text: 'S&P 500' }))), body))
      : el('.empty', { text: 'Needs about six weeks of videos: the first check comes two weeks after the first video, and each is judged a month later.' })));

  // the live record
  const lrows = (lv.rows || []).slice(0, 20);
  const lbody = el('tbody');
  for (const x of lrows) lbody.append(el('tr.link', { tabindex: 0, onclick: () => go('#/s/' + encodeURIComponent(x.t)) }, el('td', {}, el('span.badge', { text: x.t })), el('td', {}, sig(x.s)),
    el('td', { class: 'small', text: `${day(x.from)} → ${x.to ? day(x.to) : 'now'}` }),
    el('td.r', {}, x.excess == null ? el('span.small', { text: 'too early' }) : el('span', { class: x.right ? 'up' : 'down', text: `${x.right ? 'Right' : 'Wrong'} · ${pts(x.excess)}` }))));
  const ly = lv.yes || {}, ln = lv.no || {};
  hold.append(el('.grid.g2', { style: { marginTop: '14px' } },
    el('.card.flush.live', {}, el('h2', { style: { padding: '16px 20px 0' }, text: 'Live: the real signals since ' + (lv.since ? day(lv.since) : 'the last rules change') }),
      el('p.small', { style: { padding: '4px 20px 0' }, text: lv.judged ? `Bullish right ${ly.right || 0} of ${ly.n || 0}, Bearish right ${ln.right || 0} of ${ln.n || 0}. ${lv.waiting || 0} more are too new to judge (under 3 market days).` : `${lv.waiting || 0} signals given so far; each is judged after 3 market days.` }),
      lrows.length ? el('.scroll', {}, el('table', {}, el('thead', {}, el('tr', {}, el('th', { text: 'Stock' }), el('th', { text: 'Signal' }), el('th', { text: 'Held' }), el('th.r', { text: 'vs S&P 500' }))), lbody)) : el('.empty', { text: 'No Bullish or Bearish signal yet.' })),
    el('.card', {}, el('h2', { text: 'Every expert call, scored' }),
      el('.kv.one', {}, ...[['Bullish calls that beat the S&P 500', r.calls && r.calls.bullish], ['Bearish calls that proved right', r.calls && r.calls.bearish]].map(([k, v]) =>
        el('div', {}, el('span', { text: k }), el('b', { text: v && v.hit_pct != null ? `${v.hit_pct}% (${v.right} of ${v.scored})` : '—' })))),
      el('p.small', { style: { marginTop: '10px', lineHeight: 1.6 }, text: 'The last four months of calls in the videos, each from the close after the video to the latest close. Taken all together, experts on air are right not much more often than a coin toss, which is why Econova weighs each one by their record instead of counting them all alike.' }),
      el('h2', { style: { marginTop: '18px' }, text: 'How this is worked out' }),
      el('ul.small.notes', {}, ...[
        'Replay: the signal from the video calls alone, by the same rules as the live one (one vote an analyst, fresh calls count most). Wall Street’s rating and the analysts’ stars are left out, because using today’s values for past weeks would be cheating.',
        'A Bullish pick is right when the stock beat the S&P 500 over the next 21 market days; a Bearish pick, when it trailed it.',
        'A stock is counted once at each weekly check, so a stock that stays Bullish for a month is counted several times.',
        'Small samples swing a lot. Treat a few weeks of record as a first look, not proof.'].map(t => el('li', { text: t }))))));
  if (r.shows && r.shows.length) hold.append(showsCard(r.shows));
  if ((rp.best || []).length) {
    const line = p => el('a', { href: '#/s/' + encodeURIComponent(p.t), style: { color: 'inherit', alignItems: 'center' } }, el('span.badge', { text: p.t }), el('span.body.small', { text: `${day(p.d)} → ${day(p.e)}` }), el('b', { class: tone(p.excess), text: pts(p.excess) }));
    hold.append(el('.grid.g2', { style: { marginTop: '14px' } }, el('.card', {}, el('h2', { text: 'Best Bullish picks' }), el('.list', {}, rp.best.map(line))),
      el('.card', {}, el('h2', { text: 'Worst Bullish picks' }), (rp.worst || []).length ? el('.list', {}, rp.worst.map(line)) : el('p.small', { text: 'None trailed the market.' }))));
  }
  hold.append(el('p.small', { style: { marginTop: '14px' }, text: 'Past results do not promise future ones. Econova describes what experts said; it is not personal financial advice.' }));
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
