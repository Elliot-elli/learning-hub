/* V3.0 checks: Fine Arts Sections 4-5 arrived from a text list, and
 * they sit beside a product that already holds three course sections.
 *
 * Fine Arts is now the second subject on this site that carries two
 * rows. Literature got there first: Sections 1-3 came in as one
 * finished CNAP product, so the site keeps them in one deck under one
 * row; Section 4 came as a plain text list, so it became a deck of
 * its own under a second row.
 *
 * What makes this round different from that one is the shape of the
 * new row. Literature's second row covers one course section and is
 * titled "Section 4". This one covers two -- Sections 4 and 5 -- and
 * is titled "Sections 4-5". A row title may start anywhere now, so
 * the rule that reads it moved: a title still has to say how many
 * course sections it holds, and the rows of one subject have to cover
 * the course's sections between them, each of them once.
 *
 * So the things that have to hold here:
 *
 *   1. Sections 4-5 is on the subject page, with its own title and
 *      its own deck.
 *   2. The deck holds the cards of the list, in the same order, cut
 *      into the chapters the record says.
 *   3. The two decks keep two separate archives. A learner working
 *      through Sections 4-5 must not move Sections 1-3.
 *   4. The Sections 1-3 product is untouched: same chapters, same
 *      cards, same archive key.
 *   5. The subject counts itself right: two rows, five course
 *      sections (three from the product's title, two from the new
 *      row's), and every card of both decks.
 *   6. The cards read the way the rest of the site reads: the
 *      definition starts with a capital and ends with a full stop.
 *   7. No term carries a tag in square brackets -- the list maker
 *      left one on an entry and it is not part of the term.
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
  sectionId: 'fine-arts-sections4-5',
  module: 'ap-fine-arts-sections4-5',
  title: 'Sections 4-5',
  storeKey: 'fx_fc_v1:ap-fine-arts-sections4-5',
  chapters: 5,
  cards: 93,
  perChapter: [19, 18, 21, 17, 18],
  courseSections: 2
};

/* The product that was already on the site. Its numbers are part of
   the contract with the learner's archive, so they are written down
   here and checked after the addition. */
const PRODUCT = {
  sectionId: 'fine-arts-sections1-3',
  module: 'ap-fine-arts-sections1-3',
  rowTitle: 'Sections 1-3',
  storeKey: 'fx_fc_v1:ap-fine-arts-sections1-3',
  chapters: 3,
  cards: 71,
  perChapter: [24, 24, 23]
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
  await page.goto(u('ap', 'subject.html?subject=fine-arts'));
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

  check('the subject page lists Sections 4-5', !!byId[NEW.sectionId],
    listed.map((row) => row.id).join(','));
  check('Sections 4-5 shows its own title',
    byId[NEW.sectionId] && byId[NEW.sectionId].title === NEW.title,
    (byId[NEW.sectionId] || {}).title);
  check('Sections 4-5 opens its own deck',
    byId[NEW.sectionId] &&
    byId[NEW.sectionId].href === 'flashcards.html?m=' + NEW.module,
    (byId[NEW.sectionId] || {}).href);
  check('Sections 4-5 shows the card and chapter count',
    byId[NEW.sectionId] &&
    byId[NEW.sectionId].meta.indexOf(NEW.cards + ' cards') >= 0 &&
    byId[NEW.sectionId].meta.indexOf(NEW.chapters + ' chapters') >= 0,
    (byId[NEW.sectionId] || {}).meta);

  /* The product row is still there, under its own title. */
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

  /* The two rows open two different decks. */
  check('the two rows open two different decks',
    byId[NEW.sectionId] && byId[PRODUCT.sectionId] &&
    byId[NEW.sectionId].href !== byId[PRODUCT.sectionId].href,
    byId[NEW.sectionId].href + ' vs ' + byId[PRODUCT.sectionId].href);

  /* ---------- the row title says how many course sections it holds ---------- */
  /* The title may start anywhere now, so the number is read off it
     rather than counted from the first one. Two rows, five course
     sections: three from the product's title, two from the new row's. */
  const rowCourseSections = await page.evaluate((sectionId) => {
    var subject = (window.LH_SITE.subjects || []).filter(function (s) {
      return s.id === 'fine-arts';
    })[0];
    if (!subject) return null;
    var row = subject.sections.filter(function (s) {
      return s.id === sectionId;
    })[0];
    return row ? row.courseSections : null;
  }, NEW.sectionId);
  check('the new row says it covers two course sections',
    rowCourseSections === NEW.courseSections, String(rowCourseSections));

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
      courseSections: mod.courseSections || null,
      chapterSizes: chapterSizes,
      cards: cards
    };
  }, NEW.module);

  check('the Sections 4-5 deck is loaded', deck !== null, 'not in the site data');
  if (deck) {
    check('the Sections 4-5 deck keeps its own archive key',
      deck.storeKey === NEW.storeKey, deck.storeKey + ' vs ' + NEW.storeKey);
    check('the Sections 4-5 deck holds the cards the list has',
      deck.cards.length === NEW.cards,
      deck.cards.length + ' vs ' + NEW.cards);
    check('the Sections 4-5 deck is cut into the recorded chapters',
      deck.chapterSizes.length === NEW.chapters &&
      deck.chapterSizes.reduce(function (a, b) { return a + b; }, 0) === NEW.cards,
      JSON.stringify(deck.chapterSizes));
    check('the cards sit in the chapters the record says',
      JSON.stringify(deck.chapterSizes) === JSON.stringify(NEW.perChapter),
      deck.chapterSizes.join(',') + ' vs ' + NEW.perChapter.join(','));
    check('the Sections 4-5 deck is named without a prefix',
      deck.title.indexOf('CNAP') === -1 &&
      deck.subjectLine.indexOf('CNAP') === -1,
      deck.title + ' / ' + deck.subjectLine);
    check('the Sections 4-5 deck names its own sections',
      (deck.subjectLine || '').indexOf('Sections 4-5') >= 0,
      deck.subjectLine);

    /* The deck says which course sections it holds, and it says the
       ones the list named. The row title says the same thing in
       words; the build holds the two to each other. */
    check('the deck says which course sections it holds',
      JSON.stringify(deck.courseSections) === '[4,5]',
      JSON.stringify(deck.courseSections));

    /* The cards read the way the rest of the site reads. A full stop
       inside a closing quote still ends the sentence: the site has
       cards ending in "I." , so the check has to read that as a
       finished sentence and not as a missing full stop. */
    const badlyRead = deck.cards.filter(function (card) {
      var text = (card.definition || '').trim();
      if (!text) return true;
      var stripped = text.replace(/[”’"']+$/, '');
      return !/^[A-Z]/.test(text) || !/\.$/.test(stripped);
    });
    check('every Sections 4-5 definition starts with a capital and ends with a full stop',
      badlyRead.length === 0,
      badlyRead.slice(0, 3).map(function (c) { return c.term; }).join(','));

    /* A full stop inside a closing quote still ends the sentence --
       one stop, not two. The card must not carry a second stop
       after the quote. */
    const doubled = deck.cards.filter(function (card) {
      return /[.!?][”’"']\s*[.!?]\s*$/.test((card.definition || '').trim());
    });
    check('no Sections 4-5 definition ends with two full stops',
      doubled.length === 0,
      doubled.slice(0, 3).map(function (c) { return c.term; }).join(','));

    /* The list maker left a note in square brackets on one term.
       It is a note, not part of the term, and a learner should not
       meet it on a card. */
    const tagged = deck.cards.filter(function (card) {
      return /[\[\]]/.test(card.term || '');
    });
    check('no Sections 4-5 term carries a tag in square brackets',
      tagged.length === 0,
      tagged.slice(0, 3).map(function (c) { return c.term; }).join(','));

    /* No word of the list was left out or repeated. */
    const terms = deck.cards.map(function (card) { return card.term; });
    check('the Sections 4-5 terms are all different',
      new Set(terms).size === terms.length,
      terms.length + ' cards / ' + new Set(terms).size + ' different');

    /* The list names two course sections, so the deck has to say so
       as well -- otherwise the row title could promise two sections
       and the deck hold something else. */
    const named = deck.cards.map(function (card) { return card.term; });
    check('the deck holds the terms the list named',
      named.length === NEW.cards, named.length + ' vs ' + NEW.cards);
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
      return s.id === 'fine-arts';
    })[0];
    return subject ? subject.sections.map(function (s) { return s.storeKey; }) : [];
  });
  check('the two decks keep two separate archives',
    keys.length === 2 && new Set(keys).size === 2, keys.join(','));

  /* ---------- the courses page counts the subject as it is ---------- */
  await page.goto(u('ap', 'courses.html'));
  await page.waitForSelector('.tile-card');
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
  /* Two rows, but five course sections: the product's row covers three
     and the new row covers two. The card counts course sections,
     not rows -- the same fact the row titles tell. */
  check('the courses page counts the five course sections',
    card && card[0] === '5 sections', JSON.stringify(card));
  check('the courses page counts every card of the subject',
    card && card[1] === (PRODUCT.cards + NEW.cards) + ' cards',
    JSON.stringify(card) + ' vs ' + (PRODUCT.cards + NEW.cards) + ' cards');

  /* ---------- the review centre knows both rows ---------- */
  await page.goto(u('ap', 'review.html?subject=fine-arts'));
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
  await page.goto(u('ad', 'courses.html'));
  await page.waitForSelector('.tile-card');
  const adText = await page.locator('body').innerText();
  check('the AD site shows nothing of Fine Arts',
    adText.indexOf('Fine Arts') === -1, adText.slice(0, 80));

  check('no console errors on the way', errors.length === 0,
    errors.slice(0, 3).join(' | '));

  await browser.close();

  console.log('\n' + (bad ? bad + ' check(s) failed' : 'every check passed'));
  process.exit(bad ? 1 : 0);
})();
