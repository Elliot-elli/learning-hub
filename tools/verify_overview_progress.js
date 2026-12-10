/* Task 4 checks: one performance panel, with the site at the top and
 * each subject below it.
 *
 * The rules under test:
 *   - one Performance panel, and no separate cards-by-subject panel
 *   - the overall figure is completed cards over total cards
 *   - every subject carries its own completed count, total and share
 *   - the numbers come from the records the game writes, not from a
 *     separate set of figures
 *   - they change when the learner studies, and survive a reload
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
    console.log('\n=== ' + site + ' overview ===');
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

    await page.goto(u(site, 'index.html'));
    await page.waitForSelector('.stat-tile');

    /* ---- one panel, holding both scales ---- */
    const panels = await page.evaluate(() => {
      var heads = Array.prototype.map.call(
        document.querySelectorAll('.panel-head h2'), function (h) { return h.textContent; });
      return heads;
    });
    check(site + ': one performance panel, and no separate cards panel',
      panels.filter((h) => h === 'Performance').length === 1 &&
      panels.indexOf('Cards by subject') === -1,
      panels.join(' | '));

    const overall = await page.evaluate(() => {
      var read = document.querySelector('.perf-read strong');
      var figures = document.querySelector('.perf-figures');
      var fill = document.querySelector('.perf-fill');
      return {
        pct: read ? read.textContent : null,
        label: (document.querySelector('.perf-read span') || {}).textContent || '',
        figures: figures ? figures.textContent : '',
        width: fill ? fill.style.width : null
      };
    });
    check(site + ': the overall figure shows a share of the cards',
      /^\d+%$/.test(overall.pct || ''), overall.pct);
    check(site + ': the overall figure is labelled',
      /overall learning progress/i.test(overall.label), overall.label);
    check(site + ': the overall figure counts completed cards over total cards',
      /of\s+\d+\s+cards completed/i.test(overall.figures), overall.figures);
    check(site + ': the overall figure has a bar',
      overall.width !== null && /%$/.test(overall.width || ''), overall.width);

    /* ---- every subject carries its own figures ---- */
    const rows = await page.evaluate(() => {
      return Array.prototype.map.call(
        document.querySelectorAll('.perf-row'), function (row) {
          return {
            name: (row.querySelector('.perf-name') || {}).textContent || '',
            counts: (row.querySelector('.perf-counts') || {}).textContent || '',
            pct: (row.querySelector('.perf-pct') || {}).textContent || '',
            width: row.querySelector('.perf-bar-fill') ? row.querySelector('.perf-bar-fill').style.width : null
          };
        });
    });
    const expectedSubjects = await page.evaluate(() =>
      window.LH_SITE.subjects.map((s) => s.title));
    check(site + ': every subject has a row, taken from the site data',
      rows.length === expectedSubjects.length &&
      expectedSubjects.every((t, i) => rows[i] && rows[i].name === t),
      rows.map((r) => r.name).join(' | '));
    check(site + ': every subject shows completed, total and a share',
      rows.every((r) => /^\d+\s*\/\s*\d+\s+cards$/.test(r.counts) && /^\d+%$/.test(r.pct) &&
        /%$/.test(r.width || '')),
      JSON.stringify(rows));

    /* ---- the numbers come from the game's own records ---- */
    const fromStore = await page.evaluate(() => {
      var out = { total: 0, completed: 0, perSubject: {} };
      window.LH_SITE.subjects.forEach(function (subject) {
        var t = 0, c = 0;
        subject.sections.forEach(function (section) {
          var store = JSON.parse(localStorage.getItem(section.storeKey) || '{}');
          var perChapter = section.chapterCards || [];
          t += section.cards;
          Object.keys(store.cleared || {}).forEach(function (id) {
            var m = /^chapter(\d+)$/.exec(id);
            var n = m ? perChapter[Number(m[1]) - 1] : null;
            if (typeof n !== 'number') {
              var k = store.cleared[id] && store.cleared[id].known;
              n = typeof k === 'number' ? k : 0;
            }
            c += n;
          });
        });
        out.total += t;
        out.completed += c;
        out.perSubject[subject.title] = { total: t, completed: c };
      });
      return out;
    });
    const shown = await page.evaluate(() => {
      var m = /(\d+)\s+of\s+(\d+)\s+cards/.exec(
        (document.querySelector('.perf-figures') || {}).textContent || '');
      return m ? { completed: Number(m[1]), total: Number(m[2]) } : null;
    });
    check(site + ': the overall figure matches what the records hold',
      shown && shown.completed === fromStore.completed && shown.total === fromStore.total,
      JSON.stringify(shown) + ' vs ' + JSON.stringify(fromStore));
    check(site + ': the overall share is completed over total',
      shown && shown.total > 0 &&
      Number(overall.pct.replace('%', '')) ===
      Math.round((shown.completed / shown.total) * 100),
      overall.pct + ' for ' + JSON.stringify(shown));

    /* ---- studying changes the figures, and a reload keeps them ---- */
    const deck = await page.evaluate(() => {
      var subject = window.LH_SITE.subjects[0];
      var section = subject.sections[0];
      return { module: section.module, subjectId: subject.id, sectionId: section.id,
        storeKey: section.storeKey, chapters: section.chapterCards };
    });

    /* Answer every card in the first chapter the way the game does, so
       the chapter is cleared and the records say so. */
    await page.evaluate((payload) => {
      var store = JSON.parse(localStorage.getItem(payload.key) || '{}');
      store.v = 1;
      store.cleared = store.cleared || {};
      store.review = store.review || {};
      store.mastered = store.mastered || {};
      store.progress = store.progress || {};
      store.cleared.chapter1 = { known: payload.cards, reviewed: 0, ts: 1700000000 };
      localStorage.setItem(payload.key, JSON.stringify(store));
    }, { key: deck.storeKey, cards: deck.chapters[0] });

    await page.reload();
    await page.waitForSelector('.stat-tile');
    const afterStudy = await page.evaluate(() => ({
      figures: (document.querySelector('.perf-figures') || {}).textContent || '',
      pct: (document.querySelector('.perf-read strong') || {}).textContent || '',
      row: (document.querySelector('.perf-row .perf-counts') || {}).textContent || ''
    }));
    const expectedCompleted = deck.chapters[0];
    check(site + ': the figures follow the records after studying',
      new RegExp('^' + expectedCompleted + ' of ').test(afterStudy.figures) &&
      new RegExp('^' + expectedCompleted + '\\s*/').test(afterStudy.row),
      afterStudy.figures + ' | ' + afterStudy.row);

    /* A reload keeps the same figures. */
    await page.reload();
    await page.waitForSelector('.stat-tile');
    const afterReload = await page.evaluate(() =>
      (document.querySelector('.perf-figures') || {}).textContent || '');
    check(site + ': the figures are the same after a reload',
      afterReload === afterStudy.figures, afterReload + ' vs ' + afterStudy.figures);

    /* ---- the panel holds together on a narrow screen ---- */
    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();
    await page.waitForSelector('.perf-row');
    /* Two parts overlap only when they share a band of the screen.
       Comparing right edges would call two parts on different lines
       an overlap, which they are not. */
    const narrow = await page.evaluate(() => {
      var row = document.querySelector('.perf-row');
      var parts = ['.perf-name', '.perf-bar', '.perf-counts', '.perf-pct'].map(function (sel) {
        var el = row.querySelector(sel);
        if (!el) return null;
        var r = el.getBoundingClientRect();
        return { sel: sel, left: r.left, top: r.top, right: r.right, bottom: r.bottom };
      }).filter(Boolean);
      var hits = [];
      for (var i = 0; i < parts.length; i++) {
        for (var j = i + 1; j < parts.length; j++) {
          var a = parts[i], b = parts[j];
          var sameBand = a.top < b.bottom && b.top < a.bottom;
          var sameSpan = a.left < b.right && b.left < a.right;
          if (sameBand && sameSpan) hits.push(a.sel + ' x ' + b.sel);
        }
      }
      var rb = row.getBoundingClientRect();
      return {
        overlaps: hits,
        overflow: parts.some(function (p) { return p.right > window.innerWidth + 1; }),
        rowRight: Math.round(rb.right), viewport: window.innerWidth
      };
    });
    check(site + ': the subject row does not overlap on a narrow screen',
      narrow.overlaps.length === 0 && !narrow.overflow,
      JSON.stringify(narrow));

    check(site + ': the overview raised no console errors',
      errors.length === 0, errors.slice(0, 3).join(' | '));

    await ctx.close();
  }

  await browser.close();
  console.log(bad ? '\n' + bad + ' FAILED' : '\nall overview rules pass');
  process.exit(bad ? 1 : 0);
})();
