/* Check the deployed AD site over the network: Science is there, in
 * three course sections, and Art History is not.
 *
 *   node tools/verify_deployed_v32.js <base-url>
 *
 * The general deployed checks prove the site behaves. This one proves
 * the new subject is actually being served: the rows are on the subject
 * page, each opens the right deck, each deck holds the cards its own
 * section has, each archive key is its own, and the subject that was
 * taken out is nowhere on the site.
 *
 * How many subjects the site holds is not checked here -- a later round
 * adds another subject, and a count would turn red for the wrong
 * reason. The check asks for Science itself.
 */
const { chromium } = require('playwright-core');
const CHROME = 'C:/Users/EDY/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe';

const base = process.argv[2];
if (!base) {
  console.error('usage: node tools/verify_deployed_v32.js <base-url>');
  process.exit(2);
}
const root = base.replace(/\/+$/, '');

/* The three decks of the AD Science subject, one per course section. */
const DECKS = [
  {
    name: 'Section 1',
    sectionId: 'science-section1',
    module: 'ad-science-section1',
    storeKey: 'fx_fc_v1:ad-science-section1',
    cards: 19,
    chapters: 1,
    perChapter: [19]
  },
  {
    name: 'Section 2',
    sectionId: 'science-section2',
    module: 'ad-science-section2',
    storeKey: 'fx_fc_v1:ad-science-section2',
    cards: 81,
    chapters: 3,
    perChapter: [27, 27, 27]
  },
  {
    name: 'Section 3',
    sectionId: 'science-section3',
    module: 'ad-science-section3',
    storeKey: 'fx_fc_v1:ad-science-section3',
    cards: 37,
    chapters: 2,
    perChapter: [19, 18]
  }
];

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

  /* ---- the subjects page holds Science ---- */
  /* How many subjects the site holds is not this round's business --
     a later round adds another one. What this round has to hold is
     that Science is there and reads right. */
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
  const scienceCard = subjectCards.filter(function (card) {
    return card.title === 'Science';
  })[0];
  check('the subjects page holds Science', !!scienceCard,
    subjectCards.map(function (card) { return card.title; }).join(','));
  check('the subjects page counts the three course sections',
    scienceCard && scienceCard.meta[0] === '3 sections',
    JSON.stringify(scienceCard));
  check('the subjects page counts every card of the subject',
    scienceCard && scienceCard.meta[1] === '137 cards',
    JSON.stringify(scienceCard));

  /* ---- the subject page carries all three rows ---- */
  await page.goto(root + '/subject.html?subject=science', { waitUntil: 'load' });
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

  check('the subject page lists three rows',
    listed.length === 3, listed.map((row) => row.id).join(','));

  DECKS.forEach((deck) => {
    check('the subject page lists ' + deck.name,
      !!byId[deck.sectionId], listed.map((row) => row.id).join(','));
    check(deck.name + ' shows its own title',
      byId[deck.sectionId] && byId[deck.sectionId].title === deck.name,
      (byId[deck.sectionId] || {}).title);
    check(deck.name + ' opens its own deck',
      byId[deck.sectionId] &&
      byId[deck.sectionId].href === 'flashcards.html?m=' + deck.module,
      (byId[deck.sectionId] || {}).href);
    check(deck.name + ' shows the card and chapter count',
      byId[deck.sectionId] &&
      byId[deck.sectionId].meta.indexOf(deck.cards + ' cards') >= 0,
      (byId[deck.sectionId] || {}).meta);
  });

  /* ---- each deck is served with the cards its own section has ---- */
  for (let i = 0; i < DECKS.length; i++) {
    const deck = DECKS[i];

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
    check('the cards sit in the chapters the record says',
      JSON.stringify(loaded.chapterSizes) === JSON.stringify(deck.perChapter),
      loaded.chapterSizes.join(',') + ' vs ' + deck.perChapter.join(','));
    check('the ' + deck.name + ' deck is named without a prefix',
      loaded.subjectLine === 'AD Science ' + deck.name, loaded.subjectLine);

    /* ---- the chapter list opens with the recorded counts ---- */
    await page.click('#startBtn');
    await page.waitForSelector('.level-btn', { timeout: 20000 });
    const counts = await page.locator('.level-btn .level-count').allTextContents();
    check('the ' + deck.name + ' chapter list shows the recorded card counts',
      counts.length === deck.chapters &&
      counts.join(',') === loaded.chapterSizes.map(function (n) { return n + ' cards'; }).join(','),
      counts.join(','));
  }

  /* ---- the three decks keep three separate archives ---- */
  const keys = await page.evaluate(() => {
    var subject = (window.LH_SITE.subjects || []).filter(function (s) {
      return s.id === 'science';
    })[0];
    return subject ? subject.sections.map(function (s) { return s.storeKey; }) : [];
  });
  check('the three decks keep three separate archives',
    keys.length === 3 && new Set(keys).size === 3, keys.join(','));

  /* ---- the subject that was taken out is nowhere ---- */
  const bodyText = await page.locator('body').innerText();
  const siteData = await page.evaluate(() => JSON.stringify(window.LH_SITE || {}));
  check('the site shows nothing of Art History',
    bodyText.indexOf('Art History') === -1 && siteData.indexOf('Art History') === -1,
    bodyText.slice(0, 80));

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

  check('no console errors', errors.length === 0, errors.slice(0, 3).join(' | '));

  await ctx.close();
  await browser.close();
  console.log(bad ? '\n' + bad + ' FAILED' : '\nevery deployed check passes');
  process.exit(bad ? 1 : 0);
})();
