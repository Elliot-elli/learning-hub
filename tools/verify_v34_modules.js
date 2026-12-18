/* V3.4 checks: the AD site gains a Literature subject, whose one row is
 * named after the book it covers.
 *
 * The row is called "The Remains of The Day" rather than "Section 1",
 * because that is the name the row is for. A row may say which course
 * sections it holds in its title ("Section 2", "Sections 1-3") or in
 * a field of its own, and the two have to agree when a row uses both.
 * This row uses the field.
 *
 * The deck arrived as a finished flashcard product, so its cards are
 * copied across one for one, in the same order, with the product's own
 * wording left alone.
 *
 * Both sites have a Literature subject now. That is not a leak: the
 * two decks are told apart by their prefix, and that is what the
 * checks here look at. A subject name that both sites hold cannot be
 * the thing that tells them apart.
 *
 * So the things that have to hold here:
 *
 *   1. The AD site has a Literature subject, and it holds one row.
 *   2. The row is named after the book, and it says which course
 *      section it covers.
 *   3. The row opens its own deck, and the deck holds the cards its
 *      own section has, cut into the chapters the record says.
 *   4. The deck keeps its own archive key, under the name the site
 *      gives an archive after the module.
 *   5. The row's title is the one that was asked for, on the subject
 *      page and in the site's own data.
 *   6. The AD site ships no AP deck, and names no AP-only subject.
 *   7. The AP site is untouched: its four subjects, its twelve decks,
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

/* The deck of the AD Literature subject. The numbers are the contract
   with the learner's archive, so they are written down here and read
   back off the page. */
const DECK = {
  name: 'The Remains of The Day',
  sectionId: 'literature-novel',
  module: 'ad-literature-novel',
  storeKey: 'fx_fc_v1:ad-literature-novel',
  chapters: 1,
  cards: 20,
  perChapter: [20],
  first: 'America / the U.S.',
  last: 'that Lord Darlington was taken advantage of (in the political gatherings)'
};

/* The AP site, which this round does not touch. */
const AP_SUBJECTS = ['Science', 'Social Science', 'Fine Arts', 'Literature'];
const AP_DECKS = 12;

/* The subjects the AP site has that the AD site must not show. Both
   sites have a Literature subject now, so its name is not a leak. */
const AP_ONLY_SUBJECTS = ['Social Science', 'Fine Arts'];

(async () => {
  const browser = await chromium.launch({ executablePath: CHROME });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  console.log('\n=== ad ===');

  /* ---------- the subjects page holds Literature ---------- */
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
  const literatureCard = subjectCards.filter(function (card) {
    return card.title === 'Literature';
  })[0];
  check('the AD subjects page holds Literature', !!literatureCard,
    subjectCards.map(function (card) { return card.title; }).join(','));
  check('the subjects page counts the one course section',
    literatureCard && literatureCard.meta[0] === '1 section',
    JSON.stringify(literatureCard));
  check('the subjects page counts every card of the subject',
    literatureCard && literatureCard.meta[1] === '20 cards',
    JSON.stringify(literatureCard));

  /* The subjects that were there before have to still be there. */
  ['Science', 'Economics'].forEach((name) => {
    check('the AD subjects page still holds ' + name,
      subjectCards.some(function (card) { return card.title === name; }),
      subjectCards.map(function (card) { return card.title; }).join(','));
  });

  /* ---------- the subject page carries the row ---------- */
  await page.goto(u('ad', 'subject.html?subject=literature'));
  /* A row that is not there means the page has no row element at all.
     Waiting for one that never comes would end the script here, and
     every check after this one would go unrun. So the wait is given a
     short leash and the checks below report what they found. */
  const hasRow = await page.waitForSelector('.section-row', { timeout: 5000 })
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

  check('the AD Literature subject page lists one row',
    listed.length === 1, listed.map((row) => row.id).join(','));

  /* The row is named after the book, not after a section number. */
  check('the row is named after the book',
    byId[DECK.sectionId] && byId[DECK.sectionId].title === DECK.name,
    (byId[DECK.sectionId] || {}).title);
  check('the row opens its own deck',
    byId[DECK.sectionId] &&
    byId[DECK.sectionId].href === 'flashcards.html?m=' + DECK.module,
    (byId[DECK.sectionId] || {}).href);
  check('the row shows the card and chapter count',
    byId[DECK.sectionId] &&
    byId[DECK.sectionId].meta.indexOf(plural(DECK.cards, 'card')) >= 0 &&
    byId[DECK.sectionId].meta.indexOf(plural(DECK.chapters, 'chapter')) >= 0,
    (byId[DECK.sectionId] || {}).meta);

  /* ---------- the row says which course section it covers ---------- */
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

  /* ---------- the deck is the one its row points at ---------- */
  await page.goto(u('ad', 'flashcards.html?m=' + DECK.module));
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
  }, DECK.module);

  check('the deck is loaded', loaded !== null, 'not in the site data');
  if (loaded) {
    check('the deck keeps its own archive key',
      loaded.storeKey === DECK.storeKey,
      loaded.storeKey + ' vs ' + DECK.storeKey);
    check('the deck holds the cards its section has',
      loaded.cards.length === DECK.cards,
      loaded.cards.length + ' vs ' + DECK.cards);
    check('the deck is cut into the recorded chapters',
      loaded.chapterSizes.length === DECK.chapters &&
      loaded.chapterSizes.reduce(function (a, b) { return a + b; }, 0) === DECK.cards,
      JSON.stringify(loaded.chapterSizes));
    check('the cards sit in the chapters the record says',
      JSON.stringify(loaded.chapterSizes) === JSON.stringify(DECK.perChapter),
      loaded.chapterSizes.join(',') + ' vs ' + DECK.perChapter.join(','));
    check('the deck is named without a product prefix',
      loaded.title.indexOf('CNAD') === -1 &&
      loaded.title.indexOf('CNAP') === -1 &&
      loaded.subjectLine.indexOf('CNAD') === -1 &&
      loaded.subjectLine.indexOf('CNAP') === -1,
      loaded.title + ' / ' + loaded.subjectLine);

    /* The order is the product's order. The first and the last word
       are written down here, so a deck that lost its first card or had
       its order shuffled is caught. */
    check('the deck starts on the word the source gave',
      loaded.cards[0] && loaded.cards[0].term === DECK.first,
      loaded.cards[0] && loaded.cards[0].term);
    check('the deck ends on the word the source gave',
      loaded.cards[loaded.cards.length - 1] &&
      loaded.cards[loaded.cards.length - 1].term === DECK.last,
      loaded.cards[loaded.cards.length - 1] &&
      loaded.cards[loaded.cards.length - 1].term);

    const terms = loaded.cards.map(function (card) { return card.term; });
    check('the terms are all different',
      new Set(terms).size === terms.length,
      terms.length + ' cards / ' + new Set(terms).size + ' different');
  }

  /* ---------- the review centre knows the row ---------- */
  await page.goto(u('ad', 'review.html?subject=literature'));
  await page.waitForSelector('.review-tabs');
  const reviewRows = await page.locator('.review-row').evaluateAll(
    (nodes) => nodes.map((n) => n.getAttribute('data-section') || ''));
  check('the review centre lists the row',
    reviewRows.indexOf(DECK.sectionId) >= 0, reviewRows.join(','));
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
  check('the AD site ships the Literature deck',
    adModules.indexOf(DECK.module) >= 0, adModules.join(','));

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

  /* Both sites have a Literature subject, so the name says nothing
     about which site a deck belongs to. The deck list does, and it
     has to keep the AP side's own Literature decks. */
  check('the AP site keeps its own Literature decks',
    apModules.indexOf('ap-literature-sections1-3') >= 0 &&
    apModules.indexOf('ap-literature-section4') >= 0 &&
    apModules.indexOf('ad-literature-novel') === -1,
    apModules.filter(function (id) {
      return id.indexOf('literature') >= 0;
    }).join(','));

  check('no console errors on the way', errors.length === 0,
    errors.slice(0, 3).join(' | '));

  await ctx.close();
  await browser.close();

  console.log('\n' + (bad ? bad + ' check(s) failed' : 'every V3.4 rule holds'));
  process.exit(bad ? 1 : 0);
})();
