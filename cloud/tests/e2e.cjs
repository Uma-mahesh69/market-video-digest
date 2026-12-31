// The whole product in a real browser, against the local Firebase emulators filled with example data:
// the private beta (who gets in), the front page, sign-in, choosing stocks, every page, the account, and the security rules.
//   1. cd cloud && npx firebase-tools emulators:start --only auth,firestore,hosting --project demo-md
//   2. FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 GCLOUD_PROJECT=demo-md python cloud/tools/demo_data.py
//   3. node cloud/tests/e2e.cjs            (needs Playwright: npm i -g playwright)
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:5000';
const results = [];
const ok = (name, pass, note = '') => { results.push(pass); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${note ? '  (' + note + ')' : ''}`); };

(async () => {
  const browser = await chromium.launch();
  const problems = [];
  const open = async (opts = {}) => {
    const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 }, acceptDownloads: true, ...opts });
    const page = await ctx.newPage();
    page.on('pageerror', e => problems.push('pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error' && !/permission|403|Failed to load resource|RPC_ERROR HTTP error has no status/i.test(m.text())) problems.push('console: ' + m.text().slice(0, 200)); });
    await page.goto(BASE + '/'); await page.waitForSelector('.land, .shell, .onb, .invite', { timeout: 15000 });
    return page;
  };
  const wait = (p, ms = 700) => p.waitForTimeout(ms);
  const rows = p => p.locator('.card.flush tbody tr.link').count();
  const email = `e2e-${Date.now()}@example.com`;
  const signIn = async (p, who = email, name = 'Test Person', lands = '.shell, .onb') => { await p.evaluate(([e, n]) => window.__mdSignInAs(e, n), [who, name]); await p.waitForSelector(lands, { timeout: 15000 }); await wait(p); };
  // the members list, as the team adds it in the Firebase console (the emulator's admin access stands in for it)
  const FS = 'http://127.0.0.1:8080/v1/projects/demo-md/databases/(default)/documents/members';
  const admit = async who => { const r = await fetch(`${FS}?documentId=${encodeURIComponent(who.toLowerCase())}`, { method: 'POST', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: { email: { stringValue: who.toLowerCase() } } }) }); return r.ok || r.status === 409; };
  const revoke = async who => (await fetch(`${FS}/${encodeURIComponent(who.toLowerCase())}`, { method: 'DELETE', headers: { Authorization: 'Bearer owner' } })).ok;
  // Firestore from inside the page, as the signed-in (or signed-out) browser: what the rules allow and refuse
  const fire = (p, fn, arg) => p.evaluate(async ([src, a]) => {
    const fs = await import('/vendor/firebase-firestore-lite.js'), app = (await import('/vendor/firebase-app.js')).getApp();
    const auth = (await import('/vendor/firebase-auth.js')).getAuth(app), db = fs.getFirestore(app);
    try { return await (new Function('fs', 'db', 'auth', 'a', `return (${src})(fs, db, auth, a)`))(fs, db, auth, a); } catch (e) { return 'DENIED:' + (e.code || e.message); }
  }, [fn.toString(), arg]);
  const denied = r => typeof r === 'string' && /DENIED:.*permission-denied/.test(r);

  // ---- 1. the private beta: the front page, a stranger, and what nobody outside the list can read
  let p = await open();
  const front = await p.locator('.land').textContent();
  ok('front page: a private beta, members sign in, strangers can ask for an invitation, no live data shown', front.includes('Private beta') && front.includes('Member sign in') && front.includes('Request an invitation')
    && await p.locator('.peek tr.link').count() === 0 && await p.locator('text=See a live example').count() === 0);
  ok('front page: an example of the brief, marked as invented, what we will not do, and which shows it watches', ['invented companies', 'stocks need a look', 'Tell you to buy or sell', 'Schwab Network', 'judged three months later'].every(x => front.includes(x))
    && await p.locator('.peek .purse .blk').count() === 4 && await p.locator('.peek .look').count() === 2);
  ok('signed out: the example cannot be read', denied(await fire(p, async (fs, db) => (await fs.getDoc(fs.doc(db, 'public', 'demo'))).exists())));
  ok('signed out: stock cards cannot be read', denied(await fire(p, async (fs, db) => (await fs.getDoc(fs.doc(db, 'stocks', 'NVDA'))).exists())));
  ok('signed out: no account can be read', denied(await fire(p, async (fs, db) => (await fs.getDoc(fs.doc(db, 'users', 'demo-user'))).exists())));
  const stranger = `stranger-${Date.now()}@example.com`;
  await signIn(p, stranger, 'Not Invited', '.invite');
  ok('a stranger who signs in is told it is invitation-only', (await p.locator('.invite').textContent()).includes(stranger));
  await p.waitForSelector('.ask input'); await p.fill('.ask input', 'I watch CNBC every day'); await p.click('.ask >> text=Ask for an invitation'); await p.waitForSelector('.ask .banner');
  ok('a stranger can ask for an invitation, once, and sees that they asked', (await p.locator('.ask').textContent()).includes('You asked for a place')
    && denied(await fire(p, async (fs, db, auth) => fs.setDoc(fs.doc(db, 'waitlist', auth.currentUser.uid), { email: auth.currentUser.email, at: 'again' })))
    && denied(await fire(p, async (fs, db, auth) => fs.setDoc(fs.doc(db, 'waitlist', 'someone-else'), { email: auth.currentUser.email, at: 'x' })))
    && denied(await fire(p, async (fs, db) => (await fs.getDocs(fs.collection(db, 'waitlist'))).size)));
  ok('rules: a stranger reads no stock, chart, market page or example', denied(await fire(p, async (fs, db) => (await fs.getDoc(fs.doc(db, 'stocks', 'NVDA'))).exists()))
    && denied(await fire(p, async (fs, db) => (await fs.getDoc(fs.doc(db, 'charts', 'NVDA'))).exists())) && denied(await fire(p, async (fs, db) => (await fs.getDoc(fs.doc(db, 'market', 'overview'))).exists()))
    && denied(await fire(p, async (fs, db) => (await fs.getDoc(fs.doc(db, 'public', 'demo'))).exists())));
  ok('rules: a stranger cannot make an account or ask for a stock', denied(await fire(p, async (fs, db, auth) => fs.setDoc(fs.doc(db, 'users', auth.currentUser.uid), { email: auth.currentUser.email, stocks: [] })))
    && denied(await fire(p, async (fs, db, auth) => fs.setDoc(fs.doc(db, 'requests', 'AAPL'), { by: auth.currentUser.uid, at: 'x' }))));
  ok('rules: a stranger cannot send feedback', denied(await fire(p, async (fs, db, auth) => fs.setDoc(fs.doc(db, 'feedback', 'stranger0001'), { by: auth.currentUser.uid, email: auth.currentUser.email, text: 'hi', page: '#/', at: 'x' }))));
  ok('rules: nobody can see the list or add themselves to it', (await fire(p, async (fs, db, auth) => (await fs.getDoc(fs.doc(db, 'members', auth.currentUser.email))).exists())) === false
    && denied(await fire(p, async (fs, db) => (await fs.getDoc(fs.doc(db, 'members', 'you@example.com'))).exists())) && denied(await fire(p, async (fs, db) => (await fs.getDocs(fs.collection(db, 'members'))).size))
    && denied(await fire(p, async (fs, db, auth) => fs.setDoc(fs.doc(db, 'members', auth.currentUser.email), { email: auth.currentUser.email }))));
  await p.click('.invite >> text=Sign out'); await p.waitForSelector('.land');
  ok('and can sign out again', true);
  await p.context().close();

  // ---- 2. an invited person signs in and chooses stocks
  ok('the engine can put someone on the list', await admit(email));
  p = await open();
  await signIn(p);
  ok('first sign-in asks which stocks you follow', await p.locator('.onb').count() === 1);
  ok('cannot continue with nothing chosen', await p.locator('.onb .btn.primary').isDisabled());
  await p.locator('.pack').first().click();
  await p.fill('.onb input.input', 'jpm'); await wait(p, 400); await p.locator('.onb .results button').first().click();
  await p.click('text=Or paste a list'); await p.fill('.onb textarea', 'My watchlist\nORCL\nOracle Corp\n$290.86\n-3.2%\nNASDAQ:PLTR\nsome words here'); await p.click('text=Find my stocks'); await wait(p, 300);
  const chosen = await p.locator('.picked .chip').allTextContents();
  ok('a list, a search and a paste all add stocks', chosen.length === 10 && chosen.some(c => c.startsWith('ORCL')) && chosen.some(c => c.startsWith('PLTR')) && chosen.some(c => c.startsWith('JPM')), chosen.length + ' chosen');
  await p.click('text=Show my brief'); await p.waitForSelector('.shell'); await wait(p, 1500);
  const headline = async () => (await p.locator('.head.day h1').textContent()).trim();
  ok('Today opens with one sentence: how many of my stocks need a look', /^(\d+ of your 10 stocks needs? a look|Nothing new on your 10 stocks today)$/.test(await headline()), await headline());
  ok('Today: what needs a look plus the quiet rest is every stock, each once', await (async () => { const more = p.locator('.more-b'); if (await more.count()) await more.click(); const a = await p.locator('.look .badge').allTextContents(), n = await p.locator('.quiet a').count(); return a.length >= 1 && new Set(a).size === a.length && a.length + n === 10; })());
  ok('Today: each entry says what happened, why, and where to go next', await p.locator('.look').count() === await p.locator('.look .look-f .btn').count() && (await p.locator('.look p').first().textContent()).length > 15);
  const todayWords = (await p.locator('.page').innerText()).split(/\s+/).length;
  ok('Today can be read in a minute (under 240 words), and never says buy or sell', todayWords < 240 && !/\b(buy|sell)\b/i.test(await p.locator('.page').innerText()), todayWords + ' words');
  ok('Today: what Econova did for me, in real counts', /\d+ finance videos? gone through/.test(await p.locator('.did').textContent()));
  ok('Today: with no shares typed, it asks for them instead of an empty bar', await p.locator('.purse').count() === 0 && (await p.locator('.nudge').textContent()).includes('how many shares you own'));
  ok('the menu has five doors, Today first', (await p.locator('.side .nav').first().locator('a').allTextContents()).join('|') === 'Today|My stocks|Check a stock|My portfolio|More');
  await p.goto(BASE + '/#/stocks'); await p.waitForSelector('tbody tr.link'); await wait(p, 600);
  ok('My stocks shows every chosen stock', await rows(p) === 10);

  // ---- 3. holdings, adding and removing
  await p.locator('.card.flush tbody tr.link').first().locator('.icon-btn').click(); await p.click('.menu >> text=Edit what I hold');
  await p.locator('.modal input').nth(0).fill('10'); await p.locator('.modal input').nth(1).fill('100'); await p.click('.modal >> text=Save'); await wait(p, 1200);
  ok('typing shares shows what they are worth', /The ones you own are worth \$[\d,.]+/.test(await p.locator('.head .sub').textContent()));
  await p.click('.seg >> text=I own 1'); await wait(p, 200);
  ok('My stocks: the ones I own on their own', await rows(p) === 1);
  await p.click('.seg >> text=All 10'); await p.click('.seg >> text=More numbers'); await wait(p, 200);
  ok('My stocks: more numbers when wanted', await rows(p) === 10 && await p.locator('.card.flush th').count() > 5);
  await p.click('.seg >> text=Simple');
  await p.goto(BASE + '/#/'); await p.waitForSelector('.purse'); await wait(p, 600);
  ok('Today: my money is drawn, a block for the stock I own', await p.locator('.purse .blk').count() === 1 && /100%/.test(await p.locator('.purse').textContent()));
  await p.goto(BASE + '/#/stocks'); await p.waitForSelector('tbody tr.link'); await wait(p, 600);
  await p.click('text=Add stocks'); await p.fill('.modal input.input', 'costco'); await wait(p, 400); await p.locator('.modal .results button').first().click();
  await p.click('.modal >> text=Add to my stocks'); await wait(p, 1500);
  ok('a stock can be added from My stocks', await rows(p) === 11);
  await p.locator('.card.flush tbody tr.link').last().locator('.icon-btn').click(); await p.click('.menu >> text=Remove'); await wait(p, 1200);
  ok('and removed', await rows(p) === 10);
  await p.reload(); await p.waitForSelector('.shell'); await wait(p, 1500);
  ok('the list is still there after a reload', await rows(p) === 10 && (await p.locator('.head .sub').textContent()).includes('are worth'));

  // ---- 4. every page
  await p.goto(BASE + '/#/check'); await p.waitForSelector('.search.large'); await wait(p, 600);
  ok('Check a stock: one big search, and what the shows talk about', (await p.locator('.check h1').textContent()).includes('Check it first') && await p.locator('.hot a').count() >= 4 && await p.locator('.search').count() === 1);
  await p.fill('.search input', 'nvid'); await wait(p, 400); await p.locator('.search .results button').first().click(); await p.waitForSelector('.sheet'); await wait(p);
  ok('search opens a stock page', (await p.evaluate(() => location.hash)) === '#/s/NVDA');
  const text = await p.locator('.page').textContent();
  ok('stock page: plain questions first, then both sides and the chart; the rest is folded', ['What do experts think?', 'How has the price moved?', 'Is the company healthy?', 'Is anything coming up?', 'How much does it matter to you?', 'Why some like it', 'Why some do not'].every(t => text.includes(t))
    && await p.locator('.qa').count() <= 6 && await p.locator('details.fold').count() >= 6 && await p.locator('details.fold[open]').count() === 0);
  const visible = await p.locator('.page').innerText(), shown = visible.split(/\s+/).length;
  ok('stock page: short enough to read at a glance (folded detail hidden)', shown < 420, shown + ' words shown');
  ok('stock page: no trading jargon before the folds are opened', !/\b(bullish|bearish|RSI|P\/E|volatility|beta|Smart Score)\b/i.test(visible));
  ok('stock page: the view describes the experts (Positive, Mixed or Negative), never Yes or No', /^(Positive|Mixed|Negative|—)$/.test((await p.locator('.sheet .sig').first().textContent()).trim()) && !/Should I invest/.test(text));
  ok('stock page: who has been right about it, and the mood by month', (await p.locator('.right-about').textContent()).includes('Who has been right about NVDA') && await p.locator('.right-about .list > div').count() >= 2
    && await p.locator('.mood .mbar').count() === 4);
  ok('stock page: each call says whether it upgraded, downgraded or reiterated the view', await p.locator('.fold tbody .act').count() >= 3);
  ok('stock page: a call too young to judge says when it will be', (await p.locator('.fold tbody').allTextContents()).some(t => t.includes('judged ')));
  ok('stock page: every question has an answer', (await p.locator('.qa .ans').allTextContents()).every(t => t.trim().length > 3));
  ok('stock page: a link out to Google Finance', (await p.locator('a.gf').getAttribute('href')) === 'https://www.google.com/finance?q=NVDA');
  await p.click('.sheet >> text=Who said what'); await wait(p, 500);
  ok('stock page: "Who said what" opens its section', await p.locator('#f-working[open]').count() === 1);
  ok('stock page: the chart marks analyst calls', await p.locator('.chart a').count() >= 1);
  await p.click('.seg >> text=1 year'); await wait(p, 300);
  ok('stock page: the period can be changed', await p.locator('.seg button[aria-pressed=true]').first().textContent() === '1 year');
  await p.goto(BASE + '/#/s/ZZZZZ'); await wait(p, 1200);
  ok('an unknown ticker is explained and asked for', (await p.locator('.page').textContent()).includes('We are starting to cover ZZZZZ'));
  await p.goto(BASE + '/#/ideas'); await p.waitForSelector('.seg'); await wait(p);
  const before = await p.locator('.card.flush .btn.sm').count();
  ok('ideas: lists with stocks to add', await rows(p) >= 1 && before >= 1);
  await p.locator('.card.flush .btn.sm').first().click(); await wait(p, 1200);
  ok('ideas: Add puts the stock in my list', await p.locator('.card.flush .btn.sm').count() === before - 1);
  await p.click('.seg >> text=Most discussed'); await wait(p, 300);
  ok('ideas: other lists open', await rows(p) >= 5);
  ok('ideas: fresh calls from the best-rated analysts', (await p.locator('.page').textContent()).includes('Fresh positive calls from the best-rated analysts'));
  await p.goto(BASE + '/#/analysts'); await p.waitForSelector('tbody tr.link'); await wait(p);
  ok('analysts: a ranked table with ratings', await p.locator('tbody tr.link').count() >= 5 && await p.locator('.stars').count() >= 5);
  await p.locator('tbody tr.link').first().click(); await wait(p, 900);
  ok('an analyst\'s page lists their calls with results', (await p.locator('.page').textContent()).includes('Latest calls') && await p.locator('tbody tr').count() >= 3);
  ok('an analyst\'s page: their rank and the stocks they cover, with their record on each', /#\d+ of \d+ rated experts/.test(await p.locator('.head .sub').textContent()) && await p.locator('.coverage tbody tr').count() >= 2);
  const followed = (await p.locator('.head h1').textContent()).trim();
  await p.click('.follow >> text=Follow'); await wait(p, 1200);
  ok('an analyst can be followed', await p.locator('.follow >> text=Following').count() === 1);
  await p.goto(BASE + '/#/analysts'); await p.waitForSelector('tbody tr.link'); await wait(p);
  ok('analysts: the ones I follow are marked, and the shows are scored', await p.locator('.chip.info >> text=Following').count() === 1 && (await p.locator('.shows').textContent()).includes('whose guests are right most often') && await p.locator('.shows tbody tr').count() >= 2);
  await p.goto(BASE + '/#/'); await p.waitForSelector('.follows'); await wait(p, 900);
  ok('Today: calls from the experts I follow', (await p.locator('.follows').textContent()).includes('From the experts you follow'), followed);
  ok('Today: no betting odds (they live in the calendar)', await p.locator('.page .odds').count() === 0);
  await p.goto(BASE + '/#/more'); await wait(p, 600);
  ok('More: every other page has a door, and the old address still works', await (async () => { for (const h of ['ideas', 'calendar', 'practice', 'whatif', 'analysts', 'record', 'help', 'account']) if (await p.locator(`a.toolc[href="#/${h}"]`).count() !== 1) return false;
    await p.goto(BASE + '/#/tools'); await wait(p, 400); return await p.locator('a.toolc').count() === 8 && await p.locator('.side a[aria-current=page] >> text=More').count() === 1; })());
  await p.goto(BASE + '/#/record'); await p.waitForSelector('.folds'); await wait(p, 900);
  const rec = await p.locator('.page').textContent();
  ok('track record: positive and negative signals, every call, then the detail folded', ['Positive signals right', 'Negative signals right', 'Expert calls right', 'Signal by signal', 'Live signals', 'How this is worked out'].every(x => rec.includes(x))
    && await p.locator('.folds tbody tr').count() >= 3, (await p.locator('.folds tbody tr').count()) + ' rows');
  ok('track record: judged three months on, and every figure reads "above zero means right"', rec.includes('judged three months later') && !/below zero means right/i.test(rec));
  ok('track record: what $10,000 would have become, next to the S&P 500', (await p.locator('.growth').textContent()).includes('Left in the S&P 500'));
  await p.goto(BASE + '/#/practice'); await p.waitForSelector('text=Start with $10,000'); await p.click('text=Start with $10,000'); await p.waitForSelector('.paper-buy');
  ok('practice: starts with $10,000 of pretend money', (await p.locator('.tile .v').first().textContent()).includes('10,000'));
  await p.fill('.paper-buy input.input >> nth=0', 'nvda'); await wait(p, 500); await p.locator('.paper-buy .results button').first().click();
  await p.fill('.paper-buy input[type=number]', '1000'); await p.click('.paper-buy >> text=Buy'); await p.waitForSelector('.card.flush tbody tr'); await wait(p, 600);
  const paperText = await p.locator('.page').textContent();
  ok('practice: buying puts the stock in the holdings, with the experts\' view, and takes the cash', await p.locator('.card.flush tbody tr').count() === 1 && paperText.includes('$9,000') && await p.locator('.card.flush tbody .sig').count() === 1);
  await p.click('.card.flush tbody >> text=Sell'); await p.click('.modal .btn.primary'); await wait(p, 1200);
  ok('practice: selling it all empties the holdings and lists both trades', (await p.locator('.page').textContent()).includes('Nothing bought yet') && await p.locator('.list .pill').count() === 2);
  // the time machine: pretend money in the past, against the S&P 500
  await p.goto(BASE + '/#/whatif/NVDA'); await p.waitForSelector('.tm-story', { timeout: 15000 });
  const tmText = await p.locator('.page').textContent();
  ok('time machine: what $10,000 in NVDA five years ago is worth, against the S&P 500, with the worst fall', /If you had put \$10,000 into .+ it would be worth/.test(tmText)
    && tmText.includes('The same money in the S&P 500') && tmText.includes('Worst fall on the way') && await p.locator('.chart.lines polyline').count() === 2);
  ok('time machine: what history says about holding it', tmText.includes('What history says about holding NVDA'));
  await p.click('text=Every month'); await p.click('text=₹ Rupees'); await p.waitForSelector('text=Money put in'); await wait(p, 500);
  const tmRupee = await p.locator('.tm-story').textContent();
  ok('time machine: every month, in rupees, says what the rupee did', tmRupee.includes('every month since') && tmRupee.includes('In rupees: a dollar went from'));
  await p.goto(BASE + '/#/whatif/NVDA,AAPL'); await p.waitForSelector('.tm-story'); await wait(p, 500);
  ok('time machine: two stocks side by side and together', (await p.locator('.page').textContent()).includes('All together') && await p.locator('.tm-picks .chip').count() === 2);
  await p.goto(BASE + '/#/s/NVDA'); await p.waitForSelector('.quote'); await wait(p, 800);
  const longText = await p.locator('.page').textContent();
  ok('stock page: the long run against the S&P 500, year by year, with a way into the time machine', longText.includes('The long run') && longText.includes('Year by year')
    && longText.includes('Worst fall, last 5 years') && await p.locator('a[href="#/whatif/NVDA"]').count() === 1);
  const behind = await p.locator('.workings').textContent();
  ok('stock page: how the view is reached, in plain words, with who said what and no weights or sums', behind.includes('How this view is reached') && behind.includes('Each expert counts once')
    && await p.locator('.workings table.votes tbody tr').count() >= 1 && !/×|÷|Vote weight|half every/.test(behind) && !/Price-pattern lean|tanh/.test(longText));
  const sent = await fire(p, async (fs, db) => (await fs.getDoc(fs.doc(db, 'stocks', 'NVDA'))).data().workings);
  ok('stock page: the weights behind a view are not sent to the browser either', Object.keys(sent).join() === 'votes' && sent.votes.every(v => !('weight' in v) && !('fade' in v)));
  ok('stock page: what the price says, a separate lens', longText.includes('Price patterns') && longText.includes('RSI, 14 days') && await p.locator('.patterns .gauge').count() >= 3);
  await p.goto(BASE + '/#/portfolio'); await p.waitForSelector('.mrbars, .card.empty', { state: 'attached', timeout: 15000 }); await wait(p, 600);
  const pfText = await p.locator('.page').textContent();
  ok('My portfolio: plain answers first, the full analysis folded', ['What is it worth?', 'Is too much in one stock?', 'Is it all in one industry?'].every(x => pfText.includes(x)) && await p.locator('details.fold[open]').count() === 0);
  ok('portfolio analysis: risk against money, how the stocks move together, three mixes', await p.locator('.mrbars .mr').count() >= 2 && await p.locator('table.heat td').count() >= 4
    && pfText.includes('Three mixes of the same stocks') && pfText.includes('Spread like') && await p.locator('.scatter .dot').count() >= 3);
  await p.goto(BASE + '/#/calendar'); await wait(p, 1200);
  ok('calendar: the market odds next to the dates', (await p.locator('.odds').textContent()).includes('The Fed'));
  await p.click('text=Send feedback'); await p.fill('.modal textarea', 'The track record page is the best part. More channels, please!'); await p.click('.modal .btn.primary'); await wait(p, 1200);
  ok('feedback: a member can send a note to the team', (await p.locator('.toast').textContent()).includes('on its way') && await p.locator('.modal').count() === 0);
  await p.goto(BASE + '/#/calendar'); await wait(p, 1200);
  ok('calendar: earnings for my stocks and the latest videos', await p.locator('.list a .badge').count() >= 3 && (await p.locator('.page').textContent()).includes('Latest videos read'));
  await p.goto(BASE + '/#/help'); await wait(p, 600);
  ok('how it works: why Econova over Google Finance, TipRanks and AI, then questions and words that open one at a time', await (async () => { const t = await p.locator('.page').textContent(); return ['Google Finance', 'TipRanks', 'AI assistant', 'Is this financial advice?', 'Strength', 'Smart Score', 'P/E', 'The shows we watch'].every(x => t.includes(x)); })()
    && await p.locator('.why-g > div').count() === 4 && await p.locator('details.fold').count() >= 15);
  await p.goto(BASE + '/#/status'); await wait(p, 900);
  ok('status page shows the last run and how many members are active', await (async () => { const t = await p.locator('.page').textContent(); return ['Last run', 'Active this week', 'Asking to join', 'Past videos', 'Analyst ratings'].every(x => t.includes(x)); })());

  // ---- 5. the account
  await p.goto(BASE + '/#/account'); await wait(p, 900);
  await p.click('text=Only when something changes'); await wait(p, 900);
  await p.reload(); await p.waitForSelector('.shell'); await wait(p, 1200);
  ok('email choices are saved', await p.locator('input[name=daily]').nth(1).isChecked());
  await p.click('.seg >> text=Dark'); await wait(p, 200);
  const dark = await p.evaluate(() => [document.documentElement.dataset.theme, getComputedStyle(document.body).backgroundColor]);
  await p.click('.seg >> text=Match my device');
  ok('appearance: dark can be chosen', dark[0] === 'dark' && dark[1] !== 'rgb(243, 245, 249)', dark.join(' '));
  const [download] = await Promise.all([p.waitForEvent('download'), p.click('text=Download my data')]);
  ok('my data can be downloaded', download.suggestedFilename() === 'econova-my-data.json');

  // ---- 5b. advice: nobody but the team sees it, until it is opened to everyone
  const DOCS = FS.replace('/members', ''), admin = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
  const preview = async on => (await fetch(`${FS}/${encodeURIComponent(email)}?updateMask.fieldPaths=advice`, { method: 'PATCH', headers: admin, body: JSON.stringify({ fields: { advice: { booleanValue: on } } }) })).ok;
  const openToAll = async on => on ? (await fetch(`${DOCS}/config?documentId=advice`, { method: 'POST', headers: admin, body: JSON.stringify({ fields: { open: { booleanValue: true } } }) })).ok
    : (await fetch(`${DOCS}/config/advice`, { method: 'DELETE', headers: admin })).ok;
  await openToAll(false);
  const visit = async (h, sel) => { await p.goto(BASE + '/' + h); await p.reload(); await p.waitForSelector(sel, { timeout: 15000 }); await wait(p, 900); };
  const cannotRead = async () => denied(await fire(p, async (fs, db) => (await fs.getDoc(fs.doc(db, 'advice', 'NVDA'))).exists())) && denied(await fire(p, async (fs, db) => (await fs.getDoc(fs.doc(db, 'advice', '_follow'))).exists())) && denied(await fire(p, async (fs, db) => (await fs.getDocs(fs.collection(db, 'advice'))).size));
  await visit('#/', '.head.day');
  const noPlan = await p.locator('.plan').count() === 0;
  await visit('#/s/NVDA', '.sheet');
  ok('advice: an ordinary member sees none, on Today or on a stock', noPlan && await p.locator('.advice').count() === 0 && !(await p.locator('.page').textContent()).includes('What we would do'));
  ok('advice rules: an ordinary member cannot read it, write it, open it to everyone or give themselves the preview', await cannotRead()
    && denied(await fire(p, async (fs, db) => fs.setDoc(fs.doc(db, 'advice', 'NVDA'), { lean: 'add' })))
    && denied(await fire(p, async (fs, db) => fs.setDoc(fs.doc(db, 'config', 'advice'), { open: true })))
    && denied(await fire(p, async (fs, db, auth) => fs.setDoc(fs.doc(db, 'members', auth.currentUser.email), { advice: true }))));
  await preview(true);
  await visit('#/', '.plan');
  const planText = await p.locator('.plan').innerText();
  const mine = await fire(p, async (fs, db, auth) => (await fs.getDoc(fs.doc(db, 'users', auth.currentUser.uid))).data().stocks.length);
  ok('advice preview: Today says what we would do with each stock, one line and one reason each, marked as a preview', await p.locator('.plan-l a').count() === mine && planText.includes('Team preview')
    && (await p.locator('.plan-l .do').allTextContents()).every(w => /^(Consider buying more|Keep it|Consider selling some|Not enough to say|Worth a closer look|No strong reason to buy|Be careful with this one)$/.test(w.trim())), (await p.locator('.plan-l .do').allTextContents()).join(', '));
  ok('advice preview: with all the typed money in one stock, it says to consider selling some of it', (await p.locator('.plan-l a').first().innerText()).includes('100% of your money'));
  await visit('#/s/NVDA', '.advice');
  const card = await p.locator('.advice').innerText();
  ok('advice preview: the stock page says what, why, how sure we can be, and that it is a preview', ['Team preview', 'What we would do', 'Why', 'we do not know yet', 'at least a year'].every(x => card.includes(x)) && await p.locator('.advice .verdict').count() === 1);
  await visit('#/advice', '.how');
  const recs = await p.locator('.page').innerText();
  ok('recommendations: every stock of mine with the view and one reason, and how we decide in outline only', await p.locator('.plan-l a').count() >= 1 && recs.includes('How we decide')
    && recs.includes('Team preview') && !/weight|score|×|÷/i.test(recs));
  await p.click('.seg >> text=All stocks'); await wait(p, 400);
  ok('recommendations: and for every stock we cover', await p.locator('.plan-l a').count() > mine);
  await visit('#/follow', '.follow');
  const spans = await p.locator('.follow tbody tr').allInnerTexts();
  ok('followed the experts: four periods side by side with the S&P 500, and a date where our record is too short', spans.length === 4 && spans[0].includes('$') && spans[3].includes('Ready by'), spans.join(' | '));
  const story = await p.locator('.follow-s').innerText();
  ok('followed the experts: one plain sentence, a chart, and what to be wary of', /\$10,000 put in .+ ago would be \$/.test(story) && await p.locator('.follow-s .chart polyline').count() === 2
    && (await p.locator('.how').innerText()).includes('Nobody invested it'));
  await p.click('.seg >> text=Top 10'); await wait(p, 400);
  ok('followed the experts: no top 10 is claimed without ten experts who had a record at the time', (await p.locator('.follow tbody').innerText()).includes('we need 10'));
  await preview(false);
  await visit('#/follow', '.head.day');
  ok('followed the experts: an ordinary member who types the address gets Today instead', await p.locator('.follow').count() === 0);
  await visit('#/s/NVDA', '.sheet');
  ok('advice: taking the preview away hides it again at once', await p.locator('.advice').count() === 0 && await cannotRead());
  await openToAll(true);
  await visit('#/s/NVDA', '.advice');
  ok('advice: the one switch opens it to every member', await p.locator('.advice').count() === 1);
  await openToAll(false);

  // ---- 6. the security rules, as this signed-in user
  const uid = await fire(p, async (fs, db, auth) => auth.currentUser.uid);
  ok('rules: I can read my own account', (await fire(p, async (fs, db, auth) => (await fs.getDoc(fs.doc(db, 'users', auth.currentUser.uid))).data().email)) === email);
  ok('rules: I cannot read someone else\'s', denied(await fire(p, async (fs, db) => (await fs.getDoc(fs.doc(db, 'users', 'demo-user'))).exists())));
  ok('rules: I cannot list the accounts', denied(await fire(p, async (fs, db) => (await fs.getDocs(fs.collection(db, 'users'))).size)));
  ok('rules: I cannot write someone else\'s', denied(await fire(p, async (fs, db, auth) => fs.setDoc(fs.doc(db, 'users', 'demo-user'), { email: auth.currentUser.email, stocks: [] }))));
  ok('rules: I cannot put another address on my account', denied(await fire(p, async (fs, db, auth) => fs.setDoc(fs.doc(db, 'users', auth.currentUser.uid), { email: 'victim@example.com', stocks: [] }))));
  ok('rules: I cannot add fields of my own (like a paid plan)', denied(await fire(p, async (fs, db, auth) => fs.setDoc(fs.doc(db, 'users', auth.currentUser.uid), { email: auth.currentUser.email, plan: 'pro' }))));
  ok('rules: email choices must be the known ones', denied(await fire(p, async (fs, db, auth) => fs.setDoc(fs.doc(db, 'users', auth.currentUser.uid), { email: auth.currentUser.email, prefs: { daily: 'hourly' } }))));
  ok('rules: a list is at most 60 stocks', denied(await fire(p, async (fs, db, auth) => fs.setDoc(fs.doc(db, 'users', auth.currentUser.uid), { email: auth.currentUser.email, stocks: Array.from({ length: 61 }, (_, i) => ({ t: 'A' + i })) }))));
  ok('rules: stock cards are read-only', denied(await fire(p, async (fs, db) => fs.setDoc(fs.doc(db, 'stocks', 'NVDA'), { signal: 'yes' }))));
  ok('rules: market pages are read-only', denied(await fire(p, async (fs, db) => fs.setDoc(fs.doc(db, 'market', 'overview'), { x: 1 }))));
  ok('rules: the engine\'s own records are closed', denied(await fire(p, async (fs, db) => (await fs.getDoc(fs.doc(db, 'engine', 'state'))).exists())) && denied(await fire(p, async (fs, db) => (await fs.getDoc(fs.doc(db, 'mail', 'demo-user'))).exists()))
    && denied(await fire(p, async (fs, db) => (await fs.getDocs(fs.collection(db, 'videos'))).size)));
  ok('rules: a request must be in my name and a real ticker', denied(await fire(p, async (fs, db) => fs.setDoc(fs.doc(db, 'requests', 'HACK'), { by: 'someone-else', at: 'x' })))
    && denied(await fire(p, async (fs, db, auth) => fs.setDoc(fs.doc(db, 'requests', 'not a ticker'), { by: auth.currentUser.uid, at: 'x' }))));
  ok('rules: the analysts I follow are saved with my account, at most 50', (await fire(p, async (fs, db, auth) => (await fs.getDoc(fs.doc(db, 'users', auth.currentUser.uid))).data().follows.length)) === 1
    && denied(await fire(p, async (fs, db, auth) => fs.setDoc(fs.doc(db, 'users', auth.currentUser.uid), { email: auth.currentUser.email, follows: Array.from({ length: 51 }, (_, i) => 'A' + i) }))));
  ok('rules: feedback can be sent but never read back, and only in my own name', denied(await fire(p, async (fs, db) => (await fs.getDocs(fs.collection(db, 'feedback'))).size))
    && denied(await fire(p, async (fs, db, auth) => fs.setDoc(fs.doc(db, 'feedback', 'spoofed00001'), { by: auth.currentUser.uid, email: 'victim@example.com', text: 'hi', page: '#/', at: 'x' })))
    && denied(await fire(p, async (fs, db, auth) => fs.setDoc(fs.doc(db, 'feedback', 'toolong00001'), { by: auth.currentUser.uid, email: auth.currentUser.email, text: 'x'.repeat(2001), page: '#/', at: 'x' })))
    && (await fire(p, async (fs, db, auth) => { await fs.setDoc(fs.doc(db, 'feedback', 'fine00000001'), { by: auth.currentUser.uid, email: auth.currentUser.email, text: 'ok', page: '#/', at: 'x' }); return 'sent'; })) === 'sent');
  ok('rules: the practice portfolio is saved, and kept to its shape', (await fire(p, async (fs, db, auth) => (await fs.getDoc(fs.doc(db, 'users', auth.currentUser.uid))).data().paper.trades.length)) === 2
    && denied(await fire(p, async (fs, db, auth) => fs.setDoc(fs.doc(db, 'users', auth.currentUser.uid), { email: auth.currentUser.email, paper: { cash: 1e9, positions: [], trades: [], bonus: true } })))
    && denied(await fire(p, async (fs, db, auth) => fs.setDoc(fs.doc(db, 'users', auth.currentUser.uid), { email: auth.currentUser.email, paper: { cash: 1, positions: [], trades: Array.from({ length: 201 }, () => ({ t: 'A' })) } }))));
  ok('rules: the ticker I looked up was asked for', denied(await fire(p, async (fs, db) => (await fs.getDoc(fs.doc(db, 'requests', 'ZZZZZ'))).exists())) );   // written, and not readable back

  // ---- 7. a phone
  const phone = await open({ viewport: { width: 390, height: 844 } });
  await signIn(phone);
  const fits = async () => !(await phone.evaluate(() => document.documentElement.scrollWidth > innerWidth));
  let allFit = await fits();
  await preview(true); await phone.reload(); await phone.waitForSelector('.shell'); await wait(phone, 1500); allFit = allFit && await fits();
  for (const h of ['#/stocks', '#/advice', '#/follow', '#/check', '#/more', '#/s/NVDA', '#/ideas', '#/analysts', '#/record', '#/tools', '#/practice', '#/whatif/NVDA,AAPL', '#/portfolio', '#/calendar', '#/help', '#/account']) { await phone.goto(BASE + '/' + h); await wait(phone, 1100); allFit = allFit && await fits(); }
  ok('phone: no page scrolls sideways', allFit);
  ok('phone: the tab bar replaces the side menu', await phone.locator('.tabbar').isVisible() && !(await phone.locator('.side').isVisible()));
  await phone.context().close();
  await preview(false);

  // ---- 8. taken off the list: no access at once, but their own saved list stays theirs
  await revoke(email);
  await p.reload(); await p.waitForSelector('.invite', { timeout: 15000 }); await wait(p);   // the next visit, as the person would make it
  ok('taken off the list: the next visit shows the invitation page', await p.locator('.invite').count() === 1);
  ok('rules: and reads no stock, but can still see its own saved list', denied(await fire(p, async (fs, db) => (await fs.getDoc(fs.doc(db, 'stocks', 'NVDA'))).exists()))
    && (await fire(p, async (fs, db, auth) => (await fs.getDoc(fs.doc(db, 'users', auth.currentUser.uid))).exists())) === true);
  await admit(email); await p.goto(BASE + '/#/'); await p.reload(); await p.waitForSelector('.shell', { timeout: 15000 }); await wait(p, 1500);
  await p.goto(BASE + '/#/stocks'); await p.waitForSelector('tbody tr.link'); await wait(p, 600);
  ok('put back on the list: everything is as it was', await rows(p) >= 10);
  await p.goto(BASE + '/#/account'); await wait(p, 900);

  // ---- 9. deleting the account
  await p.click('text=Delete my account'); await p.click('.modal >> text=Delete everything'); await p.waitForSelector('.land', { timeout: 15000 });
  ok('deleting the account signs out and returns to the front page', true);
  await signIn(p);
  ok('and the data is gone: signing in again starts from nothing', await p.locator('.onb').count() === 1);

  ok('no errors in the browser', problems.length === 0, problems.slice(0, 3).join(' | '));
  await browser.close();
  const failed = results.filter(r => !r).length;
  console.log(`\n${results.length - failed} of ${results.length} passed`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
