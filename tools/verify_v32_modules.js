/* V3.2 checks: the AD site has a Science subject of its own, with one
 * deck for each of the three course sections.
 *
 * The AD site used to hold one placeholder subject -- Art History, five
 * cards -- that was never going to be shipped. That is gone. What is on
 * the site now is the first real subject: Science, in three sections.
 *
 * The three sections arrived in two different shapes, and the site
 * keeps them in the shape they came in:
 *
 *   Section 1 and Section 2 came as finished flashcard products. Their
 *   cards are copied across one for one, in the same order, with the
 *   product's own wording left alone -- including the lower case
 *   openings and the missing full stops the product carries. A product
 *   is not rewritten when it is brought in.
 *
 *   Section 3 came as a Word glossary, so it came as a list of words.
 *   A word list is reshaped into cards, and a card reads the way every
 *   other card on the site reads: the definition starts with a capital
 *   and ends with a full stop.
 *
 * So the things that have to hold here:
 *
 *   1. The AD site has a Science subject, and it holds three rows.
 *      How many subjects the site holds in total is not this round's
 *      business -- a later round adds another subject -- so the checks
 *      ask for Science itself, not for a count of subjects.
 *   2. Each row has its own title, opens its own deck, and says how
 *      many cards and chapters that deck has.
 *   3. Each deck holds the cards of its own section, in the same order,
 *      cut into the chapters the record says.
 *   4. The three decks keep three separate archives.
 *   5. Section 2's archive key does not carry the batch suffix the
 *      product used -- the site names an archive after the module, and
 *      the AP side dropped the same suffix when its Section 2 came in.
 *   6. The three decks keep the three shapes they arrived in: one
 *      chapter, three chapters, two chapters.
 *   7. The cards of Section 3, the one that came as a list, read the
 *      way the site reads.
 *   8. Art History is gone -- from the pages and from the data.
 *   9. The AP site is untouched: its four subjects, its twelve decks,
 *      and not one AD deck among them.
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

/* The three decks of the AD Science subject, one per course section.
   The numbers are the contract with the learner's archive, so they are
   written down here and read back off the page. */
const DECKS = [
  {
    name: 'Section 1',
    sectionId: 'science-section1',
    module: 'ad-science-section1',
    storeKey: 'fx_fc_v1:ad-science-section1',
    chapters: 1,
    cards: 19,
    perChapter: [19],
    first: 'Animal',
    last: 'Internal node',
    fromList: false
  },
  {
    name: 'Section 2',
    sectionId: 'science-section2',
    module: 'ad-science-section2',
    storeKey: 'fx_fc_v1:ad-science-section2',
    chapters: 3,
    cards: 81,
    perChapter: [27, 27, 27],
    first: 'Nervous system',
    last: 'Gene expression',
    fromList: false
  },
  {
    name: 'Section 3',
    sectionId: 'science-section3',
    module: 'ad-science-section3',
    storeKey: 'fx_fc_v1:ad-science-section3',
    chapters: 2,
    cards: 37,
    perChapter: [19, 18],
    first: 'Foraging',
    last: 'Human-Induced Rapid Environmental Change (HIREC)',
    fromList: true
  }
];

/* The AP site, which this round does not touch. */
const AP_SUBJECTS = ['Science', 'Social Science', 'Fine Arts', 'Literature'];
const AP_DECKS = 12;

(async () => {
  const browser = await chromium.launch({ executablePath: CHROME });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  console.log('\n=== ad ===');

  /* ---------- the subjects page holds Science ---------- */
  /* How many subjects the site has is not this round's business -- a
     later round adds another one. What this round has to hold is that
     Science is there and reads right. */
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
  check('the AD subjects page holds Science',
    subjectCards.some(function (card) { return card.title === 'Science'; }),
    subjectCards.map(function (card) { return card.title; }).join(','));

  /* ---------- the subject page carries all three rows ---------- */
  await page.goto(u('ad', 'subject.html?subject=science'));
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

  check('the AD subject page lists three rows',
    listed.length === 3, listed.map((row) => row.id).join(','));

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

  /* The three rows must not have drifted into one another. */
  check('the three rows have different titles',
    byId[DECKS[0].sectionId] && byId[DECKS[1].sectionId] &&
    byId[DECKS[2].sectionId] &&
    byId[DECKS[0].sectionId].title !== byId[DECKS[1].sectionId].title &&
    byId[DECKS[1].sectionId].title !== byId[DECKS[2].sectionId].title,
    listed.map((row) => row.title).join(' / '));
  check('the three rows open three different decks',
    byId[DECKS[0].sectionId] && byId[DECKS[1].sectionId] &&
    byId[DECKS[2].sectionId] &&
    byId[DECKS[0].sectionId].href !== byId[DECKS[1].sectionId].href &&
    byId[DECKS[1].sectionId].href !== byId[DECKS[2].sectionId].href,
    listed.map((row) => row.href).join(' / '));

  /* ---------- each row says how many course sections it holds ---------- */
  const rowCourseSections = await page.evaluate((ids) => {
    var subject = (window.LH_SITE.subjects || []).filter(function (s) {
      return s.id === 'science';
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
      loaded.subjectLine === 'AD Science ' + deck.name,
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

    /* Only the list is reshaped into cards. A product is brought in as
       it is, so the rule about how a card reads belongs to the list. */
    if (deck.fromList) {
      const badlyRead = loaded.cards.filter(function (card) {
        var text = (card.definition || '').trim();
        if (!text) return true;
        var stripped = text.replace(/[”’"']+$/, '');
        return !/^[A-Z]/.test(text) || !/\.$/.test(stripped);
      });
      check('every ' + deck.name + ' definition starts with a capital and ends with a full stop',
        badlyRead.length === 0,
        badlyRead.slice(0, 3).map(function (c) { return c.term; }).join(','));

      const doubled = loaded.cards.filter(function (card) {
        return /[.!?][”’"']\s*[.!?]\s*$/.test((card.definition || '').trim());
      });
      check('no ' + deck.name + ' definition ends with two full stops',
        doubled.length === 0,
        doubled.slice(0, 3).map(function (c) { return c.term; }).join(','));

      const tagged = loaded.cards.filter(function (card) {
        return /[\[\]]/.test(card.term || '');
      });
      check('no ' + deck.name + ' term carries a tag in square brackets',
        tagged.length === 0,
        tagged.slice(0, 3).map(function (c) { return c.term; }).join(','));
    }
  }

  /* ---------- the three decks keep three separate archives ---------- */
  const keys = await page.evaluate(() => {
    var subject = (window.LH_SITE.subjects || []).filter(function (s) {
      return s.id === 'science';
    })[0];
    return subject ? subject.sections.map(function (s) { return s.storeKey; }) : [];
  });
  check('the three decks keep three separate archives',
    keys.length === 3 && new Set(keys).size === 3, keys.join(','));

  /* The product called its Section 2 archive "section2b", because a
     first attempt had taken the plain name. The site names an archive
     after the module, and the AP side dropped the same suffix when
     its Section 2 came in. */
  check("the Section 2 archive does not carry the product's batch suffix",
    keys.indexOf('fx_fc_v1:ad-science-section2b') === -1 &&
    keys.indexOf('fx_fc_v1:ad-science-section2') >= 0,
    keys.join(','));

  /* ---------- the subjects page counts the subject as it is ---------- */
  await page.goto(u('ad', 'subjects.html'));
  await page.waitForSelector('.tile-card');
  const card = await page.evaluate(() => {
    var node = null;
    Array.prototype.forEach.call(document.querySelectorAll('.tile-card'), function (tile) {
      var title = tile.querySelector('h3');
      if (!node && title && title.textContent.trim() === 'Science') node = tile;
    });
    if (!node) return null;
    return Array.prototype.map.call(
      node.querySelectorAll('.card-meta span'),
      (s) => s.textContent.trim());
  });
  const totalCards = DECKS.reduce(function (sum, d) { return sum + d.cards; }, 0);
  check('the subjects page counts the three course sections',
    card && card[0] === '3 sections', JSON.stringify(card));
  check('the subjects page counts every card of the subject',
    card && card[1] === totalCards + ' cards',
    JSON.stringify(card) + ' vs ' + totalCards + ' cards');

  /* ---------- the review centre knows every row ---------- */
  await page.goto(u('ad', 'review.html?subject=science'));
  await page.waitForSelector('.review-tabs');
  const reviewRows = await page.locator('.review-row').evaluateAll(
    (nodes) => nodes.map((n) => n.getAttribute('data-section') || ''));
  check('the review centre lists all three rows',
    DECKS.every((deck) => reviewRows.indexOf(deck.sectionId) >= 0),
    reviewRows.join(','));

  /* ---------- Art History is gone ---------- */
  const adText = await page.locator('body').innerText();
  const adData = await page.evaluate(() => JSON.stringify(window.LH_SITE || {}));
  check('the AD site shows nothing of Art History',
    adText.indexOf('Art History') === -1 && adData.indexOf('Art History') === -1,
    adText.slice(0, 80));
  const adModules = await page.evaluate(() => {
    var ids = [];
    (window.LH_SITE.subjects || []).forEach(function (subject) {
      subject.sections.forEach(function (section) { ids.push(section.module); });
    });
    return ids;
  });
  check('the AD site ships no Art History deck',
    adModules.length > 0 &&
    adModules.every(function (id) { return id.indexOf('art-history') === -1; }),
    adModules.join(','));
  check('the AD site ships no AP deck',
    adModules.length > 0 &&
    adModules.every(function (id) { return id.indexOf('ap-') !== 0; }),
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

  check('no console errors on the way', errors.length === 0,
    errors.slice(0, 3).join(' | '));

  await ctx.close();
  await browser.close();

  console.log('\n' + (bad ? bad + ' check(s) failed' : 'every V3.2 rule holds'));
  process.exit(bad ? 1 : 0);
})();
