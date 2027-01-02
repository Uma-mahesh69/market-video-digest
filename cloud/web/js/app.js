// The app: the front page, the frame around every page, Today (the brief), My stocks, Check a stock, and the stock page.
import { el, icon, logoMark, googleMark, pct, tone, money, num, day, ago, sig, stars, priceChart, toast, skeleton, safeUrl, fold, callWord, SIGNAL, says } from './ui.js';
import { data, portfolio, cleanTicker, friendly } from './data.js';
import { go, has, stockTable, rowMenu, addModal, holdingModal, addStocks, search, welcome, ideas, analysts, analyst, calendar, account, status, help, callsTable, record, feedbackModal, practice, timeMachine, more } from './pages.js';
import { workingsCard, patternsCard, portfolioPage } from './insight-views.js';
import { brief, dollars, headline, heavy, moneyBar } from './brief.js';
import { purse, entry, sheet, planList, adviceCard } from './brief-views.js';
import { verdict, plan, trackLine } from './advice.js';
import { recommendations, followed } from './advice-views.js';

const app = document.getElementById('app');
// Four questions, one page each, and one door to everything else.
const NAV = [['', 'Today', 'sun'], ['stocks', 'My stocks', 'list'], ['check', 'Check a stock', 'search'], ['portfolio', 'My portfolio', 'pie'], ['more', 'More', 'grid']];
// the pages behind More light up More in the menu
const UNDER = { tools: 'more', whatif: 'more', practice: 'more', calendar: 'more', ideas: 'more', analysts: 'more', a: 'more', record: 'more', status: 'more', follow: 'advice' };
const signIn = () => data.signIn().catch(e => toast(e.message));
// The private beta: only invited members get in (the database rules enforce it). While it is on, the front page shows
// no live data and no example; set it to false (and open public/demo in firestore.rules) to open the doors again.
const PRIVATE_BETA = true;

// ---------------------------------------------------------------- the front page
// An example of the brief, with invented companies: nothing on the front page is a claim about a real stock.
const EXAMPLE = {
  blocks: [['ORB', 'Orbit Chips', 46], ['CDR', 'Cedar Foods', 21], ['BLU', 'Bluebird Air', 18], ['HLM', 'Helm Bank', 15]].map(([ticker, name, weight]) => ({ ticker, name, weight })),
  items: [{ ticker: 'ORB', owned: true, tone: 'warn', what: 'Orbit Chips reports its results in 3 days', why: 'The price can jump or drop that day. It is 46% of your money.', next: 'See what experts say', source: { text: 'Company calendar' } },
    { ticker: 'BLU', owned: true, tone: 'bad', what: 'Experts turned negative on Bluebird Air', why: 'They were mixed before. It is 18% of your money.', next: 'See both sides', source: { text: 'Watch the moment they said it' } }] };
function landing() {
  document.title = 'Econova: what matters to your stocks, in a minute a day';
  const drawn = (total, items, blocks, note) => [el('.peek-h', {}, el('b', { text: headline(items.length, total) }), el('span.small', { text: note })),
    purse(blocks, { flagged: new Set(items.map(i => i.ticker)), links: false }), ...items.slice(0, 2).map(i => entry(i, { links: false })),
    el('p.small', { text: total > items.length ? `The other ${total - items.length}: nothing new.` : '' })];
  const peek = el('.peek', {}, ...drawn(4, EXAMPLE.items, EXAMPLE.blocks, 'Example, invented companies'));
  const tryExample = async b => { b.disabled = true; try { await data.startExample(); render(); } catch (e) { toast(e.message || friendly(e)); b.disabled = false; } };
  const google = label => el('button.btn.primary.lg.gbtn', { onclick: signIn }, el('span.g', {}, googleMark()), label);
  const cta = () => PRIVATE_BETA ? [google('Member sign in'), el('button.btn.lg', { onclick: signIn }, 'Request an invitation')]
    : [google('Continue with Google'), el('button.btn.lg', { onclick: e => tryExample(e.currentTarget) }, 'See a live example')];
  app.replaceChildren(el('.land', {},
    el('header', {}, el('a.logo', { href: '#/' }, logoMark(), el('span', { text: 'Econova' })), el('span.sp'), el('button.btn', { onclick: signIn }, 'Sign in')),
    el('.hero-l', {},
      el('div', {}, el('h1', { text: 'Know what matters to your stocks, in a minute a day.' }),
        el('p.lede', { text: 'Econova goes through finance shows, Wall Street ratings, prices and company dates. Then it tells you, in plain words, what changed on the stocks you own and why it matters to you.' }),
        el('.cta', {}, cta()),
        el('p.fine', {}, PRIVATE_BETA ? 'Private beta, by invitation. No invitation yet? Sign in with Google and ask for one. By continuing you agree to the '
          : 'Free during the beta. By continuing you agree to the ', el('a', { href: '/terms.html', text: 'terms' }), ' and the ', el('a', { href: '/privacy.html', text: 'privacy policy' }), '.')),
      peek),
    el('section.plain', {}, el('h2', { text: 'We do the listening. You get the point.' }),
      el('.plain-g', {}, el('blockquote', {}, el('p', { text: '“Look, multiple compression is the story here. You’ve got negative revisions into the print, the setup is asymmetric to the downside, and we’d fade any strength until guidance resets…”' }), el('cite', { text: 'What a finance show sounds like (invented)' })),
        el('div', {}, el('p.said', { text: 'This expert expects the price to fall, and thinks the company will lower its forecast.' }), el('p.small', { text: 'What Econova tells you, with a link to the moment it was said.' })))),
    el('section', {}, el('h2', { text: 'What we will not do' }), el('.wont', {}, ...[
      ['Tell you to buy or sell', 'We show what changed and what it means for you. The decision stays yours.'],
      ['Promise you profits', 'Experts are often wrong. Their opinions are judged three months later against the market, and we show the misses too.'],
      ['Bury you in text', 'If nothing important happened to your stocks, we say so in one line.']]
      .map(([h, p]) => el('div', {}, el('h3', { text: h }), el('p', { text: p }))))),
    el('section.cta-band', {}, el('div', {}, el('h2', { text: PRIVATE_BETA ? 'Have an invitation?' : 'See what matters to your stocks.' }), el('p', { text: PRIVATE_BETA ? 'Sign in with the Google account it was sent to, and pick your stocks.' : 'Sign in with Google and pick your stocks.' })), el('.cta', {}, cta())),
    el('footer', {}, el('.foot-l', {}, el('span', { text: 'Shows we watch: CNBC Television, Bloomberg Television, Yahoo Finance, Schwab Network, Fox Business and TheStreet.' }), el('span.sp'),
      el('a', { href: '/privacy.html', text: 'Privacy' }), el('a', { href: '/terms.html', text: 'Terms' })),
      el('p', { text: 'Econova describes what market experts said and how they have done. It is not personal financial advice, and experts are often wrong. Ratings from TipRanks; odds from Kalshi; prices are daily closes and can be delayed.' }))));
  if (PRIVATE_BETA) return;
  data.publicExample().then(d => {   // the doors are open: today's real brief on the starter list
    const { items } = brief(d.cards || []);
    if (items.length) peek.replaceChildren(...drawn(d.cards.length, items, [], 'Live, on our starter list'));
  }).catch(() => { /* no example to show: the invented one stays */ });
}

// Signed in with an address that is not on the members list: say so plainly, and how to get in.
function notInvited() {
  document.title = 'Private beta · Econova';
  const again = async () => { await data.signOut(); signIn(); };
  const ask = el('.ask', {}, skeleton(40));
  const drawAsk = async () => {
    const got = await data.waitlisted();
    if (got) { ask.replaceChildren(el('.banner', {}, icon('check'), ` You asked for a place on ${day(got.at.slice(0, 10))}. We will email ${got.email} when there is one.`)); return; }
    const note = el('input.input', { placeholder: 'Optional: what would you use Econova for?', maxlength: 300 });
    const btn = el('button.btn.primary', { onclick: async () => { btn.disabled = true; try { await data.askToJoin(note.value.trim()); toast('Thanks! Your request is with the team.'); drawAsk(); } catch (e) { btn.disabled = false; toast(friendly(e)); } } }, 'Ask for an invitation');
    ask.replaceChildren(el('.row', { style: { flexWrap: 'wrap', gap: '8px' } }, note, btn));
  };
  drawAsk();
  app.replaceChildren(el('.center', {}, el('.card.invite', {}, el('a.logo', { href: '#/' }, logoMark(), el('span', { text: 'Econova' })),
    el('h1', { text: 'Econova is invitation-only for now' }),
    el('p', {}, 'You are signed in as ', el('b', { text: data.user.email || 'this account' }), ', which is not on the members list.'),
    el('p.small', { text: 'If you were invited, sign in with the Google account the invitation was sent to. Otherwise, ask for a place: the team reads every request.' }),
    ask,
    el('.row', { style: { marginTop: '18px', flexWrap: 'wrap' } }, el('button.btn.primary', { onclick: again }, 'Use another Google account'), el('button.btn', { onclick: () => data.signOut() }, icon('out'), 'Sign out')))));
}

// per-device conveniences only (a page seen); never anything that must be kept
const localSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* private window */ } };

// ---------------------------------------------------------------- the frame
// A box that finds a stock and opens its page: small at the top of every page, large on "Check a stock".
function searchBox(placeholder, large) {
  const input = el('input', { placeholder, autocomplete: 'off', 'aria-label': 'Search a stock' }), results = el('.results', { hidden: true });
  let timer;
  input.oninput = () => { clearTimeout(timer); timer = setTimeout(async () => {
    const q = input.value.trim().toUpperCase(); results.textContent = '';
    if (!q) { results.hidden = true; return; }
    const hits = search(await data.symbols(), q), typed = cleanTicker(q);
    if (typed && !hits.some(h => h[0] === typed)) hits.push([typed, 'Look up this ticker']);
    for (const [t, nm] of hits) results.append(el('button', { onclick: () => { input.value = ''; results.hidden = true; go('#/s/' + encodeURIComponent(t)); } }, el('span.badge', { text: t }), el('span.nm', { text: nm })));
    results.hidden = !hits.length;
  }, 120); };
  input.onkeydown = e => { if (e.key === 'Enter') { const b = results.querySelector('button'); if (b && !results.hidden) b.click(); } if (e.key === 'Escape') { results.hidden = true; input.blur(); } };
  input.onblur = () => setTimeout(() => { results.hidden = true; }, 180);
  return el('.search' + (large ? '.large' : ''), {}, icon('search'), input, results);
}
let fresh = null;
function shell(active, page) {
  const p = data.profile || {}, name = (p.name || p.email || 'You');
  const nav = (cls, items = NAV) => el(cls, {}, items.map(([h, label, ic]) => el('a', { href: '#/' + h, 'aria-current': active === h ? 'page' : null }, icon(ic), el('span', { text: label }))));
  const freshBox = el('.fresh'), face = () => data.user && data.user.photoURL ? el('img.avatar', { src: data.user.photoURL, alt: '', referrerpolicy: 'no-referrer' }) : el('.avatar', { text: name[0].toUpperCase() });
  const top = el('.top', {}, el('a.logo', { href: '#/', 'aria-label': 'Econova, today' }, logoMark()), active === 'check' ? null : searchBox('Search any stock'), el('span.top-sp'),
    data.example ? el('button.btn.primary.sm', { onclick: signIn }, el('span.hide-m', { text: 'Sign in to save' }), el('span.hide-desktop', { text: 'Sign in' })) :
      el('a', { href: '#/account', 'aria-label': 'Account', class: 'hide-desktop' }, face()));
  const main = el('.main', {}, top, page, el('p.foot', { text: data.preview ? 'You are seeing the team preview of advice. No lawyer has reviewed it: do not pass it on. Prices are daily closes.'
    : 'Econova describes what experts said and how they have done. It is not financial advice, and experts are often wrong. Prices are daily closes.' }));
  app.replaceChildren(el('.shell', {},
    el('aside.side', {}, el('a.logo', { href: '#/' }, logoMark(), el('span', { text: 'Econova' })),
      // the team preview's page sits in the side menu; on a phone it is reached from Today and More
      nav('nav.nav', data.preview ? [...NAV.slice(0, -1), ['advice', 'Advice', 'check'], NAV[NAV.length - 1]] : NAV), el('span.fill'),
      el('nav.nav', { 'aria-label': 'Help' }, el('a', { href: '#/help', 'aria-current': active === 'help' ? 'page' : null }, icon('info'), el('span', { text: 'How it works' })),
        data.example ? null : el('a', { href: '#', class: 'fb-link', onclick: e => { e.preventDefault(); feedbackModal(); } }, icon('chat'), el('span', { text: 'Send feedback' }))),
      freshBox,
      data.example ? el('button.btn.primary', { onclick: signIn }, 'Sign in to save') :
        el('a.me', { href: '#/account' }, face(), el('.who', {}, el('b', { text: p.name || 'Account' }), el('span.small', { text: p.email || '' })))),
    main, nav('nav.tabbar')));
  window.onscroll = () => top.classList.toggle('scrolled', window.scrollY > 4);
  const showFresh = s => { if (s && s.last_run) freshBox.textContent = `Updated ${ago(s.last_run)}`; };
  if (fresh) showFresh(fresh); else if (!data.example) data.market('status').then(s => { fresh = s; showFresh(s); }).catch(() => {});
}

// ---------------------------------------------------------------- Today: the brief
const noStocks = () => el('.card.empty', {}, el('h3', { text: 'Add your stocks to get your brief' }), 'Pick a starter list, search, or paste your watchlist.', el('div', {}, el('button.btn.primary', { onclick: () => addModal(render) }, icon('plus'), 'Add stocks')));
async function today(root) {
  const p = data.profile, date = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  if (data.example) root.append(el('.banner', { style: { marginBottom: '14px' } }, 'This is a live example. Make it yours: your stocks, your emails.', el('span.sp'), el('button.btn.primary.sm', { onclick: signIn }, 'Continue with Google')));
  const hold = el('div', {}, skeleton(120), el('div', { style: { height: '14px' } }), skeleton(320)); root.append(hold);
  if (!p.stocks.length) { hold.replaceChildren(el('.head', {}, el('h1', { text: 'Today' })), noStocks()); return; }
  const [cards, overview, experts, advice] = await Promise.all([data.cards(p.stocks.map(s => s.t)), data.market('overview').catch(() => null), data.example ? null : data.market('analysts').catch(() => null),
    data.advice(p.stocks.map(s => s.t))]);
  const pf = portfolio(p, cards), rows = pf.rows, { items, quiet } = brief(rows), flagged = new Set(items.map(i => i.ticker));
  const priced = rows.map(r => r.as_of).filter(Boolean).sort().pop();
  const big = heavy(rows, pf.total, pf.currency);

  // your money, drawn once: what needs a look is dark, so its size says how much it matters
  const bar = pf.total ? el('section.purse-w', {}, purse(moneyBar(rows), { flagged }),
    el('p.small', {}, el('b', { text: 'Your money.' }), ` Each block is a stock you own${items.some(i => i.owned) ? '; the highlighted ones need a look' : ''}. `, big ? el('a', { href: '#/portfolio', text: big.what }) : null))
    : el('.nudge', {}, el('p', { text: 'Tell us how many shares you own, and your brief will show what matters most to your money.' }), el('button.btn.sm', { onclick: () => holdingModal(rows[0], render) }, 'Add my shares'));

  const list = el('.card.looks'), SHOW = 4;
  const drawItems = all => list.replaceChildren(...(all ? items : items.slice(0, SHOW)).map(i => entry(i)),
    ...(!all && items.length > SHOW ? [el('button.btn.ghost.more-b', { onclick: () => drawItems(true) }, `Show ${items.length - SHOW} more`)] : []));
  if (items.length) drawItems(false); else list.replaceChildren(el('.calm', {}, el('h2', { text: 'You can close this page' }), el('p', { text: 'No big price moves, no results due this week, and the experts have not changed their minds on your stocks.' })));

  const about = rows.reduce((a, r) => a + ['bullish', 'bearish', 'neutral', 'mixed'].reduce((n, k) => n + ((r.calls || {})[k] || 0), 0), 0);
  const side = el('aside.rail', {},
    quiet.length && items.length ? el('section', {}, el('h2', { text: `Nothing new on ${quiet.length === 1 ? 'this one' : `these ${quiet.length}`}` }), el('.quiet', {}, quiet.map(r =>
      el('a', { href: '#/s/' + encodeURIComponent(r.ticker) }, el('span', { text: r.name || r.ticker }), el('span', { class: tone(r.change_pct_day), text: r.pending ? 'Fetching…' : pct(r.change_pct_day) }))))) : null,
    overview && overview.videos ? el('section.did', {}, el('h2', { text: 'What we did for you' }), el('ul', {},
      el('li', {}, el('b', { text: num(overview.videos, 0) }), ` finance video${overview.videos === 1 ? '' : 's'} gone through in the last 30 days`),
      el('li', {}, el('b', { text: num(about, 0) }), ` expert opinion${about === 1 ? '' : 's'} found on your stocks`),
      el('li', {}, el('b', { text: rows.length }), ` stock${rows.length === 1 ? '' : 's'} checked for price moves and company dates`))) : null);
  const would = plan(rows, advice);
  const followed = experts && experts.rows && (p.follows || []).length ? following(experts.rows) : null;
  hold.replaceChildren(el('.head.day', {}, el('div', {}, el('h1', { text: headline(items.length, rows.length) }), el('.sub', { text: `${date}${priced ? `. Prices from ${day(priced)}.` : ''}` }))), bar,
    el('.today', {}, el('.stack', {}, would.length ? planList(would) : null, list, followed), side));
}

// The analysts you follow and their newest calls, on any stock. Before you follow anyone: the best-rated few, to start.
function following(rows) {
  const mine = (data.profile.follows || []).map(n => rows.find(r => r.analyst === n)).filter(Boolean);
  if (!mine.length) return null;
  const since = new Date(Date.now() - 21 * 86400000).toISOString().slice(0, 10);
  const calls = mine.flatMap(r => (r.recent || []).filter(c => c.day >= since && (c.view === 'bullish' || c.view === 'bearish')).map(c => ({ ...c, analyst: r.analyst, stars: r.stars })))
    .sort((a, b) => b.day.localeCompare(a.day)).slice(0, 6);
  return el('.card.follows', {}, el('h2', {}, 'From the experts you follow', el('span.sp'), el('a.small', { href: '#/analysts', text: 'Manage' })),
    calls.length ? el('.list', {}, calls.map(c => el('div', { style: { alignItems: 'center' } }, el('a.badge', { href: '#/s/' + encodeURIComponent(c.ticker), text: c.ticker }),
      el('.body', {}, el('a', { href: '#/a/' + encodeURIComponent(c.analyst), style: { fontWeight: 600 }, text: c.analyst }), el('.small', { text: (c.reason || '').slice(0, 120) })),
      el('span.pill.' + c.view, { text: callWord(c.view) }), el('span.small', { text: day(c.day) }))))
      : el('p.small', { text: `No new calls from ${mine.map(r => r.analyst).slice(0, 3).join(', ')} in the last three weeks.` }));
}

// ---------------------------------------------------------------- My stocks: the list, and what you hold
async function myStocks(root) {
  const p = data.profile, sub = el('.sub', { text: `${p.stocks.length} on your list` });
  root.append(el('.head', {}, el('div', {}, el('h1', { text: 'My stocks' }), sub), el('span.sp'), el('button.btn.primary', { onclick: () => addModal(render) }, icon('plus'), 'Add stocks')));
  if (!p.stocks.length) { root.append(noStocks()); return; }
  const card = el('.card.flush', {}, skeleton(320)); root.append(card);
  const pf = portfolio(p, await data.cards(p.stocks.map(s => s.t))), rows = pf.rows, owned = rows.filter(r => r.owned).length;
  if (pf.total) sub.replaceChildren('The ones you own are worth ', el('b', { text: money(pf.total, pf.currency) }), ', ', el('b', { class: tone(pf.dayChange), text: pct(pf.dayChange) }), ' on the last market day',
    ...(pf.gain_pct != null ? [' and ', el('b', { class: tone(pf.gain_pct), text: pct(pf.gain_pct) }), ' since you bought'] : []), '.');
  else sub.replaceChildren(`${rows.length} on your list. `, el('a', { href: '#', onclick: e => { e.preventDefault(); holdingModal(rows[0], render); } }, 'Add the shares you own'), ' to see what they are worth.');
  let filter = 'all', view = 'experts';
  const seg = (label, options, now, set) => el('.seg', { role: 'group', 'aria-label': label }, options.map(([k, text]) => el('button', { 'aria-pressed': String(k === now), onclick: () => { set(k); draw(); } }, text)));
  const draw = () => {
    const list = rows.filter(r => filter === 'all' || (filter === 'own') === r.owned);
    card.replaceChildren(el('.row.bar-row', {}, owned && owned < rows.length ? seg('Which stocks', [['all', `All ${rows.length}`], ['own', `I own ${owned}`], ['watch', `I watch ${rows.length - owned}`]], filter, k => { filter = k; }) : null,
      el('span.sp'), seg('Columns', [['experts', 'Simple'], ['performance', 'More numbers']], view, k => { view = k; })),
      stockTable('mine', list, r => rowMenu(r, render), view));
  };
  draw();
}

// ---------------------------------------------------------------- Check a stock: before acting on a tip
async function check(root) {
  const talk = el('section.talk');
  root.append(el('.check', {}, el('h1', { text: 'Heard about a stock? Check it first.' }),
    el('p.sub', { text: 'See what experts think, how the price has moved, what is coming up, and what it would mean for you.' }),
    searchBox('Company or ticker, like Apple or AAPL', true), talk));
  const o = await data.market('overview').catch(() => null), hot = ((o && o.lists && o.lists.discussed) || []).map(t => o.rows[t]).filter(Boolean).slice(0, 8);
  if (hot.length) talk.append(el('h2', { text: 'Most talked about on finance shows this month' }), el('.hot', {}, hot.map(r =>
    el('a', { href: '#/s/' + encodeURIComponent(r.ticker) }, el('b', { text: r.name || r.ticker }), sig(r.signal)))));
}

// ---------------------------------------------------------------- one stock
const SCALE = ['Strong Sell', 'Moderate Sell', 'Hold', 'Moderate Buy', 'Strong Buy'];
function kv(label, value, cls) { return el('div', {}, el('span', { text: label }), el('b', { class: cls || '', text: value == null || value === '' ? '—' : value })); }

// The page's first screen: four questions a person would ask, each answered in a few words.
function answers(c, t, row, pf) {
  const calls = c.calls || {}, heard = ['bullish', 'bearish', 'neutral', 'mixed'].reduce((n, k) => n + (calls[k] || 0), 0), at = SCALE.indexOf((c.street || {}).consensus);
  const wall = at < 0 ? '' : at > 2 ? 'Wall Street analysts are positive.' : at < 2 ? 'Wall Street analysts are negative.' : 'Wall Street analysts are neutral.';
  const past = c.track && c.track.scored >= 3 ? `Earlier opinions on it were right ${c.track.right} of ${c.track.scored} times.` : 'It is too early to say how often they are right about it.';
  const experts = ['What do experts think?', [sig(c.signal), el('span.say1', { text: says(c.signal, c.confidence_pct) })],
    c.signal === 'none' ? '' : [heard ? `${heard} opinion${heard === 1 ? '' : 's'} on finance shows this month.` : 'Nobody on the shows talked about it this month.', wall, past].filter(Boolean).join(' '),
    c.workings ? el('a.small', { href: '#', onclick: e => { e.preventDefault(); const f = document.getElementById('f-working'); if (f) { f.open = true; f.scrollIntoView({ behavior: 'smooth', block: 'start' }); } } }, 'Who said what') : null];
  const m = c.change_pct_month, h = c.from_high_pct;
  const price = ['How has the price moved?', m == null ? 'We do not have a month of prices yet' : Math.abs(m) < 0.5 ? 'About the same as a month ago' : `${m > 0 ? 'Up' : 'Down'} ${Math.abs(m).toFixed(Math.abs(m) < 10 ? 1 : 0)}% in a month`,
    h == null ? '' : h > -3 ? 'It is close to its highest price of the past year.' : `It is ${Math.abs(Math.round(h))}% below its highest price of the past year.`];
  const d = c.days_to_earnings, near = d != null && d >= 0 && d <= 21;
  const next = ['Is anything coming up?', near ? `Company results ${d === 0 ? 'today' : d === 1 ? 'tomorrow' : `in ${d} days`}` : 'Nothing we know of in the next three weeks',
    near ? 'The price can jump or drop that day.' : (c.street || {}).next_earnings ? `The next company results are on ${day(c.street.next_earnings)}.` : ''];
  let mine;
  if (row && row.owned) {
    const gain = row.gain_pct != null ? ` You are ${row.gain_pct >= 0 ? 'up' : 'down'} ${Math.abs(Math.round(row.gain_pct))}% since you bought.` : '';
    mine = ['How much does it matter to you?', row.weight != null ? `It is ${Math.round(row.weight)}% of your money` : `You own ${num(row.shares, 4)} shares`,
      `${dollars(row.value, row.currency)} in ${num(row.shares, 4)} share${row.shares === 1 ? '' : 's'}.${gain}${row.value ? ` If it fell 20%, you would lose about ${dollars(row.value * 0.2, row.currency)}.` : ''}`,
      pf.total ? purse(moneyBar(pf.rows), { here: t }) : null];
  } else mine = ['How much does it matter to you?', 'You have not told us you own it', 'If you do, add your shares to see how much of your money rides on it. If you are thinking about it, you can try it with pretend money first.',
    el('a.small', { href: '#/practice', text: 'Practice with pretend money' })];
  return sheet([moved(c), experts, price, healthy(c), next, mine]);
}
// Why did it move? Only on a day with a move worth explaining; "no clear reason" is an honest answer.
function moved(c) {
  const w = c.why;
  if (!w || w.day !== c.as_of) return null;
  const link = r => safeUrl(r.link) ? [' ', el('a', { href: safeUrl(r.link), target: '_blank', rel: 'noopener', text: r.kind === 'filing' ? 'Read the filing' : 'Watch the moment' })] : null;
  return ['Why did it move?', w.clear ? `It ${w.pct > 0 ? 'rose' : 'fell'} ${Math.abs(w.pct)}% on ${day(w.day)}` : `We found no clear reason for the ${Math.abs(w.pct)}% ${w.pct > 0 ? 'rise' : 'fall'}`,
    w.clear ? '' : 'Prices often move without one.', w.reasons.length ? el('ul.reasons', {}, w.reasons.map(r => el('li', {}, r.text, link(r)))) : null];
}
// Is the business itself all right? From the figures the company filed; nothing to do with the price.
function healthy(c) {
  const rows = c.checks || [];
  if (!rows.length) return null;
  const n = m => rows.filter(r => r.mark === m).length;
  return ['Is the company healthy?', n('bad') ? 'There are worries' : n('good') === rows.length ? 'It looks healthy' : 'Mostly fine',
    '', el('ul.checks', {}, rows.map(r => el('li', {}, el('i.mark.' + (r.mark === 'mixed' ? 'warn' : r.mark)), r.text)))];
}

async function stock(root, t) {
  t = cleanTicker(t);
  root.append(has(t) ? el('a.crumb', { href: '#/stocks' }, icon('left'), 'My stocks') : el('a.crumb', { href: '#/check' }, icon('left'), 'Check a stock'));
  const hold = el('div', {}, skeleton(60), el('div', { style: { height: '14px' } }), skeleton(320)); root.append(hold);
  if (!t) { hold.replaceChildren(el('.card.empty', {}, el('h3', { text: 'That is not a ticker' }), 'Search for a company in the box at the top.')); return; }
  const list = ((data.profile && data.profile.stocks) || []).map(s => s.t);
  const [c, ch, all, advice] = await Promise.all([data.card(t), data.chart(t).catch(() => null), data.cards(list).catch(() => ({})), data.advice([t, '_record'])]);
  if (!c || c.unknown) {
    if (!c) data.request(t);
    hold.replaceChildren(el('.card.empty', {}, el('h3', { text: c ? `We could not find ${t}` : `We are starting to cover ${t}` }),
      c ? 'Check the ticker. US stocks are written as they are (AAPL); for other markets add the exchange, like RELIANCE.NS.' : 'Its price and the experts’ view arrive within the hour. Add it to your stocks and it will be in your brief when ready.',
      !c && !has(t) && data.profile ? el('div', {}, el('button.btn.primary', { onclick: async () => { await addStocks([t]); toast(`${t} added`); go('#/stocks'); } }, icon('plus'), 'Add to my stocks')) : null));
    return;
  }
  document.title = `${c.name || t}${c.signal === 'none' ? '' : ': ' + SIGNAL[c.signal]} · Econova`;
  const st = c.street || {}, pf = portfolio(data.profile, all), row = pf.rows.find(r => r.ticker === t);
  const act = el('span');
  const drawAct = () => act.replaceChildren(has(t) ? el('button.btn', { onclick: () => holdingModal({ ...c, ticker: t }, render) }, icon('edit'), row && row.owned ? 'Edit my shares' : 'Add my shares') :
    el('button.btn.primary', { onclick: async () => { await addStocks([t]); toast(`${t} added to your stocks`); drawAct(); } }, icon('plus'), 'Add to my stocks'));
  drawAct();

  // the chart, with a choice of period
  const chartBox = el('div'); let span = 66;
  const dates = (ch && ch.d) || [], closes = (ch && ch.c) || c.spark || [];
  const fallbackDates = dates.length ? dates : closes.map(() => '');
  const seg = el('.seg'), moveEl = el('span', { style: { fontWeight: 600 } });
  const drawChart = () => {
    seg.replaceChildren(...[[22, '1 month'], [66, '3 months'], [130, '6 months'], [260, '1 year']].filter(([n]) => n <= 66 || closes.length > n * 0.7).map(([n, label]) => el('button', { 'aria-pressed': String(n === span), onclick: () => { span = n; drawChart(); } }, label)));
    const d = fallbackDates.slice(-span), v = closes.slice(-span);
    chartBox.replaceChildren(priceChart(d, v, (c.calls_list || []).filter(x => !d[0] || x.day >= d[0]), c.currency));
    const move = v.length > 1 ? (v[v.length - 1] / v[0] - 1) * 100 : null;
    moveEl.className = tone(move); moveEl.textContent = move == null ? '' : pct(move);
  };
  drawChart();

  // both sides, in the experts' words
  const side = (title, list, cls) => el('.card', {}, el('h2', { text: title }), list.length ? el('.say.' + cls, {}, list.slice(0, 2).map(b => el('blockquote', {}, b.text,
    el('cite', {}, b.analyst ? el('a', { href: '#/a/' + encodeURIComponent(b.analyst), text: b.analyst }) : b.channel, `, ${day(b.day)}. `, safeUrl(b.link) ? el('a', { href: b.link, target: '_blank', rel: 'noopener', text: 'Watch the moment' }) : null))))
    : el('p.small', { text: 'Nobody made this case in the last three months.' }));

  // the rest, folded: a title and a one-line summary each, opened when wanted
  const at = SCALE.indexOf(st.consensus), calls = c.calls_list || [], w = c.workings, p = c.patterns, L = c.long;
  const street = el('.street', {}, st.consensus ? el('div', {},
    el('b.big', { class: at > 2 ? 'up' : at >= 0 && at < 2 ? 'down' : '', text: st.consensus }),
    at >= 0 ? el('.scale', {}, SCALE.map((_, i) => el('i', { class: i === at ? 'on' : '', style: { background: i === at ? (i > 2 ? 'var(--green)' : i < 2 ? 'var(--red)' : 'var(--grey)') : null } }))) : null,
    el('.kv.one', { style: { marginTop: '10px' } }, kv('Price they expect in 12 months', st.price_target != null ? `${money(st.price_target, c.currency)} (${pct(st.upside_pct)})` : null, tone(st.upside_pct)),
      kv('TipRanks Smart Score', st.smart_score != null ? `${st.smart_score} / 10` : null)), safeUrl(st.url) ? el('a.small', { href: safeUrl(st.url), target: '_blank', rel: 'noopener', text: 'See it on TipRanks' }) : null)
    : el('p.small', { text: 'Wall Street’s rating for this stock has not been read yet.' }));
  const stats = el('.kv', {},
    kv('Market cap', st.market_cap ? money(st.market_cap, c.currency, true) : null), kv('P/E', c.pe != null ? num(c.pe) : null),
    kv('Dividend yield', st.dividend_yield_pct != null ? (st.dividend_yield_pct >= 0.01 ? num(st.dividend_yield_pct, 2) + '%' : 'None') : null), kv('Sector', c.sector),
    kv('Week', pct(c.change_pct_week), tone(c.change_pct_week)), kv('Month', pct(c.change_pct_month), tone(c.change_pct_month)),
    kv('This year', pct(st.ytd_pct), tone(st.ytd_pct)), kv('12 months', pct(st.year_pct), tone(st.year_pct)),
    kv('1-year low', money(c.low_52w, c.currency)), kv('1-year high', money(c.high_52w, c.currency)),
    kv('Off 1-year high', pct(c.from_high_pct), tone(c.from_high_pct)), kv('Hedge funds, insiders (0–100)', st.hedge_fund_score != null ? `${Math.round(st.hedge_fund_score * 100)}, ${st.insider_score == null ? '—' : Math.round(st.insider_score * 100)}` : null));
  const best = (c.experts || []).find(e => e.scored >= 2);
  const folds = el('.folds', {}, el('h2.more', { text: 'The detail, if you want it' }),
    fold('Who has been right about it', best ? `${best.analyst}: ${best.right} of ${best.scored}` : 'Too early to judge', rightAbout(t, c.experts || [])),
    calls.length ? fold('What each expert said', `${calls.length} opinion${calls.length === 1 ? '' : 's'} in the last three months, with the moment in the video`, callsTable(calls, false)) : null,
    fold('Wall Street’s rating', st.consensus || 'Not read yet', street),
    w ? Object.assign(fold('How the experts’ view is reached', 'Who counted, and the rules in plain words', workingsCard(c)), { id: 'f-working' }) : null,
    c.filings && c.filings.length ? fold('What the company filed lately', `${c.filings.length} notice${c.filings.length === 1 ? '' : 's'} to the US regulator in the last month`, filedList(c.filings)) : null,
    fold('The long run', L && L.r['5y'] != null ? `${pct(L.r['5y'])} a year over 5 years, the S&P 500 ${pct((L.sp || {})['5y'])}` : 'Returns, worst falls and year by year', longRun(c, t)),
    c.trend ? fold('Opinions month by month', 'Is the mood changing?', moodByMonth(c.trend)) : null,
    fold('Key numbers', 'Company size, price against profit, dividends', stats),
    p ? fold('Price patterns', 'For people who read charts', patternsCard(c, ch)) : null);

  hold.replaceChildren(
    el('.quote', {}, el('div', {}, el('h1', { text: c.name || t }), el('.small', { text: [t, c.sector].filter(Boolean).join(', ') })), el('span.sp'),
      el('.pxs', {}, el('.px', { text: money(c.price, c.currency) }), el('div', {}, el('b', { class: tone(c.change_pct_day), text: pct(c.change_pct_day) }), el('span.small', { text: ` on ${day(c.as_of)}. ` }),
        el('a.small.gf', { href: 'https://www.google.com/finance?q=' + encodeURIComponent(t), target: '_blank', rel: 'noopener', text: 'Live price on Google Finance' }))), act),
    advice[t] ? adviceCard(verdict(advice[t], row), trackLine(advice._record)) : null,
    answers(c, t, row, pf),
    el('.grid.g2.gap', {}, side('Why some like it', c.bulls || [], 'bull'), side('Why some do not', c.bears || [], 'bear')),
    el('.card.gap', {}, el('h2', {}, 'Price ', moveEl, el('span.sp'), seg), chartBox,
      el('p.small', { style: { marginTop: '6px' }, text: '▲ an expert was positive, ▼ negative. Click one to watch the moment.' })),
    folds);
}

function filedList(rows) {
  return el('.card', {}, el('h2', { text: 'What the company filed lately' }), el('.list', {}, rows.map(f => el('div', { style: { alignItems: 'center' } },
    el('.body', {}, el('span', { text: `The company ${f.what}.` })), safeUrl(f.link) ? el('a.small', { href: safeUrl(f.link), target: '_blank', rel: 'noopener', text: 'Read it' }) : null, el('span.small', { text: day(f.d) })))),
    el('p.small', { style: { marginTop: '10px' }, text: 'Notices companies must send the SEC, the US market regulator, when something important happens.' }));
}

// The long run: returns per year with dividends against the S&P 500, the worst fall, how bumpy it is, year by year.
const monthName = m => m ? new Date(m + '-15T12:00:00').toLocaleDateString(undefined, { month: 'short', year: 'numeric' }) : '';
function longRun(c, t) {
  const L = c.long, R = c.risk, st = c.street || {};
  const link = el('a.btn', { href: '#/whatif/' + encodeURIComponent(t) }, icon('rewind'), 'What if you had invested? The time machine');
  if (!L && !R) return el('.card', { style: { marginTop: '14px' } }, el('h2', { text: 'The long run' }),
    el('p.small', { text: 'Its long price history arrives within a day or two of a stock first being looked at.' }), el('div', { style: { marginTop: '12px' } }, link));
  const body = el('tbody');
  const line = (label, mine, market) => body.append(el('tr', {}, el('td', { text: label }), el('td.r', { class: tone(mine), text: mine == null ? '—' : pct(mine) }),
    el('td.r', { class: tone(market), text: market == null ? '—' : pct(market) })));
  if (L) {
    for (const [label, k] of [['1 year', '1y'], ['3 years', '3y'], ['5 years', '5y'], ['10 years', '10y']]) if (L.r[k] != null) line(label, L.r[k], (L.sp || {})[k]);
    line(`Since ${monthName(L.since)}`, L.r_max, L.sp_max);
  }
  const f = L && L.fall5, yieldPct = st.dividend_yield_pct;
  const facts = el('.kv.one', { style: { marginTop: '12px' } },
    f ? kv('Worst fall, last 5 years', `${pct(f.pct)} · ${monthName(f.peak)} → ${monthName(f.low)}`, f.pct <= -30 ? 'down' : '') : null,
    f ? kv('Back above that high', f.back ? monthName(f.back) : 'Not yet') : null,
    R ? kv('How bumpy, past year', `${num(R.vol, 0)}% a year · S&P 500 ${num(R.vol_sp, 0)}%`) : null,
    R && R.beta != null ? kv('When the S&P 500 moves 1%', `it has tended to move ${num(R.beta, 1)}%`) : null,
    yieldPct != null ? kv('Dividends on $10,000', yieldPct >= 0.01 ? `about ${money(100 * yieldPct, 'USD')} a year (${num(yieldPct, 2)}%)` : 'None paid') : null);
  const runCard = el('.card', {}, el('h2', { text: 'The long run' }),
    L ? el('table.compact', {}, el('thead', {}, el('tr', {}, el('th', { text: 'Per year, dividends in' }), el('th.r', { text: t }), el('th.r', { text: 'S&P 500' }))), body) : null,
    facts, el('p.small', { style: { marginTop: '10px' }, text: 'From month-end prices since it listed, and a year of daily closes for how bumpy it is. Past returns do not promise future ones.' }),
    el('div', { style: { marginTop: '12px' } }, link));
  if (!L || !(L.years || []).length) return el('div', { style: { marginTop: '14px' } }, runCard);
  const yb = el('tbody');
  for (const y of L.years) yb.append(el('tr', {}, el('td', { text: y.y === L.years[0].y ? `${y.y} so far` : y.y }),
    el('td.r', { class: tone(y.s), text: pct(y.s) }), el('td.r', { class: tone(y.m), text: y.m == null ? '—' : pct(y.m) }),
    el('td.r.small', { text: y.m == null ? '' : y.s > y.m ? 'ahead' : 'behind' })));
  const yearsCard = el('.card', {}, el('h2', { text: 'Year by year' }),
    el('table.compact', {}, el('thead', {}, el('tr', {}, el('th', { text: 'Year' }), el('th.r', { text: t }), el('th.r', { text: 'S&P 500' }), el('th.r', { text: '' }))), yb),
    el('p.small', { style: { marginTop: '10px' }, text: `${L.years.filter(y => y.m != null && y.s > y.m).length} of the last ${L.years.filter(y => y.m != null).length} years ahead of the market, dividends included.` }));
  return el('.grid.g2', { style: { marginTop: '14px' } }, runCard, yearsCard);
}

// Who has been right about this stock: each expert's calls on it and how they turned out, next to their overall stars.
function rightAbout(t, rows) {
  return el('.card.right-about', {}, el('h2', { text: `Who has been right about ${t}` }),
    rows.length ? el('.list', {}, rows.map(r => el('div', { style: { alignItems: 'center' } },
      el('.body', {}, el('a', { href: '#/a/' + encodeURIComponent(r.analyst), style: { fontWeight: 600 }, text: r.analyst }), ' ', stars(r.stars),
        el('.small', { text: r.scored ? `Right ${r.right} of ${r.scored} time${r.scored === 1 ? '' : 's'} on ${t}` : `On ${t}: too recent to judge` })),
      el('span.pill.' + r.latest.view, { text: callWord(r.latest.view) }), el('span.small', { text: day(r.latest.day) }))))
      : el('p.small', { text: `No expert has called ${t} in the last year.` }),
    el('p.small', { style: { marginTop: '10px' }, text: 'Each expert’s calls on this stock in the last year, best record first. Stars are their record on every stock.' }));
}
// The experts' calls on this stock month by month: is the mood turning?
function moodByMonth(rows) {
  if (!rows) return el('.card', {}, el('h2', { text: 'Expert mood by month' }), el('p.small', { text: 'No calls in the last four months.' }));
  const top = Math.max(1, ...rows.map(r => r.bullish + r.bearish + r.other));
  const name = m => new Date(m + '-15T12:00:00').toLocaleDateString(undefined, { month: 'short' });
  return el('.card.mood', {}, el('h2', { text: 'Expert mood by month' }),
    el('.mbars', {}, rows.map(r => el('.mbar', {}, el('.stack-v', { style: { height: Math.round(100 * (r.bullish + r.bearish + r.other) / top) + '%' } },
      el('i', { style: { flex: r.bullish, background: 'var(--green)' } }), el('i', { style: { flex: r.other, background: 'var(--grey)' } }), el('i', { style: { flex: r.bearish, background: 'var(--red)' } })),
      el('b', { text: name(r.m) }), el('span.small', { text: `${r.bullish}↑ ${r.bearish}↓` })))),
    el('p.small', { style: { marginTop: '10px' }, text: 'Positive (green), negative (red) and neutral (grey) calls on it in the videos, each month.' }));
}

// ---------------------------------------------------------------- which page
function gate(root, what) {
  root.append(el('.card.empty', { style: { marginTop: '20px' } }, el('h3', { text: `Sign in to see ${what}` }), 'It is free and takes one click.', el('div', {}, el('button.btn.primary', { onclick: signIn }, 'Continue with Google'))));
}
export function render() {
  if (data.problem) { app.replaceChildren(el('.center', {}, el('.card.empty', {}, el('h3', { text: 'Something is not working' }), data.problem, el('div', {}, el('button.btn.primary', { onclick: () => location.reload() }, 'Reload'))))); return; }
  if (data.user && data.denied) { notInvited(); return; }
  if (!data.user && !data.example) { landing(); return; }
  if (!data.profile) { app.replaceChildren(el('.center', {}, skeleton(40))); return; }
  if (data.user && !data.profile.onboarded && !data.profile.stocks.length) { app.replaceChildren(el('div')); welcome(app.firstChild, () => { go('#/'); render(); }); document.title = 'Welcome · Econova'; return; }
  const [name, ...rest] = location.hash.replace(/^#\/?/, '').split('/'), arg = decodeURIComponent(rest.join('/'));
  const page = el('.page');
  const active = name === 's' ? (has(cleanTicker(arg)) ? 'stocks' : 'check') : UNDER[name] || name;
  shell(active, page);
  window.scrollTo(0, 0);
  const titles = { '': 'Today', stocks: 'My stocks', check: 'Check a stock', more: 'More', ideas: 'Ideas', analysts: 'Experts', record: 'Track record', practice: 'Practice portfolio', whatif: 'Time machine', portfolio: 'My portfolio', tools: 'More', calendar: 'Calendar', account: 'Account', help: 'How it works', status: 'Service status', advice: 'Recommendations', follow: 'If you had followed' };
  document.title = `${titles[name] || arg || 'Econova'} · Econova`;
  const run = fn => Promise.resolve(fn()).catch(e => { console.error(e); page.append(el('.card.empty', {}, el('h3', { text: 'This page could not load' }), friendly(e), el('div', {}, el('button.btn', { onclick: render }, 'Try again')))); });
  if (name === 's') run(() => stock(page, arg));
  else if (name === 'account') { localSet('ec.seen.account', '1'); run(() => account(page, render)); }
  else if (name === 'help' && data.example) run(() => help(page));
  else if (name === 'stocks') run(() => myStocks(page));
  else if (name === 'check') run(() => check(page));
  else if (data.example && name) gate(page, { ideas: 'ideas beyond this list', analysts: 'the experts and their records', a: 'this analyst', record: 'Econova’s track record', practice: 'the practice portfolio', whatif: 'the time machine', portfolio: 'the analysis of your portfolio', tools: 'the rest of Econova', more: 'the rest of Econova', calendar: 'the calendar' }[name] || 'this page');
  else if (name === 'ideas') run(() => ideas(page, render));
  else if (name === 'analysts') run(() => analysts(page));
  else if (name === 'a') run(() => analyst(page, arg));
  else if (name === 'record') { localSet('ec.seen.record', '1'); run(() => record(page)); }
  else if (name === 'practice') run(() => practice(page, render));
  else if (name === 'advice' && data.preview) run(() => recommendations(page));
  else if (name === 'follow' && data.preview) run(() => followed(page));
  else if (name === 'whatif') run(() => timeMachine(page, arg));
  else if (name === 'portfolio') run(() => portfolioPage(page));
  else if (name === 'more' || name === 'tools') run(() => more(page));   // 'tools' was its address before
  else if (name === 'calendar') run(() => calendar(page));
  else if (name === 'status') run(() => status(page));
  else if (name === 'help') run(() => help(page));
  else run(() => today(page));
}

window.addEventListener('hashchange', render);
app.replaceChildren(el('.center', {}, el('div', { style: { width: '220px' } }, skeleton(40))));
data.start(render);
