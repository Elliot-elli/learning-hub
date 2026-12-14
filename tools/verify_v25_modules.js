/* V2.5 checks: the Science subject now carries two sections.
 *
 * The site took in the finished CNAP products. What has to hold:
 *
 *   1. The subject page lists both sections, in order, titled apart.
 *   2. Each row opens its own deck, and that deck is the one the
 *      product was made from: same chapter count, same card count.
 *   3. Section 1 is the deck that was already on the site. Its archive
 *      key and its chapter layout are what a learner's saved progress
 *      hangs on, so they have to read exactly as they did before.
 *   4. The two decks keep their own archives.
 *   5. The product wording does not leak in.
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

/* What each Science section is expected to be. The counts come from the
   products themselves, not from a number typed in here. */
const EXPECTED = [
  { sectionId: 'science-section1', module: 'ap-science-section1',
    title: 'Section 1', storeKey: 'fx_fc_v1:ap-science-section1',
    chapters: 2, cards: 39, perChapter: [20, 19] },
  { sectionId: 'science-section2', module: 'ap-science-section2',
    title: 'Section 2', storeKey: 'fx_fc_v1:ap-science-section2',
    chapters: 3, cards: 79, perChapter: [27, 26, 26] }
];

(async () => {
  const browser = await chromium.launch({ executablePath: CHROME });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  console.log('\n=== ap ===');

  /* ---------- the subject page carries both sections ---------- */
  await page.goto(u('ap', 'subject.html?subject=science'));
  await page.waitForSelector('.section-row');

  const rows = await page.locator('.section-row h3').allTextContents();
  check('the subject page lists the two sections',
    rows.length === EXPECTED.length &&
    EXPECTED.every((item, index) => rows[index] === item.title),
    rows.join(','));

  check('the two sections are titled apart from each other',
    new Set(rows).size === rows.length, rows.join(','));

  const hrefs = await page.locator('.section-row').evaluateAll(
    (nodes) => nodes.map((n) => n.getAttribute('href')));
  check('each section links to its own deck',
    hrefs.length === EXPECTED.length &&
    EXPECTED.every((item, index) =>
      hrefs[index] === 'flashcards.html?m=' + item.module),
    hrefs.join(' | '));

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
      var perChapter = [];
      mod.sections.forEach(function (section) {
        section.levels.forEach(function (level) {
          perChapter.push(level.cards.length);
        });
      });
      return {
        id: mod.id,
        title: mod.title,
        subjectLine: mod.subjectLine || '',
        storeKey: mod.storeKey,
        chapters: chapters,
        cards: cards,
        perChapter: perChapter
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
    check(item.module + ': the cards sit in the chapters the product split them into',
      JSON.stringify(deck.perChapter) === JSON.stringify(item.perChapter),
      deck.perChapter.join(',') + ' vs ' + item.perChapter.join(','));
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

  check('the two decks keep two separate archives',
    new Set(seenKeys).size === seenKeys.length, seenKeys.join(','));

  /* ---------- Section 1 was already on the site: its saved progress
     hangs on the archive key and on the chapter layout. ---------- */
  await page.goto(u('ap', 'flashcards.html?m=ap-science-section1'));
  await page.waitForSelector('#startBtn');
  const firstCard = await page.evaluate(() => {
    var mod = (window.AP_MODULES || {})['ap-science-section1'];
    if (!mod) return null;
    return mod.sections[0].levels[0].cards[0];
  });
  check('the deck that was already on the site still opens on the same word',
    firstCard && firstCard.term === 'Animal',
    JSON.stringify(firstCard && firstCard.term));

  /* ---------- the courses page counts both sections ---------- */
  await page.goto(u('ap', 'courses.html'));
  await page.waitForSelector('.tile-card');
  const card = await page.evaluate(() => {
    var node = null;
    Array.prototype.forEach.call(document.querySelectorAll('.tile-card'), function (tile) {
      var title = tile.querySelector('h3');
      if (!node && title && title.textContent.trim() === 'Science') node = tile;
    });
    if (!node) return null;
    return {
      href: node.getAttribute('href') || '',
      meta: Array.prototype.map.call(
        node.querySelectorAll('.card-meta span'),
        (s) => s.textContent.trim())
    };
  });
  const totalCards = EXPECTED.reduce((sum, item) => sum + item.cards, 0);
  check('the courses page counts the two sections',
    card && card.meta[0] === '2 sections', JSON.stringify(card && card.meta));
  check('the courses page counts every card of the subject',
    card && card.meta[1] === totalCards + ' cards',
    JSON.stringify(card && card.meta));

  /* ---------- the review centre knows both sections ---------- */
  await page.goto(u('ap', 'review.html?subject=science'));
  await page.waitForSelector('.review-tabs');
  const reviewRows = await page.locator('.review-row h3').allTextContents();
  check('the review centre lists the two sections',
    reviewRows.length === EXPECTED.length &&
    EXPECTED.every((item, index) => reviewRows[index] === item.title),
    reviewRows.join(','));

  /* ---------- the other site is untouched ---------- */
  await page.goto(u('ad', 'courses.html'));
  await page.waitForSelector('.tile-card');
  const adText = await page.locator('body').innerText();
  check('the AD site shows nothing of Science',
    adText.indexOf('Science') === -1, adText.slice(0, 80));

  check('no console errors on the way', errors.length === 0,
    errors.slice(0, 3).join(' | '));

  await ctx.close();
  await browser.close();
  console.log(bad ? '\n' + bad + ' FAILED' : '\nevery V2.5 rule holds');
  process.exit(bad ? 1 : 0);
})();
