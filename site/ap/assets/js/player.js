/* Flashcard player bootstrap.
 *
 * The engine reads window.AP_MODULES and renders the game. This script
 * fills in the page title, the subject line, the breadcrumb and the way
 * back to the subject page. It runs after engine.js so the engine's own
 * navigation links can be retargeted.
 *
 * The engine injects a text link in every view. Those links would sit
 * right next to the engine's own back button in three of the views, so
 * two back controls would compete for the same spot. They are removed
 * and replaced by a single floating control that stays in the same
 * place in every view.
 *
 * That floating control is the one way out of the page, and it always
 * leads to the parent level: the subject page, at the section this deck
 * belongs to. The engine's own buttons move between the views inside
 * the game, so they carry words rather than an arrow -- an arrow on
 * this page means one thing only, and that is leaving the page.
 *
 * The engine's own exit button is not on the page: there is one way
 * out, not two. Leaving a round in progress still asks first, because
 * the floating control reuses the engine's exit dialog. */

(function () {
  'use strict';

  var params = new URLSearchParams(location.search);
  var moduleId = params.get('m') || document.body.getAttribute('data-module') || '';
  var modules = window.AP_MODULES || {};
  var mod = modules[moduleId];
  var site = window.LH_SITE || { id: '', name: '', subjects: [] };

  if (!mod) {
    document.getElementById('subjectLine').textContent = moduleId;
    return;
  }

  var subjectLine = mod.subjectLine || mod.title || moduleId;
  document.getElementById('subjectLine').textContent = subjectLine;
  document.title = subjectLine + ' — Flashcards';

  /* Find the subject and section this deck belongs to. */
  var owner = null;
  (site.subjects || []).forEach(function (subject) {
    (subject.sections || []).forEach(function (section) {
      if (section.module === moduleId) owner = { subject: subject, section: section };
    });
  });

  /* The way out points at the parent level: the subject page, with the
     section this deck belongs to named, so the learner lands on the
     list they came from rather than at the top of it. */
  var subjectHref = owner
    ? 'subject.html?subject=' + encodeURIComponent(owner.subject.id) +
      '&section=' + encodeURIComponent(owner.section.id)
    : 'index.html';

  /* ---------- breadcrumb ----------
     The trail on the start screen says where the learner is; it is not
     a way out. Every level of it used to be a link, which put a second
     route off the page next to the one control that is meant to leave
     it. The path is plain text now, and the floating control is the
     single way back. */
  var crumbsEl = document.getElementById('gameCrumbs');
  if (crumbsEl) {
    var trail = [];
    if (owner) {
      trail.push('Courses');
      trail.push(owner.subject.title);
      trail.push(owner.section.title);
    } else {
      trail.push('Courses');
      trail.push('Flashcards');
    }
    trail.forEach(function (label, index) {
      if (index > 0) {
        var sep = document.createElement('span');
        sep.className = 'crumb-sep';
        sep.textContent = '/';
        crumbsEl.appendChild(sep);
      }
      var node = document.createElement('span');
      node.className = index === trail.length - 1 ? 'crumb-current' : 'crumb-text';
      node.textContent = label;
      crumbsEl.appendChild(node);
    });
  }

  /* ---------- engine navigation links ----------
     The engine points these at the site root and labels them in text.
     A single floating control takes over that job, so the injected
     links are removed rather than relabelled. */
  document.querySelectorAll('[data-hub-back]').forEach(function (link) {
    link.remove();
  });

  /* The engine's own buttons move between the views inside the game:
     the chapter list, the round itself, and the summary. They keep the
     engine's own shape for that -- a short label in a pill -- so they
     cannot be mistaken for the way out of the page. */
  var ENGINE_BUTTONS = {
    levelsBackBtn: { text: 'Start screen', label: 'Back to the start screen' },
    summaryLevelsBtn: { text: 'Chapters', label: 'Back to the chapter list' }
  };
  Object.keys(ENGINE_BUTTONS).forEach(function (id) {
    var btn = document.getElementById(id);
    if (!btn) return;
    btn.textContent = ENGINE_BUTTONS[id].text;
    btn.setAttribute('aria-label', ENGINE_BUTTONS[id].label);
    btn.setAttribute('title', ENGINE_BUTTONS[id].label);
    btn.classList.remove('is-icon');
  });

  /* ---------- progress before leaving ----------
     The engine owns the progress record: it knows the queue, the
     counts and the trail of cards that can be stepped back through.
     A second writer here would write a record without that trail and
     overwrite the engine's own -- the learner would come back to a
     round with no way back to the previous card. So this asks the
     engine to write, and writes nothing itself. */
  function saveProgress() {
    var hub = window.LearningHub && window.LearningHub.modules[moduleId];
    if (!hub || typeof hub.saveProgress !== 'function') return;
    hub.saveProgress();
  }

  window.addEventListener('pagehide', saveProgress);

  /* ---------- floating back control ----------
     It carries the way out of the game in every view, in one place.
     A round in progress is worth a question first, so the control
     opens the engine's exit dialog and only leaves the page once the
     learner confirms it. */
  var back = document.createElement('a');
  back.className = 'game-back';
  back.href = subjectHref;
  back.setAttribute('aria-label', owner ? 'Back to ' + owner.section.title : 'Back');
  back.title = owner ? owner.section.title : 'Back';
  back.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
    'stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M15 5l-7 7 7 7"/></svg>';
  back.addEventListener('click', function (event) {
    event.preventDefault();
    var hub = window.LearningHub && window.LearningHub.modules[moduleId];
    var playing = hub && hub.state && hub.state.phase === 'playing';
    if (playing && typeof hub.openExitDialog === 'function') {
      hub.openExitDialog(function () { location.href = subjectHref; });
      return;
    }
    location.href = subjectHref;
  });
  document.querySelector('.app').appendChild(back);
})();
