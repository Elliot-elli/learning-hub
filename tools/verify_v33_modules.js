/* V3.3 checks: the AD site gains an Economics subject, with one deck for
 * each of the two course sections.
 *
 * Both sections arrived as finished flashcard products, so both come in
 * the way a product comes in: the cards are copied across one for one, in
 * the same order, with the product's own wording left alone. Neither
 * section is rewritten on the way in.
 *
 * The two sections were written at different times, and they read
 * differently -- and that difference is the product's, not ours:
 *
 *   Section 1 is written in the lower case, no full stops style, the way
 *   the AD Science Section 1 product is written.
 *
 *   Section 2 is written in the capitalised, full stop style.
 *
 * Both are correct for the route they came by. A product is brought in as
 * it is; only a word list is reshaped into cards and given the site's
 * reading. So the rule "every definition starts with a capital" belongs
 * to the list decks and must not be laid on the product decks -- doing
 * that would fail a deck that is exactly right.
 *
 * Section 2's product called its archive "section2b", because a first
 * attempt had taken the plain name. The site names an archive after the
 * module, so the suffix goes -- the same as the AP side dropped it for
 * its Section 2, and the same as the AD Science Section 2 did one round
 * ago.
 *
 * So the things that have to hold here:
 *
 *   1. The AD site has an Economics subject, and it holds two rows.
 *   2. Each row has its own title, opens its own deck, and says how many
 *      cards and chapters that deck has.
 *   3. Each deck holds the cards of its own section, in the same order,
 *      cut into the chapters the record says.
 *   4. The two decks keep two separate archives.
 *   5. Section 2's archive key does not carry the product's batch suffix.
 *   6. Section 1 is one chapter of seven cards; Section 2 is four
 *      chapters of 24, 24, 23 and 23.
 *   7. Each section's first and last word are the ones the source gave.
 *   8. The AD site holds no AP deck, and names no AP subject.
 *   9. The AP site is untouched: its four subjects, its twelve decks, and
 *      not one AD deck among them.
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

/* The site counts in the singular when there is one of something: one
   chapter, not one chapters. The check counts the same way, so it asks
   the site the question the site answers. */
const plural = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');

/* The two decks of the AD Economics subject, one per course section.
   The numbers are the contract with the learner's archive, so they are
   written down here and read back off the page. */
const DECKS = [
  {
    name: 'Section 1',
    sectionId: 'economics-section1',
    module: 'ad-economics-section1',
    storeKey: 'fx_fc_v1:ad-economics-section1',
    chapters: 1,
    cards: 7,
    perChapter: [7],
    first: 'Scarcity',
    last: 'Pareto efficiency'
  },
  {
    name: 'Section 2',
    sectionId: 'economics-section2',
    module: 'ad-economics-section2',
    storeKey: 'fx_fc_v1:ad-economics-section2',
    chapters: 4,
    cards: 94,
    perChapter: [24, 24, 23, 23],
    first: 'Market',
    last: 'Rent Seeking'
  }
];

/* The AP site, which this round does not touch. */
const AP_SUBJECTS = ['Science', 'Social Science', 'Fine Arts', 'Literature'];
const AP_DECKS = 12;

/* The subjects the AP site has that the AD site must not show. Both
   sites have a Literature subject now, so its name is not a leak --
   what separates the two sites is the deck prefix. */
const AP_ONLY_SUBJECTS = ['Social Science', 'Fine Arts'];

(async () => {
  const browser = await chromium.launch({ executablePath: CHROME });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  console.log('\n=== ad ===');

  /* ---------- the subjects page holds Economics ---------- */
  await page.goto(u('ad', 'subjects.html'));
  await page.waitForSelector('.tile-card');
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
  check('the AD subjects page holds Economics',
    subjectCards.some(function (card) { return card.title === 'Economics'; }),
    subjectCards.map(function (card) { return card.title; }).join(','));

  /* The subject that was there before has to still be there. */
  check('the AD subjects page still holds Science',
    subjectCards.some(function (card) { return card.title === 'Science'; }),
    subjectCards.map(function (card) { return card.title; }).join(','));

  /* ---------- the subject page carries both rows ---------- */
  await page.goto(u('ad', 'subject.html?subject=economics'));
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

  check('the AD Economics subject page lists two rows',
    listed.length === 2, listed.map((row) => row.id).join(','));

  DECKS.forEach((deck) => {
    check('the subject page lists ' + deck.name,
      !!byId[deck.sectionId],
      listed.map((row) => row.id).join(','));
    check(deck.name + ' shows its own title',
      byId[deck.sectionId] && byId[deck.sectionId].title === deck.name,
      (byId[deck.sectionId] || {}).title);
    check(deck.name + ' opens its own deck',
      byId[deck.sectionId] &&
      byId[deck.sectionId].href === 'flashcards.html?m=' + deck.module,
      (byId[deck.sectionId] || {}).href);
    check(deck.name + ' shows the card and chapter count',
      byId[deck.sectionId] &&
      byId[deck.sectionId].meta.indexOf(plural(deck.cards, 'card')) >= 0 &&
      byId[deck.sectionId].meta.indexOf(plural(deck.chapters, 'chapter')) >= 0,
      (byId[deck.sectionId] || {}).meta);
  });

  /* The two rows must not have drifted into one another. */
  check('the two rows have different titles',
    byId[DECKS[0].sectionId] && byId[DECKS[1].sectionId] &&
    byId[DECKS[0].sectionId].title !== byId[DECKS[1].sectionId].title,
    listed.map((row) => row.title).join(' / '));
  check('the two rows open two different decks',
    byId[DECKS[0].sectionId] && byId[DECKS[1].sectionId] &&
    byId[DECKS[0].sectionId].href !== byId[DECKS[1].sectionId].href,
    listed.map((row) => row.href).join(' / '));

  /* ---------- each row says how many course sections it holds ---------- */
  const rowCourseSections = await page.evaluate((ids) => {
    var subject = (window.LH_SITE.subjects || []).filter(function (s) {
      return s.id === 'economics';
    })[0];
    if (!subject) return null;
    var out = {};
    subject.sections.forEach(function (row) {
      if (ids.indexOf(row.id) >= 0) out[row.id] = row.courseSections;
    });
    return out;
  }, DECKS.map((deck) => deck.sectionId));

  DECKS.forEach((deck) => {
    check('the ' + deck.name + ' row says it covers one course section',
      rowCourseSections && rowCourseSections[deck.sectionId] === 1,
      String(rowCourseSections && rowCourseSections[deck.sectionId]));
  });

  /* ---------- each deck is the one its section was cut into ---------- */
  for (let i = 0; i < DECKS.length; i++) {
    const deck = DECKS[i];

    await page.goto(u('ad', 'flashcards.html?m=' + deck.module));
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
        chapterSizes: chapterSizes,
        cards: cards
      };
    }, deck.module);

    check('the ' + deck.name + ' deck is loaded',
      loaded !== null, 'not in the site data');
    if (!loaded) continue;

    check('the ' + deck.name + ' deck keeps its own archive key',
      loaded.storeKey === deck.storeKey,
      loaded.storeKey + ' vs ' + deck.storeKey);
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
    check('the ' + deck.name + ' deck is named without a product prefix',
      loaded.title.indexOf('CNAD') === -1 &&
      loaded.title.indexOf('CNAP') === -1 &&
      loaded.subjectLine.indexOf('CNAD') === -1 &&
      loaded.subjectLine.indexOf('CNAP') === -1,
      loaded.title + ' / ' + loaded.subjectLine);
    check('the ' + deck.name + ' deck names its own section',
      loaded.subjectLine === 'AD Economics ' + deck.name,
      loaded.subjectLine);

    /* The order is the product's order. The first and the last word
       are written down here, so a deck that lost its first card or had
       its order shuffled is caught. */
    check('the ' + deck.name + ' deck starts on the word the source gave',
      loaded.cards[0] && loaded.cards[0].term === deck.first,
      loaded.cards[0] && loaded.cards[0].term);
    check('the ' + deck.name + ' deck ends on the word the source gave',
      loaded.cards[loaded.cards.length - 1] &&
      loaded.cards[loaded.cards.length - 1].term === deck.last,
      loaded.cards[loaded.cards.length - 1] &&
      loaded.cards[loaded.cards.length - 1].term);

    /* No word of the section is left out or repeated. */
    const terms = loaded.cards.map(function (card) { return card.term; });
    check('the ' + deck.name + ' terms are all different',
      new Set(terms).size === terms.length,
      terms.length + ' cards / ' + new Set(terms).size + ' different');
  }

  /* ---------- the two decks keep two separate archives ---------- */
  const keys = await page.evaluate(() => {
    var subject = (window.LH_SITE.subjects || []).filter(function (s) {
      return s.id === 'economics';
    })[0];
    return subject ? subject.sections.map(function (s) { return s.storeKey; }) : [];
  });
  check('the two decks keep two separate archives',
    keys.length === 2 && new Set(keys).size === 2, keys.join(','));

  check("the Section 2 archive does not carry the product's batch suffix",
    keys.indexOf('fx_fc_v1:ad-economics-section2b') === -1 &&
    keys.indexOf('fx_fc_v1:ad-economics-section2') >= 0,
    keys.join(','));

  /* ---------- the subjects page counts the subject as it is ---------- */
  await page.goto(u('ad', 'subjects.html'));
  await page.waitForSelector('.tile-card');
  const card = await page.evaluate(() => {
    var node = null;
    Array.prototype.forEach.call(document.querySelectorAll('.tile-card'), function (tile) {
      var title = tile.querySelector('h3');
      if (!node && title && title.textContent.trim() === 'Economics') node = tile;
    });
    if (!node) return null;
    return Array.prototype.map.call(
      node.querySelectorAll('.card-meta span'),
      (s) => s.textContent.trim());
  });
  const totalCards = DECKS.reduce(function (sum, d) { return sum + d.cards; }, 0);
  check('the subjects page counts the two course sections',
    card && card[0] === '2 sections', JSON.stringify(card));
  check('the subjects page counts every card of the subject',
    card && card[1] === totalCards + ' cards',
    JSON.stringify(card) + ' vs ' + totalCards + ' cards');

  /* ---------- the review centre knows every row ---------- */
  await page.goto(u('ad', 'review.html?subject=economics'));
  await page.waitForSelector('.review-tabs');
  const reviewRows = await page.locator('.review-row').evaluateAll(
    (nodes) => nodes.map((n) => n.getAttribute('data-section') || ''));
  check('the review centre lists both rows',
    DECKS.every((deck) => reviewRows.indexOf(deck.sectionId) >= 0),
    reviewRows.join(','));

  /* ---------- the AD site stays on its own side ---------- */
  const adText = await page.locator('body').innerText();
  const adData = await page.evaluate(() => JSON.stringify(window.LH_SITE || {}));
  const adModules = await page.evaluate(() => {
    var ids = [];
    (window.LH_SITE.subjects || []).forEach(function (subject) {
      subject.sections.forEach(function (section) { ids.push(section.module); });
    });
    return ids;
  });

  AP_ONLY_SUBJECTS.forEach((name) => {
    check('the AD site shows nothing of ' + name,
      adText.indexOf(name) === -1 && adData.indexOf(name) === -1,
      adText.slice(0, 80));
  });
  check('the AD site shows nothing of Art History',
    adText.indexOf('Art History') === -1 && adData.indexOf('Art History') === -1,
    adText.slice(0, 80));
  check('the AD site ships no AP deck',
    adModules.length > 0 &&
    adModules.every(function (id) { return id.indexOf('ap-') !== 0; }),
    adModules.join(','));
  check('the AD site ships no Art History deck',
    adModules.length > 0 &&
    adModules.every(function (id) { return id.indexOf('art-history') === -1; }),
    adModules.join(','));
  check('the AD site ships the two Economics decks',
    adModules.indexOf('ad-economics-section1') >= 0 &&
    adModules.indexOf('ad-economics-section2') >= 0,
    adModules.join(','));

  console.log('\n=== ap ===');

  /* ---------- the AP site is untouched ---------- */
  await page.goto(u('ap', 'subjects.html'));
  await page.waitForSelector('.tile-card');
  const apSubjects = await page.evaluate(() =>
    (window.LH_SITE.subjects || []).map(function (s) { return s.title; }));
  check('the AP site still holds its four subjects',
    JSON.stringify(apSubjects) === JSON.stringify(AP_SUBJECTS),
    apSubjects.join(','));
  /* The deck list is only loaded on the flashcards page, so it is read
     there. Reading it on the subjects page would count nothing and
     call it zero. */
  await page.goto(u('ap', 'flashcards.html?m=ap-science-section1'));
  await page.waitForSelector('#startBtn');
  const apModules = await page.evaluate(() =>
    Object.keys(window.AP_MODULES || {}));
  check('the AP site still holds its twelve decks',
    apModules.length === AP_DECKS, apModules.length + ' decks');
  check('the AP site ships no AD deck',
    apModules.every(function (id) { return id.indexOf('ad-') !== 0; }),
    apModules.filter(function (id) { return id.indexOf('ad-') === 0; }).join(','));

  /* The AP site must not name the subject that only the AD site has. */
  const apText = await page.locator('body').innerText();
  const apData = await page.evaluate(() => JSON.stringify(window.LH_SITE || {}));
  check('the AP site shows nothing of Economics',
    apText.indexOf('Economics') === -1 && apData.indexOf('Economics') === -1,
    apText.slice(0, 80));

  check('no console errors on the way', errors.length === 0,
    errors.slice(0, 3).join(' | '));

  await ctx.close();
  await browser.close();

  console.log('\n' + (bad ? bad + ' check(s) failed' : 'every V3.3 rule holds'));
  process.exit(bad ? 1 : 0);
})();
