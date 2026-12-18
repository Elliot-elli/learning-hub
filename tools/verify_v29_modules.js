/* V2.9 checks: Literature Section 4 arrived from a text list, and it
 * sits beside a product that already holds three course sections.
 *
 * Literature is the odd one on this site. Sections 1-3 came in as one
 * finished CNAP product, so the site keeps them in one deck under one
 * row. Section 4 came as a plain text list, so it became a deck of its
 * own under a second row.
 *
 * That means two things have to hold that did not hold before:
 *
 *   1. Section 4 is on the subject page, with its own title and its
 *      own deck.
 *   2. The deck holds the cards of the list, in the same order, cut
 *      into the chapters the record says.
 *   3. The two decks keep two separate archives. A learner working
 *      through Section 4 must not move Sections 1-3.
 *   4. The Sections 1-3 product is untouched: same chapters, same
 *      cards, same archive key. Adding a row beside it must not
 *      shift it, and must not merge into it either -- a product deck
 *      and a list deck stay apart.
 *   5. The subject counts itself right: two rows, four course sections
 *      (three from the product's title, one from Section 4's), and
 *      every card of both decks.
 *   6. The cards read the way the rest of the site reads: the
 *      definition starts with a capital and ends with a full stop.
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

const NEW = {
  sectionId: 'literature-section4',
  module: 'ap-literature-section4',
  title: 'Section 4 (First Four Shorter Selections)',
  storeKey: 'fx_fc_v1:ap-literature-section4',
  chapters: 2,
  cards: 16,
  perChapter: [7, 9]
};

/* The product that was already on the site. Its numbers are part of the
   contract with the learner's archive, so they are written down here and
   checked after the addition. */
const PRODUCT = {
  sectionId: 'literature-sections1-3',
  module: 'ap-literature-sections1-3',
  rowTitle: 'Sections 1-3',
  storeKey: 'fx_fc_v1:ap-literature-sections1-3',
  chapters: 3,
  cards: 61,
  perChapter: [21, 21, 19]
};

(async () => {
  const browser = await chromium.launch({ executablePath: CHROME });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  console.log('\n=== ap ===');

  /* ---------- the subject page carries both rows ---------- */
  await page.goto(u('ap', 'subject.html?subject=literature'));
  await page.waitForSelector('.section-row');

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
  check('Section 4 opens its own deck',
    byId[NEW.sectionId] &&
    byId[NEW.sectionId].href === 'flashcards.html?m=' + NEW.module,
    (byId[NEW.sectionId] || {}).href);
  check('Section 4 shows the card and chapter count',
    byId[NEW.sectionId] &&
    byId[NEW.sectionId].meta.indexOf(NEW.cards + ' cards') >= 0 &&
    byId[NEW.sectionId].meta.indexOf(NEW.chapters + ' chapters') >= 0,
    (byId[NEW.sectionId] || {}).meta);

  /* The name in brackets says which readings the section holds. It is
     a note on the title, so it must not change the number of course
     sections the row covers -- that number is what the Subjects card
     shows, and it is read off the same title. */
  const rowCourseSections = await page.evaluate((sectionId) => {
    var subject = (window.LH_SITE.subjects || []).filter(function (s) {
      return s.id === 'literature';
    })[0];
    if (!subject) return null;
    var row = subject.sections.filter(function (s) {
      return s.id === sectionId;
    })[0];
    return row ? row.courseSections : null;
  }, NEW.sectionId);
  check('the bracketed name does not change the number of course sections',
    rowCourseSections === 1, String(rowCourseSections));

  /* The product is still there, under its own row. */
  check('the Sections 1-3 product row is still there',
    !!byId[PRODUCT.sectionId],
    listed.map((row) => row.id).join(','));
  check('the product row keeps its title',
    byId[PRODUCT.sectionId] && byId[PRODUCT.sectionId].title === PRODUCT.rowTitle,
    (byId[PRODUCT.sectionId] || {}).title);
  check('the product row still opens the product deck',
    byId[PRODUCT.sectionId] &&
    byId[PRODUCT.sectionId].href === 'flashcards.html?m=' + PRODUCT.module,
    (byId[PRODUCT.sectionId] || {}).href);

  /* The two rows are apart -- a list deck does not merge into a
     product deck. */
  check('the two rows open two different decks',
    byId[NEW.sectionId] && byId[PRODUCT.sectionId] &&
    byId[NEW.sectionId].href !== byId[PRODUCT.sectionId].href,
    (byId[NEW.sectionId] || {}).href + ' vs ' +
    (byId[PRODUCT.sectionId] || {}).href);

  /* ---------- the deck is the one the list was cut into ---------- */
  await page.goto(u('ap', 'flashcards.html?m=' + NEW.module));
  await page.waitForSelector('#startBtn');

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
      id: mod.id,
      title: mod.title,
      subjectLine: mod.subjectLine || '',
      storeKey: mod.storeKey,
      chapterSizes: chapterSizes,
      cards: cards
    };
  }, NEW.module);

  check('the Section 4 deck is loaded', deck !== null, 'not in the site data');
  if (deck) {
    check('the Section 4 deck keeps its own archive key',
      deck.storeKey === NEW.storeKey, deck.storeKey + ' vs ' + NEW.storeKey);
    check('the Section 4 deck holds the cards the list has',
      deck.cards.length === NEW.cards,
      deck.cards.length + ' vs ' + NEW.cards);
    check('the Section 4 deck is cut into the recorded chapters',
      deck.chapterSizes.length === NEW.chapters &&
      deck.chapterSizes.reduce(function (a, b) { return a + b; }, 0) === NEW.cards,
      JSON.stringify(deck.chapterSizes));
    check('the cards sit in the chapters the record says',
      JSON.stringify(deck.chapterSizes) === JSON.stringify(NEW.perChapter),
      deck.chapterSizes.join(',') + ' vs ' + NEW.perChapter.join(','));
    check('the Section 4 deck is named without a prefix',
      deck.title.indexOf('CNAP') === -1 &&
      deck.subjectLine.indexOf('CNAP') === -1,
      deck.title + ' / ' + deck.subjectLine);
    check('the Section 4 deck names its own section',
      (deck.subjectLine || '').indexOf('Section 4') >= 0,
      deck.subjectLine);

    /* The cards read the way the rest of the site reads. A full stop
       inside a closing quote still ends the sentence: the site has
       cards ending in "I." , so the check has to read that as a
       finished sentence and not as a missing full stop. */
    const badlyRead = deck.cards.filter(function (card) {
      var text = (card.definition || '').trim();
      if (!text) return true;
      var stripped = text.replace(/[\u201d\u2019"']+$/, '');
      return !/^[A-Z]/.test(text) || !/\.$/.test(stripped);
    });
    check('every Section 4 definition starts with a capital and ends with a full stop',
      badlyRead.length === 0,
      badlyRead.slice(0, 3).map(function (c) { return c.term; }).join(','));

    /* A full stop inside a closing quote still ends the sentence --
       one stop, not two. The card must not carry a second stop
       after the quote. */
    const doubled = deck.cards.filter(function (card) {
      return /[.!?][”’"']\s*[.!?]\s*$/.test((card.definition || '').trim());
    });
    check('no Section 4 definition ends with two full stops',
      doubled.length === 0,
      doubled.slice(0, 3).map(function (c) { return c.term; }).join(','));

    /* No word of the list was left out or repeated. */
    const terms = deck.cards.map(function (card) { return card.term; });
    check('the Section 4 terms are all different',
      new Set(terms).size === terms.length,
      terms.length + ' cards / ' + new Set(terms).size + ' different');
  }

  /* ---------- the product deck is untouched ---------- */
  await page.goto(u('ap', 'flashcards.html?m=' + PRODUCT.module));
  await page.waitForSelector('#startBtn');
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
    return {
      storeKey: mod.storeKey,
      chapterSizes: chapterSizes,
      cards: cards
    };
  }, PRODUCT.module);
  check('the product deck is untouched',
    other && other.storeKey === PRODUCT.storeKey &&
    other.cards === PRODUCT.cards &&
    JSON.stringify(other.chapterSizes) === JSON.stringify(PRODUCT.perChapter),
    JSON.stringify(other));

  /* ---------- the two decks keep two separate archives ---------- */
  const keys = await page.evaluate(() => {
    var subject = (window.LH_SITE.subjects || []).filter(function (s) {
      return s.id === 'literature';
    })[0];
    return subject ? subject.sections.map(function (s) { return s.storeKey; }) : [];
  });
  check('the two decks keep two separate archives',
    keys.length === 2 && new Set(keys).size === 2, keys.join(','));

  /* ---------- the subjects page counts the subject as it is ---------- */
  await page.goto(u('ap', 'subjects.html'));
  await page.waitForSelector('.tile-card');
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
  /* Two rows, but four course sections: the product's row covers three
     and Section 4's row covers one. The card counts course sections,
     not rows -- the same fact the row titles tell. */
  check('the subjects page counts the four course sections',
    card && card[0] === '4 sections', JSON.stringify(card));
  check('the subjects page counts every card of the subject',
    card && card[1] === (PRODUCT.cards + NEW.cards) + ' cards',
    JSON.stringify(card) + ' vs ' + (PRODUCT.cards + NEW.cards) + ' cards');

  /* ---------- the review centre knows both rows ---------- */
  await page.goto(u('ap', 'review.html?subject=literature'));
  await page.waitForSelector('.review-tabs');
  const reviewRows = await page.locator('.review-row').evaluateAll(
    (nodes) => nodes.map((n) => ({
      id: n.getAttribute('data-section') || '',
      title: (n.querySelector('h3') || {}).textContent || ''
    })));
  const reviewIds = reviewRows.map((row) => row.id);
  check('the review centre lists both rows',
    reviewIds.indexOf(NEW.sectionId) >= 0 &&
    reviewIds.indexOf(PRODUCT.sectionId) >= 0,
    reviewIds.join(','));

  /* ---------- the other site is untouched ---------- */
  await page.goto(u('ad', 'subjects.html'));
  await page.waitForSelector('.tile-card');
  /* Both sites have a Literature subject now, so the name on the page
     says nothing about which site a deck belongs to. The deck list
     does. */
  const adDecks = await page.evaluate(() => {
    var ids = [];
    (window.LH_SITE.subjects || []).forEach(function (subject) {
      subject.sections.forEach(function (section) { ids.push(section.module); });
    });
    return ids;
  });
  check('the AD site ships no AP deck',
    adDecks.length > 0 &&
    adDecks.every(function (id) { return id.indexOf('ap-') !== 0; }),
    adDecks.join(','));

  check('no console errors on the way', errors.length === 0,
    errors.slice(0, 3).join(' | '));

  await ctx.close();
  await browser.close();
  console.log(bad ? '\n' + bad + ' FAILED' : '\nevery V2.9 rule holds');
  process.exit(bad ? 1 : 0);
})();
