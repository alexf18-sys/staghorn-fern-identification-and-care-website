/* A made-up year of visits to the guide, the same every run.
   The guide keeps no diary: it only remembers finder answers, species filters, the chosen state and 3D on/off.
   So a "log" here is one visit and what the visitor tapped. It includes missed days, visits recorded twice,
   two tabs open at once, visits either side of a clock change, and a move from New York to Tokyo and back. */
const DAY = 864e5;
const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

const ANSWERS = { spore: ['tips', 'fork', 'two', 'disc', 'patch'], pups: ['y', 'n'], fert: ['up', 'down', 'both'], forks: ['many', 'few', 'none'], fuzz: ['silver', 'some', 'glossy'], shield: ['lobed', 'round', 'tall', 'waffle', 'ball', 'frill'] };
const FILTERS = { fDiff: ['', '1', '2', '3'], fPup: ['', 'y', 'n'], q: ['', 'silver', 'java', 'zzz', '  Queensland '] };
const STATES = ['FL', 'MN', 'AZ', 'HI', 'NY', 'CA', ''];

function makeHistory(seed = 7, visits = 60) {
  const R = rng(seed), pick = a => a[Math.floor(R() * a.length)], out = [];
  let at = Date.parse('2026-01-02T14:00:00Z');
  for (let i = 0; i < visits; i++) {
    // mostly every few days, with some gaps of weeks
    at += (R() < .15 ? 14 + R() * 30 : R() * 5) * DAY;
    const tz = i >= 25 && i < 45 ? 'Asia/Tokyo' : 'America/New_York', acts = [];
    for (let n = 1 + Math.floor(R() * 4); n--;) {
      const r = R();
      if (r < .5) { const k = pick(Object.keys(ANSWERS)); acts.push(['answer', k, pick(ANSWERS[k])]); }
      else if (r < .75) { const k = pick(Object.keys(FILTERS)); acts.push(['filter', k, pick(FILTERS[k])]); }
      else if (r < .95) acts.push(['state', pick(STATES)]);
      else acts.push(['reset']);
    }
    const v = { id: i, at: new Date(at).toISOString(), tz, tab: R() < .25 ? 'b' : 'a', acts };
    out.push(v);
    if (R() < .12) out.push({ ...v, duplicate: true });
  }
  // the hour that is skipped, and the hour that happens twice, in New York
  out.push({ id: 'spring', at: '2027-03-14T06:59:59Z', tz: 'America/New_York', tab: 'a', acts: [['answer', 'pups', 'y']] });
  out.push({ id: 'autumn', at: '2027-11-07T05:30:00Z', tz: 'America/New_York', tab: 'a', acts: [['answer', 'fuzz', 'some']] });
  // a clock set wrong: this visit is "before" all the others
  out.push({ id: 'wrong-clock', at: '1999-12-31T23:59:59Z', tz: 'Pacific/Kiritimati', tab: 'a', acts: [['state', 'HI']] });
  return out;
}

/* What the guide should remember after each visit. Tapping the chosen answer again clears it. */
function expected(state, acts) {
  const s = { ans: { ...state.ans }, filters: { ...state.filters }, us: state.us };
  for (const [kind, k, v] of acts) {
    if (kind === 'answer') s.ans[k] === v ? delete s.ans[k] : s.ans[k] = v;
    else if (kind === 'filter') s.filters[k] = v;
    else if (kind === 'state') s.us = k;
    else s.ans = {};
  }
  return s;
}

/* Saved data that is damaged, from an older version, or was never ours. */
const BAD_SAVES = {
  'not JSON': { ans: '{oops', filters: '[[[', us: '??' },
  'wrong types': { ans: '"tips"', filters: '42', us: 'null' },
  'arrays': { ans: '["tips","y"]', filters: '["a"]', us: '[]' },
  'old answer names': { ans: '{"spore":"edge","colour":"green","pups":"y"}', filters: '{"fDiff":"9","fPup":"maybe","sort":"az"}', us: 'ZZ' },
  'objects as values': { ans: '{"spore":{"a":1},"pups":["y"]}', filters: '{"q":{"x":1},"fDiff":[1]}', us: '{"st":"FL"}' },
  'built-in names': { ans: '{"constructor":"y","toString":"y"}', filters: '{"constructor":"x"}', us: 'constructor' },
  'lower case state': { ans: '{}', filters: '{}', us: 'fl' },
  'huge': { ans: '{}', filters: JSON.stringify({ q: 'fern '.repeat(40000) }), us: 'FL' },
  'markup': { ans: '{"spore":"<img src=x onerror=window.HACKED=1>"}', filters: '{"q":"<img src=x onerror=window.HACKED=1>"}', us: '<img src=x onerror=window.HACKED=1>' }
};
module.exports = { makeHistory, expected, BAD_SAVES, ANSWERS, FILTERS, STATES, rng };
