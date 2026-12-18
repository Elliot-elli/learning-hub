/* Browser checks for the two independent Learning Hub sites.
 *
 * Covers what static checks cannot: the navigation chain, the sidebar
 * hierarchy, the back control, breadcrumbs, browser back and forward,
 * scroll position restoration and the LocalStorage archive.
 *
 * Run with:  node tools/verify_browser.js
 */

const { chromium } = require('playwright-core');
const path = require('path');
const fs = require('fs');

const CHROME = 'C:/Users/EDY/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe';
const DIST = path.resolve(__dirname, '..', 'site');

let passed = 0;
let failed = 0;
const failures = [];

function check(name, ok, detail) {
  if (ok) {
    passed += 1;
    console.log('  ok   ' + name);
  } else {
    failed += 1;
    failures.push(name + (detail ? ' -- ' + detail : ''));
    console.log('  FAIL ' + name + (detail ? ' -- ' + detail : ''));
  }
}

function siteUrl(site, file) {
  const target = path.join(DIST, site, file || 'index.html');
  return 'file:///' + target.replace(/\\/g, '/');
}

/* Reads the visible text of the breadcrumb trail. */
async function crumbText(page) {
  return (await page.locator('#head-top .crumb-link, #head-top .crumb-current').allTextContents())
    .map((t) => t.trim()).filter(Boolean);
}

/* True when the control shows no text of its own. */
async function hasNoText(page, selector) {
  const node = page.locator(selector).first();
  if ((await node.count()) === 0) return null;
  const text = (await node.textContent() || '').trim();
  const label = await node.getAttribute('aria-label');
  return text === '' && !!label;
}

async function testSite(browser, site, expectedSubjects) {
  console.log('\n=== ' + site + ' ===');

  const context = await browser.newContext({ viewport: { width: 1440, height: 950 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  /* ---- the site opens straight onto its own overview ---- */
  await page.goto(siteUrl(site));
  await page.waitForSelector('.stat-tile');

  const title = await page.title();
  check(site + ': opens on its own overview', /Learning Hub/.test(title), title);
  check(site + ': no programme picker on the landing page',
    (await page.locator('.tile-card').count()) === 0);

  /* ---- the sidebar holds the three top level pages ---- */
  const navLabels = (await page.locator('#site-nav .nav-item').allTextContents())
    .map((t) => t.trim().split('\n')[0]);
  check(site + ': sidebar shows Overview, Subjects and Review',
    navLabels.length === 3 &&
    navLabels[0] === 'Overview' && navLabels[1] === 'Subjects' &&
    navLabels[2] === 'Review', navLabels.join(','));

  const bodyText = await page.locator('body').innerText();
  check(site + ': no Assignments entry', !/Assignments/.test(bodyText));
  check(site + ': no Reports entry', !/Reports/.test(bodyText));
  check(site + ': no Settings entry', !/Settings/.test(bodyText));
  check(site + ': no Inbox entry', !/Inbox/.test(bodyText));

  /* ---- Overview is a top level page: no way back out of it ---- */
  check(site + ': the overview has no back control',
    (await page.locator('.back-icon').count()) === 0);
  check(site + ': the overview has no breadcrumb trail',
    (await crumbText(page)).length === 0);

  const activeOnOverview = await page.locator('#site-nav .nav-item.is-active')
    .allTextContents();
  check(site + ': Overview is selected on the overview',
    activeOnOverview.length === 1 && activeOnOverview[0].startsWith('Overview'),
    activeOnOverview.join(','));

  /* ---- the subject row on the overview is the way in too ----
     No arrow to aim at, and the row itself is the link. */
  check(site + ': the overview subject row has no arrow button',
    (await page.locator('.subject-row .icon-cta').count()) === 0);
  check(site + ': the overview subject row is itself the link',
    (await page.locator('.subject-row a').count()) === 0 &&
    (await page.locator('.subject-row').first().evaluate((n) => n.tagName)) === 'A');

  /* ---- the performance panel holds the whole picture ----
     One panel: the site at the top, each subject below it. The
     separate cards-by-subject panel is gone. */
  const panelHeads = await page.locator('.panel-head h2').allTextContents();
  check(site + ': one performance panel, and no separate cards panel',
    panelHeads.filter((h) => h === 'Performance').length === 1 &&
    panelHeads.indexOf('Cards by subject') === -1,
    panelHeads.join(' | '));

  const overallPct = await page.locator('.perf-read strong').textContent();
  const overallFigures = await page.locator('.perf-figures').textContent();
  check(site + ': the overall figure counts completed cards over total cards',
    /^\d+%$/.test((overallPct || '').trim()) &&
    /of\s+\d+\s+cards completed/i.test(overallFigures || ''),
    (overallPct || '').trim() + ' | ' + (overallFigures || '').trim());

  /* The numbers come from the records the game writes. */
  const perfRows = await page.evaluate(() => {
    return Array.prototype.map.call(
      document.querySelectorAll('.perf-row'), function (row) {
        return {
          name: (row.querySelector('.perf-name') || {}).textContent || '',
          counts: (row.querySelector('.perf-counts') || {}).textContent || '',
          pct: (row.querySelector('.perf-pct') || {}).textContent || ''
        };
      });
  });
  check(site + ': every subject has a row of its own',
    perfRows.length === expectedSubjects.length &&
    expectedSubjects.every((t, i) => perfRows[i] && perfRows[i].name === t),
    perfRows.map((r) => r.name).join(','));
  check(site + ': every subject shows completed, total and a share',
    perfRows.every((r) => /^\d+\s*\/\s*\d+\s+cards$/.test(r.counts) && /^\d+%$/.test(r.pct)),
    JSON.stringify(perfRows));

  /* ---- no unfinished activity types are offered ---- */
  check(site + ': no Quiz entry', !/\bQuiz\b/.test(bodyText));
  check(site + ': no Matching entry', !/\bMatching\b/.test(bodyText));
  check(site + ': no MCQ entry', !/\bMCQ\b/.test(bodyText));
  check(site + ': no Planned badge', !/Planned/.test(bodyText));

  /* ---- Subjects is a top level page of its own ---- */
  await page.locator('#site-nav a', { hasText: 'Subjects' }).click();
  await page.waitForSelector('.tile-card');
  const subjectTitles = await page.locator('.tile-card h3').allTextContents();
  check(site + ': subjects page lists this site\'s subjects',
    subjectTitles.length === expectedSubjects.length &&
    expectedSubjects.every((s) => subjectTitles.includes(s)),
    subjectTitles.join(','));

  /* Picking Subjects from the sidebar makes Subjects the first level of
     that interface, so it must not offer a route back to Overview. */
  check(site + ': the subjects page has no back control',
    (await page.locator('.back-icon').count()) === 0);
  check(site + ': the subjects page breadcrumb does not mention Overview',
    !(await crumbText(page)).includes('Overview'),
    (await crumbText(page)).join('/'));
  check(site + ': the subjects page has no trail at all',
    (await crumbText(page)).length === 0);

  const activeOnSubjects = await page.locator('#site-nav .nav-item.is-active')
    .allTextContents();
  check(site + ': Subjects is selected on the subjects page',
    activeOnSubjects.length === 1 && activeOnSubjects[0].startsWith('Subjects'),
    activeOnSubjects.join(','));

  /* ---- the subject card is the way in ----
     The card carries the name and the figures and nothing else: no
     sentence describing what the subject is about, and no separate
     arrow to aim at. The whole card is the link. */
  check(site + ': the subject card has no description paragraph',
    (await page.locator('.tile-card p').count()) === 0);
  check(site + ': the subject card has no arrow button',
    (await page.locator('.tile-card .icon-cta, .tile-card .tile-arrow').count()) === 0);
  check(site + ': the subject card is itself the link',
    (await page.locator('.tile-card a').count()) === 0 &&
    (await page.locator('.tile-card').first().evaluate((n) => n.tagName)) === 'A');

  /* ---- subject page: it sits under Subjects ---- */
  await page.locator('.tile-card').first().click();
  await page.waitForSelector('.section-row');
  const subjectCrumb = await crumbText(page);
  check(site + ': subject page breadcrumb reads Subjects / subject',
    subjectCrumb.length === 2 && subjectCrumb[0] === 'Subjects',
    subjectCrumb.join('/'));
  check(site + ': subject page has a back control',
    (await page.locator('.back-icon').count()) === 1);

  /* The back control is a shape, not a word. */
  check(site + ': the back control shows no text',
    (await hasNoText(page, '.back-icon')) === true);
  check(site + ': the back control points at Subjects',
    (await page.locator('.back-icon').getAttribute('href')) === 'subjects.html');

  const activeOnSubject = await page.locator('#site-nav .nav-item.is-active')
    .allTextContents();
  check(site + ': Subjects stays selected on the subject page',
    activeOnSubject.length === 1 && activeOnSubject[0].startsWith('Subjects'),
    activeOnSubject.join(','));

  const sectionHref = await page.locator('.section-row').first().getAttribute('href');
  check(site + ': a section links straight to flashcards',
    /^flashcards\.html\?m=/.test(sectionHref || ''), sectionHref || '');

  /* The section row is the way in as well: no arrow to aim at, and
     the row itself is the link. */
  check(site + ': the section row has no arrow button',
    (await page.locator('.section-row .icon-cta').count()) === 0);
  check(site + ': the section row is itself the link',
    (await page.locator('.section-row a').count()) === 0 &&
    (await page.locator('.section-row').first().evaluate((n) => n.tagName)) === 'A');

  /* ---- the flashcards page opens with a way back ---- */
  await page.locator('.section-row').first().click();
  await page.waitForSelector('#startBtn');
  /* The start screen carries the deck's own title and nothing above
     it: a path line above the title says where the learner is, but the
     one control that leaves the page is the floating arrow. */
  const crumbs = await page.locator('#gameCrumbs').count();
  check(site + ': the start screen has no path line above the title',
    crumbs === 0, 'crumbs=' + crumbs);
  const aboveTitle = await page.evaluate(() => {
    var h1 = document.querySelector('#welcomeView h1');
    if (!h1) return -1;
    var box = h1.getBoundingClientRect();
    var hits = [];
    document.querySelectorAll('#welcomeView *').forEach(function (el) {
      if (el === h1 || h1.contains(el) || el.contains(h1)) return;
      var b = el.getBoundingClientRect();
      if (b.width === 0 && b.height === 0) return;
      if (b.bottom <= box.top + 1 && b.top >= 0) hits.push(el.className || el.tagName);
    });
    return hits.length;
  });
  check(site + ': nothing is printed above the Flashcards title',
    aboveTitle === 0, 'elements=' + aboveTitle);
  check(site + ': the flashcards page has a back control',
    (await page.locator('.game-back').count()) === 1);
  check(site + ': the flashcards back control shows no text',
    (await hasNoText(page, '.game-back')) === true);
  check(site + ': the flashcards back control points at the subject',
    /^subject\.html\?subject=/.test(
      (await page.locator('.game-back').getAttribute('href')) || ''));

  /* ---- the game itself still works ---- */
  await page.locator('#startBtn').click();
  await page.waitForSelector('.level-btn');
  const chapters = await page.locator('.level-btn').count();
  check(site + ': the deck opens its chapter list', chapters > 0, 'chapters=' + chapters);

  /* The engine's own button moves between the views inside the game, so
     it carries a word rather than an arrow. An arrow on this page means
     one thing only, and that is leaving the page. */
  const engineLabels = await page.evaluate(() => {
    var out = {};
    ['levelsBackBtn', 'levelsExitBtn', 'summaryLevelsBtn'].forEach(function (id) {
      var el = document.getElementById(id);
      out[id] = el ? el.textContent.trim() : null;
    });
    return out;
  });
  check(site + ': the engine button carries a word, not an arrow',
    engineLabels.summaryLevelsBtn === 'Chapters',
    JSON.stringify(engineLabels));
  /* There is one way out of the page, and the engine's own exit button
     would have been a second one. */
  check(site + ': the engine exit button is not on the page',
    engineLabels.levelsExitBtn === null, JSON.stringify(engineLabels));
  /* The chapter list sits next to the floating control, so a second way
     back from it would compete with the one control that is meant to
     be it. */
  check(site + ': the chapter list has no way back of its own',
    engineLabels.levelsBackBtn === null, JSON.stringify(engineLabels));

  /* One arrow on the page, and it is the way out. */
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
  check(site + ': one arrow on the page, and it is the way out', arrowCount === 1,
    'arrows=' + arrowCount);

  /* The floating control sits in the corner of the chapter list, so
     nothing may cover it -- a covered control cannot be clicked.

     The hit test has to run while the chapter list is the view on
     screen: the engine cross-fades between views, and a test that
     fires during the fade measures the wrong layer. */
  await page.waitForFunction(() =>
    document.querySelector('#levelsView').classList.contains('active'));
  await page.waitForTimeout(300);
  const engineHit = await page.evaluate(() => {
    var btn = document.querySelector('.game-back');
    var box = btn.getBoundingClientRect();
    var hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
    return hit !== null && btn.contains(hit);
  });
  check(site + ': the way out is reachable on the chapter list', engineHit);

  /* The same check on the game screen, where the floating control is
     the only way out. */
  await page.locator('.level-btn').first().click();
  await page.waitForSelector('#flashcard');
  await page.waitForFunction(() =>
    document.querySelector('#gameView').classList.contains('active'));
  await page.waitForTimeout(500);
  const backHit = await page.evaluate(() => {
    var btn = document.querySelector('.game-back');
    var box = btn.getBoundingClientRect();
    var hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
    return hit !== null && btn.contains(hit);
  });
  check(site + ': the way out is reachable on the game screen', backHit);

  /* A view that is not on screen must not leave a faded layer behind. */
  const faded = await page.evaluate(() => {
    var hidden = [];
    document.querySelectorAll('.view:not(.active)').forEach(function (v) {
      if (getComputedStyle(v).visibility !== 'hidden') hidden.push(v.id);
    });
    return hidden;
  });
  check(site + ': views that are switched away leave nothing on screen',
    faded.length === 0, faded.join(','));

  /* Leaving a round asks first, and declining keeps the learner in it. */
  await page.locator('.game-back').click();
  await page.waitForTimeout(300);
  const asked = await page.evaluate(() => {
    var mask = document.getElementById('exitMask');
    return !!(mask && !mask.hidden);
  });
  check(site + ': leaving a round in progress asks first', asked);
  await page.locator('#exitCancelBtn').click();
  await page.waitForTimeout(300);
  check(site + ': declining the question keeps the round',
    await page.evaluate(() =>
      document.querySelector('#gameView').classList.contains('active')));

  /* Leaving for real lands on the deck's own level above the round --
     the chapter list, still on the flashcards page. Jumping out to the
     subject page would skip a level. */
  await page.locator('.game-back').click();
  await page.waitForTimeout(300);
  await page.locator('#exitConfirmBtn').click();
  await page.waitForSelector('.level-btn', { timeout: 8000 }).catch(() => {});
  const afterLeave = await page.evaluate(() => ({
    url: location.pathname + location.search,
    levelsActive: !!(document.querySelector('#levelsView') &&
      document.querySelector('#levelsView').classList.contains('active'))
  }));
  check(site + ': leaving a round stays on the flashcards page',
    /flashcards\.html/.test(afterLeave.url), afterLeave.url);
  check(site + ': leaving a round lands on the chapter list',
    afterLeave.levelsActive === true, JSON.stringify(afterLeave));

  /* And the way out of the chapter list leads to the subject page. */
  await page.locator('.game-back').click();
  await page.waitForSelector('.section-row', { timeout: 8000 }).catch(() => {});
  check(site + ': the way out leads back to the subject page',
    /subject=/.test(page.url()), page.url());

  /* Back into the game, to check that a card still renders. */
  const gameModule = await page.evaluate(() =>
    window.LH_SITE.subjects[0].sections[0].module);
  await page.goto(siteUrl(site, 'flashcards.html?m=' + gameModule));
  await page.waitForSelector('#startBtn');
  await page.locator('#startBtn').click();
  await page.waitForSelector('.level-btn');
  await page.locator('.level-btn').first().click();
  await page.waitForSelector('#flashcard');
  const front = await page.locator('#frontText').textContent();
  check(site + ': a card renders', !!(front && front.trim().length), (front || '').slice(0, 40));

  /* The flashcard keeps its original orientation: the meaning on the
     front, the term on the back. The engine writes the two into
     different faces, so both are read after a flip.

     The check resolves the two faces against the deck data: the front
     must be some card's definition and the back must be that same
     card's term. Comparing the two strings to each other would pass
     even if the faces swapped roles. */
  const gameDefinition = (await page.locator('#frontText').textContent() || '').trim();
  await page.locator('#flashcard').click();
  await page.waitForTimeout(800);
  const gameTerm = (await page.locator('#backText').textContent() || '').trim();
  const gameFaces = await page.evaluate((faces) => {
    var mod = window.AP_MODULES || {};
    var s = window.LH_SITE.subjects[0].sections[0];
    var deck = mod[s.module];
    var cards = [];
    deck.sections.forEach(function (c) {
      c.levels.forEach(function (l) { cards = cards.concat(l.cards); });
    });
    var match = cards.filter(function (card) {
      return card.definition === faces.definition;
    });
    return { hits: match.length, term: match.length ? match[0].term : null };
  }, { definition: gameDefinition, term: gameTerm });
  check(site + ': the flashcard shows the meaning first and the term on the back',
    gameFaces.hits === 1 && gameFaces.term === gameTerm,
    gameDefinition.slice(0, 30) + ' | ' + gameTerm.slice(0, 30));
  await page.locator('#flashcard').click();
  await page.waitForTimeout(800);

  /* ---- the archive is written under the expected key ---- */
  await page.locator('#flashcard').click();
  await page.waitForTimeout(150);
  await page.locator('.state-btn.know').click();
  await page.waitForTimeout(200);
  const keys = await page.evaluate(() => Object.keys(localStorage));
  const expectedPrefix = 'fx_fc_v1:' + site;
  check(site + ': progress is stored under the site\'s own key',
    keys.some((k) => k.startsWith(expectedPrefix)), keys.join(','));

  /* ---- browser back returns to the subject page ---- */
  await page.goBack();
  await page.waitForSelector('.section-row');
  check(site + ': browser back returns to the subject page',
    (await page.locator('.section-row').count()) > 0);

  /* ---- the round in progress is kept when the learner leaves ----
     The round is written to the store as it goes, so leaving the page
     costs nothing. The check reads the store the way the site does.

     A card answered with "I know" is not flagged for review -- the
     engine only sends the uncertain and the unknown ones there -- so
     the count of cards done is read from the progress record itself. */
  const keptRound = await page.evaluate((s) => {
    var key = window.LH_SITE.subjects[0].sections[0].storeKey;
    var raw = JSON.parse(localStorage.getItem(key) || '{}');
    var chapter = Object.keys(raw.progress || {})[0];
    return {
      chapter: chapter,
      remaining: chapter ? raw.progress[chapter].remaining : null,
      known: chapter ? raw.progress[chapter].known : 0,
      review: Object.keys(raw.review || {}).length
    };
  }, site);
  check(site + ': the round in progress is kept when the learner leaves',
    !!keptRound.chapter && Array.isArray(keptRound.remaining) &&
    keptRound.remaining.length > 0, JSON.stringify(keptRound));
  check(site + ': the cards already answered are counted in the kept round',
    keptRound.known >= 1, 'known=' + keptRound.known);

  /* ---- the way out leads to the section above ---- */
  await page.goForward();
  await page.waitForSelector('#startBtn');
  const backTarget = await page.locator('.game-back').getAttribute('href');
  const expectedTarget = await page.evaluate(() => {
    var subject = window.LH_SITE.subjects[0];
    var section = subject.sections[0];
    return 'subject.html?subject=' + subject.id + '&section=' + section.id;
  });
  check(site + ': the way out leads to the section above, not the overview',
    backTarget === expectedTarget, backTarget + ' vs ' + expectedTarget);

  await page.locator('.game-back').click();
  await page.waitForSelector('.section-row');
  const markedSection = await page.locator('.section-row.is-current').count();
  check(site + ': the section it came from is marked on the way back',
    markedSection === 1, 'marked=' + markedSection);

  /* ---- browser forward returns to the game ---- */
  await page.goBack();
  await page.waitForSelector('#startBtn');
  check(site + ': browser forward returns to the flashcards page',
    (await page.locator('#startBtn').count()) === 1);

  /* ---- the back control on the subject page leads to subjects ---- */
  await page.goBack();
  await page.waitForSelector('.section-row');
  await page.locator('.back-icon').click();
  await page.waitForSelector('.tile-card');
  check(site + ': the back control leads to the subjects page',
    (await page.locator('.tile-card').count()) > 0);
  check(site + ': the subjects page still offers no way back',
    (await page.locator('.back-icon').count()) === 0);

  /* ---- scroll position is restored on the way back ----
     The shipped lists are short, so the check uses a short viewport:
     the real page then overflows and the scroll offset is genuine.
     Nothing is injected, so the page that comes back is the same one
     that was left. */
  const tall = await browser.newContext({ viewport: { width: 1440, height: 220 } });
  const tallPage = await tall.newPage();
  await tallPage.goto(siteUrl(site, 'subject.html?subject=' +
    (site === 'ap' ? 'social-science' : 'science')));
  await tallPage.waitForSelector('.section-row');

  const maxScroll = await tallPage.evaluate(() =>
    document.documentElement.scrollHeight - document.documentElement.clientHeight);
  check(site + ': the scroll check runs on a page that can scroll',
    maxScroll > 20, 'maxScroll=' + maxScroll);

  await tallPage.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await tallPage.waitForTimeout(150);
  const scrolled = await tallPage.evaluate(() => window.scrollY);
  check(site + ': the list was scrolled before leaving', scrolled > 0, 'scrollY=' + scrolled);

  /* The page saves the offset at the moment the link is followed, so
     the offset to compare with is the one from that moment. The click
     may bring the row into view first -- it does when the row is
     taller than what is left of the viewport -- so the row is brought
     into view here and the offset is read after that. */
  const row = tallPage.locator('.section-row').first();
  await row.scrollIntoViewIfNeeded();
  await tallPage.waitForTimeout(150);
  const before = await tallPage.evaluate(() => window.scrollY);
  await row.click();
  await tallPage.waitForSelector('#startBtn');

  /* What the page wrote down is the thing that has to come back. */
  const saved = await tallPage.evaluate(() => {
    var key = Object.keys(sessionStorage).find(function (k) {
      return k.indexOf('lh-scroll:') === 0;
    });
    return key ? sessionStorage.getItem(key) : null;
  });
  check(site + ': the offset was written down when the link was followed',
    saved !== null && Math.abs(Number(saved) - before) <= 2,
    'saved=' + saved + ' before=' + before);

  await tallPage.goBack();
  await tallPage.waitForSelector('.section-row');
  await tallPage.waitForTimeout(300);
  const after = await tallPage.evaluate(() => window.scrollY);
  check(site + ': returning to a section list keeps the scroll position',
    Math.abs(after - before) <= 2, 'before=' + before + ' after=' + after);
  await tall.close();

  /* ---- the review centre is a page of its own ----
     The review path is checked separately, in testReview(). */

  check(site + ': no console errors', errors.length === 0, errors.slice(0, 3).join(' | '));

  await context.close();
}

/* The review path: Review -> Subject -> Section -> Review list -> Session.
 *
 * The checks follow the rules the review centre has to keep:
 *
 *   - Review is its own entry, and it is not inside the flashcards.
 *   - Only the terms a learner flagged while learning are in the queue.
 *   - One term is one record, however often it is flagged.
 *   - The list is grouped by state, and the counts match the list.
 *   - A session reveals the answer before a result can be given, saves
 *     the result before moving on, and cannot be submitted twice.
 *   - Every level goes back to its parent, the browser back button
 *     walks the same path, and a deep link survives a reload.
 */
async function testReview(browser, site, subjectIds) {
  console.log('\n=== ' + site + ' review centre ===');

  const context = await browser.newContext({ viewport: { width: 1440, height: 950 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  await page.goto(siteUrl(site, 'review.html'));
  await page.waitForSelector('.review-tabs');

  /* The decks, and the terms in them, come from the site's own
     configuration, so the same checks run on both sites. */
  const decks = await page.evaluate(() => {
    var out = [];
    (window.LH_SITE.subjects || []).forEach(function (subject) {
      (subject.sections || []).forEach(function (section) {
        var deck = (window.AP_MODULES || {})[section.module] || {};
        var terms = [];
        (deck.sections || []).forEach(function (chapter) {
          (chapter.levels || []).forEach(function (level) {
            (level.cards || []).forEach(function (card) { terms.push(card.term); });
          });
        });
        out.push({
          subjectId: subject.id,
          subjectTitle: subject.title,
          sectionId: section.id,
          sectionTitle: section.title,
          module: section.module,
          storeKey: section.storeKey,
          terms: terms
        });
      });
    });
    return out;
  });

  const deckA = decks[0];
  const unsureTerm = deckA.terms[0];
  const unknownTerm = deckA.terms[1];
  const learnedTerm = deckA.terms[2];
  const untouchedTerm = deckA.terms[3];

  /* ---- the review page is its own entry ---- */
  check(site + ': the review page shows the subjects as tabs',
    (await page.locator('.review-tab').count()) === subjectIds.length,
    String(await page.locator('.review-tab').count()));

  /* The review rows are links in their own right, so they carry no
     arrow to aim at either. */
  check(site + ': the review section row has no arrow',
    (await page.locator('.review-row .row-arrow').count()) === 0);
  check(site + ': the subject tabs are laid out in a row',
    await page.evaluate(() => {
      var tabs = Array.prototype.slice.call(document.querySelectorAll('.review-tab'));
      if (tabs.length < 2) return true;
      var first = tabs[0].getBoundingClientRect();
      var second = tabs[1].getBoundingClientRect();
      /* Side by side: the second tab starts near where the first ends. */
      return second.left >= first.right - 2 && Math.abs(second.top - first.top) < 4;
    }));
  check(site + ': the review home has a way back to the overview',
    (await page.locator('.back-icon').getAttribute('href')) === 'index.html');

  const activeOnReview = await page.locator('#site-nav .nav-item.is-active')
    .allTextContents();
  check(site + ': Review is selected on the review page',
    activeOnReview.length === 1 && activeOnReview[0].startsWith('Review'),
    activeOnReview.join(','));

  /* ---- an empty review queue says so, and says nothing more ---- */
  check(site + ': an empty review queue shows a plain empty state',
    (await page.locator('.empty strong').allTextContents()).join('') === 'All clear');

  /* ---- only the flagged terms enter the queue ---- */
  await page.evaluate((payload) => {
    localStorage.setItem(payload.key, JSON.stringify({
      v: 1,
      cleared: {},
      review: payload.review,
      mastered: payload.mastered,
      progress: {}
    }));
  }, {
    key: 'fx_fc_v1:' + deckA.module,
    review: {
      [unsureTerm]: { state: 'uncertain', ts: 1700000000 },
      [unknownTerm]: { state: 'unknown', ts: 1700000001 }
    },
    mastered: { [learnedTerm]: { ts: 1700000002 } }
  });

  /* The badge counts messages the learner has not opened yet. The
     review centre is where they are opened, so the badge belongs to
     the other pages and is gone once the review centre has been
     visited.

     The readings are taken on a second page in the same browser
     context. It shares the stored records with this one, but it is
     not the review centre, so it shows the badge as it stands. */
  const peek = await context.newPage();

  await peek.goto(siteUrl(site, 'index.html'));
  await peek.waitForSelector('.stat-tile');
  const badgeWaiting = await peek.locator('#site-nav .nav-badge').allTextContents();
  check(site + ': the badge counts the messages still waiting',
    badgeWaiting.length === 1 && badgeWaiting[0] === '2', badgeWaiting.join(','));

  await page.reload();
  await page.waitForSelector('.review-tabs');

  const badge = await page.locator('#site-nav .nav-badge').allTextContents();
  check(site + ': the badge is gone once the messages have been read',
    badge.length === 0, badge.join(','));

  /* Reading them once is enough. The badge does not come back on a
     later page, and it does not come back after a reload either. */
  await peek.goto(siteUrl(site, 'index.html'));
  await peek.waitForSelector('.stat-tile');
  const badgeAfterRead = await peek.locator('#site-nav .nav-badge').allTextContents();
  check(site + ': the badge does not come back once it has been read',
    badgeAfterRead.length === 0, badgeAfterRead.join(','));

  /* ---- clicking the entry reads the messages ---- */

  /* A fresh flag, so there is a message waiting to be read. The term is
     different from the one flagged later, so the two counts stay apart. */
  await page.evaluate((payload) => {
    var raw = JSON.parse(localStorage.getItem(payload.key));
    raw.review[payload.term] = { state: 'unknown', ts: 1700000777 };
    localStorage.setItem(payload.key, JSON.stringify(raw));
  }, { key: 'fx_fc_v1:' + deckA.module, term: unknownTerm });

  await peek.goto(siteUrl(site, 'index.html'));
  await peek.waitForSelector('.stat-tile');
  const badgeToClick = await peek.locator('#site-nav .nav-badge').allTextContents();
  check(site + ': a fresh message puts the badge back on the page',
    badgeToClick.length === 1 && badgeToClick[0] === '1', badgeToClick.join(','));

  /* Clicking the entry takes the badge off the page at once, and marks
     the messages read.

     Both are read around the same click: the badge before the handler
     takes it off, the read state after the handler has written it. A
     reading taken after the move would prove nothing -- the review
     centre reads the messages when it opens, so a build whose click
     does nothing would still pass. */
  await peek.evaluate(() => {
    sessionStorage.removeItem('__badgeBefore');
    sessionStorage.removeItem('__notifyAfter');
    document.addEventListener('click', function (event) {
      var link = event.target.closest('#site-nav a');
      if (!link) return;
      var badge = link.querySelector('.nav-badge');
      /* Capture runs before the handler on the link takes the badge off. */
      sessionStorage.setItem('__badgeBefore', badge ? badge.textContent : '');
    }, true);
    document.addEventListener('click', function (event) {
      var link = event.target.closest('#site-nav a');
      if (!link) return;
      /* The bubble on the document runs after the handler on the link. */
      sessionStorage.setItem('__notifyAfter',
        localStorage.getItem('lh_notify_v1:' + window.LH_SITE.id) || '');
    });
  });
  /* The read state is cleared first, so a build that never writes it
     cannot pass on a record left over from an earlier step. */
  await peek.evaluate(() => {
    localStorage.removeItem('lh_notify_v1:' + window.LH_SITE.id);
  });

  await peek.locator('#site-nav a', { hasText: 'Review' }).click();
  const seen = await peek.evaluate(() => ({
    badge: sessionStorage.getItem('__badgeBefore'),
    notify: sessionStorage.getItem('__notifyAfter')
  }));
  check(site + ': the badge is on the page until the entry is clicked',
    seen.badge === '1', JSON.stringify(seen));
  check(site + ': clicking the entry marks the messages read',
    !!seen.notify && /reported/.test(seen.notify), JSON.stringify(seen));

  const rowCount = await page.locator('.row-count').allTextContents();
  check(site + ': the section shows how many words are in its list',
    rowCount.length === 1 && rowCount[0] === '03', rowCount.join(','));

  /* The default subject is the one with something waiting. */
  const activeTab = await page.locator('.review-tab.is-active .review-tab-name')
    .allTextContents();
  check(site + ': the subject with terms waiting is picked first',
    activeTab.length === 1 && activeTab[0] === deckA.subjectTitle,
    activeTab.join(','));

  /* ---- picking a subject shows its sections ----
     The subject to pick has to be a different one from the subject the
     words were marked in: the empty state only shows for a subject with
     nothing waiting. The tab is picked by its own attribute, because a
     name that is part of another name ("Science" inside "Social
     Science") would match two tabs. */
  const otherSubject = await page.evaluate((activeId) => {
    var subjects = (window.LH_SITE.subjects || []).filter(function (subject) {
      return subject.id !== activeId;
    });
    return subjects.length ? subjects[0].id : null;
  }, deckA.subjectId);

  if (otherSubject) {
    await page.locator('.review-tab[data-subject="' + otherSubject + '"]').click();
    await page.waitForTimeout(200);
    check(site + ': picking a subject keeps the page in the review path',
      !/flashcards/.test(page.url()), page.url());
    check(site + ': a subject with nothing waiting shows the empty state',
      (await page.locator('.empty').count()) === 1);
    await page.goBack();
    await page.waitForTimeout(200);
  }

  /* ---- the review list of a section ---- */
  await page.locator('.review-row').first().click();
  await page.waitForSelector('.review-group');

  /* The list is split by what has been done with a word, not by how
     well it went: the words that are still to be looked at, and the
     ones the learner has been through. */
  const groups = await page.locator('.review-group-title').allTextContents();
  check(site + ': the list is split into reviewed and not yet reviewed',
    groups.join('|') === 'Not yet reviewed|Reviewed', groups.join('|'));

  const unreviewed = await page.locator('.review-group').nth(0)
    .locator('.review-term-text').allTextContents();
  const reviewed = await page.locator('.review-group').nth(1)
    .locator('.review-term-text').allTextContents();

  check(site + ': a term that was flagged but never reviewed waits',
    unreviewed.includes(unknownTerm) && unreviewed.includes(unsureTerm),
    unreviewed.join(','));
  check(site + ': a term that was already learned is in the reviewed list',
    reviewed.join(',') === learnedTerm, reviewed.join(','));
  check(site + ': a term that was never flagged is not in the list',
    !unreviewed.includes(untouchedTerm) && !reviewed.includes(untouchedTerm));

  /* Every word says whether it has been reviewed and how it went. */
  const labels = await page.locator('.review-term-label').allTextContents();
  check(site + ': a word that is not reviewed yet says so',
    labels.filter((t) => /To review/.test(t)).length === 2, labels.join('|'));
  check(site + ': a word that has been reviewed says so',
    labels.filter((t) => /Reviewed/.test(t)).length === 1, labels.join('|'));

  /* The way back from a section goes to the subject, not to the cards. */
  check(site + ': the review list goes back to its subject',
    /subject=/.test(await page.locator('.back-icon').getAttribute('href')) &&
    !/flashcards/.test(await page.locator('.back-icon').getAttribute('href')));

  /* ---- one term is one record ---- */
  await page.evaluate((payload) => {
    var raw = JSON.parse(localStorage.getItem(payload.key));
    raw.review[payload.term] = { state: 'unknown', ts: 1700000900 };
    localStorage.setItem(payload.key, JSON.stringify(raw));
  }, { key: 'fx_fc_v1:' + deckA.module, term: unsureTerm });

  /* A term flagged again is a new message, so it counts again -- and
     only that one. The other term was read when the review centre was
     opened, so it stays out of the count.

     The count is read on the other page, before this one is reloaded:
     reloading the review centre reads the new message again and takes
     it off the count before it could be seen. */
  await peek.goto(siteUrl(site, 'index.html'));
  await peek.waitForSelector('.stat-tile');
  const badgeAfter = await peek.locator('#site-nav .nav-badge').allTextContents();
  check(site + ': a term flagged again counts as one new message',
    badgeAfter.length === 1 && badgeAfter[0] === '1', badgeAfter.join(','));

  await page.reload();
  await page.waitForSelector('.review-group');

  const afterReflag = await page.locator('.review-term-text').allTextContents();
  const duplicates = afterReflag.filter((t, i) => afterReflag.indexOf(t) !== i);
  check(site + ': flagging a term again does not add a second record',
    duplicates.length === 0, duplicates.join(','));

  /* ---- a session ---- */
  await page.locator('.review-start').click();
  await page.waitForSelector('.rs-prompt');

  check(site + ': a result cannot be given before the answer is revealed',
    (await page.locator('.rs-results').count()) === 0);
  /* The answer must be hidden, not merely absent from the text. */
  check(site + ': the answer is hidden before it is asked for',
    (await page.locator('.rs-answer-text').count()) === 0 ||
    !(await page.locator('.rs-answer-text').first().isVisible()));
  check(site + ': the session shows how far along the round is',
    /^\d{2} \/ \d{2}$/.test((await page.locator('#rsProgress').textContent()) || ''),
    await page.locator('#rsProgress').textContent());

  await page.locator('#rsReveal').click();
  await page.waitForSelector('.rs-results');
  check(site + ': the answer is shown once it has been asked for',
    ((await page.locator('.rs-answer-text').textContent()) || '').length > 0);
  /* Visibility, not just text: a hidden element still answers
     textContent, so the text check alone cannot see a broken reveal. */
  check(site + ': the answer is actually visible after the reveal',
    await page.locator('.rs-answer-text').first().isVisible());

  /* The review card follows the iteration spec: the term on the front,
     the meaning revealed on request. That is the opposite way round
     from the flashcard game, which keeps its meaning-first face.

     The check resolves both faces against the deck data: the prompt
     must be a card's term and the answer must be that same card's
     definition. Comparing the two strings to each other would pass
     even if they swapped roles. */
  const prompt = await page.locator('.rs-prompt').textContent();
  const revealed = await page.locator('.rs-answer-text').textContent();
  const sessionFaces = await page.evaluate((faces) => {
    var mod = window.AP_MODULES || {};
    var s = window.LH_SITE.subjects[0].sections[0];
    var deck = mod[s.module];
    var cards = [];
    deck.sections.forEach(function (c) {
      c.levels.forEach(function (l) { cards = cards.concat(l.cards); });
    });
    var match = cards.filter(function (card) { return card.term === faces.prompt; });
    return { hits: match.length, definition: match.length ? match[0].definition : null };
  }, { prompt: (prompt || '').trim(), revealed: (revealed || '').trim() });
  check(site + ': the review card shows the term and reveals the meaning',
    sessionFaces.hits === 1 && sessionFaces.definition === (revealed || '').trim(),
    (prompt || '').slice(0, 30) + ' | ' + (revealed || '').slice(0, 30));

  /* Two clicks in a row must not carry on into the next card. */
  const termBefore = await page.locator('.rs-prompt').textContent();
  await page.locator('.rs-unsure').click();
  await page.locator('.rs-unsure').click({ force: true }).catch(() => {});
  await page.waitForTimeout(250);
  const progressAfterDouble = await page.locator('#rsProgress').textContent();
  check(site + ': a second click does not submit the same card twice',
    progressAfterDouble === '02 / 02', progressAfterDouble);
  check(site + ': the round moved on to the next term',
    (await page.locator('.rs-prompt').textContent()) !== termBefore ||
    (await page.locator('.rs-done').count()) === 1);

  /* The result is kept, and the term is still waiting. */
  await page.waitForTimeout(500);
  await page.locator('#rsReveal').click();
  await page.waitForSelector('.rs-results');
  await page.locator('.rs-again').click();
  await page.waitForTimeout(500);

  const afterRound = await page.evaluate((payload) => {
    var raw = JSON.parse(localStorage.getItem(payload.key) || 'null');
    return raw ? Object.keys(raw.review || {}).length : 0;
  }, { key: 'fx_fc_v1:' + deckA.module });
  check(site + ': the old archive is not emptied by a session',
    afterRound >= 2, String(afterRound));

  /* The round ends on the completion page and goes back to the section.
     A term marked "again" comes back later in the same round, so the
     round is walked until it is really over. */
  for (let step = 0; step < 4; step += 1) {
    if ((await page.locator('.rs-done').count()) === 1) break;
    if ((await page.locator('#rsReveal').count()) !== 1) break;
    await page.locator('#rsReveal').click();
    await page.waitForSelector('.rs-results');
    await page.waitForTimeout(500);
    await page.locator('.rs-again').click();
    await page.waitForTimeout(500);
  }
  check(site + ': the round ends on a completion page',
    (await page.locator('.rs-done').count()) === 1);
  check(site + ': the completion page reports the round',
    /^\d+ \/ \d+$/.test((await page.locator('.rs-done-count').textContent()) || ''),
    await page.locator('.rs-done-count').textContent());

  await page.locator('.rs-done .rs-primary').click();
  await page.waitForSelector('.review-group');
  check(site + ': the round goes back to the section it came from',
    /review\.html/.test(page.url()) && /section=/.test(page.url()), page.url());

  const stillWaiting = await page.locator('.review-term-text').allTextContents();
  check(site + ': finishing a round does not clear the terms that are not mastered',
    stillWaiting.length >= 2, stillWaiting.join(','));

  /* ---- the state survives a reload ---- */
  await page.reload();
  await page.waitForSelector('.review-group');
  const afterReload = await page.locator('.review-term-text').allTextContents();
  check(site + ': the review state is still there after a reload',
    afterReload.length >= 2, afterReload.join(','));

  /* ---- a deep link opened on its own ---- */
  const deep = await context.newPage();
  await deep.goto(siteUrl(site, 'review.html?subject=' + deckA.subjectId +
    '&section=' + deckA.sectionId));
  await deep.waitForSelector('.review-group');
  check(site + ': a deep link opens the review list on its own',
    (await deep.locator('.review-group').count()) >= 1);
  check(site + ': a deep link keeps the terms of its own section',
    (await deep.locator('.review-term-text').count()) >= 2);
  await deep.close();

  /* ---- quick clicks must not leave the page broken ---- */
  await page.goto(siteUrl(site, 'review.html'));
  await page.waitForSelector('.review-row');
  for (let i = 0; i < 3; i += 1) {
    await page.locator('.review-row').first().click({ force: true }).catch(() => {});
  }
  await page.waitForTimeout(300);
  const quickText = await page.locator('body').innerText();
  check(site + ': quick clicks leave the review path readable',
    quickText.trim().length > 0 && (await page.locator('.review-group').count()) >= 1,
    page.url());
  check(site + ': quick clicks do not pile up the query string',
    (page.url().match(/section=/g) || []).length === 1, page.url());

  /* ---- learning and review do not share a state ---- */
  await page.goto(siteUrl(site, 'review.html'));
  await page.waitForSelector('.review-row');
  await page.locator('.review-row').first().click();
  await page.waitForSelector('.review-group');
  const reviewUrl = page.url();
  const before = await page.locator('.review-term-text').allTextContents();

  await page.goto(siteUrl(site, 'subject.html?subject=' + deckA.subjectId));
  await page.waitForSelector('.section-row');
  await page.locator('.section-row').first().click();
  await page.waitForSelector('#startBtn');
  await page.goBack();
  await page.waitForSelector('.section-row');

  await page.goto(reviewUrl);
  await page.waitForSelector('.review-group');
  const after = await page.locator('.review-term-text').allTextContents();
  check(site + ': the review list is the same after a trip through learning',
    before.join(',') === after.join(','),
    before.join(',') + ' vs ' + after.join(','));

  await page.goto(siteUrl(site, 'flashcards.html?m=' + deckA.module));
  await page.waitForSelector('#startBtn');
  check(site + ': the flashcards page carries no review list',
    (await page.locator('#reviewView').count()) === 0 &&
    (await page.locator('#reviewStatBtn').count()) === 0 &&
    (await page.locator('#levelsReviewBtn').count()) === 0);
  await page.goto(siteUrl(site, 'subject.html?subject=' + deckA.subjectId));
  await page.waitForSelector('.section-row');
  check(site + ': the subject page still leads to the flashcards',
    /^flashcards\.html\?m=/.test(
      await page.locator('.section-row').first().getAttribute('href')));

  check(site + ': the review centre raised no console errors',
    errors.length === 0, errors.slice(0, 3).join(' | '));

  await peek.close();
  await context.close();
}

(async () => {
  if (!fs.existsSync(CHROME)) {
    console.error('Chromium not found: ' + CHROME);
    process.exit(1);
  }

  const browser = await chromium.launch({
    executablePath: CHROME,
    args: ['--no-proxy-server', '--proxy-bypass-list=*', '--disable-gpu', '--no-sandbox'],
  });

  try {
    /* The subjects of the AP site, in the order the site file lists
       them. The order is checked on purpose: the Overview panel shows
       the subjects in that order, and a site that lists them in a
       different order shows its progress in a different order. */
    await testSite(browser, 'ap',
      ['Science', 'Social Science', 'Fine Arts', 'Literature']);
    await testReview(browser, 'ap',
      ['science', 'social-science', 'fine-arts', 'literature']);
    await testSite(browser, 'ad', ['Science', 'Economics', 'Literature']);
    await testReview(browser, 'ad', ['science', 'economics', 'literature']);
  } finally {
    await browser.close();
  }

  console.log('\n' + passed + ' passed, ' + failed + ' failed');
  if (failed) {
    console.log('\nFailures:');
    failures.forEach((f) => console.log('  - ' + f));
    process.exit(1);
  }
})();
