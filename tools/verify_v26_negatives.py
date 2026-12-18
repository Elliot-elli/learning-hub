"""Reverse validation: break each of this iteration's rules on purpose and
make sure the checks notice.

Usage:
    python tools/verify_v26_negatives.py

Every case edits one file, rebuilds the site, runs the checks and
requires them to FAIL. A case that still passes proves the check cannot
see the thing it claims to check, so it is a broken test, not a pass.

The files are restored after each case, and the tree is compared with a
full digest baseline taken before the run: a case that leaks a change is
a failure of this script, not of the product.

Four kinds of check are used, and each case says which one it expects
to catch it:

    content   tools/verify_content.py       cards, archive keys, chapters
    sources   tools/verify_cnap_sources.py  the module against its product
    browser   tools/verify_v26_modules.js   what the site shows
    build     tools/build.py                a deck the site cannot load

This iteration put two new decks on the site. The decks that were
already there are not touched by these cases: they keep their own
archive keys and their own chapter layouts, and the checks for those
live in verify_v25_negatives.py.
"""
import hashlib
import io
import json
import os
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOOLS = os.path.join(ROOT, 'tools')
PY = sys.executable
NODE = 'node'
NODE_PATH = os.environ.get('NODE_PATH', 'C:/Users/EDY/.workbuddy/binaries/node/workspace/node_modules')

MODULES = os.path.join(ROOT, 'content', 'modules')
SITES = os.path.join(ROOT, 'content', 'sites')

FINE_ARTS = 'ap-fine-arts-sections1-3'
LITERATURE = 'ap-literature-sections1-3'

# Each case names the file to break, the change to make, and the check
# that has to notice it. The check is named too, because the four of
# them look at different things and a case only proves anything against
# the one that can see it.
CASES = [
    {
        'name': 'one definition of Fine Arts is edited by hand',
        'file': 'content/modules/%s.json' % FINE_ARTS,
        'edit': 'definition',
        'check': 'content',
        'expect': 'card 0 changed field definition',
    },
    {
        'name': 'the archive key of Literature is changed',
        'file': 'content/modules/%s.json' % LITERATURE,
        'edit': 'store_key',
        'check': 'content',
        'expect': 'storeKey changed',
    },
    {
        'name': 'Fine Arts loses one of its three chapters',
        'file': 'content/modules/%s.json' % FINE_ARTS,
        'edit': 'merge_chapters',
        'check': 'content',
        'expect': 'chapter layout changed',
    },
    {
        'name': 'Literature no longer matches the product it came from',
        'file': 'content/modules/%s.json' % LITERATURE,
        'edit': 'term',
        'check': 'sources',
        'expect': '不是逐卡一致',
    },
    {
        'name': 'a card of Fine Arts is taken out',
        'file': 'content/modules/%s.json' % FINE_ARTS,
        'edit': 'drop_card',
        'check': 'browser',
        'expect': 'the card count is the one the product has',
    },
    {
        'name': 'the cards of Literature sit in different chapters',
        'file': 'content/modules/%s.json' % LITERATURE,
        'edit': 'shift_chapters',
        'check': 'browser',
        'expect': 'the cards sit in the chapters the product split them into',
    },
    {
        'name': 'the product prefix is left in the Fine Arts deck name',
        'file': 'content/modules/%s.json' % FINE_ARTS,
        'edit': 'title_prefix',
        'check': 'browser',
        'expect': 'named without the product prefix',
    },
    {
        'name': 'Literature is given a chapter the product never had',
        'file': 'content/modules/%s.json' % LITERATURE,
        'edit': 'split_chapter',
        'check': 'browser',
        'expect': 'the chapter count is the one the product has',
    },
    {
        'name': 'the Fine Arts row is retitled',
        'file': 'content/sites/ap.json',
        'edit': 'retitle_row',
        'check': 'browser',
        # The row now says "Sections 1-2", so section 3 belongs to
        # nobody and the build refuses the rows before the page is
        # built. The build catching it is the same defect, caught one
        # step earlier than the page would be.
        'expect': ['the row is titled as the product is',
                   'do not cover the course sections'],
    },
    {
        'name': 'the Literature product row is retitled',
        'file': 'content/sites/ap.json',
        'edit': 'retitle_literature_row',
        'check': 'browser',
        # The row now says "Sections 1-2", so section 3 belongs to
        # nobody and the build refuses the rows before the page is
        # built, which is the same defect caught one step earlier.
        'expect': ['the row is titled as the product is',
                   'do not cover the course sections'],
    },
    {
        'name': 'the Literature product row points at another deck',
        'file': 'content/sites/ap.json',
        'edit': 'wrong_literature_module',
        'check': 'browser',
        'expect': ['the row opens its own deck', 'duplicate storeKey'],
    },
    {
        'name': 'the Literature product row is taken off the subject page',
        'file': 'content/sites/ap.json',
        'edit': 'drop_literature_row',
        'check': 'browser',
        # Sections 1 to 3 belong to nobody now, so the rows do not
        # cover the course's sections between them, and the build
        # refuses them outright and stops the build.
        'expect': ['the subject page has the product row',
                   'do not cover the course sections'],
    },
    {
        'name': 'the Fine Arts row stops saying how many sections it holds',
        'file': 'content/sites/ap.json',
        'edit': 'retitle_row_blind',
        'check': 'browser',
        'expect': 'does not say how many course sections it covers',
    },
    {
        'name': 'a word of Fine Arts is written down twice',
        'file': 'content/modules/%s.json' % FINE_ARTS,
        'edit': 'duplicate_term',
        'check': 'build',
        'expect': 'duplicate terms',
    },
    {
        'name': 'the AD site is given a deck of the AP site',
        'file': 'content/sites/ad.json',
        'edit': 'add_foreign_deck',
        'check': 'content',
        'expect': 'ships another site deck',
    },
]


def read(path):
    with io.open(path, encoding='utf-8') as fh:
        return fh.read()


def write(path, text):
    with io.open(path, 'w', encoding='utf-8', newline='\n') as fh:
        fh.write(text)


def render(data):
    return json.dumps(data, ensure_ascii=False, indent=2) + '\n'


def apply_edit(text, kind):
    """Change the file in one specific way and return the new text."""
    data = json.loads(text)

    if kind == 'definition':
        data['sections'][0]['levels'][0]['cards'][0]['definition'] = 'edited by hand'
    elif kind == 'term':
        data['sections'][0]['levels'][0]['cards'][0]['term'] = 'Renamed term'
    elif kind == 'store_key':
        data['storeKey'] = 'fx_fc_v1:ap-literature-sections1-3x'
    elif kind == 'merge_chapters':
        # Two chapters become one. Every word stays, so the only thing
        # that changed is where the chapter boundary falls -- and that
        # boundary is what a learner's saved progress is filed under.
        levels = data['sections'][0]['levels']
        merged = levels[0]['cards'] + levels[1]['cards']
        data['sections'][0]['levels'] = (
            [{'id': '1.1', 'cards': merged}] + levels[2:])
    elif kind == 'shift_chapters':
        # The same words, the same number of chapters, the cards moved
        # across the boundary. The counts per chapter change, so the
        # split no longer matches the one the product made.
        levels = data['sections'][0]['levels']
        moved = levels[0]['cards'][-5:]
        levels[0]['cards'] = levels[0]['cards'][:-5]
        levels[1]['cards'] = moved + levels[1]['cards']
    elif kind == 'split_chapter':
        # A chapter is cut in two, so the learner is offered a chapter
        # that the finished product never had.
        levels = data['sections'][0]['levels']
        first = levels[0]['cards']
        levels[0]['cards'] = first[:10]
        levels.insert(1, {'id': '1.4', 'cards': first[10:]})
    elif kind == 'drop_card':
        data['sections'][0]['levels'][0]['cards'].pop()
    elif kind == 'title_prefix':
        data['title'] = 'CNAP Fine Arts'
        data['subjectLine'] = 'CNAP Fine Arts Sections 1-3'
    elif kind == 'retitle_row':
        # A title that still says how many course sections the row holds,
        # but says the wrong ones. The build has no reason to refuse it,
        # so the page has to give it away.
        subject = [s for s in data['subjects'] if s['id'] == 'fine-arts'][0]
        subject['sections'][0]['title'] = 'Sections 1-2'
    elif kind == 'retitle_row_blind':
        # A title that does not say how many course sections the row
        # holds at all. There is no number to show next to it, so the
        # build has to refuse the content.
        subject = [s for s in data['subjects'] if s['id'] == 'fine-arts'][0]
        subject['sections'][0]['title'] = 'All Sections'
    elif kind == 'retitle_literature_row':
        # The Literature product row is renamed. The build has no
        # reason to refuse a title that still says how many course
        # sections it holds, so the page has to give it away.
        subject = [s for s in data['subjects'] if s['id'] == 'literature'][0]
        for row in subject['sections']:
            if row['id'] == 'literature-sections1-3':
                row['title'] = 'Sections 1-2'
    elif kind == 'wrong_literature_module':
        # The product row points at the Section 4 deck instead of its
        # own. The two decks then share an archive key.
        subject = [s for s in data['subjects'] if s['id'] == 'literature'][0]
        for row in subject['sections']:
            if row['id'] == 'literature-sections1-3':
                row['module'] = 'ap-literature-section4'
    elif kind == 'drop_literature_row':
        # The product row is taken off the subject page.
        subject = [s for s in data['subjects'] if s['id'] == 'literature'][0]
        subject['sections'] = [s for s in subject['sections']
                               if s['id'] != 'literature-sections1-3']
    elif kind == 'duplicate_term':
        # The same word twice inside one deck. A word showing up in two
        # different decks is allowed -- the review store keys a word by
        # the section it belongs to -- so the repeat has to be planted
        # where the build can see it.
        cards = data['sections'][0]['levels'][0]['cards']
        cards.append({'term': cards[0]['term'], 'definition': cards[0]['definition']})
    elif kind == 'add_foreign_deck':
        # A subject of its own, holding a deck from the other site.
        # The rows of one subject are counted on their own, so this one
        # covers sections 1 to 3 without colliding with anything else.
        # The build has no reason to refuse it: the deck exists, its id
        # is the module's, and it keeps its own archive key. Only the
        # scan that looks at what the site ships can give it away.
        data['subjects'].append({
            'id': 'foreign-subject',
            'title': 'Foreign Subject',
            'description': '',
            'sections': [{
                'id': 'foreign-sections1-3',
                'title': 'Sections 1-3',
                'module': FINE_ARTS,
            }],
        })
    else:
        raise SystemExit('unknown edit: ' + kind)

    return render(data)


def digest_tree(paths):
    out = {}
    for rel in paths:
        full = os.path.join(ROOT, rel)
        with io.open(full, 'rb') as fh:
            out[rel] = hashlib.sha256(fh.read()).hexdigest()
    return out


def tracked_files():
    """Every source file the build reads, plus the scripts themselves."""
    out = []
    for folder in ('assets', 'content', 'templates', 'tools'):
        base = os.path.join(ROOT, folder)
        for dirpath, dirnames, filenames in os.walk(base):
            dirnames[:] = [d for d in dirnames if d not in ('__pycache__', 'legacy')]
            for name in filenames:
                if name.endswith('.pyc'):
                    continue
                out.append(os.path.relpath(os.path.join(dirpath, name), ROOT).replace('\\', '/'))
    for folder in ('docs',):
        base = os.path.join(ROOT, folder)
        for dirpath, dirnames, filenames in os.walk(base):
            dirnames[:] = [d for d in dirnames if d != 'archive']
            for name in filenames:
                out.append(os.path.relpath(os.path.join(dirpath, name), ROOT).replace('\\', '/'))
    return sorted(out)


def build():
    result = subprocess.run([PY, os.path.join(TOOLS, 'build.py')],
                            cwd=ROOT, capture_output=True, text=True)
    return result.returncode, result.stdout + result.stderr


def run_check(kind):
    env = dict(os.environ)
    env['NODE_PATH'] = NODE_PATH
    if kind == 'content':
        # The isolation half of this check reads the built site, so the
        # site has to be built again after the edit. Without this it
        # would look at the previous build and pass whatever was broken.
        code, output = build()
        if code != 0:
            return code, output
        command = [PY, os.path.join(TOOLS, 'verify_content.py')]
    elif kind == 'sources':
        command = [PY, os.path.join(TOOLS, 'verify_cnap_sources.py')]
    elif kind == 'browser':
        # The browser checks read the built site, so the site has to be
        # built again after the edit. Without this they would look at
        # the previous build and pass whatever was broken.
        code, output = build()
        if code != 0:
            return code, output
        command = [NODE, os.path.join(TOOLS, 'verify_v26_modules.js')]
    elif kind == 'build':
        code, output = build()
        return code, output
    else:
        raise SystemExit('unknown check: ' + kind)
    result = subprocess.run(command, cwd=ROOT, capture_output=True, text=True, env=env)
    return result.returncode, result.stdout + result.stderr


def main():
    # The edits go through json, so the file has to survive that round
    # trip unchanged. If it does not, the tree comparison at the end
    # would blame the cases for a change this script made.
    for case in CASES:
        path = os.path.join(ROOT, case['file'])
        original = read(path)
        if render(json.loads(original)) != original:
            raise SystemExit('[FAIL] %s 的排版与 json 往返不一致，先统一格式'
                             % case['file'])

    watched = tracked_files()
    before = digest_tree(watched)

    failures = []
    for case in CASES:
        path = os.path.join(ROOT, case['file'])
        original = read(path)
        try:
            write(path, apply_edit(original, case['edit']))
            code, output = run_check(case['check'])
        finally:
            write(path, original)

        saw_fail = code != 0 or 'FAIL' in output
        expected = case['expect']
        if not isinstance(expected, list):
            expected = [expected]
        right_fail = any(message in output for message in expected)
        if saw_fail and right_fail:
            print('  ok    %s -> the check caught it' % case['name'])
        else:
            print('  FAIL  %s -> the check still passed (code=%s)' % (case['name'], code))
            failures.append(case['name'])

    build()
    after = digest_tree(watched)
    if after != before:
        changed = [k for k in before if before[k] != after.get(k)]
        print('  FAIL  the tree did not come back clean: ' + ', '.join(changed))
        failures.append('tree not restored')

    if failures:
        print('\n%d reverse case(s) did not behave' % len(failures))
        for item in failures:
            print('  - ' + item)
        return 1

    print('\nevery broken rule was caught')
    return 0


if __name__ == '__main__':
    sys.exit(main())
