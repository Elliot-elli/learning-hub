/* V2.2 checks: the three requirements of this iteration.
 *
 *   1. Resume works. Leaving a round and coming back to it keeps the
 *      card trail, so "the previous card" really goes back.
 *   2. The mastered list holds. A term the learner reviewed and got
 *      right ends up in the mastered list, and a mastered term does not
 *      vanish from it. The list is opened by pressing the rectangle,
 *      and the rectangle carries no arrow.
 *   3. One way out. The flashcards page has a single control that
 *      leaves it, the start screen has no clickable levels, and leaving
 *      a round in progress asks first.
 *
 * Every check below is written so that it can fail: the counters are
 * read back from the store and from the page, never from the code that
 * put them there.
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

/* The deck the learner reaches from the subject page. */
const sectionInfo = (page) => page.evaluate(() => {
  var subject = window.LH_SITE.subjects[0];
  var section = subject.sections[0];
  return {
    module: section.module,
    subjectId: subject.id,
    sectionId: section.id,
    storeKey: section.storeKey
  };
});

/* The terms of that deck. The decks are loaded on the game page, not on
   the overview, so this is read there. */
const deckTerms = (page) => page.evaluate(() => {
  var subject = window.LH_SITE.subjects[0];
  var section = subject.sections[0];
  var deck = (window.AP_MODULES || {})[section.module];
  var terms = [];
  deck.sections.forEach(function (chapter) {
    chapter.levels.forEach(function (level) {
      level.cards.forEach(function (card) { terms.push(card.term); });
    });
  });
  return terms;
});

/* Flag a term the way the engine does, so the review store folds it in. */
const flagTerm = (page, storeKey, term, state) => page.evaluate((payload) => {
  var raw = JSON.parse(localStorage.getItem(payload.key) || '{}');
  raw.review = raw.review || {};
  raw.review[payload.term] = { state: payload.state, ts: Math.floor(Date.now() / 1000) };
  localStorage.setItem(payload.key, JSON.stringify(raw));
}, { key: storeKey, term: term, state: state });

/* The review list of a section, split into its three groups. */
const reviewGroups = (page) => page.evaluate(() => {
  var out = { practice: [], learning: [], mastered: [], open: null, after: null, marker: null };
  var map = { 'Needs practice': 'practice', 'Still learning': 'learning' };
  document.querySelectorAll('.review-group').forEach(function (g) {
    var t = g.querySelector('.review-group-title');
    var key = t ? map[t.textContent.trim()] : null;
    if (!key) return;
    g.querySelectorAll('.review-term-text').forEach(function (n) { out[key].push(n.textContent); });
  });
  var det = document.querySelector('.review-mastered');
  if (det) {
    out.open = det.open;
    det.querySelectorAll('.review-term-text').forEach(function (n) { out.mastered.push(n.textContent); });
    var summary = det.querySelector('summary');
    var cs = getComputedStyle(summary, '::after');
    out.after = cs.content;
    out.marker = getComputedStyle(summary, '::marker').content;
    out.rect = (function () {
      var b = summary.getBoundingClientRect();
      return { w: Math.round(b.width), h: Math.round(b.height) };
    })();
  }
  return out;
});

(async () => {
  const browser = await chromium.launch({ executablePath: CHROME });

  for (const site of ['ap', 'ad']) {
    console.log('\n=== ' + site + ' ===');
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

    /* The deck is read from a page that has the site data loaded. */
    await page.goto(u(site, 'index.html'));
    await page.waitForSelector('.stat-tile');
    const deck = await sectionInfo(page);
    const gameUrl = u(site, 'flashcards.html?m=' + deck.module);
    /* ================= 3. one way out ================= */
    await page.goto(gameUrl);
    await page.waitForSelector('#startBtn');

    check(site + ': the engine exit button is not on the page',
      (await page.locator('#levelsExitBtn').count()) === 0);

    /* One control leaves the page. Every other control either moves
       between the views inside the game or does the work of the round;
       a second link off the page would be a second way out. */
    const backControls = await page.evaluate(() => {
      var out = [];
      document.querySelectorAll('a[href]').forEach(function (el) {
        var box = el.getBoundingClientRect();
        if (box.width === 0 && box.height === 0) return;
        out.push((el.id ? '#' + el.id : '') + '.' + String(el.className || ''));
      });
      return out;
    });
    check(site + ': the page has one link off it',
      backControls.length === 1 && /game-back/.test(backControls[0]),
      backControls.join(' | '));

    const arrowCount = await page.evaluate(() => {
      var n = 0;
      document.querySelectorAll('a, button').forEach(function (el) {
        var box = el.getBoundingClientRect();
        if (box.width === 0 && box.height === 0) return;
        var svg = el.querySelector('svg');
        if (svg && /M15 5l-7 7 7 7/.test(svg.innerHTML)) n += 1;
      });
      return n;
    });
    check(site + ': there is one arrow on the page', arrowCount === 1, 'arrows=' + arrowCount);

    /* The start screen says where the learner is, and offers no other
       way off the page: the trail is plain text. */
    const crumbLinks = await page.locator('#gameCrumbs a').count();
    const crumbText = await page.locator('#gameCrumbs span').allTextContents();
    check(site + ': the start screen has no clickable level in its trail',
      crumbLinks === 0, 'links=' + crumbLinks);
    check(site + ': the start screen still says where the learner is',
      crumbText.filter((t) => t.trim() && t.trim() !== '/').length === 3,
      crumbText.join('/'));

    /* The card area is not a control on the start screen. */
    check(site + ': the start screen shows no card to click',
      (await page.locator('#welcomeView #flashcard').count()) === 0);

    /* ================= 1. resume and the previous card ================= */
    await page.locator('#startBtn').click();
    await page.waitForSelector('.level-btn');
    await page.locator('.level-btn').first().click();
    await page.waitForSelector('#flashcard');
    await page.waitForFunction(() =>
      document.querySelector('#gameView').classList.contains('active'));
    await page.waitForTimeout(400);

    /* The first card is what we come back to. */
    const firstFront = (await page.locator('#frontText').textContent() || '').trim();
    await page.locator('#flashcard').click();
    await page.waitForTimeout(900);
    await page.locator('.state-btn.know').click();
    /* A card answered "I know" moves on by itself. The card trail grows
       a moment later, and the previous card control wakes up when it
       does -- so wait for the control, not for a fixed delay. */
    await page.waitForFunction((before) => {
      var el = document.getElementById('frontText');
      return el && el.textContent.trim() !== before;
    }, firstFront, { timeout: 8000 });
    await page.waitForFunction(() => {
      var btn = document.getElementById('prevBtn');
      return btn && !btn.disabled;
    }, null, { timeout: 8000 });
    const secondFront = (await page.locator('#frontText').textContent() || '').trim();
    check(site + ': the round moved on to the next card',
      !!secondFront && secondFront !== firstFront, secondFront.slice(0, 40));

    /* Leaving the page asks first, and the round is kept. */
    await page.locator('.game-back').click();
    await page.waitForTimeout(500);
    const dialogOpen = await page.evaluate(() => {
      var mask = document.getElementById('exitMask');
      return !!(mask && !mask.hidden && getComputedStyle(mask).display !== 'none');
    });
    check(site + ': leaving a round in progress asks first', dialogOpen);

    if (dialogOpen) {
      const stillHere = await page.evaluate(() =>
        document.querySelector('#gameView').classList.contains('active'));
      check(site + ': the question keeps the learner in the round', stillHere);

      await page.locator('#exitCancelBtn').click();
      await page.waitForTimeout(300);
      const dialogClosed = await page.evaluate(() => {
        var mask = document.getElementById('exitMask');
        return !!(mask && mask.hidden);
      });
      check(site + ': the question can be declined', dialogClosed);

      /* Now leave for real. */
      await page.locator('.game-back').click();
      await page.waitForTimeout(300);
      await page.locator('#exitConfirmBtn').click();
    }
    await page.waitForSelector('.section-row', { timeout: 8000 });
    check(site + ': the way out lands on the subject page',
      /subject=/.test(page.url()), page.url());

    const saved = await page.evaluate((key) => {
      var raw = JSON.parse(localStorage.getItem(key) || '{}');
      var chapter = Object.keys(raw.progress || {})[0];
      return chapter ? raw.progress[chapter] : null;
    }, deck.storeKey);
    check(site + ': the round is kept, with the card trail in it',
      !!saved && Array.isArray(saved.remaining) && saved.remaining.length > 0 &&
      Array.isArray(saved.trail) && saved.trail.length >= 2,
      JSON.stringify(saved && { remaining: saved.remaining, trail: saved.trail && saved.trail.length }));

    /* Come back and resume. */
    await page.goto(gameUrl);
    await page.waitForSelector('#startBtn');
    await page.locator('#startBtn').click();
    await page.waitForSelector('.level-btn');
    check(site + ': the chapter offers to resume',
      (await page.locator('.level-resume').count()) === 1);
    await page.locator('.level-btn').first().click();
    await page.waitForSelector('#flashcard');
    await page.waitForTimeout(900);

    const resumedFront = (await page.locator('#frontText').textContent() || '').trim();
    check(site + ': the resumed round is on the card it stopped at',
      resumedFront === secondFront, resumedFront.slice(0, 40));

    const prevDisabled = await page.locator('#prevBtn').isDisabled();
    check(site + ': the previous card control is live after a resume',
      prevDisabled === false, 'disabled=' + prevDisabled);

    const knownAfterResume = await page.locator('#knownText').textContent();
    check(site + ': the known count survives the resume', knownAfterResume === '1',
      'known=' + knownAfterResume);

    if (!prevDisabled) {
      await page.locator('#prevBtn').click();
      await page.waitForTimeout(1000);
      const backFront = (await page.locator('#frontText').textContent() || '').trim();
      check(site + ': the previous card really goes back',
        backFront === firstFront, backFront.slice(0, 40) + ' vs ' + firstFront.slice(0, 40));
    }

    /* ================= 2. the mastered list ================= */
    const terms = await deckTerms(page);
    const term = terms[0];
    const other = terms[1];
    await page.goto(u(site, 'index.html'));
    await page.waitForSelector('.stat-tile');
    await flagTerm(page, deck.storeKey, term, 'unknown');
    await flagTerm(page, deck.storeKey, other, 'uncertain');

    const listUrl = u(site, 'review.html?subject=' + deck.subjectId +
      '&section=' + deck.sectionId);
    await page.goto(listUrl);
    await page.waitForSelector('#site-main *');
    await page.waitForTimeout(400);
    let groups = await reviewGroups(page);
    check(site + ': a flagged term waits for practice',
      groups.practice.indexOf(term) !== -1, JSON.stringify(groups.practice));
    check(site + ': nothing is mastered yet, so there is no mastered list',
      groups.open === null && groups.mastered.length === 0,
      JSON.stringify({ open: groups.open, mastered: groups.mastered }));

    /* Review the term and get it right. */
    await page.goto(u(site, 'review-session.html?subject=' + deck.subjectId +
      '&section=' + deck.sectionId));
    await page.waitForSelector('#rsStage *');
    await page.waitForTimeout(300);
    for (let i = 0; i < 6; i += 1) {
      const reveal = page.locator('#rsReveal');
      if (await reveal.count()) {
        await reveal.click();
        await page.waitForTimeout(250);
      }
      const got = page.locator('.rs-got');
      if (!(await got.count())) break;
      await got.click();
      await page.waitForTimeout(400);
    }
    const roundDone = await page.locator('.rs-done').count();
    check(site + ': the round finishes', roundDone === 1);

    /* The round is over, so its snapshot is gone. A snapshot left behind
       would give the next round the same round id, and the answers of
       two rounds would be counted as one. */
    const snapshotLeft = await page.evaluate(() => {
      var out = [];
      for (var i = 0; i < sessionStorage.length; i += 1) {
        var key = sessionStorage.key(i);
        if (key && key.indexOf('lh-session:') === 0) out.push(key);
      }
      return out;
    });
    check(site + ': the finished round leaves no snapshot behind',
      snapshotLeft.length === 0, snapshotLeft.join(','));

    await page.goto(listUrl);
    await page.waitForSelector('#site-main *');
    await page.waitForTimeout(400);
    groups = await reviewGroups(page);
    check(site + ': the reviewed term is in the mastered list',
      groups.mastered.indexOf(term) !== -1, JSON.stringify(groups.mastered));
    /* Being on the list is not enough on its own: the record itself has
       to say the term is mastered. Otherwise a term that merely carries
       a stamp would pass the list check while still sitting in the
       practice queue. */
    const record = await page.evaluate((name) => {
      var hit = null;
      window.LH_REVIEW.all().forEach(function (r) {
        if (r.term === name) hit = r;
      });
      return hit ? {
        status: hit.status,
        masteredAt: hit.masteredAt || 0,
        reviewCount: hit.reviewCount
      } : null;
    }, term);
    check(site + ': the reviewed term is recorded as mastered',
      !!record && record.status === 'mastered' && record.masteredAt > 0,
      JSON.stringify(record));
    check(site + ': the reviewed term is not left in the queue',
      groups.practice.indexOf(term) === -1 && groups.learning.indexOf(term) === -1,
      JSON.stringify({ p: groups.practice, l: groups.learning }));
    check(site + ': the mastered list starts folded', groups.open === false,
      'open=' + groups.open);

    /* The rectangle opens and closes the list, and carries no arrow. */
    const hasMasteredGroup = (await page.locator('.review-mastered > summary').count()) === 1;
    check(site + ': the mastered list has its rectangle', hasMasteredGroup);
    if (hasMasteredGroup) {
      const summary = page.locator('.review-mastered > summary');
      await summary.click();
      await page.waitForTimeout(300);
      const opened = await page.evaluate(() =>
        document.querySelector('.review-mastered').open);
      check(site + ': pressing the rectangle opens the mastered list', opened === true);

      const arrowless = await page.evaluate(() => {
        var s = document.querySelector('.review-mastered > summary');
        var after = getComputedStyle(s, '::after').content;
        var marker = getComputedStyle(s, '::marker').content;
        return { after: after, marker: marker };
      });
      check(site + ': the mastered list carries no arrow',
        (arrowless.after === 'none' || arrowless.after === 'normal') &&
        (arrowless.marker === 'none' || arrowless.marker === 'normal' || arrowless.marker === '""'),
        JSON.stringify(arrowless));

      const toggle = await page.evaluate(() => {
        var el = document.querySelector('.review-mastered-toggle');
        if (!el) return '';
        return getComputedStyle(el, '::after').content || '';
      });
      check(site + ': the rectangle says it can be pressed',
        /show|hide/i.test(toggle || ''), 'toggle=' + toggle);

      await summary.click();
      await page.waitForTimeout(300);
      const closed = await page.evaluate(() =>
        document.querySelector('.review-mastered').open);
      check(site + ': pressing the rectangle closes it again', closed === false);
    }

    /* A mastered term that is flagged again stays in the mastered
       list: it is the learner's record of what they have mastered. */
    await page.goto(u(site, 'index.html'));
    await page.waitForSelector('.stat-tile');
    await flagTerm(page, deck.storeKey, term, 'unknown');
    await page.goto(listUrl);
    await page.waitForSelector('#site-main *');
    await page.waitForTimeout(400);
    groups = await reviewGroups(page);
    check(site + ': a mastered term does not vanish when it is flagged again',
      groups.mastered.indexOf(term) !== -1, JSON.stringify(groups.mastered));

    /* A term in the mastered list can still be reviewed. */
    await page.goto(u(site, 'review-session.html?subject=' + deck.subjectId +
      '&section=' + deck.sectionId + '&term=' + encodeURIComponent(term)));
    await page.waitForSelector('#rsStage *');
    await page.waitForTimeout(400);
    const prompt = (await page.locator('.rs-prompt').textContent() || '').trim();
    check(site + ': a mastered term can be opened for review',
      prompt === term, 'prompt=' + prompt);

    check(site + ': no console errors on the way', errors.length === 0,
      errors.slice(0, 3).join(' | '));

    await ctx.close();
  }

  await browser.close();
  console.log(bad ? '\n' + bad + ' FAILED' : '\nevery V2.2 rule holds');
  process.exit(bad ? 1 : 0);
})();
