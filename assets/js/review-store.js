/* Review store -- the one place where review state lives.
 *
 * Two things feed it:
 *
 *   1. The flashcards engine writes every term a learner marked
 *      "Not sure" or "I don't know" into that deck's own archive, under
 *      the key "review". Those records stay where they are: this store
 *      folds a copy of them in the first time it sees them and updates
 *      that copy in place, so one term can only ever occupy one slot
 *      and the old archive is never rewritten or emptied.
 *
 *   2. The review session writes its own results here.
 *
 * A record is keyed by subject, section and term. The text alone is not
 * a safe key: the same word can turn up in two sections, and the text
 * can be edited later without the record losing its meaning.
 *
 * Reading is defensive throughout. A missing field, an old version or a
 * broken timestamp must never take a page down, so every value that
 * comes out of storage is checked before it is used.
 */
(function () {
  'use strict';

  var VERSION = 1;
  var DAY = 24 * 60 * 60 * 1000;

  /* How long a term waits before it is checked again after a "Got it".
     Configurable in one place so the rule can be tuned later. */
  var GOT_IT_INTERVAL = 3 * DAY;

  /* The history is kept for reference. It is trimmed so the archive
     cannot grow without bound. */
  var HISTORY_LIMIT = 60;

  /* Whether a term counts as mastered right now.
     The status is the live one: a term that is flagged again while it
     is mastered goes back into the practice queue, and it is no longer
     mastered until it is answered right again. The masteredAt stamp
     stays behind as the record that it was mastered once. */
  function isMastered(record) {
    if (!record || typeof record !== 'object') return false;
    return record.status === 'mastered';
  }

  /* Whether the word has been dealt with, and therefore belongs in the
     reviewed list. A word the learner answered in a session has been
     reviewed; so has a word the older flashcard flow already recorded
     as mastered -- even if it has been flagged again since, because the
     learner did go through it. A word that was only flagged -- marked
     unsure while learning -- has not been looked at yet. */
  function isReviewed(record) {
    if (!record || typeof record !== 'object') return false;
    return isSessionReviewed(record) || isMastered(record) ||
      num(record.masteredAt, 0) > 0;
  }

  /* Whether the learner has been through a review round with this term.

     A flag from the engine is not a review: it only says the word was
     marked as unsure while learning. The term counts as reviewed once
     the learner has answered it in a session, and it stays reviewed
     afterwards -- a word that has been reviewed is never shown again as
     a word that has not been looked at yet.

     The counter is the way in; the history is the way in for the
     records that were written before the counter existed. */
  function isSessionReviewed(record) {
    if (!record || typeof record !== 'object') return false;
    if (num(record.sessionReviews, 0) > 0) return true;
    var history = Array.isArray(record.history) ? record.history : [];
    return history.some(function (entry) {
      if (!entry) return false;
      /* A flag from the engine is not a review. The records written
         before the source field existed carry their session answers
         without one, so those count as reviews too. */
      return entry.source === 'session' || !entry.source;
    });
  }

  function siteData() {
    return window.LH_SITE || { id: 'site', subjects: [] };
  }

  function storeKey() {
    return 'lh_review_v1:' + siteData().id;
  }

  function emptyStore() {
    return { v: VERSION, terms: {} };
  }

  /* A number that is a number, or the fallback. Anything else is
     treated as missing rather than trusted. */
  function num(value, fallback) {
    var n = typeof value === 'number' ? value : parseInt(value, 10);
    if (typeof n !== 'number' || !isFinite(n)) return fallback;
    return n;
  }

  function readStore() {
    try {
      var raw = localStorage.getItem(storeKey());
      if (!raw) return emptyStore();
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return emptyStore();
      if (!parsed.terms || typeof parsed.terms !== 'object') parsed.terms = {};
      parsed.v = VERSION;
      return parsed;
    } catch (e) {
      return emptyStore();
    }
  }

  function writeStore(store) {
    try {
      localStorage.setItem(storeKey(), JSON.stringify(store));
      return true;
    } catch (e) {
      return false;
    }
  }

  /* ---------- notifications ----------
     The sidebar badge counts the messages the learner has not opened
     yet. It is a notification, not a work counter: opening the review
     centre reads the messages, and only a term that is flagged
     afterwards counts as a new one.

     The read state lives in its own key. The learning archive and
     the review store keep their own shapes and their own contracts,
     and this one holds nothing but the flags that have already been
     reported, so nothing else can lose it. */
  var NOTIFY_VERSION = 1;

  function notifyKey() {
    return 'lh_notify_v1:' + siteData().id;
  }

  function emptyNotify() {
    return { v: NOTIFY_VERSION, reported: {} };
  }

  function readNotify() {
    try {
      var raw = localStorage.getItem(notifyKey());
      if (!raw) return emptyNotify();
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return emptyNotify();
      if (!parsed.reported || typeof parsed.reported !== 'object') parsed.reported = {};
      parsed.v = NOTIFY_VERSION;
      return parsed;
    } catch (e) {
      return emptyNotify();
    }
  }

  function writeNotify(state) {
    try {
      localStorage.setItem(notifyKey(), JSON.stringify({
        v: NOTIFY_VERSION,
        reported: state.reported
      }));
      return true;
    } catch (e) {
      return false;
    }
  }

  /* Every term the engine has flagged for review, with the signature
     of that flag.

     The engine writes the verdict and the time of the flag, and it
     writes both in seconds. The signature is those two joined, so two
     flags of the same term are the same message only when they carry
     the same signature. A term flagged again -- even a moment later,
     even with the same verdict -- carries a different one and reads
     as a new message.

     The key is the same one the review records use, so a flag and its
     record always talk about the same term. */
  function flagScan() {
    var out = [];
    eachSection(function (subject, section) {
      var archive = deckArchive(section);
      if (!archive) return;
      var flagged = archive.review && typeof archive.review === 'object' ? archive.review : {};
      Object.keys(flagged).forEach(function (term) {
        var entry = flagged[term] || {};
        var key = recordKey(subject.id, section.id, term);
        out.push({
          key: key,
          termId: key,
          sig: String(entry.state || '') + '@' + num(entry.ts, 0)
        });
      });
    });
    return out;
  }

  /* The messages waiting to be opened.
     A term that has been flagged counts once. It stops counting when
     the learner opens the review centre, and it starts counting again
     only when the engine flags that same term a second time. */
  function unreadTotal() {
    var notify = readNotify();
    var statuses = {};
    records().forEach(function (record) {
      if (record && record.termId) {
        statuses[record.termId] = isMastered(record) ? 'mastered' : record.status;
      }
    });
    var total = 0;
    flagScan().forEach(function (flag) {
      /* The message that was reported has been read once. */
      if (notify.reported[flag.key] === flag.sig) return;
      /* A term the learner has already mastered needs nothing. */
      if (statuses[flag.termId] === 'mastered') return;
      total += 1;
    });
    return total;
  }

  /* The learner opened the review centre: every message that was
     waiting has now been read. */
  function markAllSeen() {
    var notify = readNotify();
    flagScan().forEach(function (flag) {
      notify.reported[flag.key] = flag.sig;
    });
    writeNotify(notify);
  }

  function eachSection(fn) {
    var subjects = siteData().subjects || [];
    subjects.forEach(function (subject) {
      (subject.sections || []).forEach(function (section) {
        fn(subject, section);
      });
    });
  }

  function recordKey(subjectId, sectionId, term) {
    return subjectId + '|' + sectionId + '|' + term;
  }

  /* The deck archive the engine writes into. Read only: nothing here
     ever writes back to it. */
  function deckArchive(section) {
    try {
      var raw = localStorage.getItem(section.storeKey);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return null;
      return parsed;
    } catch (e) {
      return null;
    }
  }

  /* Every entry says where it came from. A session answer is 'session';
     a flag from the engine is 'learning'. Records written before this
     field existed have no source on their session answers, so those
     count as session answers too. */
  function pushHistory(record, result, when, source) {
    if (!Array.isArray(record.history)) record.history = [];
    record.history.push({
      result: result,
      reviewedAt: when,
      source: source || 'session'
    });
    if (record.history.length > HISTORY_LIMIT) {
      record.history = record.history.slice(record.history.length - HISTORY_LIMIT);
    }
  }

  /* The legacy engine states are "uncertain" and "unknown". They map
     onto the review states used here. */
  function stateFromFlag(flagState) {
    return flagState === 'unknown' ? 'again' : 'not-sure';
  }

  /* Fold the terms flagged while learning into this store.
   *
   * A term that is already known is only touched when the deck archive
   * is newer than the record, so a session result is never undone by
   * an old flag, and a fresh flag always wins over an old one. */
  function foldLegacy(store) {
    var changed = false;

    eachSection(function (subject, section) {
      var archive = deckArchive(section);
      if (!archive) return;

      var flagged = archive.review && typeof archive.review === 'object' ? archive.review : {};
      var learned = archive.mastered && typeof archive.mastered === 'object' ? archive.mastered : {};

      var names = {};
      Object.keys(flagged).forEach(function (t) { names[t] = true; });
      Object.keys(learned).forEach(function (t) { names[t] = true; });

      Object.keys(names).forEach(function (term) {
        var key = recordKey(subject.id, section.id, term);
        var flagTs = flagged[term] ? num(flagged[term].ts, 0) * 1000 : 0;
        var learnTs = learned[term] ? num(learned[term].ts, 0) * 1000 : 0;
        var flagState = flagged[term] ? flagged[term].state : '';
        var existing = store.terms[key];

        if (!existing || typeof existing !== 'object') {
          var mastered = learnTs > 0 && learnTs >= flagTs;
          var result = mastered ? 'got-it' : stateFromFlag(flagState);
          var when = Math.max(flagTs, learnTs) || Date.now();
          var first = Math.min(
            flagTs || when,
            learnTs || when
          );
          store.terms[key] = {
            termId: key,
            subjectId: subject.id,
            sectionId: section.id,
            term: term,
            status: mastered ? 'mastered' : (result === 'again' ? 'again' : 'learning'),
            lastResult: result,
            reviewCount: 1,
            consecutiveCorrect: mastered ? 2 : 0,
            createdAt: first,
            lastReviewedAt: when,
            nextReviewAt: mastered ? 0 : Date.now(),
            lastRoundId: '',
            masteredAt: mastered ? when : 0,
            failedInRound: '',
            history: [{ result: result, reviewedAt: when, source: 'learning' }]
          };
          changed = true;
          return;
        }

        var last = num(existing.lastReviewedAt, 0);
        if (flagTs > last) {
          var fresh = stateFromFlag(flagState);
          existing.status = fresh === 'again' ? 'again' : 'learning';
          existing.lastResult = fresh;
          existing.lastReviewedAt = flagTs;
          existing.nextReviewAt = Date.now();
          existing.consecutiveCorrect = 0;
          pushHistory(existing, fresh, flagTs, 'learning');
          changed = true;
        } else if (learnTs > last) {
          existing.status = 'mastered';
          existing.lastResult = 'got-it';
          existing.lastReviewedAt = learnTs;
          existing.nextReviewAt = 0;
          existing.consecutiveCorrect = 2;
          if (!num(existing.masteredAt, 0)) existing.masteredAt = learnTs;
          pushHistory(existing, 'got-it', learnTs, 'learning');
          changed = true;
        }
      });
    });

    return changed;
  }

  /* The cached store. Reading it again after a write keeps the page and
     the store in step. */
  var cache = null;

  function refresh() {
    cache = readStore();
    if (foldLegacy(cache)) writeStore(cache);
    return cache;
  }

  function records() {
    var store = refresh();
    var out = [];
    Object.keys(store.terms).forEach(function (key) {
      var record = store.terms[key];
      if (record && typeof record === 'object') out.push(record);
    });
    return out;
  }

  /* Counts for a list of records.
     total is the size of the list the learner sees -- every term that
     has ever come up for review, reviewed or not. pending is the part
     of it that still has to be looked at. The two are used in different
     places: the tab says how many words there are, the button says how
     many are waiting. */
  function countsOf(list) {
    var counts = { total: 0, pending: 0, again: 0, learning: 0, mastered: 0, reviewed: 0 };
    (list || []).forEach(function (record) {
      if (!record) return;
      counts.total += 1;
      if (isReviewed(record)) counts.reviewed += 1;
      if (isMastered(record)) {
        counts.mastered += 1;
        return;
      }
      counts.pending += 1;
      if (record.status === 'again') counts.again += 1;
      else counts.learning += 1;
    });
    return counts;
  }

  var api = {
    key: storeKey,

    /* Re-read the store and fold in anything newly flagged. */
    refresh: function () {
      refresh();
      return cache;
    },

    /* Every known term, oldest or newest, one record per term. */
    all: function () {
      return records();
    },

    /* The records of one section, in no particular order. */
    forSection: function (subjectId, sectionId) {
      return records().filter(function (record) {
        return record && record.subjectId === subjectId && record.sectionId === sectionId;
      });
    },

    /* Counts for a list of records. */
    countsOf: countsOf,

    /* Counts per subject, for the subject tabs. */
    bySubject: function () {
      var map = {};
      records().forEach(function (record) {
        if (!record || !record.subjectId) return;
        if (!map[record.subjectId]) {
          map[record.subjectId] = {
            total: 0, pending: 0, again: 0, learning: 0, mastered: 0, reviewed: 0
          };
        }
        var slot = map[record.subjectId];
        slot.total += 1;
        if (isReviewed(record)) slot.reviewed += 1;
        if (isMastered(record)) {
          slot.mastered += 1;
          return;
        }
        slot.pending += 1;
        if (record.status === 'again') slot.again += 1;
        else slot.learning += 1;
      });
      return map;
    },

    /* The number of messages the learner has not opened yet. Each
       term counts once, no matter how often it was flagged. A term
       stops counting once the review centre has been opened, and
       starts again when it is flagged a second time. */
    unreadTotal: function () {
      return unreadTotal();
    },

    /* The learner opened the review centre: every message that was
       waiting has now been read. */
    markAllSeen: function () {
      return markAllSeen();
    },

    /* The deck archive, read only. Used to tell a section that has
       never been opened from one that is finished. */
    progress: function (section) {
      var archive = deckArchive(section);
      var cleared = archive && archive.cleared && typeof archive.cleared === 'object'
        ? Object.keys(archive.cleared).length : 0;
      var mastered = archive && archive.mastered && typeof archive.mastered === 'object'
        ? Object.keys(archive.mastered).length : 0;
      return {
        cleared: cleared,
        mastered: mastered,
        total: section.chapters || 0,
        started: cleared > 0 || mastered > 0
      };
    },

    /* The definition of a term, taken from the deck it belongs to. */
    definition: function (subjectId, sectionId, term) {
      var modules = window.AP_MODULES || {};
      var target = null;
      eachSection(function (subject, section) {
        if (!target && subject.id === subjectId && section.id === sectionId) {
          target = section;
        }
      });
      if (!target) return '';
      var deck = modules[target.module];
      if (!deck) return '';
      var found = '';
      (deck.sections || []).forEach(function (chapter) {
        (chapter.levels || []).forEach(function (level) {
          (level.cards || []).forEach(function (card) {
            if (card && card.term === term) found = card.definition || '';
          });
        });
      });
      return found;
    },

    /* Record the outcome of one review card.
     *
     * "again" and "not-sure" put the term back into the queue at once.
     * "got-it" is what makes a term mastered: it leaves the queue and
     * stays in the mastered list from then on. A term that was missed
     * in the same round is the one exception -- answering it right on
     * the second turn is not the same as knowing it, so it waits for
     * the next round. */
    applyResult: function (subjectId, sectionId, term, result, roundId) {
      var store = refresh();
      var key = recordKey(subjectId, sectionId, term);
      var now = Date.now();
      var record = store.terms[key];

      if (!record || typeof record !== 'object') {
        record = {
          termId: key,
          subjectId: subjectId,
          sectionId: sectionId,
          term: term,
          status: 'learning',
          lastResult: '',
          reviewCount: 0,
          consecutiveCorrect: 0,
          createdAt: now,
          lastReviewedAt: 0,
          nextReviewAt: now,
          lastRoundId: '',
          masteredAt: 0,
          failedInRound: '',
          sessionReviews: 0,
          lastSessionAt: 0,
          history: []
        };
        store.terms[key] = record;
      }

      record.reviewCount = num(record.reviewCount, 0) + 1;
      record.lastReviewedAt = now;
      /* This answer came from a review round, so the term has been
         reviewed -- it belongs in the reviewed list from now on. */
      record.sessionReviews = num(record.sessionReviews, 0) + 1;
      record.lastSessionAt = now;

      if (result === 'again') {
        record.status = 'again';
        record.lastResult = 'again';
        record.consecutiveCorrect = 0;
        record.nextReviewAt = now;
        record.failedInRound = roundId || '';
      } else if (result === 'not-sure') {
        record.status = 'learning';
        record.lastResult = 'not-sure';
        record.consecutiveCorrect = 0;
        record.nextReviewAt = now;
        record.failedInRound = roundId || '';
      } else {
        if (!record.lastRoundId || record.lastRoundId !== roundId) {
          record.consecutiveCorrect = num(record.consecutiveCorrect, 0) + 1;
        }
        record.lastResult = 'got-it';
        if (record.failedInRound === roundId) {
          /* Missed in this very round: right on the second turn is not
             the same as knowing it. It waits for the next round. */
          record.status = 'learning';
          record.nextReviewAt = now + GOT_IT_INTERVAL;
        } else {
          record.status = 'mastered';
          record.nextReviewAt = 0;
          if (!num(record.masteredAt, 0)) record.masteredAt = now;
        }
      }

      record.lastRoundId = roundId;
      pushHistory(record, record.lastResult, now);

      if (!writeStore(store)) return null;
      return record;
    },

    /* The queue for one section.
     *
     * Terms that still need practice come first, then the ones that are
     * due, then the ones whose turn has not come yet. Terms that have
     * been mastered stay out unless they are asked for by name. */
    queue: function (subjectId, sectionId, startTerm) {
      var now = Date.now();
      var pending = api.forSection(subjectId, sectionId).filter(function (record) {
        return record.status !== 'mastered';
      });

      var practice = pending.filter(function (r) { return r.status === 'again'; });
      practice.sort(function (a, b) {
        return num(b.lastReviewedAt, 0) - num(a.lastReviewedAt, 0);
      });

      var learning = pending.filter(function (r) { return r.status !== 'again'; });
      var due = learning.filter(function (r) { return num(r.nextReviewAt, 0) <= now; });
      var later = learning.filter(function (r) { return num(r.nextReviewAt, 0) > now; });
      var byDue = function (a, b) {
        return num(a.nextReviewAt, 0) - num(b.nextReviewAt, 0);
      };
      due.sort(byDue);
      later.sort(byDue);

      var queue = practice.concat(due, later);

      if (startTerm) {
        var at = -1;
        for (var i = 0; i < queue.length; i += 1) {
          if (queue[i].term === startTerm) { at = i; break; }
        }
        if (at > 0) {
          queue.unshift(queue.splice(at, 1)[0]);
        } else if (at === -1) {
          /* A term that is asked for by name is in this round even when
             it is not in the queue -- a mastered term is normally left
             out, and clicking it has to bring it back. */
          var named = api.forSection(subjectId, sectionId).filter(function (r) {
            return r.term === startTerm;
          })[0];
          if (named) queue.unshift(named);
        }
      }
      return queue;
    },

    /* The records of one section, split into the two lists the review
       page shows: the terms that have come up but have not been looked
       at yet, and the ones the learner has already been through.

       The split is by whether the learner answered the term in a
       session, not by how well it went. A word that was reviewed and
       then flagged again is still a word that has been reviewed, so it
       stays in the reviewed list and carries its state as a label. */
    groups: function (subjectId, sectionId) {
      var list = api.forSection(subjectId, sectionId);

      var unreviewed = list.filter(function (r) { return !isReviewed(r); });
      unreviewed.sort(function (a, b) {
        return num(b.lastReviewedAt, 0) - num(a.lastReviewedAt, 0);
      });

      var reviewed = list.filter(function (r) { return isReviewed(r); });
      reviewed.sort(function (a, b) {
        return num(b.lastSessionAt || b.lastReviewedAt, 0) -
          num(a.lastSessionAt || a.lastReviewedAt, 0);
      });

      return { unreviewed: unreviewed, reviewed: reviewed };
    },

    /* The state of one term, as the label the list shows next to it.
       The label says what the learner still has to do with the word:
       a word that was flagged but never looked at is still to review,
       and a word that has been through a round carries how it went. */
    labelFor: function (record) {
      if (!record || typeof record !== 'object') return { text: 'To review', kind: 'todo' };
      if (!isReviewed(record)) return { text: 'To review', kind: 'todo' };
      if (record.status === 'again') return { text: 'Reviewed · Needs practice', kind: 'again' };
      if (isMastered(record) || num(record.masteredAt, 0) > 0) {
        return { text: 'Reviewed · Mastered', kind: 'mastered' };
      }
      return { text: 'Reviewed · Still learning', kind: 'learning' };
    },
  };

  window.LH_REVIEW = api;
})();
