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

/* How many course sections a row title covers. Read from the title, so
   the expectation is not a number typed in twice. */
function sectionsIn(title) {
  const m = /^\s*Sections?\s+(\d+)\s*(?:[-‐‑‒–—―]|\s+to\s+)?\s*(\d+)?\s*$/i.exec(title || '');
  if (!m) return null;
  const first = parseInt(m[1], 10);
  const last = m[2] ? parseInt(m[2], 10) : first;
  return last - first + 1;
}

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

  /* ---------- the courses page lists the four subjects ---------- */
  await page.goto(u('ap', 'courses.html'));
  await page.waitForSelector('.tile-card');
  const courseTitles = await page.locator('.tile-card h3').allTextContents();
  check('the courses page lists the four subjects',
    courseTitles.length === 4 &&
    courseTitles.join(',') === 'Science,Social Science,Fine Arts,Literature',
    courseTitles.join(','));

  /* ---------- each subject has one row, and it opens its own deck ---- */
  const seenKeys = [];
  for (const item of EXPECTED) {
    await page.goto(u('ap', 'subject.html?subject=' + item.subjectId));
    await page.waitForSelector('.section-row');

    const rows = await page.locator('.section-row h3').allTextContents();
    check(item.subjectId + ': the subject page has one row',
      rows.length === 1 && rows[0] === item.rowTitle, rows.join(','));

    const href = await page.locator('.section-row').first().getAttribute('href');
    check(item.subjectId + ': the row opens its own deck',
      href === 'flashcards.html?m=' + item.module, href || '');

    /* The row says how much there is and how it is split. */
    const sub = await page.locator('.section-row p').first().textContent();
    check(item.subjectId + ': the row counts the cards and the chapters',
      new RegExp(item.cards + ' cards').test(sub || '') &&
      new RegExp(item.chapters + ' chapters').test(sub || ''),
      (sub || '').trim());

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

  /* ---------- the courses card counts the subject ---------- */
  await page.goto(u('ap', 'courses.html'));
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

    check(item.title + ': the card counts the cards of the subject',
      card && card.meta[1] === item.cards + ' cards',
      JSON.stringify(card && card.meta));
    /* The card counts course sections, not rows. This subject has one
       row and it covers Sections 1-3, so the card says three. */
    check(item.title + ': the card counts the course sections it covers',
      card && card.meta[0] === sectionsIn(item.rowTitle) + ' sections',
      JSON.stringify(card && card.meta));
  }

  /* The number on the card and the title on the subject page are the
     same fact read twice, so they have to agree. */
  for (const item of EXPECTED) {
    await page.goto(u('ap', 'subject.html?subject=' + item.subjectId));
    await page.waitForSelector('.section-row');
    const rows = await page.evaluate(() =>
      Array.prototype.map.call(document.querySelectorAll('.section-row'),
        (r) => ({
          title: (r.querySelector('h3') || {}).textContent,
          sub: (r.querySelector('p') || {}).textContent
        })));
    check(item.title + ': one row says the sections it holds',
      rows.length === 1 && rows[0].title === item.rowTitle,
      JSON.stringify(rows));
    check(item.title + ': the row counts the chapters of the deck',
      rows.length === 1 && rows[0].sub.indexOf(item.chapters + ' chapters') !== -1,
      JSON.stringify(rows));
  }

  /* ---------- the review centre knows both subjects ---------- */
  for (const item of EXPECTED) {
    await page.goto(u('ap', 'review.html?subject=' + item.subjectId));
    await page.waitForSelector('.review-tabs');
    const reviewRows = await page.locator('.review-row h3').allTextContents();
    check('the review centre lists the subject as one row',
      reviewRows.length === 1 && reviewRows[0] === item.rowTitle,
      reviewRows.join(','));
  }

  /* ---------- the other site is untouched ---------- */
  await page.goto(u('ad', 'courses.html'));
  await page.waitForSelector('.tile-card');
  const adText = await page.locator('body').innerText();
  check('the AD site shows nothing of Fine Arts',
    adText.indexOf('Fine Arts') === -1, adText.slice(0, 80));
  check('the AD site shows nothing of Literature',
    adText.indexOf('Literature') === -1, adText.slice(0, 80));

  check('no console errors on the way', errors.length === 0,
    errors.slice(0, 3).join(' | '));

  await ctx.close();
  await browser.close();

  console.log('\n' + (bad ? bad + ' failed' : 'all passed'));
  if (bad) process.exit(1);
})();
