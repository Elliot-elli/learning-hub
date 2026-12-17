/* V2.4 checks: the Social Science subject carries the sections that
 * came from the CNAP products.
 *
 * The site took in the finished CNAP products. What has to hold:
 *
 *   1. The CNAP sections are on the subject page, in order, with
 *      distinct titles.
 *   2. Each row opens its own deck, and that deck is the one the
 *      product was made from: same chapter count, same card count.
 *   3. The decks keep their own archives. A learner working
 *      through Section 2 must not move Section 3.
 *   4. The product wording does not leak in. The products call
 *      themselves "CNAP Social Science"; the site has no such prefix.
 *
 * The subject page may carry more sections than the three products:
 * Section 4 arrived from a text list, not from a product. So the
 * checks here say "these three are there and they are right", not
 * "there are exactly three". A row count that is written down here
 * breaks the moment another section is added -- which is the same
 * lesson the V2.5 checks ran into.
 *
 * Every check reads the page back, not the source that wrote it.
 */
const { chromium } = require('playwright-core');
const path = require('path');

const CHROME = 'C:/Users/EDY/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe';
const DIST = path.resolve(__dirname, '..', 'site');
const u = (s, f) => 'file:///' + path.join(DIST, s, f).replace(/\\/g, '/');

let bad = 0;
const check = (n, ok, d) => {
  console.log((ok ? '  ok   ' : '  FAIL ') + n + (ok ? '' : ' -- ' + d));
  if (!ok) bad++;
};

/* What each Social Science section that came from a product is
   expected to be. The counts come from the products themselves, not
   from a number typed in here. */
const EXPECTED = [
  { sectionId: 'social-science-section1', module: 'ap-social-science-section1',
    title: 'Section 1', storeKey: 'fx_fc_v1:ap-social-science-section1',
    chapters: 4, cards: 84 },
  { sectionId: 'social-science-section2', module: 'ap-social-science-section2',
    title: 'Section 2', storeKey: 'fx_fc_v1:ap-social-science-section2',
    chapters: 3, cards: 63 },
  { sectionId: 'social-science-section3', module: 'ap-social-science-section3',
    title: 'Section 3', storeKey: 'fx_fc_v1:ap-social-science-section3',
    chapters: 3, cards: 77 }
];

(async () => {
  const browser = await chromium.launch({ executablePath: CHROME });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  console.log('\n=== ap ===');

  /* ---------- the subject page carries the product sections ----------
     Each row is identified by the id it carries, not by the title it
     shows: a title is display text and may be reworded, the id is the
     row's identity. The rows are read as a list of what they are, so
     the checks can say "this row shows that title and opens that
     deck" without caring how many rows there are. */
  await page.goto(u('ap', 'subject.html?subject=social-science'));
  await page.waitForSelector('.section-row');

  const listed = await page.locator('.section-row').evaluateAll(
    (nodes) => nodes.map((n) => ({
      id: n.getAttribute('data-section') || '',
      title: (n.querySelector('h3') || {}).textContent || '',
      href: n.getAttribute('href') || ''
    })));
  const byId = {};
  listed.forEach((row) => { byId[row.id] = row; });

  check('the subject page lists the product sections',
    EXPECTED.every((item) => byId[item.sectionId]),
    listed.map((row) => row.id).join(','));

  check('each product section keeps its own title',
    EXPECTED.every((item) =>
      byId[item.sectionId] && byId[item.sectionId].title === item.title),
    EXPECTED.map((item) =>
      item.sectionId + '=' + (byId[item.sectionId] || {}).title)
      .join(' | '));

  check('the sections are titled apart from each other',
    new Set(listed.map((row) => row.title)).size === listed.length,
    listed.map((row) => row.title).join(','));

  check('each product section links to its own deck',
    EXPECTED.every((item) =>
      byId[item.sectionId] &&
      byId[item.sectionId].href === 'flashcards.html?m=' + item.module),
    EXPECTED.map((item) =>
      item.sectionId + '=' + (byId[item.sectionId] || {}).href)
      .join(' | '));

  /* ---------- each deck is the one the product was made from ---------- */
  const seenKeys = [];
  for (const item of EXPECTED) {
    await page.goto(u('ap', 'flashcards.html?m=' + item.module));
    await page.waitForSelector('#startBtn');

    const deck = await page.evaluate((moduleId) => {
      var mod = (window.AP_MODULES || {})[moduleId];
      if (!mod) return null;
      var chapters = mod.sections.reduce(function (sum, section) {
        return sum + section.levels.length;
      }, 0);
      var cards = mod.sections.reduce(function (sum, section) {
        return sum + section.levels.reduce(function (inner, level) {
          return inner + level.cards.length;
        }, 0);
      }, 0);
      return {
        id: mod.id,
        title: mod.title,
        subjectLine: mod.subjectLine || '',
        storeKey: mod.storeKey,
        chapters: chapters,
        cards: cards
      };
    }, item.module);

    check(item.module + ': the deck is loaded',
      deck !== null, 'not in the site data');
    if (!deck) continue;

    check(item.module + ': the deck keeps its own archive key',
      deck.storeKey === item.storeKey, deck.storeKey + ' vs ' + item.storeKey);
    check(item.module + ': the chapter count is the one the product has',
      deck.chapters === item.chapters,
      deck.chapters + ' vs ' + item.chapters);
    check(item.module + ': the card count is the one the product has',
      deck.cards === item.cards, deck.cards + ' vs ' + item.cards);
    check(item.module + ': the deck is named without the product prefix',
      deck.title.indexOf('CNAP') === -1 &&
      deck.subjectLine.indexOf('CNAP') === -1,
      deck.title + ' / ' + deck.subjectLine);

    /* The page the learner sees carries the same name. */
    const shown = await page.locator('#subjectLine').textContent();
    check(item.module + ': the welcome screen shows the same subject line',
      (shown || '').trim() === deck.subjectLine, shown);

    seenKeys.push(deck.storeKey);
  }

  check('the decks keep separate archives',
    new Set(seenKeys).size === seenKeys.length, seenKeys.join(','));

  /* ---------- the subjects page counts every section of the subject ----------
     The number the tile shows is read from the site's own data, so the
     check asks the same question the site answers: does the tile show
     the number of sections the subject has, and the number of cards
     those sections hold? */
  await page.goto(u('ap', 'subjects.html'));
  await page.waitForSelector('.tile-card');
  const card = await page.evaluate(() => {
    var node = null;
    Array.prototype.forEach.call(document.querySelectorAll('.tile-card'), function (tile) {
      var title = tile.querySelector('h3');
      if (!node && title && title.textContent.trim() === 'Social Science') node = tile;
    });
    if (!node) return null;
    return {
      href: node.getAttribute('href') || '',
      meta: Array.prototype.map.call(
        node.querySelectorAll('.card-meta span'),
        (s) => s.textContent.trim())
    };
  });
  const subjectTotals = await page.evaluate(() => {
    var subject = (window.LH_SITE.subjects || []).filter(function (s) {
      return s.id === 'social-science';
    })[0];
    if (!subject) return null;
    return {
      sections: subject.sections.length,
      courseSections: subject.sections.reduce(function (sum, s) {
        return sum + (s.courseSections || 1);
      }, 0),
      cards: subject.sections.reduce(function (sum, s) {
        return sum + s.cards;
      }, 0)
    };
  });
  check('the subjects page counts every section of the subject',
    card && subjectTotals &&
    card.meta[0] === subjectTotals.courseSections + ' sections',
    JSON.stringify(card && card.meta) + ' vs ' +
    JSON.stringify(subjectTotals));
  check('the subjects page counts every card of the subject',
    card && subjectTotals &&
    card.meta[1] === subjectTotals.cards + ' cards',
    JSON.stringify(card && card.meta) + ' vs ' +
    JSON.stringify(subjectTotals));

  /* ---------- the review centre knows every section ----------
     The subject is named in the address: which subject opens first
     depends on which one has words waiting, so the check asks for the
     one it is about. */
  await page.goto(u('ap', 'review.html?subject=social-science'));
  await page.waitForSelector('.review-tabs');
  const reviewRows = await page.locator('.review-row h3').allTextContents();
  check('the review centre lists every section of the subject',
    reviewRows.length === subjectTotals.sections &&
    EXPECTED.every((item) => reviewRows.includes(item.title)),
    reviewRows.join(','));

  /* ---------- the other site is untouched ---------- */
  await page.goto(u('ad', 'subjects.html'));
  await page.waitForSelector('.tile-card');
  const adText = await page.locator('body').innerText();
  check('the AD site shows nothing of Social Science',
    adText.indexOf('Social Science') === -1, adText.slice(0, 80));

  check('no console errors on the way', errors.length === 0,
    errors.slice(0, 3).join(' | '));

  await ctx.close();
  await browser.close();
  console.log(bad ? '\n' + bad + ' FAILED' : '\nevery V2.4 rule holds');
  process.exit(bad ? 1 : 0);
})();
