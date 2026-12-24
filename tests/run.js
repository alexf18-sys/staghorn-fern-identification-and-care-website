/* Regression and stress tests. Needs Node and Playwright (npm i --no-save playwright && npx playwright install chromium).
   node tests/run.js              all groups
   node tests/run.js saves tabs   only these groups */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const { makeHistory, expected, BAD_SAVES, rng } = require('./fake-history');
const ROOT = path.join(__dirname, '..'), TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.webp': 'image/webp' };
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
let browser, URL_, fails = 0, passes = 0;
const eq = (got, want, what) => { const a = JSON.stringify(got), b = JSON.stringify(want); if (a !== b) throw new Error(`${what}: got ${a}, expected ${b}`); };
const ok = (v, what) => { if (!v) throw new Error(what); };
async function test(name, fn) {
  try { await fn(); passes++; console.log('  ok    ' + name); }
  catch (e) { fails++; console.log('  FAIL  ' + name + '\n        ' + e.message.split('\n')[0].slice(0, 400)); }
}
/* A visitor: own storage, no 3D unless asked. Page errors are collected in v.errors. */
async function visitor(o = {}) {
  const ctx = await browser.newContext({ viewport: { width: o.w || 1100, height: 800 }, reducedMotion: o.motion ? 'no-preference' : 'reduce', timezoneId: o.tz, locale: o.locale || 'en-US', storageState: o.storage });
  const v = { ctx, errors: [] };
  if (!o.gl) await ctx.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/.test(t) ? null : g.call(this, t, ...a); }; });
  v.open = async (hash = '') => { const p = await ctx.newPage(); p.setDefaultTimeout(15000); p.on('pageerror', e => v.errors.push(e.message)); await p.goto(URL_ + hash); return p; };
  v.save = async s => { const p = await ctx.newPage(); await p.goto(URL_ + 'README.md'); await p.evaluate(s => { localStorage.clear(); for (const k in s) localStorage.setItem('sg:' + k, s[k]); }, s); await p.close(); };
  v.close = () => ctx.close();
  return v;
}
/* What the page shows, read from the page and not from storage. */
const shown = p => p.evaluate(() => ({
  ans: Object.fromEntries([...document.querySelectorAll('.opt[aria-pressed=true]')].map(b => [b.dataset.k, b.dataset.v])),
  prog: document.querySelector('#prog').textContent, us: document.querySelector('#usSel').value,
  filters: Object.fromEntries(['q', 'fDiff', 'fPup'].map(k => [k, document.querySelector('#' + k).value])),
  blank: ['fDiff', 'fPup', 'hCold', 'hHum', 'hLight'].filter(k => document.querySelector('#' + k).selectedIndex < 0),
  cards: document.querySelectorAll('#grid .card').length, matches: document.querySelectorAll('.match').length
}));
const act = (p, acts) => p.evaluate(acts => {
  const set = (id, v, ev) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event(ev, { bubbles: true })); };
  for (const [kind, k, v] of acts) {
    if (kind === 'answer') document.querySelector(`.opt[data-k=${k}][data-v=${v}]`).click();
    else if (kind === 'filter') set(k, v, 'input');
    else if (kind === 'state') set('usSel', k, 'change');
    else document.querySelector('#resetKey').click();
  }
}, acts);
const sorted = o => Object.fromEntries(Object.entries(o).sort());
const dialog = p => p.evaluate(() => [document.querySelector('#dlg').open, location.hash]);

const groups = {
  async history() {
    const log = makeHistory();
    await test(`a year of ${log.length} visits, with gaps, repeats, two tabs and a move to Tokyo, is remembered exactly`, async () => {
      let want = { ans: {}, filters: { q: '', fDiff: '', fPup: '' }, us: '' }, v, tz, tabs = {};
      const errors = [];
      for (const e of log) {
        if (e.tz !== tz) { const storage = v && await v.ctx.storageState(); if (v) { errors.push(...v.errors); await v.close(); } v = await visitor({ tz: e.tz, storage }); tz = e.tz; tabs = {}; }
        if (!tabs[e.tab]) tabs[e.tab] = await v.open(); else if (e.id % 3 === 0) await tabs[e.tab].reload();
        await tabs[e.tab].clock.setFixedTime(new Date(e.at)); await tabs[e.tab].waitForTimeout(40);
        await act(tabs[e.tab], e.acts); want = expected(want, e.acts);
        const got = await shown(tabs[e.tab]);
        eq(sorted(got.ans), sorted(want.ans), `visit ${e.id}${e.duplicate ? ' (repeat)' : ''} in tab ${e.tab}, answers`);
        eq(got.us, want.us, `visit ${e.id} in tab ${e.tab}, state`); eq(got.filters, want.filters, `visit ${e.id} in tab ${e.tab}, filters`);
        eq(got.prog, `${Object.keys(want.ans).length} of 6 questions answered`, `visit ${e.id}, progress`);
      }
      const p = await v.open(), got = await shown(p); eq(sorted(got.ans), sorted(want.ans), 'after the last visit'); eq(got.us, want.us, 'state after the last visit');
      eq([...errors, ...v.errors], [], 'page errors'); await v.close();
    });
    await test('clearing the state is remembered', async () => {
      const v = await visitor(), p = await v.open(); await act(p, [['state', 'FL'], ['state', '']]); await p.reload(); eq((await shown(p)).us, '', 'state after reload'); await v.close();
    });
  },
  async places() {
    const text = async o => { const v = await visitor({ ...o, storage: { cookies: [], origins: [{ origin: URL_.slice(0, -1), localStorage: [{ name: 'sg:us', value: 'FL' }] }] } }); const p = await v.open('#sp-bifurcatum'); const t = await p.evaluate(() => document.body.innerText); eq(v.errors, [], 'page errors'); await v.close(); return t; };
    const base = await text({ tz: 'America/New_York' });
    for (const [tz, locale] of [['Asia/Tokyo', 'en-US'], ['Pacific/Kiritimati', 'en-US'], ['Asia/Kathmandu', 'en-US'], ['Europe/Berlin', 'de-DE'], ['Africa/Cairo', 'ar-EG'], ['Asia/Kolkata', 'hi-IN']])
      await test(`same words and numbers in ${tz}, ${locale}`, async () => { const t = await text({ tz, locale }); if (t !== base) { const a = base.split('\n'), b = t.split('\n'), i = a.findIndex((x, i) => x !== b[i]); throw new Error(`"${a[i]}" became "${b[i]}"`); } });
  },
  async saves() {
    for (const [name, s] of Object.entries(BAD_SAVES)) await test('damaged save: ' + name, async () => {
      const v = await visitor(); await v.save(s); const p = await v.open(), g = await shown(p);
      eq(v.errors, [], 'page errors'); eq(g.matches > 0, true, 'finder shows matches'); eq(g.blank, [], 'filters with nothing selected');
      const n = Object.keys(g.ans).length; eq(g.prog, `${n} of 6 questions answered`, 'progress matches the highlighted answers');
      if (!n) eq(await p.textContent('#matchHead'), 'Start answering to narrow it down', 'heading'); eq(await p.evaluate(() => !!window.HACKED), false, 'markup ran');
      if (name !== 'huge' && name !== 'markup') eq(g.cards, 18, 'species shown');
      await act(p, [['reset'], ['answer', 'spore', 'tips'], ['state', 'MN']]); await p.reload(); const h = await shown(p); eq([h.ans, h.us], [{ spore: 'tips' }, 'MN'], 'saves again afterwards'); await v.close();
    });
    await test('storage blocked or full: everything still works', async () => {
      const v = await visitor(); await v.ctx.addInitScript(() => { Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError'); } }); });
      const p = await v.open(); await act(p, [['answer', 'spore', 'tips'], ['state', 'FL'], ['filter', 'q', 'java']]); const g = await shown(p); eq([g.ans, g.us, g.cards > 0], [{ spore: 'tips' }, 'FL', true], 'page'); eq(v.errors, [], 'page errors'); await v.close();
    });
  },
  async tabs() {
    await test('two tabs open: answers in one are not wiped by the other', async () => {
      const v = await visitor(), a = await v.open(), b = await v.open();
      await act(a, [['answer', 'spore', 'tips'], ['answer', 'pups', 'y'], ['state', 'FL'], ['filter', 'q', 'java']]); await b.waitForTimeout(150); await act(b, [['answer', 'fert', 'up'], ['filter', 'fDiff', '2']]); await a.reload();
      const g = await shown(a); eq(sorted(g.ans), { fert: 'up', pups: 'y', spore: 'tips' }, 'answers'); eq(g.us, 'FL', 'state'); eq(g.filters, { q: 'java', fDiff: '2', fPup: '' }, 'filters'); eq(v.errors, [], 'page errors'); await v.close();
    });
  },
  async nav() {
    await test('back and forward through species, cultivar and problem pages', async () => {
      const v = await visitor(), p = await v.open(); const settle = () => p.waitForTimeout(120);
      await p.evaluate(() => document.querySelector('#grid [data-id=grande]').click()); await settle(); eq(await dialog(p), [true, '#sp-grande'], 'open');
      await p.goBack(); await settle(); eq((await dialog(p))[0], false, 'back closes'); await p.goForward(); await settle(); eq(await dialog(p), [true, '#sp-grande'], 'forward opens');
      await p.click('#dlgX'); await settle(); eq((await dialog(p))[0], false, 'close');
      await p.evaluate(() => { location.hash = 'cv-pygmy'; }); await settle(); eq(await dialog(p), [true, '#cv-pygmy'], 'cultivar link'); await p.evaluate(() => { location.hash = 'pb-frost'; }); await settle(); eq((await dialog(p))[0], false, 'problem link closes it');
      eq(v.errors, [], 'page errors'); await v.close();
    });
    for (const gap of ['at once', 'just after']) await test('close one page and open the next ' + gap, async () => {
      const v = await visitor(), p = await v.open();
      await p.evaluate(() => document.querySelector('#grid [data-id=grande]').click()); await p.waitForTimeout(120);
      await p.evaluate(async wait => { const shut = new Promise(r => document.querySelector('#dlg').addEventListener('close', r, { once: true })); document.querySelector('#dlgX').click(); if (wait) await shut; document.querySelector('#grid [data-id=wandae]').click(); }, gap !== 'at once'); await p.waitForTimeout(400);
      eq(await dialog(p), [true, '#sp-wandae'], 'second page stays open'); await p.click('#dlgX'); await p.waitForTimeout(200); eq(await dialog(p), [false, ''], 'closes, address clean'); await p.evaluate(() => document.querySelector('#grid [data-id=grande]').click()); await p.waitForTimeout(150); eq(await dialog(p), [true, '#sp-grande'], 'opens again'); eq(v.errors, [], 'page errors'); await v.close();
    });
    for (const h of ['#sp-', '#sp-nope', '#sp-constructor', '#cv-', '#cv-nope', '#pb-', '#pb-nope', '#%E0%A4%A', '#<img src=x>', '#sp-"]', '#' + 'x'.repeat(50000)])
      await test('odd link ' + h.slice(0, 20), async () => { const v = await visitor(), p = await v.open(h); eq((await shown(p)).cards, 18, 'species'); eq((await dialog(p))[0], false, 'dialog'); eq(v.errors, [], 'page errors'); await v.close(); });
  },
  async content() {
    const v = await visitor(), p = await v.open();
    await test('every species, cultivar, state, zone and problem opens cleanly', async () => {
      const bad = await p.evaluate(async () => {
        const bad = [], chk = (n, e) => { if (!e || /undefined|NaN|\[object|null/.test(e.textContent) || e.textContent.trim().length < 40) bad.push(n); };
        for (const b of document.querySelectorAll('#grid .card')) { openSp(b.dataset.id, true); chk(b.dataset.id, dlg); dlg.close(); }
        for (const b of document.querySelectorAll('#cvGrid .card')) { openCv(b.dataset.cv, true); chk(b.dataset.cv, dlg); dlg.close(); }
        for (const o of [...document.querySelector('#usSel').options].slice(1)) { pickUS(o.value); for (const z of [...document.querySelectorAll('#usOut [data-zone]')].map(z => z.dataset.zone)) { pickUS(o.value, z); chk(o.value + z, document.querySelector('#usOut')); if (!document.querySelector('#usOut .usbcard')) bad.push('no pick for ' + o.value + z); } }
        for (const d of document.querySelectorAll('.pb')) { d.open = true; chk(d.id, d); } return bad;
      }); eq(bad, [], 'broken pages');
    });
    await test('all links inside the page lead somewhere, all photos load', async () => {
      const r = await p.evaluate(async () => {
        const ids = [...document.querySelectorAll('a[href^="#"]')].map(a => a.getAttribute('href').slice(1)).filter(h => h && !/^(sp|cv)-/.test(h) && !document.getElementById(h));
        const fs = new Set((await (await fetch('index.html')).text()).match(/img\/[\w.-]+\.webp/g));
        const gone = []; await Promise.all([...fs].map(async f => { const r = await fetch(f, { method: 'HEAD' }); if (!r.ok) gone.push(f); })); return { ids, gone, n: fs.size };
      }); eq([r.ids, r.gone], [[], []], 'dead links, missing photos'); ok(r.n > 100, 'too few photos checked: ' + r.n);
    });
    await test('every combination of finder answers and species filters', async () => {
      const r = await p.evaluate(() => {
        let n = 0; const bad = [], sets = [...document.querySelectorAll('#keyForm fieldset')].map(f => [...f.querySelectorAll('.opt')].map(b => `.opt[data-k=${b.dataset.k}][data-v=${b.dataset.v}]`));
        const tap = s => document.querySelector(s).click(), go = (i, k) => { if (i === sets.length) { n++; const p = [...document.querySelectorAll('.match .pct')].map(x => parseInt(x.textContent)); if (!document.querySelector('#prog').textContent.startsWith(k + ' of') || (k && (p.length !== 5 || p.some((x, j) => !(x >= 0 && x <= 100) || x > p[j - 1])))) bad.push([k, p]); return; } go(i + 1, k); for (const s of sets[i]) { tap(s); go(i + 1, k + 1); } tap(sets[i][sets[i].length - 1]); }; go(0, 0);
        const el = ['fDiff', 'fPup', 'hCold', 'hHum', 'hLight'].map(k => document.getElementById(k)), f = i => { if (i === el.length) { n++; renderGrid(); const c = document.querySelectorAll('#grid .card').length, t = document.querySelector('#count').textContent; if (!t.includes(c + ' ')) bad.push(t + '/' + c); return; } for (const o of el[i].options) { el[i].value = o.value; f(i + 1); } el[i].value = ''; }; f(0); renderGrid(); return { n, bad: bad.slice(0, 5) };
      }); eq(r.bad, [], 'bad results'); console.log(`        (${r.n} combinations)`);
    });
    await test('no sideways scrolling from 320 to 1920 wide', async () => {
      const wide = []; for (const w of [320, 360, 390, 600, 768, 844, 1024, 1440, 1920]) { await p.setViewportSize({ width: w, height: 800 }); await p.waitForTimeout(100); const n = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (n > 0) wide.push([w, n]); } eq(wide, [], '[width, extra pixels]');
    });
    await test('odd searches', async () => {
      for (const q of ['(', '\\', '*', '.*', "'", '"', '<b>', '🌿', 'ÉTÉ', ' ', ',,,', 'a'.repeat(100000), '\u202Eabc', 'null']) await p.evaluate(q => { for (const i of ['q', 'pq']) { const e = document.getElementById(i); e.value = q; e.dispatchEvent(new Event('input', { bubbles: true })); } }, q);
      await p.evaluate(() => { for (const i of ['q', 'pq']) { const e = document.getElementById(i); e.value = ''; e.dispatchEvent(new Event('input', { bubbles: true })); } }); eq((await shown(p)).cards, 18, 'recovers'); eq(v.errors, [], 'page errors');
    });
    await v.close();
  },
  async monkey() {
    for (const [w, seed] of [[390, 1], [1100, 2]]) await test(`1,500 random taps and changes at ${w} wide`, async () => {
      const v = await visitor({ w }), p = await v.open(); await p.evaluate(() => { document.addEventListener('click', e => { const a = e.target.closest('a[href]'); if (a && !a.getAttribute('href').startsWith('#')) e.preventDefault(); }, true); document.querySelector('#sw3d').remove(); });
      const R = rng(seed);
      for (let i = 0; i < 15; i++) {
        await p.evaluate(async ([seed]) => {
          let s = seed; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
          for (let i = 0; i < 100; i++) {
            const root = dlg.open ? dlg : document, el = [...root.querySelectorAll('button,a[href^="#"],summary,select,input,path[data-st]')].filter(e => e.getClientRects().length), e = el[Math.floor(R() * el.length)]; if (!e) continue;
            if (e.tagName === 'SELECT') { e.selectedIndex = Math.floor(R() * e.options.length); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }
            else if (e.tagName === 'INPUT') { e.value = ['fern', '', 'brown', '20'][Math.floor(R() * 4)]; e.dispatchEvent(new Event('input', { bubbles: true })); }
            else e.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
            if (i % 10 === 0) await new Promise(r => setTimeout(r, 5));
          }
        }, [1 + Math.floor(R() * 1e9)]);
        if (R() < .3) await p.goBack().catch(() => {}); if (!p.url().startsWith(URL_)) await p.goto(URL_);
      }
      eq(v.errors, [], 'page errors'); const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); ok(wide <= 0, `page is ${wide}px too wide`);
      await p.goto(URL_ + '?again'); const g = await shown(p); eq(g.prog, `${Object.keys(g.ans).length} of 6 questions answered`, 'still consistent'); await v.close();
    });
  },
  async sleep() {
    await test('3D keeps its quality and motion after the computer sleeps', async () => {
      const v = await visitor({ gl: true, motion: true, w: 700 }), p = await v.ctx.newPage(); p.on('pageerror', e => v.errors.push(e.message)); await p.clock.install({ time: new Date('2026-05-01T12:00:00Z') }); await p.clock.pauseAt(new Date('2026-05-01T12:00:01Z')); await p.goto(URL_);
      ok(await p.evaluate(() => document.documentElement.classList.contains('has3d')), '3D did not start');
      const size = () => p.evaluate(() => [document.querySelector('#tour canvas').width, document.querySelector('#pause3d').getAttribute('aria-label')]);
      for (let i = 0; i < 5; i++) await p.clock.runFor(17); const before = await size();
      for (let k = 0; k < 9; k++) { await p.clock.fastForward(36e5); for (let i = 0; i < 3; i++) await p.clock.runFor(17); }
      eq(await size(), before, 'canvas width and motion button'); eq(v.errors, [], 'page errors'); await v.close();
    });
  },
  async graphics() {
    await test('switching ferns 54 times does not pile up graphics memory', async () => {
      const v = await visitor({ gl: true, w: 700 }); await v.ctx.addInitScript(() => { window.SG_KEEP = 1; const P = WebGL2RenderingContext.prototype; window.LIVE = 0; const c = P.createBuffer, d = P.deleteBuffer; P.createBuffer = function () { LIVE++; return c.call(this); }; P.deleteBuffer = function (b) { if (b) LIVE--; return d.call(this, b); }; });
      const p = await v.open(); await p.evaluate(() => document.querySelector('#spStage').scrollIntoView({ block: 'center', behavior: 'instant' })); await p.waitForTimeout(1500);
      const round = async () => { for (let i = 0; i < 18; i++) { await p.click('#sp3dNext', { force: true }); await p.waitForTimeout(90); } await p.waitForTimeout(600); return p.evaluate(() => LIVE); };
      const a = await round(), b = await round(), c = await round(); ok(c <= a * 1.1 + 10, `buffers grew: ${a}, ${b}, ${c}`); eq(v.errors, [], 'page errors'); await v.close();
    });
    await test('graphics card drops out: flat page takes over', async () => {
      const v = await visitor({ gl: true, w: 700 }); await v.ctx.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { const c = g.call(this, t, ...a); if (/webgl/.test(t)) window.GLX = c; return c; }; });
      const p = await v.open(); await p.waitForTimeout(1200); ok(await p.evaluate(() => document.documentElement.classList.contains('has3d')), '3D did not start'); await p.evaluate(() => GLX.getExtension('WEBGL_lose_context').loseContext()); await p.waitForTimeout(600);
      eq(await p.evaluate(() => [document.documentElement.classList.contains('has3d'), !!document.querySelector('.hero.flat').getClientRects().length, !!document.querySelector('#tour').getClientRects().length]), [false, true, false], 'has3d, flat hero, tour'); await act(p, [['answer', 'spore', 'tips'], ['state', 'FL']]); eq((await shown(p)).us, 'FL', 'still works'); eq(v.errors, [], 'page errors'); await v.close();
    });
    await test('the 3D files fail to load: flat page takes over', async () => {
      const v = await visitor({ gl: true, w: 700 }); await v.ctx.route('**/vendor/*', r => r.abort()); const p = await v.open(); await p.waitForTimeout(500); eq(await p.evaluate(() => [document.documentElement.classList.contains('has3d'), !!document.querySelector('.hero.flat').getClientRects().length]), [false, true], 'has3d, flat hero'); eq(v.errors, [], 'page errors'); await v.close();
    });
  }
};

(async () => {
  const server = http.createServer((q, r) => { let f = decodeURIComponent(q.url.split('?')[0]); if (f === '/') f = '/index.html'; const full = path.join(ROOT, f); if (!full.startsWith(ROOT) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'text/plain' }); fs.createReadStream(full).pipe(r); }).listen(0, '127.0.0.1');
  await new Promise(r => server.once('listening', r)); URL_ = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch({ args: GL });
  const want = process.argv.slice(2); for (const g of want.length ? want : Object.keys(groups)) { console.log(g); await groups[g](); }
  await browser.close(); server.close(); console.log(`${passes} passed, ${fails} failed`); process.exit(fails ? 1 : 0);
})();
