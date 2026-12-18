/* Check the deployed AD site over the network: Literature is there, its
 * one row is named after the book, and the book is where it should be.
 *
 *   node tools/verify_deployed_v34.js <base-url>
 *
 * The general deployed checks prove the site behaves. This one proves
 * the new subject is actually being served: the row is on the subject
 * page under the name that was asked for, it opens the right deck, the
 * deck holds the cards its own section has, and the site still keeps
 * the two apart.
 */
const { chromium } = require('playwright-core');
const CHROME = 'C:/Users/EDY/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe';

const base = process.argv[2];
if (!base) {
  console.error('usage: node tools/verify_deployed_v34.js <base-url>');
  process.exit(2);
}
const root = base.replace(/\/+$/, '');

const ROW_TITLE = 'The Remains of The Day';
const DECK = {
  sectionId: 'literature-novel',
  module: 'ad-literature-novel',
  storeKey: 'fx_fc_v1:ad-literature-novel',
  cards: 20,
  chapters: 1,
  perChapter: [20]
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

  /* ---- the subjects page holds Literature ---- */
  await page.goto(root + '/subjects.html', { waitUntil: 'load' });
  await page.waitForSelector('.tile-card', { timeout: 20000 });

  const subjectCards = await page.evaluate(() =>
    Array.prototype.map.call(document.querySelectorAll('.tile-card'), function (tile) {
      var title = tile.querySelector('h3');
      return {
        title: title ? title.textContent.trim() : '',
        meta: Array.prototype.map.call(
          tile.querySelectorAll('.card-meta span'),
          function (s) { return s.textContent.trim(); })
      };
    }));
  const literatureCard = subjectCards.filter(function (card) {
    return card.title === 'Literature';
  })[0];
  check('the subjects page holds Literature', !!literatureCard,
    subjectCards.map(function (card) { return card.title; }).join(','));
  check('the subjects page counts the one course section',
    literatureCard && literatureCard.meta[0] === '1 section',
    JSON.stringify(literatureCard));
  check('the subjects page counts every card of the subject',
    literatureCard && literatureCard.meta[1] === '20 cards',
    JSON.stringify(literatureCard));

  /* The subjects that were there before have to still be there. */
  ['Science', 'Economics'].forEach((name) => {
    check('the subjects page still holds ' + name,
      subjectCards.some(function (card) { return card.title === name; }),
      subjectCards.map(function (card) { return card.title; }).join(','));
  });

  /* ---- the subject page carries the row, under the book's name ---- */
  await page.goto(root + '/subject.html?subject=literature', { waitUntil: 'load' });
  const hasRow = await page.waitForSelector('.section-row', { timeout: 8000 })
    .then(() => true, () => false);
  const listed = hasRow ? await page.locator('.section-row').evaluateAll(
    (nodes) => nodes.map((n) => ({
      id: n.getAttribute('data-section') || '',
      title: (n.querySelector('h3') || {}).textContent || '',
      meta: (n.querySelector('p') || {}).textContent || '',
      href: n.getAttribute('href') || ''
    }))) : [];
  const byId = {};
  listed.forEach((row) => { byId[row.id] = row; });

  check('the subject page lists one row',
    listed.length === 1, listed.map((row) => row.id).join(','));
  check('the row is named after the book',
    byId[DECK.sectionId] && byId[DECK.sectionId].title === ROW_TITLE,
    (byId[DECK.sectionId] || {}).title);
  check('the row opens its own deck',
    byId[DECK.sectionId] &&
    byId[DECK.sectionId].href === 'flashcards.html?m=' + DECK.module,
    (byId[DECK.sectionId] || {}).href);
  check('the row shows the card and chapter count',
    byId[DECK.sectionId] &&
    byId[DECK.sectionId].meta.indexOf(DECK.cards + ' cards') >= 0 &&
    byId[DECK.sectionId].meta.indexOf('1 chapter') >= 0,
    (byId[DECK.sectionId] || {}).meta);

  /* ---- the row says which course section it covers ---- */
  const rowCourseSections = await page.evaluate((ids) => {
    var subject = (window.LH_SITE.subjects || []).filter(function (s) {
      return s.id === 'literature';
    })[0];
    if (!subject) return null;
    var out = {};
    subject.sections.forEach(function (row) {
      if (ids.indexOf(row.id) >= 0) out[row.id] = row.courseSections;
    });
    return out;
  }, [DECK.sectionId]);
  check('the row says it covers one course section',
    rowCourseSections && rowCourseSections[DECK.sectionId] === 1,
    String(rowCourseSections && rowCourseSections[DECK.sectionId]));

  /* ---- the deck is served with the cards its own section has ---- */
  await page.goto(root + '/flashcards.html?m=' + DECK.module, { waitUntil: 'load' });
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
      chapterSizes: chapterSizes,
      cards: cards
    };
  }, DECK.module);

  check('the deck is served', loaded !== null, 'not in the site data');
  if (loaded) {
    check('the deck keeps its own archive key',
      loaded.storeKey === DECK.storeKey, loaded.storeKey + ' vs ' + DECK.storeKey);
    check('the deck holds the cards its section has',
      loaded.cards.length === DECK.cards,
      loaded.cards.length + ' vs ' + DECK.cards);
    check('the cards sit in the chapters the record says',
      JSON.stringify(loaded.chapterSizes) === JSON.stringify(DECK.perChapter),
      loaded.chapterSizes.join(',') + ' vs ' + DECK.perChapter.join(','));
    check('the deck is named without a prefix',
      loaded.subjectLine.indexOf('CNAD') === -1 &&
      loaded.subjectLine.indexOf('CNAP') === -1,
      loaded.subjectLine);

    /* ---- the chapter list opens with the recorded counts ---- */
    await page.click('#startBtn');
    await page.waitForSelector('.level-btn', { timeout: 20000 });
    const counts = await page.locator('.level-btn .level-count').allTextContents();
    check('the chapter list shows the recorded card counts',
      counts.length === DECK.chapters &&
      counts.join(',') === loaded.chapterSizes.map(function (n) { return n + ' cards'; }).join(','),
      counts.join(','));
  }

  /* ---- the site keeps the two apart ---- */
  const adModules = await page.evaluate(() => {
    var ids = [];
    (window.LH_SITE.subjects || []).forEach(function (subject) {
      subject.sections.forEach(function (section) { ids.push(section.module); });
    });
    return ids;
  });
  check('the site ships no AP deck',
    adModules.length > 0 &&
    adModules.every(function (id) { return id.indexOf('ap-') !== 0; }),
    adModules.join(','));

  /* ---- the other site is untouched ---- */
  /* The two sites differ by one piece of the name, so the address of
     the other one is this one with "-ad" replaced by "-ap". The page
     is read in the browser, because the subject names are put on the
     page by the site's own data, not by the file that was served. */
  const apRoot = root.replace(/-ad(\.|$)/, '-ap$1');
  await page.goto(apRoot + '/subjects.html', { waitUntil: 'load' });
  await page.waitForSelector('.tile-card', { timeout: 20000 });
  const apSubjects = await page.evaluate(() =>
    Array.prototype.map.call(document.querySelectorAll('.tile-card h3'), function (n) {
      return n.textContent.trim();
    }));
  check('the other site still names its four subjects',
    JSON.stringify(apSubjects) === JSON.stringify(
      ['Science', 'Social Science', 'Fine Arts', 'Literature']),
    apSubjects.join(','));

  await page.goto(apRoot + '/flashcards.html?m=ap-literature-section4', { waitUntil: 'load' });
  await page.waitForSelector('#startBtn', { timeout: 20000 });
  const apModules = await page.evaluate(() =>
    Object.keys(window.AP_MODULES || {}));
  check('the other site keeps its own Literature decks',
    apModules.indexOf('ap-literature-sections1-3') >= 0 &&
    apModules.indexOf('ap-literature-section4') >= 0 &&
    apModules.indexOf('ad-literature-novel') === -1,
    apModules.filter(function (id) {
      return id.indexOf('literature') >= 0;
    }).join(','));

  check('no console errors', errors.length === 0, errors.slice(0, 3).join(' | '));

  await ctx.close();
  await browser.close();
  console.log(bad ? '\n' + bad + ' FAILED' : '\nevery deployed check passes');
  process.exit(bad ? 1 : 0);
})();
