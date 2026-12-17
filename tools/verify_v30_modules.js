/* V3.0 checks: Fine Arts Sections 4 and 5 came from a text list, and
 * each of them is a course section of its own.
 *
 * Literature got here first: Sections 1-3 came in as one finished CNAP
 * product, so the site keeps them in one deck under one row; Section 4
 * came as a plain text list, so it became a deck of its own under a
 * second row. Fine Arts now has three rows the same way: the product
 * holding Sections 1-3, and one deck for each of the two sections the
 * list delivered separately.
 *
 * The list named its two sections with their own headings -- "Section 4
 * Global Currents" and "Section 5 Journeys of Hope" -- so the site
 * gives each of them a row of its own, a title of its own, and an
 * archive of its own. Two sections that the course names separately
 * are two stretches of study, and merging them would give the learner
 * one row standing for two.
 *
 * So the things that have to hold here:
 *
 *   1. Both rows are on the subject page, each with its own title, and
 *      each opens its own deck.
 *   2. Each deck holds the cards of its own section, in the same order,
 *      cut into the chapters the record says.
 *   3. The two decks keep two separate archives. A learner working
 *      through Section 4 must not move Section 5.
 *   4. The Sections 1-3 product is untouched: same chapters, same
 *      cards, same archive key.
 *   5. The subject counts itself right: three rows, five course
 *      sections (three from the product's title, one from each new
 *      row's), and every card of the three decks.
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

/* The two decks the list delivered, one per course section. */
const NEW = [
  {
    name: 'Section 4',
    sectionId: 'fine-arts-section4',
    module: 'ap-fine-arts-section4',
    title: 'Section 4 (Global Currents)',
    storeKey: 'fx_fc_v1:ap-fine-arts-section4',
    chapters: 2,
    cards: 37,
    perChapter: [19, 18],
    courseSections: [4]
  },
  {
    name: 'Section 5',
    sectionId: 'fine-arts-section5',
    module: 'ap-fine-arts-section5',
    title: 'Section 5 (Journeys of Hope)',
    storeKey: 'fx_fc_v1:ap-fine-arts-section5',
    chapters: 3,
    cards: 56,
    perChapter: [21, 17, 18],
    courseSections: [5]
  }
];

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

  /* ---------- the subject page carries all three rows ---------- */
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

  NEW.forEach((deck) => {
    check('the subject page lists ' + deck.name,
      !!byId[deck.sectionId],
      listed.map((row) => row.id).join(','));
    check(deck.name + ' shows its own title',
      byId[deck.sectionId] && byId[deck.sectionId].title === deck.title,
      (byId[deck.sectionId] || {}).title);
    check(deck.name + ' opens its own deck',
      byId[deck.sectionId] &&
      byId[deck.sectionId].href === 'flashcards.html?m=' + deck.module,
      (byId[deck.sectionId] || {}).href);
    check(deck.name + ' shows the card and chapter count',
      byId[deck.sectionId] &&
      byId[deck.sectionId].meta.indexOf(deck.cards + ' cards') >= 0 &&
      byId[deck.sectionId].meta.indexOf(deck.chapters + ' chapters') >= 0,
      (byId[deck.sectionId] || {}).meta);
  });

  /* The two rows must not have drifted into one another. */
  check('the two rows have different titles',
    byId[NEW[0].sectionId] && byId[NEW[1].sectionId] &&
    byId[NEW[0].sectionId].title !== byId[NEW[1].sectionId].title,
    (byId[NEW[0].sectionId] || {}).title + ' / ' + (byId[NEW[1].sectionId] || {}).title);
  check('the two rows open two different decks',
    byId[NEW[0].sectionId] && byId[NEW[1].sectionId] &&
    byId[NEW[0].sectionId].href !== byId[NEW[1].sectionId].href,
    byId[NEW[0].sectionId].href + ' vs ' + byId[NEW[1].sectionId].href);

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

  /* ---------- each row says how many course sections it holds ---------- */
  /* Every row names one course section of its own now, and the number
     is read off the title rather than counted from the first one. */
  const rowCourseSections = await page.evaluate((ids) => {
    var subject = (window.LH_SITE.subjects || []).filter(function (s) {
      return s.id === 'fine-arts';
    })[0];
    if (!subject) return null;
    var out = {};
    subject.sections.forEach(function (row) {
      if (ids.indexOf(row.id) >= 0) out[row.id] = row.courseSections;
    });
    return out;
  }, NEW.map((deck) => deck.sectionId));

  NEW.forEach((deck) => {
    check('the ' + deck.name + ' row says it covers one course section',
      rowCourseSections && rowCourseSections[deck.sectionId] === 1,
      String(rowCourseSections && rowCourseSections[deck.sectionId]));
  });

  /* ---------- each deck is the one its section was cut into ---------- */
  for (let i = 0; i < NEW.length; i++) {
    const deck = NEW[i];

    await page.goto(u('ap', 'flashcards.html?m=' + deck.module));
    await page.waitForSelector('#startBtn');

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
        id: mod.id,
        title: mod.title,
        subjectLine: mod.subjectLine || '',
        storeKey: mod.storeKey,
        courseSections: mod.courseSections || null,
        chapterSizes: chapterSizes,
        cards: cards
      };
    }, deck.module);

    check('the ' + deck.name + ' deck is loaded', loaded !== null, 'not in the site data');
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
    check('the ' + deck.name + ' deck is named without a prefix',
      loaded.title.indexOf('CNAP') === -1 &&
      loaded.subjectLine.indexOf('CNAP') === -1,
      loaded.title + ' / ' + loaded.subjectLine);
    check('the ' + deck.name + ' deck names its own section',
      (loaded.subjectLine || '').indexOf(deck.name) >= 0,
      loaded.subjectLine);

    /* The deck says which course section it holds, and it says the
       one the list named. The row title says the same thing in words;
       the build holds the two to each other. */
    check('the ' + deck.name + ' deck says which course section it holds',
      JSON.stringify(loaded.courseSections) === JSON.stringify(deck.courseSections),
      JSON.stringify(loaded.courseSections));

    /* The cards read the way the rest of the site reads. A full stop
       inside a closing quote still ends the sentence: the site has
       cards ending in "I." , so the check has to read that as a
       finished sentence and not as a missing full stop. */
    const badlyRead = loaded.cards.filter(function (card) {
      var text = (card.definition || '').trim();
      if (!text) return true;
      var stripped = text.replace(/[”’"']+$/, '');
      return !/^[A-Z]/.test(text) || !/\.$/.test(stripped);
    });
    check('every ' + deck.name + ' definition starts with a capital and ends with a full stop',
      badlyRead.length === 0,
      badlyRead.slice(0, 3).map(function (c) { return c.term; }).join(','));

    /* A full stop inside a closing quote still ends the sentence --
       one stop, not two. The card must not carry a second stop
       after the quote. */
    const doubled = loaded.cards.filter(function (card) {
      return /[.!?][”’"']\s*[.!?]\s*$/.test((card.definition || '').trim());
    });
    check('no ' + deck.name + ' definition ends with two full stops',
      doubled.length === 0,
      doubled.slice(0, 3).map(function (c) { return c.term; }).join(','));

    /* The list maker left a note in square brackets on one term.
       It is a note, not part of the term, and a learner should not
       meet it on a card. */
    const tagged = loaded.cards.filter(function (card) {
      return /[\[\]]/.test(card.term || '');
    });
    check('no ' + deck.name + ' term carries a tag in square brackets',
      tagged.length === 0,
      tagged.slice(0, 3).map(function (c) { return c.term; }).join(','));

    /* No word of the list was left out or repeated. */
    const terms = loaded.cards.map(function (card) { return card.term; });
    check('the ' + deck.name + ' terms are all different',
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

  /* ---------- the three decks keep three separate archives ---------- */
  const keys = await page.evaluate(() => {
    var subject = (window.LH_SITE.subjects || []).filter(function (s) {
      return s.id === 'fine-arts';
    })[0];
    return subject ? subject.sections.map(function (s) { return s.storeKey; }) : [];
  });
  check('the three decks keep three separate archives',
    keys.length === 3 && new Set(keys).size === 3, keys.join(','));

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
  /* Three rows, but five course sections: the product's row covers
     three and each new row covers one. The card counts course
     sections, not rows -- the same fact the row titles tell. */
  check('the courses page counts the five course sections',
    card && card[0] === '5 sections', JSON.stringify(card));
  const totalCards = PRODUCT.cards + NEW.reduce((sum, d) => sum + d.cards, 0);
  check('the courses page counts every card of the subject',
    card && card[1] === totalCards + ' cards',
    JSON.stringify(card) + ' vs ' + totalCards + ' cards');

  /* ---------- the review centre knows all three rows ---------- */
  await page.goto(u('ap', 'review.html?subject=fine-arts'));
  await page.waitForSelector('.review-tabs');
  const reviewRows = await page.locator('.review-row').evaluateAll(
    (nodes) => nodes.map((n) => ({
      id: n.getAttribute('data-section') || '',
      title: (n.querySelector('h3') || {}).textContent || ''
    })));
  const reviewIds = reviewRows.map((row) => row.id);
  check('the review centre lists all three rows',
    NEW.every((deck) => reviewIds.indexOf(deck.sectionId) >= 0) &&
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
