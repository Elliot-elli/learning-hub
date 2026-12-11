/* Check a deployed site over the network: the same rules the local
 * checks use, run against a real address.
 *
 *   node tools/verify_deployed.js <base-url>
 */
const { chromium } = require('playwright-core');
const path = require('path');
const CHROME = 'C:/Users/EDY/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe';

const base = process.argv[2];
if (!base) {
  console.error('usage: node tools/verify_deployed.js <base-url>');
  process.exit(2);
}
const root = base.replace(/\/+$/, '');

let bad = 0;
const check = (n, ok, d) => {
  console.log((ok ? '  ok   ' : '  FAIL ') + n + (ok ? '' : ' -- ' + d));
  if (!ok) bad++;
};

(async () => {
  const browser = await chromium.launch({ executablePath: CHROME });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  console.log('\n=== ' + root + ' ===');

  await page.goto(root + '/', { waitUntil: 'load' });
  await page.waitForSelector('.stat-tile', { timeout: 20000 });

  /* ---- §2.2 brand area ---- */
  const brand = await page.evaluate(() => {
    var el = document.querySelector('.brand');
    return {
      tag: el ? el.tagName : null,
      href: el ? el.getAttribute('href') : null,
      sub: !!document.querySelector('.brand-sub')
    };
  });
  check('brand is decoration, not a link',
    brand.tag === 'DIV' && brand.href === null && !brand.sub, JSON.stringify(brand));

  /* ---- §2.4 the performance panel ---- */
  const panels = await page.evaluate(() =>
    Array.prototype.map.call(document.querySelectorAll('.panel-head h2'),
      function (h) { return h.textContent; }));
  check('one performance panel, no separate cards panel',
    panels.filter((h) => h === 'Performance').length === 1 &&
    panels.indexOf('Cards by subject') === -1, panels.join(' | '));

  const perf = await page.evaluate(() => ({
    pct: (document.querySelector('.perf-read strong') || {}).textContent || '',
    figures: (document.querySelector('.perf-figures') || {}).textContent || '',
    rows: document.querySelectorAll('.perf-row').length
  }));
  check('the overall figure is there',
    /^\d+%$/.test(perf.pct.trim()) && /cards completed/i.test(perf.figures),
    JSON.stringify(perf));
  check('every subject has a row', perf.rows > 0, 'rows=' + perf.rows);

  /* ---- §2.3 the flashcards page has one way out ---- */
  const deck = await page.evaluate(() => {
    var s = window.LH_SITE.subjects[0].sections[0];
    return { module: s.module, subjectId: window.LH_SITE.subjects[0].id, sectionId: s.id };
  });
  await page.goto(root + '/flashcards.html?m=' + deck.module, { waitUntil: 'load' });
  await page.waitForSelector('#startBtn', { timeout: 20000 });

  const arrows = await page.evaluate(() => {
    var out = [];
    document.querySelectorAll('a, button').forEach(function (el) {
      var box = el.getBoundingClientRect();
      if (box.width === 0 && box.height === 0) return;
      var svg = el.querySelector('svg');
      if (svg && /M15 5l-7 7 7 7/.test(svg.innerHTML)) out.push(el.className);
    });
    return out;
  });
  check('one arrow on the flashcards page, and it is the way out',
    arrows.length === 1 && /game-back/.test(arrows[0]), arrows.join(' | '));

  const labels = await page.evaluate(() => {
    var out = {};
    ['levelsBackBtn', 'levelsExitBtn', 'summaryLevelsBtn'].forEach(function (id) {
      var el = document.getElementById(id);
      out[id] = el ? el.textContent.trim() : null;
    });
    return out;
  });
  check('the engine button carries a word, not an arrow',
    labels.summaryLevelsBtn === 'Chapters', JSON.stringify(labels));
  /* The exit button is not on the page: the floating control is the one
     way out, and a second one would promise the same thing twice. */
  check('the engine exit button is not on the page',
    labels.levelsExitBtn === null, JSON.stringify(labels));
  /* The chapter list sits next to the floating control, so it carries no
     way back of its own. */
  check('the chapter list has no way back of its own',
    labels.levelsBackBtn === null, JSON.stringify(labels));

  /* The start screen carries the deck's title and nothing above it. */
  const crumbs = await page.locator('#gameCrumbs').count();
  check('the start screen has no path line above the title',
    crumbs === 0, 'crumbs=' + crumbs);
  const aboveTitle = await page.evaluate(() => {
    var h1 = document.querySelector('#welcomeView h1');
    if (!h1) return -1;
    var box = h1.getBoundingClientRect();
    var hits = [];
    document.querySelectorAll('#welcomeView *').forEach(function (el) {
      if (el === h1 || h1.contains(el) || el.contains(h1)) return;
      var b = el.getBoundingClientRect();
      if (b.width === 0 && b.height === 0) return;
      if (b.bottom <= box.top + 1 && b.top >= 0) hits.push(el.className || el.tagName);
    });
    return hits.length;
  });
  check('nothing is printed above the Flashcards title',
    aboveTitle === 0, 'elements=' + aboveTitle);

  const backHref = await page.locator('.game-back').getAttribute('href');
  check('the way out leads to the section above',
    backHref === 'subject.html?subject=' + deck.subjectId + '&section=' + deck.sectionId,
    backHref || '');

  await page.locator('.game-back').click();
  await page.waitForSelector('.section-row', { timeout: 20000 });
  const marked = await page.locator('.section-row.is-current').count();
  check('the section it came from is marked', marked === 1, 'marked=' + marked);

  check('no console errors', errors.length === 0, errors.slice(0, 3).join(' | '));

  /* ---- a page that does not exist is a real 404 ----
     The wrong address is opened on a page of its own: it answers with
     404 by design, and that answer would otherwise be counted as an
     error of the page under test. */
  const probe = await ctx.newPage();
  const missing = await probe.goto(root + '/no-such-page.html', { waitUntil: 'load' });
  check('a wrong address is a real 404', missing.status() === 404, 'status=' + missing.status());
  await probe.close();

  await browser.close();
  console.log(bad ? '\n' + bad + ' FAILED' : '\nall deployed checks pass');
  process.exit(bad ? 1 : 0);
})();
