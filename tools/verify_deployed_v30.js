/* Check a deployed site over the network: the two Fine Arts decks are
 * there, each one its own course section.
 *
 *   node tools/verify_deployed_v30.js <base-url>
 *
 * The general deployed checks prove the site behaves. This one proves
 * the new decks are actually being served: the rows are on the subject
 * page, each opens the right deck, each deck holds the cards its own
 * section has, each archive key is its own, and the product deck
 * beside them has not moved.
 */
const { chromium } = require('playwright-core');
const CHROME = 'C:/Users/EDY/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe';

const base = process.argv[2];
if (!base) {
  console.error('usage: node tools/verify_deployed_v30.js <base-url>');
  process.exit(2);
}
const root = base.replace(/\/+$/, '');

/* The two decks the list delivered, one per course section. */
const NEW = [
  {
    name: 'Section 4',
    sectionId: 'fine-arts-section4',
    module: 'ap-fine-arts-section4',
    title: 'Section 4 (Global Currents)',
    storeKey: 'fx_fc_v1:ap-fine-arts-section4',
    cards: 37,
    chapters: 2,
    perChapter: [19, 18]
  },
  {
    name: 'Section 5',
    sectionId: 'fine-arts-section5',
    module: 'ap-fine-arts-section5',
    title: 'Section 5 (Journeys of Hope)',
    storeKey: 'fx_fc_v1:ap-fine-arts-section5',
    cards: 56,
    chapters: 3,
    perChapter: [21, 17, 18]
  }
];

/* The product that was already on the site. Its numbers are part of
   the contract with the learner's archive. */
const PRODUCT = {
  sectionId: 'fine-arts-sections1-3',
  module: 'ap-fine-arts-sections1-3',
  rowTitle: 'Sections 1-3',
  storeKey: 'fx_fc_v1:ap-fine-arts-sections1-3',
  cards: 71,
  chapters: 3
};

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

  /* ---- the subject page carries all three rows ---- */
  await page.goto(root + '/subject.html?subject=fine-arts', { waitUntil: 'load' });
  await page.waitForSelector('.section-row', { timeout: 20000 });

  const listed = await page.locator('.section-row').evaluateAll(
    (nodes) => nodes.map((n) => ({
      id: n.getAttribute('data-section') || '',
      title: (n.querySelector('h3') || {}).textContent || '',
      meta: (n.querySelector('p') || {}).textContent || '',
      href: n.getAttribute('href') || ''
    })));
  const byId = {};
  listed.forEach((row) => { byId[row.id] = row; });

  NEW.forEach((deck) => {
    check('the subject page lists ' + deck.name,
      !!byId[deck.sectionId],
      listed.map((row) => row.id).join(','));
    check(deck.name + ' shows its own title',
      byId[deck.sectionId] && byId[deck.sectionId].title === deck.title,
      (byId[deck.sectionId] || {}).title);
    check(deck.name + ' shows the card and chapter count',
      byId[deck.sectionId] &&
      byId[deck.sectionId].meta.indexOf(deck.cards + ' cards') >= 0 &&
      byId[deck.sectionId].meta.indexOf(deck.chapters + ' chapters') >= 0,
      (byId[deck.sectionId] || {}).meta);
    check(deck.name + ' opens its own deck',
      byId[deck.sectionId] &&
      byId[deck.sectionId].href === 'flashcards.html?m=' + deck.module,
      (byId[deck.sectionId] || {}).href);
  });

  check('the two rows have different titles',
    byId[NEW[0].sectionId] && byId[NEW[1].sectionId] &&
    byId[NEW[0].sectionId].title !== byId[NEW[1].sectionId].title,
    (byId[NEW[0].sectionId] || {}).title + ' / ' + (byId[NEW[1].sectionId] || {}).title);
  check('the two rows open two different decks',
    byId[NEW[0].sectionId] && byId[NEW[1].sectionId] &&
    byId[NEW[0].sectionId].href !== byId[NEW[1].sectionId].href,
    byId[NEW[0].sectionId].href + ' vs ' + byId[NEW[1].sectionId].href);

  /* ---- the product row is still there, with its own title ---- */
  check('the product row is still there', !!byId[PRODUCT.sectionId],
    listed.map((row) => row.id).join(','));
  check('the product row keeps its title',
    byId[PRODUCT.sectionId] && byId[PRODUCT.sectionId].title === PRODUCT.rowTitle,
    (byId[PRODUCT.sectionId] || {}).title);

  /* ---- each deck is served with the cards its own section has ---- */
  for (let i = 0; i < NEW.length; i++) {
    const deck = NEW[i];

    await page.goto(root + '/flashcards.html?m=' + deck.module, { waitUntil: 'load' });
    await page.waitForSelector('#startBtn', { timeout: 20000 });

    const loaded = await page.evaluate((moduleId) => {
      var mod = (window.AP_MODULES || {})[moduleId];
      if (!mod) return null;
      var chapterSizes = [];
      var cards = [];
      mod.sections.forEach(function (section) {
        section.levels.forEach(function (level) {
          chapterSizes.push(level.cards.length);
          level.cards.forEach(function (card) { cards.push(card); });
        });
      });
      return {
        storeKey: mod.storeKey,
        subjectLine: mod.subjectLine || '',
        courseSections: mod.courseSections || null,
        chapterSizes: chapterSizes,
        cards: cards
      };
    }, deck.module);

    check('the ' + deck.name + ' deck is served', loaded !== null, 'not in the site data');
    if (!loaded) continue;

    check('the ' + deck.name + ' deck keeps its own archive key',
      loaded.storeKey === deck.storeKey, loaded.storeKey + ' vs ' + deck.storeKey);
    check('the ' + deck.name + ' deck holds the cards its section has',
      loaded.cards.length === deck.cards,
      loaded.cards.length + ' vs ' + deck.cards);
    check('the ' + deck.name + ' deck is cut into the recorded chapters',
      loaded.chapterSizes.length === deck.chapters &&
      loaded.chapterSizes.reduce(function (a, b) { return a + b; }, 0) === deck.cards,
      JSON.stringify(loaded.chapterSizes));
    check('the cards sit in the chapters the record says',
      JSON.stringify(loaded.chapterSizes) === JSON.stringify(deck.perChapter),
      loaded.chapterSizes.join(',') + ' vs ' + deck.perChapter.join(','));
    check('the ' + deck.name + ' deck says which course section it holds',
      JSON.stringify(loaded.courseSections) === JSON.stringify([deck.name === 'Section 4' ? 4 : 5]),
      JSON.stringify(loaded.courseSections));
    check('the ' + deck.name + ' deck is named without a prefix',
      loaded.subjectLine.indexOf('CNAP') === -1, loaded.subjectLine);

    /* ---- the chapter list opens with the recorded counts ---- */
    await page.click('#startBtn');
    await page.waitForSelector('.level-btn', { timeout: 20000 });
    const counts = await page.locator('.level-btn .level-count').allTextContents();
    check('the ' + deck.name + ' chapter list shows the recorded card counts',
      counts.length === deck.chapters &&
      counts.join(',') === loaded.chapterSizes.map(function (n) { return n + ' cards'; }).join(','),
      counts.join(','));
  }

  /* ---- the product deck has not moved ---- */
  await page.goto(root + '/flashcards.html?m=' + PRODUCT.module, { waitUntil: 'load' });
  await page.waitForSelector('#startBtn', { timeout: 20000 });
  const other = await page.evaluate((moduleId) => {
    var mod = (window.AP_MODULES || {})[moduleId];
    if (!mod) return null;
    var chapterSizes = [];
    var cards = 0;
    mod.sections.forEach(function (section) {
      section.levels.forEach(function (level) {
        chapterSizes.push(level.cards.length);
        cards += level.cards.length;
      });
    });
    return { storeKey: mod.storeKey, chapterSizes: chapterSizes, cards: cards };
  }, PRODUCT.module);
  check('the product deck is untouched',
    other && other.storeKey === PRODUCT.storeKey && other.cards === PRODUCT.cards &&
    JSON.stringify(other.chapterSizes) === JSON.stringify([24, 24, 23]),
    JSON.stringify(other));

  /* ---- the courses page counts the subject as it is ---- */
  await page.goto(root + '/courses.html', { waitUntil: 'load' });
  await page.waitForSelector('.tile-card', { timeout: 20000 });
  const card = await page.evaluate(() => {
    var node = null;
    Array.prototype.forEach.call(document.querySelectorAll('.tile-card'), function (tile) {
      var title = tile.querySelector('h3');
      if (!node && title && title.textContent.trim() === 'Fine Arts') node = tile;
    });
    if (!node) return null;
    return Array.prototype.map.call(
      node.querySelectorAll('.card-meta span'),
      (s) => s.textContent.trim());
  });
  /* Three rows, but five course sections: the product's row covers
     three and each new row covers one. The card counts course
     sections, not rows. */
  check('the courses page counts the five course sections',
    card && card[0] === '5 sections', JSON.stringify(card));
  check('the courses page counts every card of the subject',
    card && card[1] === '164 cards', JSON.stringify(card));

  check('no console errors', errors.length === 0, errors.slice(0, 3).join(' | '));

  await ctx.close();
  await browser.close();
  console.log(bad ? '\n' + bad + ' FAILED' : '\nevery deployed check passes');
  process.exit(bad ? 1 : 0);
})();
