// Advice, for the team's preview only (see cloud/engine/advice.py): what the stock-level view means for one person.
// The engine says what it makes of the company and the price; this adds how much of the person's money is in it.
// Pure functions, tested in cloud/tests/advice.test.mjs.

export const TOO_MUCH = 40;   // % of someone's money in one stock: too much, however good the stock looks
export const BIG = 25;        // already a big part: no reason to add more

const OWNED = { add: ['good', 'Consider buying more'], keep: ['mixed', 'Keep it'], reduce: ['bad', 'Consider selling some'], unsure: ['none', 'Not enough to say'] };
const WATCHED = { add: ['good', 'Worth a closer look'], keep: ['mixed', 'No strong reason to buy'], reduce: ['bad', 'Be careful with this one'], unsure: ['none', 'Not enough to say'] };
const ORDER = { bad: 0, warn: 0, good: 1, mixed: 2, none: 3 };

// adv: the engine's document for the stock. row: the person's holding ({owned, weight}), if any.
export function verdict(adv, row = {}) {
  if (!adv) return null;
  const owned = !!row.owned, w = row.weight == null ? null : Math.round(row.weight);
  const of = mark => (adv.checks || []).filter(c => c.mark === mark).map(c => c.text);
  const good = of('good'), bad = of('bad'), mixed = of('mixed'), unknown = of('unknown');
  let [tone, word] = (owned ? OWNED : WATCHED)[adv.lean] || OWNED.unsure;
  let because = adv.lean === 'add' ? good : adv.lean === 'reduce' ? bad : adv.lean === 'keep' ? [good[0], bad[0] || mixed[0]].filter(Boolean) : unknown;
  let against = adv.lean === 'add' ? bad : adv.lean === 'reduce' ? good : adv.lean === 'keep' ? bad.slice(1) : [];
  if (owned && w >= TOO_MUCH) {
    [tone, word] = ['warn', 'Consider selling some'];
    because = [`It is ${w}% of your money. One company that big can hurt you badly if it falls.`];
    if (adv.lean === 'add' || adv.lean === 'keep') against = good;
    else because.push(...bad);
  } else if (owned && w >= BIG && adv.lean === 'add') {
    [tone, word] = ['mixed', 'Keep it'];
    because = [`It is already ${w}% of your money, so there is no need to add.`, ...good];
  }
  // a serious filing is the reason, whatever the other checks say
  const warnings = adv.warnings || [];
  if (adv.lean === 'reduce' && !bad.length && warnings.length) because = [warnings[0]];
  return { tone, word, because: because.slice(0, 3), against: against.slice(0, 2), warnings: warnings.filter(x => !because.includes(x)), change: owned && w >= TOO_MUCH ? '' : adv.change || '' };
}

// The list for Today: what needs doing first, then the rest. rows: the person's portfolio rows; docs: {TICKER: adv}.
export function plan(rows, docs) {
  return rows.map(r => ({ ticker: r.ticker, name: r.name || r.ticker, owned: !!r.owned, weight: r.weight, ...(verdict(docs[r.ticker], r) || {}) }))
    .filter(x => x.word).sort((a, b) => ORDER[a.tone] - ORDER[b.tone] || b.owned - a.owned || (b.weight || 0) - (a.weight || 0));
}

// What the replay over past years found (cloud/tools/backtest.py, 29 December 2026). Shown until real views are judged.
export const TESTED = 'Tested on five past years, the price and company checks did no better than picking any large company. Expert opinions could not be tested.';

// How past views did, in one honest sentence. rec: the engine's "_record" document.
export function trackLine(rec) {
  if (!rec || !rec.judged) return `How often this is right: we do not know yet.${rec && rec.since ? ' Every view is written down and checked three months later.' : ''} ${TESTED}`;
  const right = (rec.add.right || 0) + (rec.reduce.right || 0);
  return `Of ${rec.judged} past “buy more” and “sell some” views checked after three months, ${right} were right.`;
}
