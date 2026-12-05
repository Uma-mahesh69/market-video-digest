// The app: the front page, the frame around every page, Home ("My stocks") and the stock page.
import { el, icon, logoMark, googleMark, pct, tone, money, num, day, ago, sig, confidence, split, spark, ring, meter, stars, priceChart, toast, skeleton, safeUrl, SIGNAL, SIGNAL_SAYS, says as signalSays, COLOR } from './ui.js';
import { data, portfolio, forYou, cleanTicker, friendly } from './data.js';
import { go, has, stockTable, rowMenu, addModal, holdingModal, addStocks, search, welcome, ideas, analysts, analyst, calendar, account, status, help, tile, callsTable, record, feedbackModal, oddsCard, practice, timeMachine } from './pages.js';
import { addMonths, simulate, withLatest } from './whatif.js';
import { workingsCard, patternsCard, portfolioPage } from './insight-views.js';

const app = document.getElementById('app');
const NAV = [['', 'My stocks', 'home'], ['ideas', 'Ideas', 'bulb'], ['analysts', 'Experts', 'users'], ['record', 'Track record', 'trophy'], ['calendar', 'Calendar', 'cal']];
const signIn = () => data.signIn().catch(e => toast(e.message));
// The private beta: only invited members get in (the database rules enforce it). While it is on, the front page shows
// no live data and no example; set it to false (and open public/demo in firestore.rules) to open the doors again.
const PRIVATE_BETA = true;

// ---------------------------------------------------------------- the front page
async function landing() {
  document.title = 'Econova: who to listen to on your stocks';
  // the hero's right side: an example scorecard (invented names), the thing Econova is about
  const board = [['1', 'R. Mehta', 'Morning markets show', 'bullish', 'NVDA', 71], ['2', 'J. Alvarez', 'Closing bell panel', 'bearish', 'TSLA', 64],
    ['3', 'S. Okafor', 'Weekend investing hour', 'bullish', 'AAPL', 58], ['4', 'D. Brooks', 'Market wrap', 'bullish', 'AMZN', 49], ['5', 'K. Ito', 'Tech desk', 'bearish', 'META', 38]];
  const peek = el('.peek', {}, el('.bar-t', {}, el('b', { text: 'Who has been right' }), el('span', { text: 'Example with invented experts' })),
    el('table.board', {}, el('tbody', {}, board.map(([rk, who, show, view, t, hit]) => el('tr', {}, el('td.rk', { text: rk }),
      el('td.who', {}, el('b', { text: who }), el('span', { text: show })), el('td', {}, el('span.pill.' + view, { text: view }), ' ', el('span.badge', { text: t })),
      el('td.r', {}, el('div.hit', { class: hit >= 50 ? 'up' : 'down', text: hit + '%' }), el('span.small', { text: 'calls right' })))))),
    el('.board-foot', { text: 'Every call is checked against the S&P 500 in the weeks after it is made. Members see the real ranking.' }));
  const tryExample = async b => { b.disabled = true; try { await data.startExample(); render(); } catch (e) { toast(e.message || friendly(e)); b.disabled = false; } };
  const example = el('button.btn.lg', { onclick: () => tryExample(example) }, 'See a live example');
  const google = label => el('button.btn.primary.lg.gbtn', { onclick: signIn }, el('span.g', {}, googleMark()), label);
  const proof = el('.proof', { hidden: true }), working = el('section.working', { hidden: true });
  const cta = PRIVATE_BETA ? [google('Member sign in'), el('button.btn.lg', { onclick: signIn }, 'Request an invitation')] : [google('Continue with Google'), example];
  const features = [['Where the experts stand', 'Bullish, Split or Bearish on each of your stocks, weighted by who has been right, with both sides quoted.'],
    ['Who has been right about it', 'Every expert and every show ranked by how their calls turned out, overall and stock by stock.'],
    ['Before you decide', 'The evidence on a stock, question by question: the experts, their record, Wall Street, the price, what is coming.'],
    ['Our own track record', 'When Econova said Bullish, did the stock beat the market? Replayed and live, misses included.'],
    ['A practice portfolio', 'Try your ideas with $10,000 of pretend money at real prices, against the S&P 500.'],
    ['One short email', 'After the US market closes: what changed on your stocks, and new calls from the experts you follow.']];
  app.replaceChildren(el('.land', {},
    el('header', {}, el('a.logo', { href: '#/' }, logoMark(), el('span', { text: 'Econova' })), el('span.sp'),
      el('a.hide-m', { href: '#how', class: 'navlink', onclick: e => { e.preventDefault(); document.getElementById('how').scrollIntoView({ behavior: 'smooth' }); } }, 'How it works'),
      el('button.btn', { onclick: signIn }, 'Sign in')),
    el('.hero-l', {},
      el('div', {}, el('span.kicker', {}, el('i'), PRIVATE_BETA ? 'Private beta, by invitation' : 'Free during the beta'),
        el('h1', {}, 'Finance TV is full of stock calls. ', el('em', { text: 'We keep score.' })),
        el('p.lede', { text: 'Econova watches the finance shows on TV and YouTube every day, checks every stock call against the market, and tells you where the experts with real track records stand on the stocks you own.' }),
        el('.cta', {}, ...cta),
        el('p.fine', {}, PRIVATE_BETA ? 'Invited members sign in with the Google account their invitation went to. No invitation yet? Sign in with Google and ask for one. By continuing you agree to the '
          : 'No card, nothing to install. By continuing you agree to the ', el('a', { href: '/terms.html', text: 'terms' }), ' and the ', el('a', { href: '/privacy.html', text: 'privacy policy' }), '.'),
        proof),
      peek),
    working,
    el('section.how', { id: 'how' }, el('.sec-h', {}, el('h2', { text: 'Set up once. Read it in a minute a day.' })),
      el('.how-g', {}, ...[['Pick your stocks', 'Choose a starter list, search any US stock, or paste your Google Finance watchlist. That is the whole setup.'],
        ['We watch and keep score', 'Every day we note each expert’s call in the finance videos, with the reason and the moment, and score it against the S&P 500 as the weeks pass.'],
        ['You see who to listen to', 'For each stock, where the experts stand, weighted by who has been right, with both sides quoted. On one page and in a short daily email.']]
        .map(([h, p], i) => el('.card', {}, el('.n', { text: i + 1 }), el('h3', { text: h }), el('p', { text: p }))))),
    el('section.members', {}, el('.sec-h', {}, el('h2', { text: 'What members get' })),
      el('.features', {}, ...features.map(([h, p]) => el('div', {}, el('h3', { text: h }), el('p', { text: p }))))),
    el('section.honest', {}, el('.sec-h', {}, el('h2', { text: 'Confidence on screen counts for nothing. The record counts for everything.' })),
      el('.features', {}, ...[['check', 'Every call is scored', 'Each bullish or bearish call is checked against the S&P 500 afterwards. Experts and shows that keep being right count for more.'],
        ['trophy', 'We grade ourselves too', 'Econova’s own signal has a public track record, misses included.'],
        ['play', 'Evidence you can check', 'Both sides, in the experts’ own words, each with a link to the second in the video it was said.']]
        .map(([ic, h, p]) => el('div', {}, el('span.dot.info', {}, icon(ic)), el('h3', { text: h }), el('p', { text: p }))))),
    PRIVATE_BETA ? el('section.cta-band', {}, el('div', {}, el('h2', { text: 'Have an invitation?' }), el('p', { text: 'Sign in with the Google account it was sent to, and pick your stocks.' })),
      el('.cta', {}, google('Member sign in'), el('button.btn.lg', { onclick: signIn }, 'Request an invitation')))
    : el('section.cta-band', {}, el('div', {}, el('h2', { text: 'See who is worth listening to on your stocks.' }), el('p', { text: 'Free during the beta. Sign in with Google and pick your stocks.' })),
      el('.cta', {}, google('Continue with Google'), el('button.btn.lg', { onclick: e => tryExample(e.currentTarget) }, 'See a live example'))),
    el('footer', {}, el('.foot', {}, el('a.logo', { href: '#/' }, logoMark(), el('span', { text: 'Econova' })), el('span.sp'),
      el('a', { href: '/privacy.html', text: 'Privacy' }), el('a', { href: '/terms.html', text: 'Terms' })),
      el('p', { text: 'Econova describes what market experts said and how they have done. It is not personal financial advice, and experts are often wrong. Ratings from TipRanks; odds from Kalshi; prices are daily closes and can be delayed.' }))));
  if (PRIVATE_BETA) return;
  try {
    const d = await data.publicExample();
    peek.replaceChildren(el('.bar-t', {}, el('b', { text: 'Today’s views' }), el('span', { text: 'Live' })), stockTable('peek', d.cards.slice(0, 6), () => el('span')));
    peek.querySelectorAll('tr.link').forEach(tr => { tr.onclick = () => example.click(); });
    const o = d.overview;
    if (o && o.calls) {
      const stat = (v, k) => el('div', {}, el('b', { text: Number(v).toLocaleString() }), el('span', { text: k }));
      proof.replaceChildren(...[stat(o.videos, 'videos read, 30 days'), stat(o.calls, 'expert calls'), stat(o.analysts, 'experts tracked'), o.stocks ? stat(o.stocks, 'stocks with a view') : null].filter(Boolean));
      proof.hidden = false;
    }
    showWorking(working, d.cards);
  } catch (e) { /* no example to show: the scorecard stays */ }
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

// One real stock from the example with everything behind its signal: what a signed-in user sees for each of theirs.
function showWorking(box, cards) {
  const c = [...(cards || [])].filter(c => c.signal !== 'none' && (c.bulls || []).length && (c.bears || []).length)
    .sort((a, b) => (b.confidence_pct || 0) - (a.confidence_pct || 0) || (b.mentions || 0) - (a.mentions || 0))[0];
  if (!c) return;
  const quote = (b, cls) => b ? el('blockquote.' + cls, {}, '“' + b.text + '”', el('cite', {}, b.analyst || b.channel, ' · ', day(b.day))) : null;
  box.replaceChildren(el('.sec-h', {}, el('h2', { text: `Every view shows its working: today’s ${c.ticker}` }), c.story ? el('p.story-l', { text: c.story }) : null),
    el('.work-g', {},
      el('.card.signal', {}, el('.row', {}, el('span.badge', { text: c.ticker }), el('b', { text: c.name || c.ticker }), el('span.sp'), el('b.num', { text: money(c.price, c.currency) })),
        el('.ringrow', {}, ring(c.confidence_pct, COLOR[c.signal]), el('div', {}, sig(c.signal, true), el('p', { style: { marginTop: '8px', fontWeight: 600 }, text: signalSays(c.signal, c.confidence_pct) }),
          el('p.small', { text: 'Based on ' + String(c.basis || '').replace("your channels' videos", 'the videos') + '.' }))),
        el('.factors', {}, (c.factors || []).slice(0, 6).map(f => el('span.chip.' + f.tone, { text: f.text })))),
      el('.card.sides', {}, el('.side-h.up', { text: 'Bulls say' }), quote((c.bulls || [])[0], 'bull'), el('.side-h.down', { text: 'Bears say' }), quote((c.bears || [])[0], 'bear'),
        el('p.small', { text: 'Each quote links to the moment it was said. Sign in for every call, the price chart and the analysts’ records.' }))));
  box.hidden = false;
}

// per-device conveniences only (a dismissed card, a page seen); never anything that must be kept
const localGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const localSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* private window */ } };

// ---------------------------------------------------------------- the frame
let fresh = null;
function shell(active, page) {
  const p = data.profile || {}, name = (p.name || p.email || 'You');
  const nav = cls => el(cls, {}, NAV.map(([h, label, ic]) => el('a', { href: '#/' + h, 'aria-current': active === h ? 'page' : null }, icon(ic), el('span', { text: label }))));
  const input = el('input', { placeholder: 'Search stocks', autocomplete: 'off', 'aria-label': 'Search a stock' }), results = el('.results', { hidden: true });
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
  const freshBox = el('.fresh');
  // your stocks, always in view (desktop): signal and the day's move, one click to each
  const watch = el('.wl');
  const here = decodeURIComponent((location.hash.match(/^#\/s\/(.+)$/) || [])[1] || '');
  if (data.profile && data.profile.stocks && data.profile.stocks.length) data.cards(data.profile.stocks.map(s => s.t)).then(cards => {
    const list = data.profile.stocks.map(s => cards[s.t] || { ticker: s.t, signal: 'none' });
    watch.replaceChildren(el('.wl-h', {}, el('span', { text: 'My stocks' }), el('span', { text: 'Today' })),
      ...list.map(c => el('a.wl-row', { href: '#/s/' + encodeURIComponent(c.ticker), 'aria-current': c.ticker === here ? 'page' : null, title: SIGNAL_SAYS[c.signal] || '' },
        el('i', { style: { background: COLOR[c.signal] || COLOR.none } }), el('b', { text: c.ticker }), el('span.wl-s', { text: SIGNAL[c.signal] || '—' }),
        el('span', { class: 'wl-d ' + tone(c.change_pct_day), text: c.change_pct_day == null ? '—' : pct(c.change_pct_day) }))));
  }).catch(() => {});
  const top = el('.top', {}, el('a.logo', { href: '#/' }, logoMark()), el('.search', {}, icon('search'), input, results), el('span.top-sp'),
    data.example ? el('button.btn.primary.sm', { onclick: signIn }, el('span.hide-m', { text: 'Sign in to save' }), el('span.hide-desktop', { text: 'Sign in' })) :
      el('a', { href: '#/account', 'aria-label': 'Account', class: 'hide-desktop' }, data.user && data.user.photoURL ? el('img.avatar', { src: data.user.photoURL, alt: '', referrerpolicy: 'no-referrer' }) : el('.avatar', { text: name[0].toUpperCase() })));
  const main = el('.main', {}, top, page);
  app.replaceChildren(el('.shell', {},
    el('aside.side', {}, el('a.logo', { href: '#/' }, logoMark(), el('span', { text: 'Econova' })), nav('nav.nav'),
      el('nav.nav', { style: { marginTop: '10px', borderTop: '1px solid var(--line-2)', paddingTop: '10px' } }, el('a', { href: '#/help', 'aria-current': active === 'help' ? 'page' : null }, icon('info'), el('span', { text: 'How it works' })),
        data.example ? null : el('a', { href: '#/practice', 'aria-current': active === 'practice' ? 'page' : null }, icon('wallet'), el('span', { text: 'Practice portfolio' })),
        data.example ? null : el('a', { href: '#/whatif', 'aria-current': active === 'whatif' ? 'page' : null }, icon('rewind'), el('span', { text: 'Time machine' })),
        data.example ? null : el('a', { href: '#/portfolio', 'aria-current': active === 'portfolio' ? 'page' : null }, icon('pie'), el('span', { text: 'Portfolio analysis' })),
        data.example ? null : el('a', { href: '#', class: 'fb-link', onclick: e => { e.preventDefault(); feedbackModal(); } }, icon('chat'), el('span', { text: 'Send feedback' }))),
      watch, freshBox,
      data.example ? el('button.btn.primary', { onclick: signIn }, 'Sign in to save') :
        el('a.me', { href: '#/account' }, data.user && data.user.photoURL ? el('img.avatar', { src: data.user.photoURL, alt: '', referrerpolicy: 'no-referrer' }) : el('.avatar', { text: name[0].toUpperCase() }),
          el('.who', {}, el('b', { text: p.name || 'Account' }), el('span.small', { text: p.email || '' })))),
    main, nav('nav.tabbar')));
  window.onscroll = () => top.classList.toggle('scrolled', window.scrollY > 4);
  const showFresh = s => { if (s && s.last_run) freshBox.replaceChildren(el('b', { text: 'Signals updated' }), `${ago(s.last_run)}` + (s.prices_as_of ? ` · prices ${day(s.prices_as_of)}` : '')); };
  if (fresh) showFresh(fresh); else if (!data.example) data.market('status').then(s => { fresh = s; showFresh(s); }).catch(() => {});
}

// ---------------------------------------------------------------- Home: my stocks
async function home(root) {
  const p = data.profile, first = (p.name || '').split(' ')[0];
  const hour = new Date().getHours();
  root.append(el('.head', {}, el('div', {}, el('h1', { text: `Good ${hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'}${first ? ', ' + first : ''}` }),
    el('.sub', { text: new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }) })), el('span.sp'),
    el('button.btn.primary', { onclick: () => addModal(render) }, icon('plus'), 'Add stocks')));
  if (data.example) root.append(el('.banner', { style: { marginBottom: '14px' } }, 'This is a live example with today’s real signals. Make it yours: your stocks, your emails.', el('span.sp'), el('button.btn.primary.sm', { onclick: signIn }, 'Continue with Google')));
  const hold = el('div', {}, el('.grid.g4', {}, skeleton(96), skeleton(96), skeleton(96), skeleton(96)), el('div', { style: { height: '14px' } }), skeleton(360));
  root.append(hold);
  if (!p.stocks.length) { hold.replaceChildren(el('.card.empty', {}, el('h3', { text: 'Add your stocks to see their signals' }), 'Pick a starter list, search, or paste your watchlist.', el('div', {}, el('button.btn.primary', { onclick: () => addModal(render) }, icon('plus'), 'Add stocks')))); return; }
  const [cards, overview, experts, odds] = await Promise.all([data.cards(p.stocks.map(s => s.t)), data.market('overview').catch(() => null), data.example ? null : data.market('analysts').catch(() => null),
    data.example ? null : data.market('odds').catch(() => null)]);
  const pf = portfolio(p, cards), rows = pf.rows, bull = rows.reduce((a, r) => a + (r.calls.bullish || 0), 0), bear = rows.reduce((a, r) => a + (r.calls.bearish || 0), 0);
  const next = rows.filter(r => r.days_to_earnings != null).sort((a, b) => a.days_to_earnings - b.days_to_earnings)[0];

  const tiles = el('.grid.g4', {},
    pf.total != null ? el('.card.tile', {}, el('.k', { text: 'Portfolio value' }), el('.v', { text: money(pf.total, pf.currency) }),
      el('.s', {}, el('span', { class: tone(pf.dayChange), text: pct(pf.dayChange, 2) }), ' today', pf.gain_pct != null ? [' · ', el('span', { class: tone(pf.gain_pct), text: pct(pf.gain_pct) }), ' overall'] : null))
      : el('.card.tile', {}, el('.k', { text: 'Your list' }), el('.v', { text: `${rows.length} stock${rows.length === 1 ? '' : 's'}` }), el('.s', {}, el('a', { href: '#', onclick: e => { e.preventDefault(); holdingModal(rows[0], render); } }, 'Add your shares'), ' to see your portfolio value')),
    el('.card.tile', {}, el('.k', { text: 'The experts on your stocks' }),
      el('.counts', {}, el('div', {}, el('b.up', { text: pf.counts.yes }), el('span.up', { text: 'Bullish' })), el('div', {}, el('b', { text: pf.counts.wait }), el('span.mut', { text: 'Split' })), el('div', {}, el('b.down', { text: pf.counts.no }), el('span.down', { text: 'Bearish' }))),
      meter([[pf.counts.yes, 'var(--green)'], [pf.counts.wait, 'var(--grey)'], [pf.counts.no, 'var(--red)']])),
    tile('Expert mood on your stocks', bull + bear ? Math.round(100 * bull / (bull + bear)) + '% bullish' : '—', bull + bear ? `${bull} bullish, ${bear} bearish calls in 30 days` : 'No calls on your stocks yet', bull + bear ? (bull >= bear ? 'up' : 'down') : ''),
    tile('Next earnings', next ? next.ticker : '—', next ? `${day((next.street || {}).next_earnings)} · ${next.days_to_earnings === 0 ? 'today' : next.days_to_earnings === 1 ? 'tomorrow' : `in ${next.days_to_earnings} days`}` : 'None known for your stocks'));

  // getting started: the few things that make Econova useful, until they are done (or put away)
  const steps = [['Add your stocks', p.stocks.length > 0, null], ['Add the shares you own', p.stocks.some(s => s.shares), () => holdingModal(rows[0], render)],
    ['Follow an expert with a good record', (p.follows || []).length > 0, '#/analysts'], ['Try the practice portfolio', !!p.paper, '#/practice'],
    ['See how Econova’s own signal has done', localGet('ec.seen.record') === '1', '#/record'], ['Choose your emails', localGet('ec.seen.account') === '1', '#/account']];
  const done = steps.filter(s => s[1]).length;
  const startCard = !data.example && done < steps.length && localGet('ec.start.hidden') !== '1' ? el('.card.start', {}, el('h2', {}, `Getting started · ${done} of ${steps.length}`, el('span.sp'),
      el('button.icon-btn', { 'aria-label': 'Hide getting started', title: 'Hide', onclick: e => { localSet('ec.start.hidden', '1'); e.currentTarget.closest('.card').remove(); } }, icon('x'))),
    el('div', { style: { margin: '6px 0 12px' } }, meter([[done, 'var(--brand)'], [steps.length - done, 'var(--line-2)']])),
    el('.steps', {}, steps.map(([label, ok, go_]) => el(typeof go_ === 'string' && !ok ? 'a' : 'div', { class: 'step' + (ok ? ' ok' : ''), href: typeof go_ === 'string' && !ok ? go_ : null,
      onclick: typeof go_ === 'function' && !ok ? go_ : null }, el('span.dot.' + (ok ? 'good' : 'info'), {}, icon(ok ? 'check' : 'right')), el('span', { text: label }))))) : null;
  const todo = forYou(rows);
  const todoCard = el('.card', {}, el('h2', { text: 'For you today' }), todo.length ? el('.todo', {}, todo.map(t => el('a', { href: '#/s/' + encodeURIComponent(t.ticker) },
    el('span.dot.' + t.tone, {}, icon(t.icon)), el('span.tx', {}, el('b', { text: t.ticker + ' ' }), t.text), el('span.go', {}, icon('right')))))
    : el('p.small', { text: 'Nothing needs your attention today. Signals on your stocks are unchanged.' }));

  // where the money is: by signal, by sector, and what Wall Street expects of it
  let healthCard = null;
  const owned = rows.filter(r => r.value != null);
  if (pf.total && owned.length) {
    const share = list => list.reduce((a, r) => a + r.value, 0) / pf.total * 100;
    const yes = share(owned.filter(r => r.signal === 'yes')), no = share(owned.filter(r => r.signal === 'no')), wait = 100 - yes - no;
    const sectors = {};
    for (const r of owned) sectors[r.sector || 'Other'] = (sectors[r.sector || 'Other'] || 0) + r.value / pf.total * 100;
    const withTarget = owned.filter(r => r.street && r.street.upside_pct != null), tv = withTarget.reduce((a, r) => a + r.value, 0);
    const upside = tv ? withTarget.reduce((a, r) => a + r.value * r.street.upside_pct, 0) / tv : null;
    const biggest = [...owned].sort((x, y) => y.value - x.value)[0];
    // how hard a market fall tends to hit this mix (beta, weighted by value) and the dividends it pays
    const withBeta = owned.filter(r => r.risk && r.risk.beta != null), bv = withBeta.reduce((a, r) => a + r.value, 0);
    const drop = bv >= pf.total * 0.5 ? -10 * withBeta.reduce((a, r) => a + r.value * r.risk.beta, 0) / bv : null;
    const divs = owned.reduce((a, r) => a + (r.street && r.street.dividend_yield_pct ? r.value * r.street.dividend_yield_pct / 100 : 0), 0);
    const replay = '#/whatif/' + [...owned].sort((x, y) => y.value - x.value).slice(0, 6).map(r => `${r.ticker}:${Math.max(1, Math.round(r.weight || 0))}`).join(',');
    const line = no >= 30 ? [`${Math.round(no)}% of your money is in stocks the experts are bearish on`, 'down'] : yes >= 60 ? [`${Math.round(yes)}% of your money is in stocks the experts are bullish on`, 'up']
      : ['Your money is spread across mixed views', ''];
    healthCard = el('.card', {}, el('h2', { text: 'Portfolio health' }), el('p', { class: line[1], style: { fontWeight: 700, marginBottom: '8px' }, text: line[0] }),
      meter([[yes, 'var(--green)'], [wait, 'var(--grey)'], [no, 'var(--red)']]),
      el('.small', { style: { margin: '6px 0 12px' }, text: `By value: Bullish ${Math.round(yes)}% · Split ${Math.round(wait)}% · Bearish ${Math.round(no)}%` }),
      el('.grid.g2', { style: { gap: '4px 28px' } },
        el('.kv.one', {}, kv('Wall Street expects, 12 months', upside == null ? null : pct(upside), tone(upside)), kv('Biggest position', `${biggest.ticker} · ${Math.round(biggest.weight)}%`, biggest.weight >= 35 ? 'down' : ''),
          kv('Your gain so far', pf.gain_pct == null ? null : pct(pf.gain_pct), tone(pf.gain_pct)),
          kv('If the S&P 500 fell 10%', drop == null ? null : `yours, about ${pct(drop, 0)}`, drop != null && drop <= -12 ? 'down' : ''),
          kv('Dividends a year, roughly', divs ? money(divs, pf.currency) : null)),
        el('.mini', { style: { alignContent: 'start', paddingTop: '6px' } }, Object.entries(sectors).sort((x, y) => y[1] - x[1]).slice(0, 4).flatMap(([name, v]) =>
          [el('span.small', { text: name }), meter([[v, 'var(--brand)'], [100 - v, 'transparent']]), el('b', { text: Math.round(v) + '%' })]))),
      upside != null && withTarget.length < owned.length ? el('p.small', { style: { marginTop: '8px' }, text: `The 12-month figure covers ${withTarget.length} of your ${owned.length} holdings: the ones with a Wall Street price target.` }) : null,
      el('p.small', { style: { marginTop: '8px' } }, drop != null ? 'The 10% line is how your stocks have moved with the market over the past year (beta), not a forecast. ' : '',
        el('a', { href: replay, text: 'Replay this mix over the past five years' }), '.'));
  }

  let filter = 'all', view = localGet('ec.table.view') === 'performance' ? 'performance' : 'experts';
  const tableCard = el('.card.flush');
  const drawTable = () => {
    const list = rows.filter(r => filter === 'all' || (filter === 'own') === r.owned);
    const seg = el('.seg', {}, [['all', `All ${rows.length}`], ['own', `Owned ${rows.filter(r => r.owned).length}`], ['watch', `Watching ${rows.filter(r => !r.owned).length}`]]
      .map(([k, label]) => el('button', { 'aria-pressed': String(k === filter), onclick: () => { filter = k; drawTable(); } }, label)));
    const views = el('.seg', { 'aria-label': 'Columns' }, [['experts', 'Experts'], ['performance', 'Performance']]
      .map(([k, label]) => el('button', { 'aria-pressed': String(k === view), onclick: () => { view = k; localSet('ec.table.view', k); drawTable(); } }, label)));
    tableCard.replaceChildren(el('.row', { style: { padding: '14px 16px 6px', flexWrap: 'wrap' } }, el('h2.h2', { style: { margin: 0 }, text: 'My stocks' }), el('span.sp'), views, seg),
      list.length ? stockTable('mine', list, r => rowMenu(r, render), view) : el('.empty', { text: filter === 'own' ? 'No shares typed yet. Open a stock’s menu and choose “Edit what I hold”.' : 'Nothing here.' }));
  };
  drawTable();

  const side = el('.stack');
  if (overview && overview.sp500) {
    const sp = overview.sp500;
    side.append(el('.card', {}, el('h2', { text: 'Market' }),
      el('.row', {}, el('div', {}, el('.small', { text: 'S&P 500' }), el('.big', { text: num(sp.price, 0) }), el('span', { class: tone(sp.change_pct_day), text: pct(sp.change_pct_day, 2) }), el('span.small', { text: ' today' })), el('span.sp'), spark(sp.spark, 120, 44)),
      el('div', { style: { marginTop: '14px' } }, el('.row', { style: { justifyContent: 'space-between' } }, el('span.small', { text: 'Analyst mood, all stocks' }), el('b', { class: overview.mood_pct >= 50 ? 'up' : 'down', text: overview.mood_pct == null ? '—' : overview.mood_pct + '% bullish' })),
        el('div', { style: { marginTop: '6px' } }, meter([[overview.views.bullish, 'var(--green)'], [overview.views.neutral + overview.views.mixed, 'var(--grey)'], [overview.views.bearish, 'var(--red)']]))),
      overview.themes && overview.themes.length ? el('div', { style: { marginTop: '12px' } }, overview.themes.slice(0, 2).map(t => el('.theme', {}, el('b', { text: t.theme }), el('span', { text: t.detail })))) : null));
    const picks = (overview.lists.yes || []).map(t => overview.rows[t]).filter(r => r && !has(r.ticker)).slice(0, 4);
    if (picks.length) side.append(el('.card', {}, el('h2', {}, 'Most bullish right now', el('span.sp'), el('a.small', { href: '#/ideas', text: 'All ideas' })),
      el('.list', {}, picks.map(r => el('a', { href: '#/s/' + encodeURIComponent(r.ticker), style: { color: 'inherit', alignItems: 'center' } }, el('span.badge', { text: r.ticker }),
        el('span.body', { style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, text: r.name || '' }), el('b.up', { text: r.confidence_pct + '%' }))))));
  }
  const followCard = experts && experts.rows ? following(experts.rows) : null;
  if (followCard) side.prepend(followCard);
  const left = [];   // the cards under For you today, so the two columns stay even
  const oc = oddsCard(odds, true);
  if (oc) side.append(oc);
  if (!data.example) {
    const P = p.paper;
    left.push(el('a.card.practice-cta', { href: '#/practice', style: { color: 'inherit', display: 'block' } }, el('h2', {}, icon('wallet'), 'Practice portfolio', el('span.sp'), el('span.small', { text: P ? 'Open' : 'Start' })),
      el('p.small', { text: P ? `Your $10,000 of pretend money, at real prices. Started ${day(P.start)}.` : 'Try your ideas with $10,000 of pretend money at real prices, and see how they do against the S&P 500.' })));
  }
  if (!data.example) left.push(timeMachineCard(rows, cards));
  if (!data.example && rows.length) left.push(el('a.card.tm-cta', { href: '#/portfolio', style: { color: 'inherit', display: 'block' } }, el('h2', {}, icon('pie'), 'Portfolio analysis', el('span.sp'), el('span.small', { text: 'Open' })),
    el('p.small', { text: 'The mathematics of your mix: how your stocks move together, which one carries most of the risk, how bumpy the ride is, and the steadiest mix of the same stocks.' })));
  const rec = overview && overview.record;
  if (rec) left.unshift(el('a.card.rec', { href: '#/record', style: { color: 'inherit', display: 'block' } }, el('h2', {}, icon('trophy'), 'Econova’s track record', el('span.sp'), el('span.small', { text: 'See it all' })),
    el('p', {}, 'When the signal said Bullish, the stock beat the S&P 500 over the next month ', el('b', { class: rec.yes_hit_pct >= 50 ? 'up' : 'down', text: rec.yes_hit_pct + '%' }), ' of the time (', el('b', { class: tone(rec.yes_excess), text: `${rec.yes_excess > 0 ? '+' : ''}${rec.yes_excess} pts` }), ' on average).'),
    rec.growth ? el('p.small', { style: { marginTop: '4px' } }, '$10,000 following those picks: ', el('b', { text: money(rec.growth.value, 'USD') }), ` (the S&P 500: ${money(rec.growth.sp500, 'USD')}).`) : null,
    el('p.small', { text: `${rec.n} picks replayed, ${day(rec.from)} to ${day(rec.to)}. Misses included.` })));
  side.classList.add('f3'); tableCard.classList.add('f2');   // on a phone the table comes before the market cards
  hold.classList.add('flow');
  // the day's big moves in your stocks come first, as Google Finance does ("Why is NVDA down 14%?")
  const movers = rows.filter(r => Math.abs(r.change_pct_day || 0) >= 4).sort((a, b) => Math.abs(b.change_pct_day) - Math.abs(a.change_pct_day)).slice(0, 2);
  const onDay = r => r.as_of ? ' on ' + new Date(r.as_of + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'long' }) : ' today';
  const moverBox = movers.length ? el('.movers', {}, movers.map(r => el('a.mover.' + (r.change_pct_day > 0 ? 'up' : 'down'), { href: '#/s/' + encodeURIComponent(r.ticker) },
    el('span.dot.' + (r.change_pct_day > 0 ? 'good' : 'bad'), {}, icon(r.change_pct_day > 0 ? 'up' : 'down')),
    el('span.tx', {}, el('b', { text: `${r.ticker} ${r.change_pct_day > 0 ? 'rose' : 'fell'} ${Math.abs(r.change_pct_day).toFixed(1)}%${onDay(r)}` }),
      el('span.small', { text: r.signal === 'none' ? ' · no expert view yet' : ` · the experts are ${SIGNAL[r.signal].toLowerCase()}` })),
    el('span.go', {}, 'What the experts say', icon('right'))))) : null;
  hold.replaceChildren(...[moverBox, startCard].filter(Boolean), tiles, el('.cols', {}, el('.stack', {}, todoCard, healthCard, ...left), side), tableCard,
    el('p.small', { class: 'f4', text: 'Econova describes what market experts said and how they have done; it is not personal financial advice, and experts are often wrong.' }));
  if (!side.children.length) hold.querySelector('.cols').style.gridTemplateColumns = '1fr';
}

// The analysts you follow and their newest calls, on any stock. Before you follow anyone: the best-rated few, to start.
function following(rows) {
  const mine = (data.profile.follows || []).map(n => rows.find(r => r.analyst === n)).filter(Boolean);
  if (!mine.length) {
    const best = rows.filter(r => r.stars != null).slice(0, 3);
    if (!best.length) return null;
    return el('.card.follows', {}, el('h2', {}, 'Experts worth following', el('span.sp'), el('a.small', { href: '#/analysts', text: 'All experts' })),
      el('p.small', { style: { marginBottom: '8px' }, text: 'Follow an expert and their new calls, on any stock, show here and in your email.' }),
      el('.list', {}, best.map(r => el('a', { href: '#/a/' + encodeURIComponent(r.analyst), style: { color: 'inherit', alignItems: 'center' } }, el('span.body', {}, el('b', { text: r.analyst }), ' ', stars(r.stars)),
        el('span.small', { text: r.hit_pct != null ? `${r.hit_pct}% right` : '' })))));
  }
  const since = new Date(Date.now() - 21 * 86400000).toISOString().slice(0, 10);
  const calls = mine.flatMap(r => (r.recent || []).filter(c => c.day >= since && (c.view === 'bullish' || c.view === 'bearish')).map(c => ({ ...c, analyst: r.analyst, stars: r.stars })))
    .sort((a, b) => b.day.localeCompare(a.day)).slice(0, 6);
  return el('.card.follows', {}, el('h2', {}, 'From the experts you follow', el('span.sp'), el('a.small', { href: '#/analysts', text: 'Manage' })),
    calls.length ? el('.list', {}, calls.map(c => el('div', { style: { alignItems: 'center' } }, el('a.badge', { href: '#/s/' + encodeURIComponent(c.ticker), text: c.ticker }),
      el('.body', {}, el('a', { href: '#/a/' + encodeURIComponent(c.analyst), style: { fontWeight: 600 }, text: c.analyst }), el('.small', { text: (c.reason || '').slice(0, 120) })),
      el('span.pill.' + c.view, { text: c.view }), el('span.small', { text: day(c.day) }))))
      : el('p.small', { text: `No new calls from ${mine.map(r => r.analyst).slice(0, 3).join(', ')} in the last three weeks.` }));
}

// ---------------------------------------------------------------- one stock
const SCALE = ['Strong Sell', 'Moderate Sell', 'Hold', 'Moderate Buy', 'Strong Buy'];
function kv(label, value, cls) { return el('div', {}, el('span', { text: label }), el('b', { class: cls || '', text: value == null || value === '' ? '—' : value })); }
async function stock(root, t) {
  t = cleanTicker(t);
  root.append(el('a.crumb', { href: '#/' }, icon('left'), 'My stocks'));
  const hold = el('div', {}, skeleton(60), el('div', { style: { height: '14px' } }), skeleton(320)); root.append(hold);
  if (!t) { hold.replaceChildren(el('.card.empty', {}, el('h3', { text: 'That is not a ticker' }), 'Search for a company in the box at the top.')); return; }
  const [c, ch] = await Promise.all([data.card(t), data.chart(t).catch(() => null)]);
  if (!c || c.unknown) {
    if (!c) data.request(t);
    hold.replaceChildren(el('.card.empty', {}, el('h3', { text: c ? `We could not find ${t}` : `We are starting to cover ${t}` }),
      c ? 'Check the ticker. US stocks are written as they are (AAPL); for other markets add the exchange, like RELIANCE.NS.' : 'Its price and signal arrive within the hour. Add it to your stocks and it will be on your dashboard when ready.',
      !c && !has(t) && data.profile ? el('div', {}, el('button.btn.primary', { onclick: async () => { await addStocks([t]); toast(`${t} added`); go('#/'); } }, icon('plus'), 'Add to my stocks')) : null));
    return;
  }
  document.title = `${t} ${SIGNAL_SAYS[c.signal] ? '· ' + (c.signal === 'none' ? 'no view yet' : SIGNAL[c.signal]) : ''} · Econova`;
  const st = c.street || {}, mine = data.profile && data.profile.stocks.find(s => s.t === t);
  const act = el('span');
  const drawAct = () => act.replaceChildren(has(t) ? el('button.btn', { onclick: () => holdingModal({ ...c, ticker: t }, () => { drawAct(); render(); }) }, icon('edit'), 'In my stocks') :
    el('button.btn.primary', { onclick: async () => { await addStocks([t]); toast(`${t} added to your stocks`); drawAct(); } }, icon('plus'), 'Add to my stocks'));
  drawAct();

  // Before you decide: the evidence, question by question (filled in once the rest of the user's stocks are known)
  const decideBox = el('div');
  beforeYouDecide(c, t).then(box => decideBox.replaceWith(box)).catch(() => {});

  // the chart, with a choice of period
  const chartBox = el('div'); let span = 66;
  const dates = (ch && ch.d) || [], closes = (ch && ch.c) || c.spark || [];
  const fallbackDates = dates.length ? dates : closes.map((_, i) => '');
  const seg = el('.seg');
  const drawChart = () => {
    seg.replaceChildren(...[[22, '1M'], [66, '3M'], [130, '6M'], [260, '1Y']].filter(([n]) => n <= 66 || closes.length > n * 0.7).map(([n, label]) => el('button', { 'aria-pressed': String(n === span), onclick: () => { span = n; drawChart(); } }, label)));
    const d = fallbackDates.slice(-span), v = closes.slice(-span);
    chartBox.replaceChildren(priceChart(d, v, (c.calls_list || []).filter(x => !d[0] || x.day >= d[0]), c.currency));
  };
  drawChart();
  const move = closes.length > 1 ? (closes[closes.length - 1] / closes.slice(-span)[0] - 1) * 100 : null;

  // the signal
  const history = (c.history || []).slice(-4);
  const signalCard = el('.card.signal', {}, el('.eyebrow', { text: 'Where the experts stand' }),
    el('.ringrow', {}, ring(c.confidence_pct, COLOR[c.signal]), el('div', {}, sig(c.signal, true), el('p', { style: { marginTop: '8px', fontWeight: 600 }, text: signalSays(c.signal, c.confidence_pct) }), el('p.small', { text: c.signal === 'none' ? 'Nobody in the videos or on Wall Street has given a view yet.' : 'Based on ' + c.basis.replace("your channels' videos", 'the videos') + '.' }))),
    el('.factors', {}, (c.factors || []).map(f => el('span.chip.' + f.tone, { text: f.text }))),
    c.workings ? el('a.small', { href: '#', style: { marginTop: '8px' }, onclick: e => { e.preventDefault(); const w = document.querySelector('.workings'); if (w) w.scrollIntoView({ behavior: 'smooth' }); } }, 'How this was worked out ↓') : null,
    history.length > 1 ? el('.hist', {}, 'Signal history: ', history.map((h, i) => [i ? ' → ' : '', el('span', { style: { fontWeight: 700, color: COLOR[h.s] }, text: h.s === 'none' ? '—' : SIGNAL[h.s] }), el('span', { text: ' ' + day(h.d) })])) : null,
    mine && mine.shares && c.price != null ? el('div', { style: { borderTop: '1px solid var(--line-2)', paddingTop: '12px', marginTop: 'auto' } }, el('.eyebrow', { text: 'Your position', style: { marginBottom: '6px' } }),
      el('.kv', {}, kv('Shares', num(mine.shares, 4)), kv('Value', money(mine.shares * c.price, c.currency)), kv('You paid', mine.cost ? money(mine.cost, c.currency) : null), kv('Your gain', mine.cost ? pct((c.price / mine.cost - 1) * 100) : null, mine.cost ? tone(c.price / mine.cost - 1) : ''))) : null);

  // the analysts in the videos
  const calls = c.calls_list || [], voices = [];
  for (const x of calls) if (x.analyst && !voices.some(v => v.analyst === x.analyst)) voices.push(x);
  const videoCard = el('.card', {}, el('h2', { text: 'Analysts in the videos' }),
    c.mentions ? el('div', {}, el('.row', { style: { justifyContent: 'space-between', alignItems: 'baseline' } }, el('span', {}, el('b.big.up', { text: c.calls.bullish }), el('span.small', { text: ' bullish' })), el('span', {}, el('b.big.down', { text: c.calls.bearish }), el('span.small', { text: ' bearish' }))),
      el('div', { style: { margin: '8px 0 4px' } }, meter([[c.calls.bullish, 'var(--green)'], [c.calls.neutral + c.calls.mixed, 'var(--grey)'], [c.calls.bearish, 'var(--red)']])),
      el('p.small', { text: `Calls in the last 30 days${c.track ? ` · ${c.track.right} of ${c.track.scored} earlier calls proved right` : ''}` }))
      : el('p.small', { text: 'No bullish or bearish call on it in the last 30 days.' }),
    c.top_view ? el('.topview', {}, el('span.small', { text: `Top-rated experts (${c.top_view.stars}★ and up): ` }),
      el('b', { class: c.top_view.bullish > c.top_view.bearish ? 'up' : c.top_view.bearish > c.top_view.bullish ? 'down' : '', text: `${c.top_view.bullish} bullish, ${c.top_view.bearish} bearish` }),
      el('.small', { text: c.top_view.analysts.join(', ') })) : null,
    voices.length ? el('.list', { style: { marginTop: '10px' } }, voices.slice(0, 5).map(v => el('div', { style: { alignItems: 'center' } }, el('.body', {}, el('a', { href: '#/a/' + encodeURIComponent(v.analyst), style: { fontWeight: 600 }, text: v.analyst }), ' ', stars(v.analyst_stars)), el('span.pill.' + v.view, { text: v.view }), el('span.small', { text: day(v.day) })))) : null);

  // Wall Street
  const at = SCALE.indexOf(st.consensus);
  const colors = ['var(--red)', 'var(--red)', 'var(--grey)', 'var(--green)', 'var(--green)'];
  const bar01 = (label, v) => v == null ? null : [el('span.small', { text: label }), meter([[v, v >= 0.6 ? 'var(--green)' : v <= 0.4 ? 'var(--red)' : 'var(--grey)'], [1 - v, 'transparent']]), el('b', { text: Math.round(v * 100) })];
  const streetCard = el('.card', {}, el('h2', {}, 'Wall Street', el('span.sp'), safeUrl(st.url) ? el('a.small', { href: safeUrl(st.url), target: '_blank', rel: 'noopener', text: 'TipRanks' }) : null),
    st.consensus ? el('div', {},
      el('.row', { style: { justifyContent: 'space-between', alignItems: 'baseline' } }, el('b.big', { class: at > 2 ? 'up' : at >= 0 && at < 2 ? 'down' : '', text: st.consensus }), st.best_consensus && st.best_consensus !== st.consensus ? el('span.small', { text: `Top analysts: ${st.best_consensus}` }) : null),
      at >= 0 ? [el('.scale', {}, SCALE.map((_, i) => el('i', { class: i === at ? 'on' : '', style: { background: i === at ? colors[i] : null } }))), el('.scale-l', {}, el('span', { text: 'Strong Sell' }), el('span', { text: 'Hold' }), el('span', { text: 'Strong Buy' }))] : null,
      st.price_target != null ? el('div', { style: { marginTop: '14px' } }, el('.row', { style: { justifyContent: 'space-between' } }, el('span.small', { text: '12-month price target' }), el('b', {}, money(st.price_target, c.currency), ' ', el('span', { class: tone(st.upside_pct), text: `(${pct(st.upside_pct)})` })))) : null,
      st.smart_score != null ? el('div', { style: { marginTop: '14px' } }, el('.row', { style: { justifyContent: 'space-between', alignItems: 'baseline' } }, el('span.small', { text: 'Smart Score' }), el('.score', {}, el('b', { class: st.smart_score >= 8 ? 'up' : st.smart_score <= 3 ? 'down' : '', text: st.smart_score }), el('span', { text: '/ 10' }))),
        el('.scale', { style: { gridTemplateColumns: 'repeat(10,1fr)', margin: '6px 0 0' } }, Array.from({ length: 10 }, (_, i) => el('i', { style: { background: i < st.smart_score ? (st.smart_score >= 8 ? 'var(--green)' : st.smart_score <= 3 ? 'var(--red)' : 'var(--grey)') : null } })))) : null,
      el('.mini', { style: { marginTop: '14px' } }, bar01('News sentiment', st.news_sentiment), bar01('Hedge funds', st.hedge_fund_score), bar01('Insiders', st.insider_score)),
      st.at ? el('p.small', { style: { marginTop: '10px' }, text: `Read ${day(st.at)}` }) : null)
      : el('p.small', { text: 'Wall Street’s rating for this stock has not been read yet. Stocks are refreshed in turn, the ones in users’ lists first.' }));

  const stats = el('.card', {}, el('h2', { text: 'Key numbers' }), el('.kv', {},
    kv('Market cap', st.market_cap ? money(st.market_cap, c.currency, true) : null), kv('P/E', c.pe != null ? num(c.pe) : null),
    kv('Dividend yield', st.dividend_yield_pct != null ? (st.dividend_yield_pct >= 0.01 ? num(st.dividend_yield_pct, 2) + '%' : 'None') : null), kv('Sector', c.sector),
    kv('Week', pct(c.change_pct_week), tone(c.change_pct_week)), kv('Month', pct(c.change_pct_month), tone(c.change_pct_month)),
    kv('This year', pct(st.ytd_pct), tone(st.ytd_pct)), kv('12 months', pct(st.year_pct), tone(st.year_pct)),
    kv('1-year low', money(c.low_52w, c.currency)), kv('1-year high', money(c.high_52w, c.currency)),
    kv('Off 1-year high', pct(c.from_high_pct), tone(c.from_high_pct)), kv('Next earnings', st.next_earnings ? `${day(st.next_earnings)}${c.days_to_earnings != null ? ` (${c.days_to_earnings}d)` : ''}` : null)));

  const says = (title, list, cls) => el('.card', {}, el('h2', { text: title }), list.length ? el('.say.' + cls, {}, list.map(b => el('blockquote', {}, b.text, el('cite', {}, b.analyst ? el('a', { href: '#/a/' + encodeURIComponent(b.analyst), text: b.analyst }) : b.channel, ` · ${day(b.day)} · `, el('a', { href: b.link, target: '_blank', rel: 'noopener', text: 'watch' })))))
    : el('p.small', { text: 'Nobody made this case in the last three months.' }));

  hold.replaceChildren(
    el('.quote', {}, el('div', {}, el('.row', {}, el('span.badge', { text: t }), c.sector ? el('span.chip', { text: c.sector }) : null), el('h1', { style: { marginTop: '6px' }, text: c.name || t })), el('span.sp'),
      el('div', { style: { textAlign: 'right' } }, el('.px', { text: money(c.price, c.currency) }), el('div', {}, el('b', { class: tone(c.change_pct_day), text: pct(c.change_pct_day, 2) }), el('span.small', { text: ` today · close of ${day(c.as_of)}` })),
          el('a.small.gf', { href: 'https://www.google.com/finance?q=' + encodeURIComponent(t), target: '_blank', rel: 'noopener', title: 'Live price, news and the full chart on Google Finance' }, 'Google Finance ↗')), act),
    c.story ? el('.story.' + c.signal, {}, el('.eyebrow', { text: 'In short' }), el('p', { text: c.story })) : null,
    decideBox,
    el('.hero', {}, el('.card', {}, el('h2', {}, 'Price', move != null ? el('span', { class: tone(move), style: { fontWeight: 600 }, text: pct(move) }) : null, el('span.sp'), seg), chartBox,
      el('p.small', { style: { marginTop: '6px' }, text: '▲ ▼ mark the days an analyst made a bullish or bearish call. Click one to watch it.' })), signalCard),
    el('.grid.g3', { style: { marginTop: '14px' } }, videoCard, streetCard, stats),
    ...[workingsCard(c, t), patternsCard(c, ch)].filter(Boolean),
    el('.grid.g2', { style: { marginTop: '14px' } }, says('Bulls say', c.bulls || [], 'bull'), says('Bears say', c.bears || [], 'bear')),
    longRun(c, t),
    (c.experts || []).length || c.trend ? el('.grid.g2', { style: { marginTop: '14px' } }, rightAbout(t, c.experts || []), moodByMonth(c.trend)) : null,
    calls.length ? el('.card.flush', { style: { marginTop: '14px' } }, el('h2', { style: { padding: '16px 20px 0' }, text: `Every call in the last three months (${calls.length})` }), callsTable(calls, false)) : null,
    el('p.small', { style: { marginTop: '14px' }, text: 'Econova describes what market experts said and how they have done; it is not personal financial advice, and experts are often wrong. Prices are daily closes and can be delayed.' }));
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

// Home: what $10,000 in one of your stocks five years ago would be today, and a way into the time machine.
function timeMachineCard(rows, cards) {
  const box = el('a.card.tm-cta', { href: '#/whatif', style: { color: 'inherit', display: 'block' } }, el('h2', {}, icon('rewind'), 'Time machine', el('span.sp'), el('span.small', { text: 'Open' })),
    el('p.small', { text: 'What if you had invested years ago? Any stock, once or every month, in dollars or rupees, against the S&P 500.' }));
  const r = rows.find(x => x.owned) || rows[0];
  if (!r) return box;
  (async () => {
    const [h, sp, spc] = await Promise.all([data.history(r.ticker), data.history('SPY'), data.card('SPY')]);
    const c = cards[r.ticker], start = addMonths(new Date().toISOString().slice(0, 7), -60);
    const mine = h && c ? simulate(withLatest(h, c.price, c.as_of), { start, amount: 10000 }) : null;
    const market = sp ? simulate(spc ? withLatest(sp, spc.price, spc.as_of) : sp, { start, amount: 10000 }) : null;
    if (!mine) return;
    box.href = '#/whatif/' + encodeURIComponent(r.ticker);
    box.replaceChildren(box.firstChild, el('p', {}, '$10,000 in ', el('b', { text: r.ticker }), ` in ${monthName(mine.start)} would be `,
      el('b', { class: tone(mine.gainPct), text: money(mine.value, 'USD') }), ` today (${pct(mine.gainPct)}).`),
      market ? el('p.small', { text: `The same in the S&P 500: ${money(market.value, 'USD')} (${pct(market.gainPct)}). Try any stock, amount and date.` }) : null);
  })().catch(() => {});
  return box;
}

// Before you decide: a first-principles checklist. Econova does not say what to do; it lines up the evidence an
// investor would want, question by question, each answered from the stock's own data.
async function beforeYouDecide(c, t) {
  const st = c.street || {}, Q = [];
  const ask = (q, a, tone) => Q.push({ q, a, tone });
  const n = (c.calls.bullish || 0) + (c.calls.bearish || 0);
  ask('What do the experts say?', c.signal === 'none' ? 'Nobody has given a view lately: there is little evidence either way.'
    : `${SIGNAL[c.signal]}, with ${c.confidence_pct}% confidence, from ${n} call${n === 1 ? '' : 's'} in the videos${st.consensus ? ' and Wall Street’s rating' : ''}.`
      + (c.top_view ? ` The top-rated experts: ${c.top_view.bullish} bullish, ${c.top_view.bearish} bearish.` : ''),
    c.signal === 'yes' ? 'good' : c.signal === 'no' ? 'bad' : 'info');
  const best = (c.experts || []).find(e => e.scored >= 2);
  ask('Have they been right about it before?', c.track && c.track.scored >= 3 ? `Earlier calls on ${t} were right ${c.track.right} of ${c.track.scored} times.` + (best ? ` Best record on it: ${best.analyst}, ${best.right} of ${best.scored}.` : '')
    : best ? `${best.analyst} has been right ${best.right} of ${best.scored} times on ${t}; too few calls overall to judge the rest.` : 'Too few of the calls on it are old enough to judge yet.',
    c.track && c.track.scored >= 3 ? (c.track.right * 2 > c.track.scored ? 'good' : 'bad') : 'info');
  const disagree = (c.factors || []).some(f => /disagree/i.test(f.text));
  ask('Do the experts on air and Wall Street agree?', !st.consensus ? 'There is no Wall Street rating to compare with yet.' : disagree ? `No: the videos lean one way and Wall Street (${st.consensus}) the other. Treat the signal with care.`
    : `Wall Street rates it ${st.consensus}${st.upside_pct != null ? `, with a 12-month target ${pct(st.upside_pct)} from today` : ''}.`, disagree ? 'warn' : 'info');
  const stretched = [];
  if (c.change_pct_month != null && Math.abs(c.change_pct_month) >= 15) stretched.push(`${c.change_pct_month > 0 ? 'up' : 'down'} ${Math.abs(Math.round(c.change_pct_month))}% in a month`);
  if (c.from_high_pct != null && c.from_high_pct <= -25) stretched.push(`${Math.abs(Math.round(c.from_high_pct))}% below its 1-year high`);
  if (c.pe != null) stretched.push(`P/E ${num(c.pe)}${c.pe >= 50 ? ': a lot of growth is already expected' : ''}`);
  ask('How has the price moved?', stretched.length ? stretched.join('; ') + '.' : 'Nothing unusual: no big move this month.', c.change_pct_month != null && Math.abs(c.change_pct_month) >= 15 ? 'warn' : 'info');
  const d = c.days_to_earnings;
  ask('What could move it soon?', d != null && d <= 21 ? `Results ${d === 0 ? 'today' : d === 1 ? 'tomorrow' : `in ${d} days`}: the price can jump either way that day.` : 'No company results in the next three weeks that we know of.', d != null && d <= 21 ? 'warn' : 'info');
  const mine = data.profile && (data.profile.stocks || []).find(s => s.t === t);
  if (mine && mine.shares && c.price != null) {
    const all = await data.cards(data.profile.stocks.map(s => s.t)), pf = portfolio(data.profile, all), row = pf.rows.find(r => r.ticker === t);
    ask('How much of your money is in it?', row && row.weight != null ? `${Math.round(row.weight)}% of your portfolio.${row.weight >= 25 ? ' That is a lot on one stock: one bad day here moves everything.' : ''}` : 'You hold it; add your other holdings to see its share.', row && row.weight >= 25 ? 'warn' : 'info');
  } else ask('How much of your money would it be?', 'You do not hold it. Many investors keep any one stock to a small part of their money. You can try it first in the practice portfolio.', 'info');
  return el('.card.decide', {}, el('h2', {}, 'Before you decide', el('span.sp'), el('a.small', { href: '#/practice', text: 'Try it with pretend money' })),
    el('.qs', {}, Q.map(x => el('.q', {}, el('span.dot.' + x.tone, {}, icon(x.tone === 'good' ? 'check' : x.tone === 'bad' ? 'down' : x.tone === 'warn' ? 'alert' : 'info')), el('div', {}, el('b', { text: x.q }), el('p', { text: x.a }))))),
    el('p.small', { style: { marginTop: '10px' }, text: 'Econova lines up the evidence; the decision is yours. Not personal financial advice.' }));
}

// Who has been right about this stock: each expert's calls on it and how they turned out, next to their overall stars.
function rightAbout(t, rows) {
  return el('.card.right-about', {}, el('h2', { text: `Who has been right about ${t}` }),
    rows.length ? el('.list', {}, rows.map(r => el('div', { style: { alignItems: 'center' } },
      el('.body', {}, el('a', { href: '#/a/' + encodeURIComponent(r.analyst), style: { fontWeight: 600 }, text: r.analyst }), ' ', stars(r.stars),
        el('.small', { text: r.scored ? `Right ${r.right} of ${r.scored} times on ${t} · ${r.edge > 0 ? '+' : ''}${r.edge} pts vs S&P 500` : `${r.calls} call${r.calls === 1 ? '' : 's'} on ${t}, too recent to judge` })),
      el('span.pill.' + r.latest.view, { text: r.latest.view }), el('span.small', { text: day(r.latest.day) }))))
      : el('p.small', { text: `No expert has called ${t} in the last four months.` }),
    el('p.small', { style: { marginTop: '10px' }, text: 'Each expert’s calls on this stock in the last four months, best record first. Stars are their record on every stock.' }));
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
    el('p.small', { style: { marginTop: '10px' }, text: 'Bullish (green), bearish (red) and neutral (grey) calls on it in the videos, each month.' }));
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
  const active = name === 's' ? '' : name === 'a' ? 'analysts' : name;
  shell(active, page);
  window.scrollTo(0, 0);
  const titles = { '': 'My stocks', ideas: 'Ideas', analysts: 'Experts', record: 'Track record', practice: 'Practice portfolio', whatif: 'Time machine', portfolio: 'Portfolio analysis', calendar: 'Calendar', account: 'Account', help: 'How it works', status: 'Service status' };
  document.title = `${titles[name] || arg || 'Econova'} · Econova`;
  const run = fn => Promise.resolve(fn()).catch(e => { console.error(e); page.append(el('.card.empty', {}, el('h3', { text: 'This page could not load' }), friendly(e), el('div', {}, el('button.btn', { onclick: render }, 'Try again')))); });
  if (name === 's') run(() => stock(page, arg));
  else if (name === 'account') { localSet('ec.seen.account', '1'); run(() => account(page, render)); }
  else if (name === 'help' && data.example) run(() => help(page));
  else if (data.example && name) gate(page, { ideas: 'ideas beyond this list', analysts: 'the experts and their records', a: 'this analyst', record: 'Econova’s track record', practice: 'the practice portfolio', whatif: 'the time machine', portfolio: 'the analysis of your portfolio', calendar: 'the calendar' }[name] || 'this page');
  else if (name === 'ideas') run(() => ideas(page, render));
  else if (name === 'analysts') run(() => analysts(page));
  else if (name === 'a') run(() => analyst(page, arg));
  else if (name === 'record') { localSet('ec.seen.record', '1'); run(() => record(page)); }
  else if (name === 'practice') run(() => practice(page, render));
  else if (name === 'whatif') run(() => timeMachine(page, arg));
  else if (name === 'portfolio') run(() => portfolioPage(page));
  else if (name === 'calendar') run(() => calendar(page));
  else if (name === 'status') run(() => status(page));
  else if (name === 'help') run(() => help(page));
  else run(() => home(page));
}

window.addEventListener('hashchange', render);
app.replaceChildren(el('.center', {}, el('div', { style: { width: '220px' } }, skeleton(40))));
data.start(render);
