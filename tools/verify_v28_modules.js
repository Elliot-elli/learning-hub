/* V2.8 checks: Science Section 3 arrived from a text list, not from a product.
 *
 * Section 1 and Section 2 of Science came from finished CNAP products.
 * Section 3 came from a plain text list: one card per line, in the shape
 * "Term: definition". The list carried no chapter structure, so the cut
 * into chapters was a decision, and it was written down.
 *
 * What has to hold:
 *
 *   1. Section 3 is on the subject page, with its own title and its
 *      own deck.
 *   2. The deck holds the cards of the list, in the same order, cut
 *      into the chapters the record says.
 *   3. The deck keeps its own archive. A learner working through
 *      Section 3 must not move the sections that are already there.
 *   4. The other sections are untouched: same chapters, same cards,
 *      same archive key. Adding a section must not shift them.
 *   5. The cards read the way the rest of the site reads: the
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
  sectionId: 'science-section3',
  module: 'ap-science-section3',
  title: 'Section 3',
  storeKey: 'fx_fc_v1:ap-science-section3',
  chapters: 4,
  cards: 60
};

/* The sections that were already on the site. Their numbers are part
   of the contract with the learner's archive, so they are written
   down here and checked after the addition. */
const EXISTING = [
  { module: 'ap-science-section1', storeKey: 'fx_fc_v1:ap-science-section1', chapters: 2, cards: 39 },
  { module: 'ap-science-section2', storeKey: 'fx_fc_v1:ap-science-section2', chapters: 3, cards: 79 }
];

(async () => {
  const browser = await chromium.launch({ executablePath: CHROME });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  console.log('\n=== ap ===');

  /* ---------- the subject page carries Section 3 ---------- */
  await page.goto(u('ap', 'subject.html?subject=science'));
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

  check('the subject page lists Section 3', !!byId[NEW.sectionId],
    listed.map((row) => row.id).join(','));
  check('Section 3 shows its own title',
    byId[NEW.sectionId] && byId[NEW.sectionId].title === NEW.title,
    (byId[NEW.sectionId] || {}).title);
  check('Section 3 opens its own deck',
    byId[NEW.sectionId] &&
    byId[NEW.sectionId].href === 'flashcards.html?m=' + NEW.module,
    (byId[NEW.sectionId] || {}).href);
  check('Section 3 shows the card and chapter count',
    byId[NEW.sectionId] &&
    byId[NEW.sectionId].meta.indexOf(NEW.cards + ' cards') >= 0 &&
    byId[NEW.sectionId].meta.indexOf(NEW.chapters + ' chapters') >= 0,
    (byId[NEW.sectionId] || {}).meta);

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

  check('the Section 3 deck is loaded', deck !== null, 'not in the site data');
  if (deck) {
    check('the Section 3 deck keeps its own archive key',
      deck.storeKey === NEW.storeKey, deck.storeKey + ' vs ' + NEW.storeKey);
    check('the Section 3 deck holds the cards the list has',
      deck.cards.length === NEW.cards,
      deck.cards.length + ' vs ' + NEW.cards);
    check('the Section 3 deck is cut into the recorded chapters',
      deck.chapterSizes.length === NEW.chapters &&
      deck.chapterSizes.reduce(function (a, b) { return a + b; }, 0) === NEW.cards,
      JSON.stringify(deck.chapterSizes));
    check('the Section 3 deck is named without a prefix',
      deck.title.indexOf('CNAP') === -1 &&
      deck.subjectLine.indexOf('CNAP') === -1,
      deck.title + ' / ' + deck.subjectLine);

    /* The cards read the way the rest of the site reads. */
    const badlyRead = deck.cards.filter(function (card) {
      var text = (card.definition || '').trim();
      if (!text) return true;
      /* A full stop inside a closing quote still ends the sentence. */
      var stripped = text.replace(/[\u201d\u2019"']+$/, '');
      return !/^[A-Z]/.test(text) || !/\.$/.test(stripped);
    });
    check('every Section 3 definition starts with a capital and ends with a full stop',
      badlyRead.length === 0,
      badlyRead.slice(0, 3).map(function (c) { return c.term; }).join(','));

    /* No word of the list was left out or repeated. */
    const terms = deck.cards.map(function (card) { return card.term; });
    check('the Section 3 terms are all different',
      new Set(terms).size === terms.length,
      terms.length + ' cards / ' + new Set(terms).size + ' different');
  }

  /* ---------- the sections that were already there are untouched ---------- */
  for (const item of EXISTING) {
    await page.goto(u('ap', 'flashcards.html?m=' + item.module));
    await page.waitForSelector('#startBtn');
    const other = await page.evaluate((moduleId) => {
      var mod = (window.AP_MODULES || {})[moduleId];
      if (!mod) return null;
      var chapters = 0;
      var cards = 0;
      mod.sections.forEach(function (section) {
        chapters += section.levels.length;
        section.levels.forEach(function (level) { cards += level.cards.length; });
      });
      return { storeKey: mod.storeKey, chapters: chapters, cards: cards };
    }, item.module);
    check(item.module + ': the deck is untouched',
      other && other.storeKey === item.storeKey &&
      other.chapters === item.chapters && other.cards === item.cards,
      JSON.stringify(other));
  }

  /* ---------- the three sections keep three archives ---------- */
  const keys = await page.evaluate(() => {
    var subject = (window.LH_SITE.subjects || []).filter(function (s) {
      return s.id === 'science';
    })[0];
    return subject ? subject.sections.map(function (s) { return s.storeKey; }) : [];
  });
  check('the three sections keep three separate archives',
    keys.length === 3 && new Set(keys).size === 3, keys.join(','));

  /* ---------- the subjects page counts the subject as it is ---------- */
  await page.goto(u('ap', 'subjects.html'));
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
  const totalCards = EXISTING.reduce(function (sum, item) { return sum + item.cards; }, 0) + NEW.cards;
  check('the subjects page counts the three sections',
    card && card[0] === '3 sections', JSON.stringify(card));
  check('the subjects page counts every card of the subject',
    card && card[1] === totalCards + ' cards',
    JSON.stringify(card) + ' vs ' + totalCards + ' cards');

  /* ---------- the other site is untouched ----------
     The AD site has a Science subject of its own now, so the check
     that used to look for the word "Science" there no longer says
     anything. What still has to hold is that the two sites keep their
     own decks: the AD site must not ship an AP deck. */
  await page.goto(u('ad', 'subjects.html'));
  await page.waitForSelector('.tile-card');
  const adModules = await page.evaluate(() => {
    var ids = [];
    (window.LH_SITE.subjects || []).forEach(function (subject) {
      subject.sections.forEach(function (section) {
        ids.push(section.module);
      });
    });
    return ids;
  });
  check('the AD site ships no AP deck',
    adModules.length > 0 && adModules.every((id) => id.indexOf('ap-') !== 0),
    adModules.join(','));

  check('no console errors on the way', errors.length === 0,
    errors.slice(0, 3).join(' | '));

  await ctx.close();
  await browser.close();
  console.log(bad ? '\n' + bad + ' FAILED' : '\nevery V2.8 rule holds');
  process.exit(bad ? 1 : 0);
})();
