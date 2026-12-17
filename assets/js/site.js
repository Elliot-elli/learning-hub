/* Learning Hub -- shared site front end.
 *
 * One file serves every page of a site. The page type comes from
 * body[data-view]: overview | subjects | subject | review.
 *
 * The sidebar holds three independent sections of the site. Each one is
 * a top level in its own right: picking Subjects opens Subjects, not a
 * child of Overview. A page that is not a child of anything therefore
 * shows no way back, and the only way out is the sidebar.
 *
 *   Overview   the dashboard
 *   Subjects   subjects of this site, then their sections
 *   Review     terms waiting to be looked at again
 *
 * Subjects reaches down to Subject, and Subject reaches down to the
 * flashcards. Those two are the only pages with a back control, and it
 * always points one level up inside the same section.
 *
 * Review has its own path: Review -> Subject -> Section -> Review list
 * -> Review session. That path is rendered by the review module, which
 * takes over from this file on the review page. The shell pieces it
 * needs are handed over through window.LH_SHELL, so both pages carry
 * the same navigation and the same look.
 *
 * Progress comes from localStorage, one key per section. The engine owns
 * that format; this file only reads it. The review queue lives in its
 * own store, which folds in the terms the engine flagged. */

(function () {
  'use strict';

  var site = window.LH_SITE || { id: '', name: '', brand: '', subjects: [] };
  var body = document.body;
  var view = body.getAttribute('data-view') || 'overview';
  var main = document.getElementById('site-main');
  var navEl = document.getElementById('site-nav');
  var headTop = document.getElementById('head-top');
  var titleEl = document.getElementById('page-title');
  var sidebar = document.getElementById('sidebar');
  var scrim = document.getElementById('scrim');

  var subjects = site.subjects || [];
  var allSections = [];
  subjects.forEach(function (subject) {
    (subject.sections || []).forEach(function (section) {
      allSections.push({ subject: subject, section: section });
    });
  });

  /* ---------- icons ---------- */
  var ICONS = {
    overview: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>',
    subjects: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5Z"/><path d="M4 5.5v15"/></svg>',
    review: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5Z"/><path d="m9 10 2 2 4-4"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
    cards: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="13" height="15" rx="2"/><path d="M7 3h12a2 2 0 0 1 2 2v13"/></svg>',
    layers: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3 9 5-9 5-9-5Z"/><path d="m3 13 9 5 9-5"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
    chapter: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5h7v15H4z"/><path d="M13 5h7v15h-7z"/></svg>'
  };

  /* ---------- helpers ---------- */
  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }

  function icon(name, cls) {
    var span = el('span', cls || 'nav-icon');
    span.innerHTML = ICONS[name] || '';
    return span;
  }

  function plural(n, word) {
    return n + ' ' + word + (n === 1 ? '' : 's');
  }

  /* How many course sections a subject covers.
     A row can hold more than one: the Fine Arts and Literature products
     arrive as one file holding Sections 1-3, so their one row on the
     subject page covers three course sections and holds one deck.

     The count comes from the row's own title, so the number on the tile
     and the title on the subject page are one fact read twice and cannot
     disagree. Counting the rows instead would call that one section. */
  function courseSections(subject) {
    return (subject.sections || []).reduce(function (sum, section) {
      return sum + (section.courseSections || 1);
    }, 0);
  }

  function param(name) {
    return new URLSearchParams(location.search).get(name) || '';
  }

  /* ---------- progress (localStorage) ----------
     The engine writes {v,cleared,review,mastered,progress} under one key
     per section. Chapter ids run chapter1..chapterN in deck order. */
  function readStore(key) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return null;
      return parsed;
    } catch (e) {
      return null;
    }
  }

  function sectionProgress(section) {
    var store = readStore(section.storeKey);
    var cleared = store && store.cleared ? Object.keys(store.cleared).length : 0;
    var mastered = store && store.mastered ? Object.keys(store.mastered).length : 0;
    var pct = section.chapters ? Math.round((cleared / section.chapters) * 100) : 0;
    return {
      cleared: cleared,
      mastered: mastered,
      completed: completedCards(section, store),
      total: section.chapters,
      pct: Math.min(100, pct),
      started: cleared > 0 || mastered > 0
    };
  }

  /* Cards finished in a section.
     The engine's own completion marker is the chapter: a chapter is
     cleared only once every card in it has been answered "I know", and
     the record keeps how many cards that was. So the cards finished are
     the cards of the cleared chapters, read from the record the engine
     wrote. Nothing new is stored, and the old archives are read the
     same way: a record that names no chapter falls back to the count
     it keeps. */
  function completedCards(section, store) {
    var record = store || readStore(section.storeKey);
    if (!record || !record.cleared) return 0;
    var perChapter = section.chapterCards || [];
    var cards = 0;
    Object.keys(record.cleared).forEach(function (id) {
      var direct = /^chapter(\d+)$/.exec(id);
      var count = direct ? perChapter[Number(direct[1]) - 1] : null;
      if (typeof count !== 'number') {
        var known = record.cleared[id] && record.cleared[id].known;
        count = typeof known === 'number' ? known : 0;
      }
      cards += count;
    });
    return cards;
  }

  /* Cards finished in a subject, and the share of its deck that they
     make up. */
  function subjectProgress(subject) {
    var total = 0, completed = 0;
    subject.sections.forEach(function (section) {
      total += section.cards;
      completed += completedCards(section);
    });
    return {
      total: total,
      completed: completed,
      pct: total ? Math.round((completed / total) * 100) : 0
    };
  }

  function totals() {
    var cards = 0, chapters = 0, cleared = 0, mastered = 0, completed = 0;
    allSections.forEach(function (entry) {
      var section = entry.section;
      var p = sectionProgress(section);
      cards += section.cards;
      chapters += section.chapters;
      cleared += p.cleared;
      mastered += p.mastered;
      completed += p.completed;
    });
    return {
      cards: cards,
      chapters: chapters,
      cleared: cleared,
      mastered: mastered,
      completed: completed,
      subjects: subjects.length,
      sections: allSections.length,
      pct: chapters ? Math.round((cleared / chapters) * 100) : 0,
      cardPct: cards ? Math.round((completed / cards) * 100) : 0
    };
  }

  function findSubject(id) {
    var found = null;
    subjects.forEach(function (s) { if (s.id === id) found = s; });
    return found;
  }

  /* Messages the learner has not opened yet.
     The count comes from the review store, which folds in the terms
     flagged while learning and knows which of those flags have been
     read. A term that is still waiting but has already been read does
     not count: the badge is a notification, not a work counter. */
  function pendingReview() {
    if (!window.LH_REVIEW || !window.LH_REVIEW.unreadTotal) return 0;
    try {
      return window.LH_REVIEW.unreadTotal();
    } catch (e) {
      return 0;
    }
  }

  /* The review centre is where the messages are read. Opening it
     marks them read, so the badge goes away and stays away until the
     engine flags a term again. */
  function readMessages() {
    if (!window.LH_REVIEW || !window.LH_REVIEW.markAllSeen) return;
    try {
      window.LH_REVIEW.markAllSeen();
    } catch (e) {
      /* storage blocked: the badge simply stays */
    }
  }

  /* ---------- scroll position memory ----------
     Returning from a section list should land where the reader left off.
     The key names the page and, on the subject page, the subject, so
     moving between subjects does not inherit another list's offset.

     The position is captured when a link is followed, not on unload:
     by the time the page is torn down the browser has already reset
     the scroll offset, so the value read then is not the one the reader
     left at. */
  function scrollKey() {
    var key = 'lh-scroll:' + site.id + ':' + view;
    if (view === 'subject') key += ':' + param('subject');
    return key;
  }

  function saveScroll() {
    try {
      sessionStorage.setItem(scrollKey(), String(window.scrollY));
    } catch (e) { /* storage blocked */ }
  }

  function restoreScroll() {
    var raw = null;
    try {
      raw = sessionStorage.getItem(scrollKey());
    } catch (e) { return; }
    if (!raw) return;
    var y = parseInt(raw, 10);
    if (!isNaN(y) && y > 0) window.scrollTo(0, y);
  }

  /* Record the offset before any in-site link is followed. */
  document.addEventListener('click', function (event) {
    var link = event.target.closest('a');
    if (!link) return;
    var href = link.getAttribute('href') || '';
    if (href.charAt(0) === '#') return;
    saveScroll();
  });

  /* ---------- sidebar ----------
     Three entries, each a top level page of its own. The selected entry
     follows the page: a subject page keeps Subjects selected because it
     sits below Subjects. */
  var NAV_ITEMS = [
    { id: 'overview', label: 'Overview', icon: 'overview', href: 'index.html' },
    { id: 'subjects', label: 'Subjects', icon: 'subjects', href: 'subjects.html' },
    { id: 'review', label: 'Review', icon: 'review', href: 'review.html' }
  ];

  /* Which sidebar entry reads as selected on each page. */
  var SELECTED_BY_VIEW = {
    overview: 'overview',
    subjects: 'subjects',
    subject: 'subjects',
    review: 'review'
  };

  function buildNav() {
    if (!navEl) return;
    navEl.textContent = '';
    var selected = SELECTED_BY_VIEW[view];
    var pending = pendingReview();

    NAV_ITEMS.forEach(function (item) {
      var link = el('a', 'nav-item');
      link.href = item.href;
      if (item.id === selected) {
        link.className = 'nav-item is-active';
        link.setAttribute('aria-current', 'page');
      }
      link.appendChild(icon(item.icon));
      link.appendChild(el('span', null, item.label));
      if (item.id === 'review') {
        if (pending > 0) link.appendChild(el('span', 'nav-badge', String(pending)));
        /* Clicking the entry reads the messages. The badge is taken
           off the page at once, before the new page is drawn, and the
           read state is written down so it does not come back. */
        link.addEventListener('click', function () {
          readMessages();
          var badge = link.querySelector('.nav-badge');
          if (badge && badge.parentNode) badge.parentNode.removeChild(badge);
        });
      }
      navEl.appendChild(link);
    });
  }

  /* ---------- head: back control and breadcrumb ---------- */
  function crumb(label, href) {
    var node;
    if (href) {
      node = el('a', 'crumb-link', label);
      node.href = href;
    } else {
      node = el('span', 'crumb-current', label);
    }
    return node;
  }

  function buildCrumbs(trail) {
    if (!headTop) return;
    headTop.textContent = '';
    trail.forEach(function (item, index) {
      if (index > 0) headTop.appendChild(el('span', 'crumb-sep', '/'));
      headTop.appendChild(crumb(item.label, item.href));
    });
  }

  /* The back control is an arrow on its own: the shape carries the
     meaning, and it stays clear of the title. */
  function addBack(target, label) {
    if (!headTop) return;
    var link = el('a', 'back-icon');
    link.href = target.href;
    link.setAttribute('aria-label', label);
    link.title = label;
    link.appendChild(icon('back', 'back-icon-svg'));
    headTop.insertBefore(link, headTop.firstChild);
  }

  /* ---------- shared pieces ---------- */
  function statTile(label, value, tone, iconName) {
    var tile = el('article', 'stat-tile tile-' + tone);
    var top = el('div', 'tile-top');
    top.appendChild(icon(iconName, 'tile-icon'));
    top.appendChild(el('span', 'tile-label', label));
    tile.appendChild(top);
    tile.appendChild(el('div', 'tile-value', String(value)));
    return tile;
  }

  function meter(pct, tone) {
    var wrap = el('div', 'meter');
    var label = el('div', 'meter-label');
    label.appendChild(el('span', null, 'Progress'));
    label.appendChild(el('span', null, pct + '%'));
    wrap.appendChild(label);
    var track = el('div', 'meter-track');
    var fill = el('span', 'meter-fill' + (tone ? ' is-' + tone : ''));
    fill.style.width = pct + '%';
    track.appendChild(fill);
    wrap.appendChild(track);
    return wrap;
  }

  function panelHead(title) {
    var head = el('div', 'panel-head');
    head.appendChild(el('h2', null, title));
    return head;
  }

  function emptyBlock(title, note) {
    var empty = el('div', 'empty');
    empty.appendChild(el('strong', null, title));
    empty.appendChild(el('span', null, note));
    return empty;
  }

  /* Section links go straight to the flashcards page. */
  function sectionHref(section) {
    return 'flashcards.html?m=' + encodeURIComponent(section.module);
  }

  function subjectHref(subject) {
    return 'subject.html?subject=' + encodeURIComponent(subject.id);
  }

  /* ---------- the performance panel ----------
     One panel holds the whole picture: how far the learner has got
     across the site, and how that splits up by subject. The two parts
     are the same measure at two scales, so they belong together. */
  function performancePanel() {
    var t = totals();
    var panel = el('section', 'panel');
    panel.appendChild(panelHead('Performance'));

    var overall = el('div', 'perf-overall');
    var read = el('div', 'perf-read');
    read.appendChild(el('strong', null, t.cardPct + '%'));
    read.appendChild(el('span', null, 'Overall Learning Progress'));
    overall.appendChild(read);

    var figures = el('div', 'perf-figures');
    figures.appendChild(el('span', 'perf-figure',
      t.completed + ' of ' + t.cards + ' cards completed'));
    overall.appendChild(figures);

    var track = el('div', 'perf-track');
    var fill = el('span', 'perf-fill');
    fill.style.width = t.cardPct + '%';
    track.appendChild(fill);
    overall.appendChild(track);
    panel.appendChild(overall);

    var breakdown = el('div', 'perf-breakdown');
    breakdown.appendChild(el('h3', 'perf-subhead', 'Subject Breakdown'));
    subjects.forEach(function (subject) {
      var p = subjectProgress(subject);
      var row = el('div', 'perf-row');
      row.appendChild(el('span', 'perf-name', subject.title));

      var bar = el('span', 'perf-bar');
      var barFill = el('span', 'perf-bar-fill');
      barFill.style.width = p.pct + '%';
      bar.appendChild(barFill);
      row.appendChild(bar);

      row.appendChild(el('span', 'perf-counts',
        p.completed + ' / ' + p.total + ' cards'));
      row.appendChild(el('span', 'perf-pct', p.pct + '%'));
      breakdown.appendChild(row);
    });
    panel.appendChild(breakdown);
    return panel;
  }

  /* ---------- views ---------- */
  function renderOverview() {
    var t = totals();
    buildCrumbs([]);
    titleEl.textContent = 'Overview';

    var stats = el('div', 'stats');
    stats.appendChild(statTile('Subjects', t.subjects, 'lilac', 'layers'));
    stats.appendChild(statTile('Cards', t.cards, 'sky', 'cards'));
    stats.appendChild(statTile('Cleared', t.cleared + ' / ' + t.chapters, 'blush', 'check'));
    stats.appendChild(statTile('Mastered', t.mastered, 'cream', 'chapter'));
    main.appendChild(stats);

    var split = el('div', 'split');
    split.style.marginTop = '16px';

    var subjectsPanel = el('section', 'panel');
    subjectsPanel.appendChild(panelHead('Subjects'));
    var list = el('div', 'subject-list');
    subjects.forEach(function (subject) {
      /* The whole row is the way in, the same way the cards on Subjects
         are. A separate arrow button beside the name asked the learner
         to aim at a circle to reach the row they were already reading. */
      var row = el('a', 'subject-row');
      row.href = subjectHref(subject);
      var thumb = el('span', 'subject-thumb');
      thumb.innerHTML = ICONS.layers;
      row.appendChild(thumb);

      var rowBody = el('div', 'subject-body');
      rowBody.appendChild(el('h3', 'subject-title', subject.title));
      var total = subject.sections.reduce(function (sum, s) { return sum + s.cards; }, 0);
      rowBody.appendChild(el('p', 'subject-sub',
        plural(courseSections(subject), 'section') + ' · ' + plural(total, 'card')));
      row.appendChild(rowBody);

      var side = el('div', 'subject-side');
      var cleared = subject.sections.reduce(function (sum, s) { return sum + sectionProgress(s).cleared; }, 0);
      var chapters = subject.sections.reduce(function (sum, s) { return sum + s.chapters; }, 0);
      var pct = chapters ? Math.round((cleared / chapters) * 100) : 0;
      side.appendChild(meter(pct, pct >= 100 ? 'green' : (pct > 0 ? 'amber' : null)));
      row.appendChild(side);
      list.appendChild(row);
    });
    subjectsPanel.appendChild(list);
    split.appendChild(subjectsPanel);

    var side = el('div', 'side-stack');
    side.appendChild(performancePanel());

    split.appendChild(side);
    main.appendChild(split);
  }

  function renderSubjects() {
    /* Subjects is a top level page: it has no parent, so it carries no
       back control and no trail above it. */
    buildCrumbs([]);
    titleEl.textContent = 'Subjects';

    var grid = el('div', 'card-grid');
    subjects.forEach(function (subject) {
      var total = subject.sections.reduce(function (sum, s) { return sum + s.cards; }, 0);
      var cleared = subject.sections.reduce(function (sum, s) { return sum + sectionProgress(s).cleared; }, 0);
      /* The whole card is the way in. A small arrow button beside the
         name asked the learner to aim at a circle to reach the card they
         were already reading. */
      var card = el('a', 'tile-card');
      card.href = subjectHref(subject);
      var top = el('div', 'tile-top');
      var tileIcon = el('span', 'tile-icon');
      tileIcon.innerHTML = ICONS.layers;
      top.appendChild(tileIcon);
      top.appendChild(el('h3', null, subject.title));
      card.appendChild(top);
      /* The subject's own name is the label. A sentence describing what
         the subject covers repeats what the name already says, so it is
         not shown here. The counts stay: they say how much there is and
         how far along the learner is, which the name cannot. */
      var meta = el('div', 'card-meta');
      meta.appendChild(el('span', null, plural(courseSections(subject), 'section')));
      meta.appendChild(el('span', null, plural(total, 'card')));
      meta.appendChild(el('span', null, cleared + ' cleared'));
      card.appendChild(meta);
      grid.appendChild(card);
    });
    main.appendChild(grid);
  }

  function renderSubject() {
    var subject = findSubject(param('subject'));
    if (!subject) {
      location.replace('subjects.html');
      return;
    }

    /* The subject sits under Subjects, so the trail starts there and the
       back control points at the same place. */
    buildCrumbs([
      { label: 'Subjects', href: 'subjects.html' },
      { label: subject.title }
    ]);
    titleEl.textContent = subject.title;
    addBack({ href: 'subjects.html' }, 'Back to Subjects');

    var panel = el('section', 'panel');
    var rows = el('div', 'section-list');
    /* A section can be named in the address, which is how the flashcards
       page sends the learner back to the list they came from. The named
       section is marked, so the place they left is clear. */
    var named = param('section');
    subject.sections.forEach(function (section) {
      var p = sectionProgress(section);
      /* The whole row is the target. A separate arrow button beside the
         title asked the learner to aim at a small circle to get at the
         row they were already looking at. */
      var row = el('div', 'section-row');
      row.href = sectionHref(section);
      /* The row carries its own id, so a check can tell the rows apart
         by what they are rather than by the title they happen to show.
         A row's title is display text and may be reworded; its id is
         the row's identity. */
      row.dataset.section = section.id;
      if (named && section.id === named) row.classList.add('is-current');
      var grow = el('div', 'grow');
      grow.appendChild(el('h3', null, section.title));
      grow.appendChild(el('p', null,
        plural(section.cards, 'card') + ' · ' + plural(section.chapters, 'chapter')
        + (p.cleared ? ' · ' + p.cleared + ' cleared' : '')));
      row.appendChild(grow);
      rows.appendChild(row);
    });
    panel.appendChild(rows);
    main.appendChild(panel);
  }

  /* ---------- boot ---------- */

  /* The shell pieces the review centre reuses: the breadcrumb trail,
     the back control, and the icon set. The review centre is a page of
     its own, but it sits in the same shell and has to look the same. */
  window.LH_SHELL = {
    el: el,
    icon: icon,
    ICONS: ICONS,
    buildCrumbs: buildCrumbs,
    addBack: addBack
  };

  /* The review centre shows the messages, so the badge has nothing to
     say on that page. It is marked read before the navigation is
     drawn, so the badge never appears there at all. */
  if (view === 'review') readMessages();

  buildNav();

  if (view === 'review') {
    /* The review centre is rendered by its own module: it owns the
       subject tabs, the section list and the review list. */
    if (window.LH_REVIEW_CENTER && window.LH_REVIEW_CENTER.mount) {
      window.LH_REVIEW_CENTER.mount();
    }
  } else if (view === 'overview') renderOverview();
  else if (view === 'subjects') renderSubjects();
  else if (view === 'subject') renderSubject();

  /* Restore the offset after the content is in the document: scrolling
     to a position on a page that has not been laid out yet lands
     nowhere.

     The browser keeps its own history entry and restores the offset on
     its own in Chromium. That fallback is not guaranteed everywhere,
     so the saved value is applied here as well. */
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  restoreScroll();

  var toggle = document.getElementById('nav-toggle');
  function openSidebar() {
    if (!sidebar) return;
    sidebar.classList.add('is-open');
    if (scrim) scrim.hidden = false;
  }
  function closeSidebar() {
    if (!sidebar) return;
    sidebar.classList.remove('is-open');
    if (scrim) scrim.hidden = true;
  }
  if (toggle) toggle.addEventListener('click', openSidebar);
  if (scrim) scrim.addEventListener('click', closeSidebar);
  if (navEl) {
    navEl.addEventListener('click', function (event) {
      if (event.target.closest('a')) closeSidebar();
    });
  }
})();
