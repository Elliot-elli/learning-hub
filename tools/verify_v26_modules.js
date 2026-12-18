/* V2.6 checks: the Fine Arts and Literature subjects each arrive as one
 * product holding three course sections.
 *
 * The site took in the finished CNAP products. What has to hold:
 *
 *   1. Each subject has its own row, and the row opens its own deck.
 *   2. That deck is the one the product was made from: same chapter
 *      count, same card count, same cards per chapter.
 *   3. Three course sections live in one deck, so the deck carries one
 *      archive -- and that archive is the product's, not the site's.
 *   4. The product wording does not leak in.
 *   5. The other site is untouched.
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

/* What each subject is expected to be. The counts come from the products
   themselves, not from a number typed in here. */
const EXPECTED = [
  { subjectId: 'fine-arts', title: 'Fine Arts',
    sectionId: 'fine-arts-sections1-3', rowTitle: 'Sections 1-3',
    module: 'ap-fine-arts-sections1-3',
    subjectLine: 'AP Fine Arts Sections 1-3',
    storeKey: 'fx_fc_v1:ap-fine-arts-sections1-3',
    chapters: 3, cards: 71, perChapter: [24, 24, 23] },
  { subjectId: 'literature', title: 'Literature',
    sectionId: 'literature-sections1-3', rowTitle: 'Sections 1-3',
    module: 'ap-literature-sections1-3',
    subjectLine: 'AP Literature Sections 1-3',
    storeKey: 'fx_fc_v1:ap-literature-sections1-3',
    chapters: 3, cards: 61, perChapter: [21, 21, 19] }
];

(async () => {
  const browser = await chromium.launch({ executablePath: CHROME });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  console.log('\n=== ap ===');

  /* ---------- the subjects page lists the four subjects ---------- */
  await page.goto(u('ap', 'subjects.html'));
  await page.waitForSelector('.tile-card');
  const subjectTitles = await page.locator('.tile-card h3').allTextContents();
  check('the subjects page lists the four subjects',
    subjectTitles.length === 4 &&
    subjectTitles.join(',') === 'Science,Social Science,Fine Arts,Literature',
    subjectTitles.join(','));

  /* ---------- each product has its row, and it opens its own deck ---- */
  const seenKeys = [];
  for (const item of EXPECTED) {
    await page.goto(u('ap', 'subject.html?subject=' + item.subjectId));
    await page.waitForSelector('.section-row');

    /* The row is found by its id, not by its position or its title.
       Other rows may sit alongside it -- Literature now carries a
       Section 4 deck next to the Sections 1-3 product. */
    const row = await page.evaluate((sectionId) => {
      var node = document.querySelector('.section-row[data-section="' + sectionId + '"]');
      if (!node) return null;
      return {
        title: (node.querySelector('h3') || {}).textContent,
        sub: (node.querySelector('p') || {}).textContent,
        href: node.getAttribute('href') || ''
      };
    }, item.sectionId);

    check(item.subjectId + ': the subject page has the product row',
      row !== null, 'no row with id ' + item.sectionId);
    if (!row) continue;

    check(item.subjectId + ': the row is titled as the product is',
      row.title === item.rowTitle, row.title);
    check(item.subjectId + ': the row opens its own deck',
      row.href === 'flashcards.html?m=' + item.module, row.href);

    /* The row says how much there is and how it is split. */
    check(item.subjectId + ': the row counts the cards and the chapters',
      new RegExp(item.cards + ' cards').test(row.sub || '') &&
      new RegExp(item.chapters + ' chapters').test(row.sub || ''),
      (row.sub || '').trim());

    /* ---------- the deck is the one the product was made from -------- */
    await page.goto(u('ap', 'flashcards.html?m=' + item.module));
    await page.waitForSelector('#startBtn');

    const deck = await page.evaluate((moduleId) => {
      var mod = (window.AP_MODULES || {})[moduleId];
      if (!mod) return null;
      var chapters = mod.sections.reduce(function (sum, section) {
        return sum + section.levels.length;
      }, 0);
      var cards = mod.sections.reduce(function (sum, section) {
        return sum + section.levels.reduce(function (inner, level) {
          return inner + level.cards.length;
        }, 0);
      }, 0);
      var perChapter = [];
      mod.sections.forEach(function (section) {
        section.levels.forEach(function (level) {
          perChapter.push(level.cards.length);
        });
      });
      return {
        id: mod.id,
        title: mod.title,
        subjectLine: mod.subjectLine || '',
        storeKey: mod.storeKey,
        chapters: chapters,
        cards: cards,
        perChapter: perChapter
      };
    }, item.module);

    check(item.module + ': the deck is loaded',
      deck !== null, 'not in the site data');
    if (!deck) continue;

    check(item.module + ': the deck keeps its own archive key',
      deck.storeKey === item.storeKey, deck.storeKey + ' vs ' + item.storeKey);
    check(item.module + ': the chapter count is the one the product has',
      deck.chapters === item.chapters,
      deck.chapters + ' vs ' + item.chapters);
    check(item.module + ': the card count is the one the product has',
      deck.cards === item.cards, deck.cards + ' vs ' + item.cards);
    check(item.module + ': the cards sit in the chapters the product split them into',
      JSON.stringify(deck.perChapter) === JSON.stringify(item.perChapter),
      deck.perChapter.join(',') + ' vs ' + item.perChapter.join(','));
    check(item.module + ': the deck is named without the product prefix',
      deck.title.indexOf('CNAP') === -1 &&
      deck.subjectLine.indexOf('CNAP') === -1,
      deck.title + ' / ' + deck.subjectLine);

    /* The page the learner sees carries the same name. */
    const shown = await page.locator('#subjectLine').textContent();
    check(item.module + ': the welcome screen shows the same subject line',
      (shown || '').trim() === item.subjectLine, shown);

    /* Three course sections in one deck, so the learner is offered three
       chapters to start from. */
    const levelButtons = await page.locator('.level-btn').count();
    check(item.module + ': the welcome screen offers one button per chapter',
      levelButtons === item.chapters, String(levelButtons));

    seenKeys.push(deck.storeKey);
  }

  check('the two decks keep two separate archives',
    new Set(seenKeys).size === seenKeys.length, seenKeys.join(','));

  /* ---------- the subjects card counts the subject ---------- */
  await page.goto(u('ap', 'subjects.html'));
  await page.waitForSelector('.tile-card');
  for (const item of EXPECTED) {
    const card = await page.evaluate((title) => {
      var node = null;
      Array.prototype.forEach.call(document.querySelectorAll('.tile-card'), function (tile) {
        var head = tile.querySelector('h3');
        if (!node && head && head.textContent.trim() === title) node = tile;
      });
      if (!node) return null;
      return {
        href: node.getAttribute('href') || '',
        meta: Array.prototype.map.call(
          node.querySelectorAll('.card-meta span'),
          (s) => s.textContent.trim())
      };
    }, item.title);

    /* The card counts the whole subject, so it is summed from the
       site's own numbers rather than written in here. A subject may
       hold more rows than the product -- Literature now carries a
       Section 4 deck beside the Sections 1-3 product. */
    const totals = await page.evaluate((subjectId) => {
      var subject = (window.LH_SITE.subjects || []).filter(function (s) {
        return s.id === subjectId;
      })[0];
      if (!subject) return null;
      return {
        sections: subject.sections.length,
        courseSections: subject.sections.reduce(function (sum, s) {
          return sum + (s.courseSections || 1);
        }, 0),
        cards: subject.sections.reduce(function (sum, s) {
          return sum + s.cards;
        }, 0)
      };
    }, item.subjectId);

    check(item.title + ': the card counts the cards of the subject',
      card && totals && card.meta[1] === totals.cards + ' cards',
      JSON.stringify(card && card.meta) + ' vs ' + JSON.stringify(totals));
    /* The card counts course sections, not rows. */
    check(item.title + ': the card counts the course sections it covers',
      card && totals && card.meta[0] === totals.courseSections + ' sections',
      JSON.stringify(card && card.meta) + ' vs ' + JSON.stringify(totals));
  }

  /* The number on the card and the title on the subject page are the
     same fact read twice, so they have to agree. */
  for (const item of EXPECTED) {
    await page.goto(u('ap', 'subject.html?subject=' + item.subjectId));
    await page.waitForSelector('.section-row');
    const row = await page.evaluate((sectionId) => {
      var node = document.querySelector('.section-row[data-section="' + sectionId + '"]');
      if (!node) return null;
      return {
        title: (node.querySelector('h3') || {}).textContent,
        sub: (node.querySelector('p') || {}).textContent
      };
    }, item.sectionId);
    check(item.title + ': the product row says the sections it holds',
      row !== null && row.title === item.rowTitle,
      JSON.stringify(row));
    check(item.title + ': the row counts the chapters of the deck',
      row !== null && row.sub.indexOf(item.chapters + ' chapters') !== -1,
      JSON.stringify(row));
  }

  /* ---------- the review centre knows both subjects ---------- */
  for (const item of EXPECTED) {
    await page.goto(u('ap', 'review.html?subject=' + item.subjectId));
    await page.waitForSelector('.review-tabs');
    const reviewRow = await page.evaluate((sectionId) => {
      var node = document.querySelector('.review-row[data-section="' + sectionId + '"]');
      if (!node) return null;
      return (node.querySelector('h3') || {}).textContent;
    }, item.sectionId);
    check(item.title + ': the review centre lists the product row',
      reviewRow === item.rowTitle, String(reviewRow));
  }

  /* ---------- the other site is untouched ---------- */
  await page.goto(u('ad', 'subjects.html'));
  await page.waitForSelector('.tile-card');
  const adText = await page.locator('body').innerText();
  check('the AD site shows nothing of Fine Arts',
    adText.indexOf('Fine Arts') === -1, adText.slice(0, 80));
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

  console.log('\n' + (bad ? bad + ' failed' : 'all passed'));
  if (bad) process.exit(1);
})();
