"""Compare the built site against the archived baseline.

Usage:
    python tools/verify_content.py [--baseline <dir>]

Two questions are answered separately:

  1. Did any card, answer or definition change? The decks in
     content/modules/ are compared card by card with the snapshot of
     the last accepted state.
  2. Did any site's archive key or chapter order change? Those are
     contract with the learner's existing progress.

The isolation check looks at what the site actually loads: the module
lists in the compiled data and the subject names in the pages. Comments
are stripped before scanning, because the shared engine mentions an
earlier module name in its header comment and that is not content.

The baseline is searched for rather than hard coded, so the script works
from the iteration workspace and from the merged site alike. Pass
--baseline to point at it explicitly.
"""
import io
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODULES = os.path.join(ROOT, 'content', 'modules')
SITES = os.path.join(ROOT, 'content', 'sites')
DIST = os.path.join(ROOT, 'site')

# The rule for reading a course section count out of a row title lives in
# the build, so it is read from there rather than written a second time.
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build  # noqa: E402

# The content contract lives in docs/baseline: it holds the last
# accepted state of every deck. The older archive is searched too, so
# the script still works in a checkout that predates the contract.
BASELINE_CANDIDATES = [
    os.path.join(ROOT, 'docs', 'baseline'),
    os.path.join(ROOT, 'docs', 'archive', 'iter-01', '_baseline', 'learning-hub-v2'),
    os.path.join(ROOT, '..', 'iterations', 'iter-01', '_baseline', 'learning-hub-v2'),
    os.path.join(ROOT, '..', '_baseline', 'learning-hub-v2'),
    os.path.join(ROOT, '_baseline', 'learning-hub-v2'),
    os.path.join(ROOT, '..', '..', 'iterations', 'iter-01', '_baseline', 'learning-hub-v2'),
]


def has_baseline_shape(candidate):
    """A baseline holds the decks under content/<programme>/."""
    content = os.path.join(candidate, 'content')
    if not os.path.isdir(content):
        return False
    for programme in ('ap', 'ad'):
        if os.path.isdir(os.path.join(content, programme)):
            return True
    return False


def find_baseline():
    """Locate the archived baseline, or report where it was looked for."""
    argv = sys.argv[1:]
    if '--baseline' in argv:
        index = argv.index('--baseline')
        if index + 1 >= len(argv):
            raise SystemExit('--baseline needs a directory')
        explicit = os.path.abspath(argv[index + 1])
        if not has_baseline_shape(explicit):
            raise SystemExit(
                'not a baseline directory (no content/ap or content/ad): ' + explicit)
        return os.path.join(explicit, 'content')

    for candidate in BASELINE_CANDIDATES:
        if has_baseline_shape(candidate):
            return os.path.join(candidate, 'content')
    raise SystemExit(
        'baseline not found. Looked in:\n  - '
        + '\n  - '.join(BASELINE_CANDIDATES)
        + '\nPass --baseline <dir> to point at it.')


BASELINE = find_baseline()

# Which decks belong to which site, and which belong to the other site.
SITE_DECKS = {
    'ap': ['ap-science-section1', 'ap-science-section2', 'ap-science-section3',
           'ap-social-science-section1',
           'ap-social-science-section2', 'ap-social-science-section3',
           'ap-social-science-section4',
           'ap-fine-arts-sections1-3', 'ap-fine-arts-section4',
           'ap-fine-arts-section5',
           'ap-literature-sections1-3',
           'ap-literature-section4'],
    'ad': ['ad-science-section1', 'ad-science-section2',
           'ad-science-section3',
           'ad-economics-section1', 'ad-economics-section2',
           'ad-literature-novel'],
}

DECK_FILES = {
    'ap-science-section1': 'ap/ap-science-section1.json',
    'ap-science-section2': 'ap/ap-science-section2.json',
    'ap-science-section3': 'ap/ap-science-section3.json',
    'ap-social-science-section1': 'ap/ap-social-science-section1.json',
    'ap-social-science-section2': 'ap/ap-social-science-section2.json',
    'ap-social-science-section3': 'ap/ap-social-science-section3.json',
    'ap-social-science-section4': 'ap/ap-social-science-section4.json',
    'ap-fine-arts-sections1-3': 'ap/ap-fine-arts-sections1-3.json',
    'ap-fine-arts-section4': 'ap/ap-fine-arts-section4.json',
    'ap-fine-arts-section5': 'ap/ap-fine-arts-section5.json',
    'ap-literature-sections1-3': 'ap/ap-literature-sections1-3.json',
    'ap-literature-section4': 'ap/ap-literature-section4.json',
    'ad-science-section1': 'ad/ad-science-section1.json',
    'ad-science-section2': 'ad/ad-science-section2.json',
    'ad-science-section3': 'ad/ad-science-section3.json',
    'ad-economics-section1': 'ad/ad-economics-section1.json',
    'ad-economics-section2': 'ad/ad-economics-section2.json',
    'ad-literature-novel': 'ad/ad-literature-novel.json',
}

# Page text that must not appear in the other site's pages.
#
# Only a subject the other site does not have goes in here. Two sites
# may hold a subject of the same name -- Science and Literature are
# both on the AP site and on the AD site now -- and a name that both
# hold cannot be a leak. What separates the two sites is the deck
# prefix, which is checked above; the subject names here are the
# second half of the same boundary.
FOREIGN_TEXT = {
    'ap': ['Art History', 'Economics'],
    'ad': ['Social Science', 'Fine Arts'],
}


def strip_comments(text):
    """Remove block and line comments so source scans only see real code."""
    text = re.sub(r'/\*.*?\*/', '', text, flags=re.S)
    text = re.sub(r'(?m)^\s*//.*$', '', text)
    return text


def read(path):
    with io.open(path, encoding='utf-8') as fh:
        return fh.read()


def deck_cards(path):
    """Flatten a deck into comparable records."""
    data = json.loads(read(path))
    cards = []
    for section in data.get('sections', []):
        for level in section.get('levels', []):
            for card in level.get('cards', []):
                cards.append({
                    'term': card.get('term'),
                    'definition': card.get('definition'),
                    'source': card.get('source'),
                })
    return data, cards


def chapter_layout(data):
    """How the cards are cut into chapters.

    The engine renumbers the chapters when it boots (chapter1,
    chapter2 ...) and that name is what the archive is filed under, so
    the cut is part of the contract. Moving a card from one chapter to
    another changes nothing for the learner but moves every chapter
    after it, and the learner comes back to a chapter that has moved.
    """
    layout = []
    for section in data.get('sections', []):
        for level in section.get('levels', []):
            layout.append(len(level.get('cards', [])))
    return layout


def check_cards(problems):
    """Every card must match the archived deck exactly."""
    checked = 0
    for deck_id, rel in sorted(DECK_FILES.items()):
        base_path = os.path.join(BASELINE, rel)
        new_path = os.path.join(MODULES, deck_id + '.json')
        if not os.path.exists(base_path):
            problems.append('baseline deck missing: ' + rel)
            continue
        if not os.path.exists(new_path):
            problems.append('deck missing: content/modules/' + deck_id + '.json')
            continue

        base_data, base_cards = deck_cards(base_path)
        new_data, new_cards = deck_cards(new_path)

        if base_data.get('storeKey') != new_data.get('storeKey'):
            problems.append('%s storeKey changed: %s -> %s'
                            % (deck_id, base_data.get('storeKey'), new_data.get('storeKey')))

        base_layout = chapter_layout(base_data)
        new_layout = chapter_layout(new_data)
        if base_layout != new_layout:
            problems.append('%s chapter layout changed: %s -> %s'
                            % (deck_id, base_layout, new_layout))

        if len(base_cards) != len(new_cards):
            problems.append('%s card count changed: %d -> %d'
                            % (deck_id, len(base_cards), len(new_cards)))
            continue

        for index, (old, new) in enumerate(zip(base_cards, new_cards)):
            for field in ('term', 'definition', 'source'):
                if old[field] != new[field]:
                    problems.append('%s card %d changed field %s'
                                    % (deck_id, index, field))
            checked += 1
    return checked


def check_contracts(problems):
    """Store keys and chapter counts must stay as they were."""
    for deck_id, rel in sorted(DECK_FILES.items()):
        new_path = os.path.join(MODULES, deck_id + '.json')
        if not os.path.exists(new_path):
            continue
        data = json.loads(read(new_path))
        chapters = sum(len(s.get('levels', [])) for s in data.get('sections', []))
        if not data.get('storeKey'):
            problems.append('%s has no storeKey' % deck_id)
        if chapters < 1:
            problems.append('%s has no chapters' % deck_id)


def check_isolation(problems):
    """A site must not load another site's decks or mention its subjects."""
    for site, own in sorted(SITE_DECKS.items()):
        site_dir = os.path.join(DIST, site)
        if not os.path.isdir(site_dir):
            problems.append('site not built: site/' + site)
            continue

        foreign = [d for d in DECK_FILES if d not in own]

        modules_js = os.path.join(site_dir, 'assets', 'data', 'modules.js')
        if not os.path.exists(modules_js):
            problems.append('%s missing modules.js' % site)
        else:
            text = read(modules_js)
            for deck in foreign:
                if '"%s"' % deck in text:
                    problems.append('%s ships another site deck: %s' % (site, deck))
            for deck in own:
                if '"%s"' % deck not in text:
                    problems.append('%s is missing its own deck: %s' % (site, deck))

        site_js = os.path.join(site_dir, 'assets', 'data', 'site.js')
        if not os.path.exists(site_js):
            problems.append('%s missing site.js' % site)
        else:
            text = read(site_js)
            for deck in foreign:
                if deck in text:
                    problems.append('%s site data names another site deck: %s' % (site, deck))

        # Page text is scanned with comments removed, so the shared
        # engine's header comment about an earlier module does not count.
        for root, _, files in os.walk(site_dir):
            for name in files:
                if not name.endswith(('.html', '.js')):
                    continue
                path = os.path.join(root, name)
                text = strip_comments(read(path))
                for deck in foreign:
                    if deck in text:
                        problems.append('%s mentions another site deck in %s'
                                        % (site, os.path.relpath(path, DIST)))
                for word in FOREIGN_TEXT.get(site, []):
                    if word in text:
                        problems.append('%s mentions %r in %s'
                                        % (site, word, os.path.relpath(path, DIST)))


def check_section_counts(problems):
    """The course section count must agree with the row title it is read
    from.

    The site shows that count on the Subjects card and on the overview
    row, and the subject page shows the title it came from. A row can
    hold more than one course section -- the Fine Arts and Literature
    products each arrive holding Sections 1-3 -- so counting the rows
    would say "1 section" beside a title that says "Sections 1-3".
    """
    for site in sorted(os.listdir(SITES)):
        if not site.endswith('.json'):
            continue
        sid = site[:-5]
        config = json.loads(read(os.path.join(SITES, site)))

        built_path = os.path.join(DIST, sid, 'assets', 'data', 'site.js')
        if not os.path.exists(built_path):
            problems.append('site not built: site/' + sid)
            continue
        text = read(built_path)
        data = json.loads(text[text.index('{'):text.rindex('};') + 1])
        built = dict((s['id'], s) for s in data.get('subjects', []))

        for subject in config.get('subjects', []):
            rows = built.get(subject['id'], {}).get('sections', [])
            if len(rows) != len(subject.get('sections', [])):
                problems.append('%s: built rows differ from the config'
                                % subject['id'])
                continue
            for row, source in zip(rows, subject['sections']):
                expected = build.row_course_count(source)
                if expected is None:
                    problems.append('%s: row %r does not say how many '
                                    'course sections it covers'
                                    % (subject['id'], source['title']))
                    continue
                if row.get('courseSections') != expected:
                    problems.append('%s: row %s carries %s course sections, '
                                    'its own entry says %d'
                                    % (subject['id'], row.get('id'),
                                       row.get('courseSections'), expected))

    # The front end must count what the titles say. Counting the rows
    # instead is the mistake this check exists to catch.
    for site in sorted(os.listdir(SITES)):
        if not site.endswith('.json'):
            continue
        sid = site[:-5]
        path = os.path.join(DIST, sid, 'assets', 'js', 'site.js')
        if not os.path.exists(path):
            continue
        text = read(path)
        if 'subject.sections.length' in text:
            problems.append('%s: site.js counts rows instead of course '
                            'sections' % sid)
        if 'courseSections(subject)' not in text:
            problems.append('%s: site.js does not read the course section '
                            'count' % sid)


def main():
    problems = []
    checked = check_cards(problems)
    check_contracts(problems)
    check_isolation(problems)
    check_section_counts(problems)

    if problems:
        print('FAIL: %d problem(s)' % len(problems))
        for problem in problems:
            print('  - ' + problem)
        return 1

    print('%d cards match the baseline deck by deck' % checked)
    print('store keys and chapter layouts unchanged')
    print('each site loads only its own decks')
    print('course section counts agree with their row titles')
    return 0


if __name__ == '__main__':
    sys.exit(main())
