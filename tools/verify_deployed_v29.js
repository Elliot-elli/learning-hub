/* Check a deployed site over the network: the Literature Section 4
 * deck is there and it is the one the list was cut into.
 *
 *   node tools/verify_deployed_v29.js <base-url>
 *
 * The general deployed checks prove the site behaves. This one proves
 * the new deck is actually being served: the row is on the subject
 * page, it opens the right deck, the deck holds the cards the list
 * has, and the archive key is its own.
 */
const { chromium } = require('playwright-core');
const CHROME = 'C:/Users/EDY/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe';

const base = process.argv[2];
if (!base) {
  console.error('usage: node tools/verify_deployed_v29.js <base-url>');
  process.exit(2);
}
const root = base.replace(/\/+$/, '');

const NEW = {
  sectionId: 'literature-section4',
  module: 'ap-literature-section4',
  title: 'Section 4 (First Four Shorter Selections)',
  storeKey: 'fx_fc_v1:ap-literature-section4',
  cards: 16,
  chapters: 2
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

  /* ---- the subject page carries Section 4 ---- */
  await page.goto(root + '/subject.html?subject=literature', { waitUntil: 'load' });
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

  check('the subject page lists Section 4', !!byId[NEW.sectionId],
    listed.map((row) => row.id).join(','));
  check('Section 4 shows its own title',
    byId[NEW.sectionId] && byId[NEW.sectionId].title === NEW.title,
    (byId[NEW.sectionId] || {}).title);
  check('Section 4 shows the card and chapter count',
    byId[NEW.sectionId] &&
    byId[NEW.sectionId].meta.indexOf(NEW.cards + ' cards') >= 0 &&
    byId[NEW.sectionId].meta.indexOf(NEW.chapters + ' chapters') >= 0,
    (byId[NEW.sectionId] || {}).meta);
  check('Section 4 opens its own deck',
    byId[NEW.sectionId] &&
    byId[NEW.sectionId].href === 'flashcards.html?m=' + NEW.module,
    (byId[NEW.sectionId] || {}).href);

  /* ---- the deck is served with the cards the list has ---- */
  await page.goto(root + '/flashcards.html?m=' + NEW.module, { waitUntil: 'load' });
  await page.waitForSelector('#startBtn', { timeout: 20000 });

  const deck = await page.evaluate((moduleId) => {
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
      chapterSizes: chapterSizes,
      cards: cards
    };
  }, NEW.module);

  check('the Section 4 deck is served', deck !== null, 'not in the site data');
  if (deck) {
    check('the Section 4 deck keeps its own archive key',
      deck.storeKey === NEW.storeKey, deck.storeKey + ' vs ' + NEW.storeKey);
    check('the Section 4 deck holds the cards the list has',
      deck.cards.length === NEW.cards, deck.cards.length + ' vs ' + NEW.cards);
    check('the Section 4 deck is cut into the recorded chapters',
      deck.chapterSizes.length === NEW.chapters &&
      deck.chapterSizes.reduce(function (a, b) { return a + b; }, 0) === NEW.cards,
      JSON.stringify(deck.chapterSizes));
    check('the Section 4 deck is named without a prefix',
      deck.subjectLine.indexOf('CNAP') === -1, deck.subjectLine);
  }

  /* ---- the chapter list opens with the recorded counts ---- */
  await page.click('#startBtn');
  await page.waitForSelector('.level-btn', { timeout: 20000 });
  const counts = await page.locator('.level-btn .level-count').allTextContents();
  check('the chapter list shows the recorded card counts',
    counts.length === NEW.chapters &&
    counts.join(',') === deck.chapterSizes.map(function (n) { return n + ' cards'; }).join(','),
    counts.join(','));

  /* ---- the subjects page counts the subject as it is ---- */
  await page.goto(root + '/subjects.html', { waitUntil: 'load' });
  await page.waitForSelector('.tile-card', { timeout: 20000 });
  const card = await page.evaluate(() => {
    var node = null;
    Array.prototype.forEach.call(document.querySelectorAll('.tile-card'), function (tile) {
      var title = tile.querySelector('h3');
      if (!node && title && title.textContent.trim() === 'Literature') node = tile;
    });
    if (!node) return null;
    return Array.prototype.map.call(
      node.querySelectorAll('.card-meta span'),
      (s) => s.textContent.trim());
  });
  check('the subjects page counts the four sections',
    card && card[0] === '4 sections', JSON.stringify(card));
  check('the subjects page counts every card of the subject',
    card && card[1] === '77 cards', JSON.stringify(card));

  check('no console errors', errors.length === 0, errors.slice(0, 3).join(' | '));

  await ctx.close();
  await browser.close();
  console.log(bad ? '\n' + bad + ' FAILED' : '\nevery deployed Section 4 check passes');
  process.exit(bad ? 1 : 0);
})();
