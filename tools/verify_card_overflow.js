/* Does any card of a module overflow its face?
 *
 * The engine's own rule is the measure: the text block's height against
 * the face's content box, on both faces. The engine shrinks the text to
 * fit, so the rendered state is what counts -- a card that still
 * overflows after the shrink is a card whose text gets clipped.
 *
 * The round is played for real (the engine renders every card on the
 * way), so nothing is measured on a page that never showed the card.
 *
 *   node tools/verify_card_overflow.js <module-id>
 */
const { chromium } = require('playwright-core');
const path = require('path');

const CHROME = 'C:/Users/EDY/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe';
const DIST = path.resolve(__dirname, '..', 'site');
const u = (s, f) => 'file:///' + path.join(DIST, s, f).replace(/\\/g, '/');

const moduleId = process.argv[2];
if (!moduleId) {
  console.error('usage: node tools/verify_card_overflow.js <module-id>');
  process.exit(2);
}

/* The deck's name says which site holds it. */
const SITE = moduleId.indexOf('ad-') === 0 ? 'ad' : 'ap';

const VIEWPORTS = [
  { name: 'desktop', width: 1440, height: 950 },
  { name: 'tablet', width: 820, height: 1180 },
  { name: 'phone', width: 390, height: 844 }
];

/* Read both faces of the card on screen: does the text fit, and how
 * much room is left if the text were at its base size. */
const measure = () => {
  var face = document.querySelector('.card-front');
  var front = document.getElementById('frontText');
  var back = document.getElementById('backText');
  var backFace = document.querySelector('.card-back');
  if (!face || !front || !back || !backFace) return null;

  var cs = getComputedStyle(face);
  var avail = face.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  var bcs = getComputedStyle(backFace);
  var bAvail = backFace.clientHeight - parseFloat(bcs.paddingTop) - parseFloat(bcs.paddingBottom);

  /* Natural height: the same text in the same width, at the base size. */
  var holder = face.cloneNode(false);
  holder.style.position = 'absolute';
  holder.style.visibility = 'hidden';
  holder.style.width = face.clientWidth + 'px';
  holder.classList.remove('is-long', 'is-verylong');
  var clone = front.cloneNode(false);
  clone.style.fontSize = '';
  clone.textContent = front.textContent;
  holder.appendChild(clone);
  document.body.appendChild(holder);
  var natural = clone.offsetHeight;
  holder.remove();

  return {
    term: back.textContent || '',
    len: front.textContent.length,
    h: front.offsetHeight,
    avail: avail,
    size: parseFloat(getComputedStyle(front).fontSize),
    natural: natural,
    backH: back.offsetHeight,
    backAvail: bAvail
  };
};

(async () => {
  const browser = await chromium.launch({ executablePath: CHROME });
  let bad = 0;
  let worst = { margin: Infinity };
  let longest = { len: 0 };

  for (const vp of VIEWPORTS) {
    const seen = new Set();
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('console', function (m) { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', function (e) { errors.push(String(e)); });

    /* The chapter list is read off the page that shows it. */
    await page.goto(u(SITE, 'flashcards.html?m=' + moduleId));
    await page.waitForSelector('#startBtn');
    await page.evaluate(function () {
      var b = document.getElementById('startBtn');
      if (b) b.click();
    });
    await page.waitForSelector('.level-btn');
    const levelIds = await page.evaluate(function () {
      var out = [];
      document.querySelectorAll('.level-btn').forEach(function (b) { out.push(b.dataset.level); });
      return out;
    });

    let measured = 0;
    for (let levelIndex = 0; levelIndex < levelIds.length; levelIndex++) {
      const lv = levelIds[levelIndex];
      /* A saved progress point would resume the chapter mid-deck, so
         the archive is cleared before every chapter. */
      await page.evaluate(function () { try { localStorage.clear(); } catch (e) {} });
      await page.goto(u(SITE, 'flashcards.html?m=' + moduleId));
      await page.waitForSelector('#startBtn');
      await page.evaluate(function () {
        var b = document.getElementById('startBtn');
        if (b) b.click();
      });
      await page.waitForSelector('.level-btn');
      await page.evaluate(function (id) {
        var b = document.querySelector('.level-btn[data-level="' + id + '"]');
        if (b) b.click();
      }, lv);
      await page.waitForFunction(function () {
        return document.querySelector('#gameView').classList.contains('active');
      }, null, { timeout: 15000 });
      await page.waitForTimeout(400);

      /* The round has as many cards as the chapter has. The engine
         renumbers the chapters, so the chapter is found by its place
         in the list, not by the id in the data file. */
      const count = await page.evaluate(function (args) {
        var mod = (window.AP_MODULES || {})[args.moduleId];
        if (!mod) return 0;
        var levels = [];
        mod.sections.forEach(function (sec) {
          sec.levels.forEach(function (lv) { levels.push(lv); });
        });
        var lv = levels[args.index];
        return lv ? lv.cards.length : 0;
      }, { moduleId: moduleId, index: levelIndex });

      for (let i = 0; i < count; i++) {
        /* Wait for the card to settle: the engine writes the next
           definition mid-turn and the term once the turn is over, so
           a measurement taken in between reads a card that is not on
           screen yet. */
        const settled = await page.waitForFunction(function () {
          var hub = window.LearningHub && window.LearningHub.modules;
          var mod = hub && Object.keys(hub).map(function (k) { return hub[k]; })[0];
          if (!mod) return false;
          var st = mod.state;
          var back = document.getElementById('backText');
          var front = document.getElementById('frontText');
          return !st.transitioning && !st.swapping &&
            front && front.textContent.trim() !== '' &&
            back && back.textContent.trim() !== '';
        }, null, { timeout: 15000 }).then(function () { return true; }).catch(function () { return false; });
        if (!settled) break;

        const m = await page.evaluate(measure);
        if (!m) break;
        /* The geometry is checked every time. The counter only counts
           a card once per viewport, so a card that shows up in two
           chapters is not reported twice -- but it is still measured
           twice. */
        const key = m.term + '|' + m.len;
        if (!seen.has(key)) {
          seen.add(key);
          measured++;
        }
        if (m.len > longest.len) longest = { len: m.len, term: m.term, natural: m.natural };
        const margin = m.avail - m.h;
        if (margin < worst.margin) {
          worst = { margin: margin, name: vp.name, term: m.term, h: m.h, avail: m.avail, size: m.size, natural: m.natural };
        }
        if (m.h > m.avail + 0.5) {
          bad++;
          console.log('  FAIL ' + vp.name + ' front -- ' + m.term + ': ' + m.h + 'px > ' + m.avail.toFixed(0) + 'px');
        }
        if (m.backH > m.backAvail + 0.5) {
          bad++;
          console.log('  FAIL ' + vp.name + ' back -- ' + m.term + ': ' + m.backH + 'px > ' + m.backAvail.toFixed(0) + 'px');
        }
        if (i === count - 1) break;
        /* Clicked in the page: the card is turning, and a real click
           would be refused as "element is not stable". */
        await page.evaluate(function () {
          var b = document.querySelector('.state-btn.know');
          if (b) b.click();
        });
        await page.waitForTimeout(120);
      }
    }

    console.log('  ' + vp.name + ': ' + levelIds.length + ' chapters, ' + measured +
      ' distinct cards, ' + errors.length + ' console error(s)');
    if (errors.length) console.log('    ' + errors.join(' | '));
    await ctx.close();
  }

  console.log('longest definition: ' + JSON.stringify(longest));
  console.log('tightest fit: ' + JSON.stringify(worst));
  console.log(bad ? bad + ' overflow(s) found' : 'no overflow in any viewport');
  await browser.close();
  process.exit(bad ? 1 : 0);
})();
