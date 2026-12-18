/* V2.3 checks: the interface carries the meaning, the words do not.
 *
 * Two rules, and both are about the same thing: the page should work
 * without a sentence explaining it.
 *
 *   1. A subject entry names the subject and stops there. The sentence
 *      that used to describe what the subject covers ("Animal behaviour,
 *      ecology and classification.") repeated what the name already
 *      said, so it is gone.
 *   2. A subject entry is the whole capsule. There is no separate arrow
 *      button to aim at: the card is the link, and pressing any part of
 *      it -- the name, the figures, the empty corner beside them --
 *      opens the subject.
 *
 * The same rule is applied to the overview rows, to the section rows and
 * to the rows of the review centre: a row that is a link carries no
 * arrow of its own.
 *
 * Every check reads the page back. Nothing here looks at the source of
 * the code that wrote it.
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

/* The arrow that used to sit beside a name, in every shape it took. */
const ARROW_SELECTORS = '.icon-cta, .cta-icon, .tile-arrow, .row-arrow';

(async () => {
  const browser = await chromium.launch({ executablePath: CHROME });

  for (const site of ['ap', 'ad']) {
    console.log('\n=== ' + site + ' ===');
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

    const subjects = await (async () => {
      await page.goto(u(site, 'index.html'));
      await page.waitForSelector('.stat-tile');
      return page.evaluate(() => (window.LH_SITE.subjects || []).map((s) => ({
        id: s.id,
        title: s.title,
        description: s.description || ''
      })));
    })();

    /* ---------- the overview ---------- */
    const subjectRows = await page.locator('.subject-row').count();
    check(site + ': the overview lists every subject',
      subjectRows === subjects.length, 'rows=' + subjectRows + ' subjects=' + subjects.length);
    check(site + ': the overview carries no arrow button',
      (await page.locator(ARROW_SELECTORS).count()) === 0,
      String(await page.locator(ARROW_SELECTORS).count()));

    const overviewRow = await page.evaluate(() => {
      const row = document.querySelector('.subject-row');
      if (!row) return null;
      return {
        tag: row.tagName,
        href: row.getAttribute('href') || '',
        innerLinks: row.querySelectorAll('a').length
      };
    });
    check(site + ': the overview subject row is the link itself',
      overviewRow && overviewRow.tag === 'A' && overviewRow.innerLinks === 0 &&
      /subject=/.test(overviewRow.href),
      JSON.stringify(overviewRow));

    /* The figures are the part of the row that is not the name, so
       they are the part that proves the row as a whole is the target. */
    await page.locator('.subject-row .subject-sub').first().click({ position: { x: 3, y: 3 } });
    await page.waitForURL(/subject=/, { timeout: 8000 }).catch(() => {});
    check(site + ': the overview row opens the subject from its figures',
      /subject=/.test(page.url()), page.url());

    /* ---------- the subjects page ---------- */
    await page.goto(u(site, 'subjects.html'));
    await page.waitForSelector('.tile-card');

    check(site + ': the subjects page carries no arrow button',
      (await page.locator(ARROW_SELECTORS).count()) === 0,
      String(await page.locator(ARROW_SELECTORS).count()));

    const cards = await page.evaluate(() => {
      const out = [];
      document.querySelectorAll('.tile-card').forEach((card) => {
        out.push({
          tag: card.tagName,
          href: card.getAttribute('href') || '',
          innerLinks: card.querySelectorAll('a').length,
          paragraphs: card.querySelectorAll('p').length,
          title: (card.querySelector('h3') || {}).textContent || '',
          figures: Array.prototype.map.call(
            card.querySelectorAll('.card-meta span'),
            (s) => s.textContent.trim()),
          text: card.innerText
        });
      });
      return out;
    });

    check(site + ': every subject card is a link to its subject page',
      cards.length === subjects.length && cards.every((c) =>
        c.tag === 'A' && c.innerLinks === 0 && /subject=/.test(c.href)),
      JSON.stringify(cards.map((c) => ({ tag: c.tag, href: c.href }))));

    check(site + ': no subject card carries a description paragraph',
      cards.every((c) => c.paragraphs === 0),
      JSON.stringify(cards.map((c) => c.paragraphs)));

    /* The description is still in the site's own data, so this can be
       asked directly: is the sentence on the card or not? */
    const described = cards.filter((c, i) => subjects[i] && subjects[i].description &&
      c.text.indexOf(subjects[i].description) !== -1);
    check(site + ': the sentence describing the subject is not on the card',
      described.length === 0,
      described.map((c) => c.text.replace(/\n/g, ' | ')).join(' // '));

    /* A card says the name and the figures. Anything else is a
       sentence that was not asked for, so the whole text of the card
       has to be exactly those two things and nothing more. */
    const said = cards.every((c, i) => {
      const name = subjects[i] ? subjects[i].title : '';
      const expected = [name].concat(c.figures).join('\n');
      return c.title === name && c.text.trim() === expected &&
        c.figures.length === 3 &&
        /^\d+ sections?$/.test(c.figures[0]) &&
        /^\d+ cards$/.test(c.figures[1]) &&
        /^\d+ cleared$/.test(c.figures[2]);
    });
    check(site + ': the subject card says the name and the figures only',
      said, JSON.stringify(cards.map((c) => ({ title: c.title, figures: c.figures }))));

    /* The figures are the part of the card that is not the name, so
       pressing them proves the card as a whole is the target. */
    await page.locator('.tile-card .card-meta').first().click({ position: { x: 3, y: 3 } });
    await page.waitForURL(/subject=/, { timeout: 8000 }).catch(() => {});
    check(site + ': the subject card opens the subject from its figures',
      /subject=/.test(page.url()), page.url());

    /* ---------- the subject page ---------- */
    await page.waitForSelector('.section-row');
    check(site + ': the subject page carries no arrow button',
      (await page.locator(ARROW_SELECTORS).count()) === 0,
      String(await page.locator(ARROW_SELECTORS).count()));

    const sectionRow = await page.evaluate(() => {
      const row = document.querySelector('.section-row');
      if (!row) return null;
      return {
        tag: row.tagName,
        href: row.getAttribute('href') || '',
        innerLinks: row.querySelectorAll('a').length
      };
    });
    check(site + ': the section row is the link itself',
      sectionRow && sectionRow.tag === 'A' && sectionRow.innerLinks === 0 &&
      /flashcards\.html\?m=/.test(sectionRow.href),
      JSON.stringify(sectionRow));

    /* The figures under the section title are not the title, so
       pressing them is the same proof on this page. */
    await page.locator('.section-row p').first().click({ position: { x: 3, y: 3 } });
    await page.waitForURL(/flashcards\.html/, { timeout: 8000 }).catch(() => {});
    check(site + ': the section row opens the deck from its figures',
      /flashcards\.html/.test(page.url()), page.url());

    /* ---------- the review centre ---------- */
    await page.goto(u(site, 'review.html'));
    await page.waitForSelector('.review-tabs');
    check(site + ': the review centre carries no arrow button',
      (await page.locator(ARROW_SELECTORS).count()) === 0,
      String(await page.locator(ARROW_SELECTORS).count()));

    const reviewRow = await page.evaluate(() => {
      const row = document.querySelector('.review-row');
      if (!row) return null;
      return { tag: row.tagName, innerLinks: row.querySelectorAll('a').length };
    });
    check(site + ': the review row is the link itself',
      reviewRow && reviewRow.tag === 'A' && reviewRow.innerLinks === 0,
      JSON.stringify(reviewRow));

    check(site + ': no console errors on the way', errors.length === 0,
      errors.slice(0, 3).join(' | '));

    await ctx.close();
  }

  await browser.close();
  console.log(bad ? '\n' + bad + ' FAILED' : '\nevery V2.3 rule holds');
  process.exit(bad ? 1 : 0);
})();
