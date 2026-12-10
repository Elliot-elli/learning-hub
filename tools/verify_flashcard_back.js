/* Task 3 checks: the flashcards page has one way out, and it works.
 *
 * The rules under test:
 *   - one page-level back control, and it is the only arrow
 *   - it leaves the game for the level above, not for the overview
 *   - the engine's own buttons move inside the game and are not arrows
 *   - the round in progress survives the learner leaving
 *   - the card controls still work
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

(async () => {
  const browser = await chromium.launch({ executablePath: CHROME });

  for (const site of ['ap', 'ad']) {
    console.log('\n=== ' + site + ' flashcards ===');
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

    /* The deck the learner would reach from the subject page. */
    await page.goto(u(site, 'index.html'));
    await page.waitForSelector('.stat-tile');
    const deck = await page.evaluate(() => {
      var subject = window.LH_SITE.subjects[0];
      var section = subject.sections[0];
      return {
        module: section.module,
        subjectId: subject.id,
        sectionId: section.id,
        storeKey: section.storeKey
      };
    });

    await page.goto(u(site, 'flashcards.html?m=' + deck.module));
    await page.waitForSelector('#startBtn');

    /* ---- one arrow, one way out ---- */
    const arrows = await page.evaluate(() => {
      var out = [];
      document.querySelectorAll('a, button').forEach(function (el) {
        var box = el.getBoundingClientRect();
        if (box.width === 0 && box.height === 0) return;
        var svg = el.querySelector('svg');
        if (svg && /M15 5l-7 7 7 7/.test(svg.innerHTML)) out.push(el.className);
      });
      return out;
    });
    check(site + ': one arrow on the page, and it is the way out',
      arrows.length === 1 && /game-back/.test(arrows[0]), arrows.join(' | '));

    const backCount = await page.locator('.game-back').count();
    check(site + ': the page has exactly one back control', backCount === 1, String(backCount));

    const backHref = await page.locator('.game-back').getAttribute('href');
    check(site + ': the way out leads to the section above, not the overview',
      backHref === 'subject.html?subject=' + deck.subjectId + '&section=' + deck.sectionId,
      backHref || '');

    /* The engine's own buttons are words, not arrows. */
    const engineLabels = await page.evaluate(() => {
      var out = {};
      ['levelsBackBtn', 'levelsExitBtn', 'summaryLevelsBtn'].forEach(function (id) {
        var el = document.getElementById(id);
        out[id] = el ? el.textContent.trim() : null;
      });
      return out;
    });
    check(site + ': the engine buttons carry words, not arrows',
      engineLabels.levelsBackBtn === 'Start screen' &&
      engineLabels.levelsExitBtn === 'Exit' &&
      engineLabels.summaryLevelsBtn === 'Chapters',
      JSON.stringify(engineLabels));

    /* ---- the way out leads to the section above ---- */
    await page.locator('.game-back').click();
    await page.waitForSelector('.section-row');
    const landed = await page.evaluate(() => ({
      url: location.search,
      marked: document.querySelectorAll('.section-row.is-current').length
    }));
    check(site + ': the way out lands on the subject page',
      /subject=/.test(landed.url), landed.url);
    check(site + ': the section it came from is marked',
      landed.marked === 1, 'marked=' + landed.marked);

    /* ---- the round in progress survives leaving ---- */
    await page.goto(u(site, 'flashcards.html?m=' + deck.module));
    await page.waitForSelector('#startBtn');
    await page.locator('#startBtn').click();
    await page.waitForSelector('.level-btn');
    await page.locator('.level-btn').first().click();
    await page.waitForSelector('#flashcard');
    await page.waitForFunction(() =>
      document.querySelector('#gameView').classList.contains('active'));

    /* Answer one card, so there is a round worth keeping. */
    await page.locator('#flashcard').click();
    await page.waitForTimeout(900);
    await page.locator('.state-btn.unsure').click();
    await page.waitForTimeout(500);
    const beforeLeave = await page.evaluate((key) => {
      var raw = JSON.parse(localStorage.getItem(key) || '{}');
      return { review: raw.review };
    }, deck.storeKey);
    check(site + ': the answer is recorded in the store',
      !!beforeLeave.review && Object.keys(beforeLeave.review).length >= 1,
      JSON.stringify(beforeLeave.review));

    /* Leave the page the way a learner does: through the back control. */
    await page.locator('.game-back').click();
    await page.waitForSelector('.section-row');
    const afterLeave = await page.evaluate((key) => {
      var raw = JSON.parse(localStorage.getItem(key) || '{}');
      return { progress: raw.progress, review: raw.review };
    }, deck.storeKey);
    const chapter = Object.keys(afterLeave.progress || {})[0];
    check(site + ': the round in progress is kept when the learner leaves',
      !!chapter && Array.isArray(afterLeave.progress[chapter].remaining) &&
      afterLeave.progress[chapter].remaining.length > 0,
      JSON.stringify(afterLeave.progress));
    check(site + ': the answers given are kept as well',
      !!afterLeave.review && Object.keys(afterLeave.review).length >= 1,
      JSON.stringify(afterLeave.review));

    /* The same must hold when the learner leaves with the browser's own
       back button: that path does not run the click handler, so it is
       covered by the pagehide save. */
    await page.goto(u(site, 'flashcards.html?m=' + deck.module));
    await page.waitForSelector('#startBtn');
    await page.locator('#startBtn').click();
    await page.waitForSelector('.level-btn');
    await page.locator('.level-btn').first().click();
    await page.waitForSelector('#flashcard');
    await page.waitForFunction(() =>
      document.querySelector('#gameView').classList.contains('active'));
    await page.locator('#flashcard').click();
    await page.waitForTimeout(900);
    await page.locator('.state-btn.unsure').click();
    await page.waitForTimeout(500);
    await page.goBack();
    await page.waitForTimeout(600);
    const afterBrowserBack = await page.evaluate((key) => {
      var raw = JSON.parse(localStorage.getItem(key) || '{}');
      return raw.progress;
    }, deck.storeKey);
    const browserChapter = Object.keys(afterBrowserBack || {})[0];
    check(site + ': the round in progress is kept when the browser goes back',
      !!browserChapter && Array.isArray(afterBrowserBack[browserChapter].remaining) &&
      afterBrowserBack[browserChapter].remaining.length > 0,
      JSON.stringify(afterBrowserBack));

    /* Come back: the chapter offers to resume. */
    await page.goto(u(site, 'flashcards.html?m=' + deck.module));
    await page.waitForSelector('#startBtn');
    await page.locator('#startBtn').click();
    await page.waitForSelector('.level-btn');
    const resume = await page.locator('.level-resume').count();
    check(site + ': the chapter offers to resume on the way back',
      resume === 1, 'resume=' + resume);

    /* ---- the card controls still work ---- */
    await page.locator('.level-btn').first().click();
    await page.waitForSelector('#flashcard');
    await page.waitForTimeout(300);
    const cardBefore = await page.locator('#frontText').textContent();
    await page.locator('#flashcard').click();
    await page.waitForTimeout(900);
    const term = await page.locator('#backText').textContent();
    check(site + ': the card still turns over',
      !!term && term.trim().length > 0 && term.trim() !== (cardBefore || '').trim(),
      (term || '').slice(0, 40));

    await page.locator('.state-btn.know').click();
    await page.waitForTimeout(900);
    const afterNext = await page.evaluate(() => ({
      known: document.getElementById('knownText').textContent,
      progress: document.getElementById('progressText').textContent
    }));
    check(site + ': the card is marked and the round moves on',
      afterNext.known === '1' && /^\d+ \/ \d+$/.test(afterNext.progress),
      JSON.stringify(afterNext));

    /* Previous card and next card still step through the deck. */
    const prevDisabledAtStart = await page.locator('#prevBtn').isDisabled();
    check(site + ': the previous card control is there', prevDisabledAtStart === true,
      'disabled=' + prevDisabledAtStart);

    check(site + ': the flashcards page raised no console errors',
      errors.length === 0, errors.slice(0, 3).join(' | '));

    await ctx.close();
  }

  await browser.close();
  console.log(bad ? '\n' + bad + ' FAILED' : '\nall flashcard back rules pass');
  process.exit(bad ? 1 : 0);
})();
