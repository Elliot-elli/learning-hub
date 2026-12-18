"""Reverse validation: break each of this iteration's rules on purpose and
make sure the checks notice.

Usage:
    python tools/verify_v34_negatives.py

Every case edits one file, rebuilds the site, runs the checks and
requires them to FAIL. A case that still passes proves the check cannot
see the thing it claims to check, so it is a broken test, not a pass.

The files are restored after each case, and the tree is compared with a
full digest baseline taken before the run: a case that leaks a change is
a failure of this script, not of the product.

Five kinds of check are used, and each case says which one it expects
to catch it:

    content   tools/verify_content.py        cards, archive keys, chapters
    cnap      tools/verify_cnap_sources.py   the deck against its product
    titles    tools/verify_build_titles.py   the rule that reads a row
    browser   tools/verify_v34_modules.js    what the site shows
    build     tools/build.py                 a deck the site cannot load

This round put the AD site's Literature subject in, whose one row is
named after the book it covers. A row may say which course sections it
holds in its title or in a field of its own, and the two have to agree
when a row uses both. So the cases fall into four groups:

  * the cards themselves: a definition edited by hand, a word changed,
    a card left out;
  * the archive contract: an archive key changed, a deck cut into
    different chapters;
  * the row on the page: a row renamed, a row pointing at the wrong
    deck, a row taken off the page, a row pointing at the other site's
    deck;
  * the new way of saying which section a row covers: the field taken
    away, the field and the title disagreeing, the field naming a
    section another row already holds, the field naming a section
    nobody holds.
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

MODULE = 'content/modules/ad-literature-novel.json'
SITES = 'content/sites/ad.json'

CASES = [
    # ---------- the cards themselves ----------
    {
        'name': 'a definition of the Literature deck is edited by hand',
        'file': MODULE,
        'edit': 'definition',
        'check': 'cnap',
        'expect': '不是逐卡一致',
    },
    {
        'name': 'the first word of the Literature deck is changed',
        'file': MODULE,
        'edit': 'first_term',
        'check': 'cnap',
        'expect': '不是逐卡一致',
    },
    {
        'name': 'the last word of the Literature deck is changed',
        'file': MODULE,
        'edit': 'last_term',
        'check': 'cnap',
        'expect': '不是逐卡一致',
    },
    {
        'name': 'a card of the Literature deck is left out',
        'file': MODULE,
        'edit': 'drop_card',
        'check': 'cnap',
        'expect': '不是逐卡一致',
    },
    # ---------- the contract with the learner's archive ----------
    {
        'name': 'the archive key of the Literature deck is changed',
        'file': MODULE,
        'edit': 'store_key',
        'check': 'content',
        'expect': 'storeKey changed',
    },
    {
        'name': 'the Literature deck is given a different chapter cut',
        'file': MODULE,
        'edit': 'split_chapter',
        'check': 'content',
        'expect': 'chapter layout changed',
    },
    # ---------- the row on the page ----------
    {
        'name': 'the row is renamed',
        'file': SITES,
        'edit': 'rename_row',
        'check': 'browser',
        'expect': 'the row is named after the book',
    },
    {
        'name': 'the row points at the wrong deck',
        'file': SITES,
        'edit': 'wrong_module',
        'check': 'browser',
        'expect': ['the row opens its own deck', 'duplicate storeKey'],
    },
    {
        'name': 'the row is taken off the subject page',
        'file': SITES,
        'edit': 'drop_row',
        'check': 'browser',
        # The subject is left with no rows at all, and an empty
        # subject is not something the build refuses -- there is no
        # gap and no overlap left to find. The Subjects card is where
        # it shows: the subject is there, and it holds nothing.
        'expect': ['the subjects page counts the one course section',
                   'the subjects page counts every card of the subject'],
    },
    {
        'name': 'a row points at an AP deck',
        'file': SITES,
        'edit': 'ap_module',
        'check': 'browser',
        # The deck exists and its archive key is its own, so the build
        # has nothing to refuse. Only the page shows the mistake.
        'expect': 'the AD site ships no AP deck',
    },
    # ---------- the new way of saying which section a row covers ----------
    {
        'name': 'the row stops saying which course section it covers',
        'file': SITES,
        'edit': 'drop_field',
        'check': 'titles',
        # The title is a name and carries no number, so without the
        # field nothing says which section the row holds.
        'expect': ['does not say how many course sections',
                   'neither the title nor the field says'],
    },
    {
        'name': 'the field and the title disagree',
        'file': SITES,
        'edit': 'conflict_field',
        'check': 'titles',
        'expect': 'the title and the field disagree',
    },
    {
        'name': 'the field names a section another row already holds',
        'file': SITES,
        'edit': 'overlap_field',
        'check': 'titles',
        'expect': ['do not cover the course sections',
                   'two rows claiming one section'],
    },
    {
        'name': 'the field names a section nobody holds',
        'file': SITES,
        'edit': 'gap_field',
        'check': 'titles',
        'expect': ['do not cover the course sections',
                   'a gap between two named rows'],
    },
    {
        'name': 'the field is not a list of numbers',
        'file': SITES,
        'edit': 'bad_field',
        'check': 'titles',
        'expect': ['a single number instead of a list',
                   'neither the title nor the field says'],
    },
    # ---------- the build's own refusals ----------
    {
        'name': 'a word of the Literature deck is written down twice',
        'file': MODULE,
        'edit': 'duplicate_term',
        'check': 'build',
        'expect': 'duplicate terms',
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


def literature(data):
    return [s for s in data['subjects'] if s['id'] == 'literature'][0]


def apply_edit(text, kind):
    """Change the file in one specific way and return the new text."""
    data = json.loads(text)

    if kind == 'definition':
        data['sections'][0]['levels'][0]['cards'][0]['definition'] = 'edited by hand'
    elif kind == 'first_term':
        data['sections'][0]['levels'][0]['cards'][0]['term'] = 'Changed by hand'
    elif kind == 'last_term':
        levels = data['sections'][0]['levels']
        levels[-1]['cards'][-1]['term'] = 'Changed by hand'
    elif kind == 'drop_card':
        data['sections'][0]['levels'][0]['cards'].pop()
    elif kind == 'store_key':
        data['storeKey'] = data['storeKey'] + 'x'
    elif kind == 'split_chapter':
        # One chapter becomes two. The cards are the same cards, but
        # the cut is part of the contract with the learner's archive.
        levels = data['sections'][0]['levels']
        cards = levels[0]['cards']
        data['sections'][0]['levels'] = [
            {'id': '1.1', 'cards': cards[:10]},
            {'id': '1.2', 'cards': cards[10:]},
        ]
    elif kind == 'duplicate_term':
        cards = data['sections'][0]['levels'][0]['cards']
        cards.append({'term': cards[0]['term'], 'definition': cards[0]['definition']})
    elif kind == 'rename_row':
        for row in literature(data)['sections']:
            if row['id'] == 'literature-novel':
                row['title'] = 'Some Other Book'
    elif kind == 'wrong_module':
        for row in literature(data)['sections']:
            if row['id'] == 'literature-novel':
                row['module'] = 'ad-science-section1'
    elif kind == 'drop_row':
        subject = literature(data)
        subject['sections'] = [s for s in subject['sections']
                               if s['id'] != 'literature-novel']
    elif kind == 'ap_module':
        # The row still opens a deck that exists, and that deck keeps
        # its own archive key -- but it is the other site's deck.
        for row in literature(data)['sections']:
            if row['id'] == 'literature-novel':
                row['module'] = 'ap-science-section2'
    elif kind == 'drop_field':
        for row in literature(data)['sections']:
            if row['id'] == 'literature-novel':
                row.pop('courseSections', None)
    elif kind == 'conflict_field':
        # The title says nothing and the field says section 2, while
        # another row of the same subject holds section 2 as well.
        for row in literature(data)['sections']:
            if row['id'] == 'literature-novel':
                row['title'] = 'Section 1'
                row['courseSections'] = [2]
    elif kind == 'overlap_field':
        # A second row in the same subject takes the section the first
        # row holds. The rows of one subject have to cover the course's
        # sections between them, each of them once, and two rows
        # claiming one section is the case that breaks it.
        subject = literature(data)
        subject['sections'].append({
            'id': 'literature-second',
            'title': 'Another Book',
            'courseSections': [1],
            'module': 'ad-literature-novel',
        })
    elif kind == 'gap_field':
        # The Literature row takes section 2, which nobody holds, so
        # section 1 belongs to nobody.
        for row in literature(data)['sections']:
            if row['id'] == 'literature-novel':
                row['courseSections'] = [2]
    elif kind == 'bad_field':
        for row in literature(data)['sections']:
            if row['id'] == 'literature-novel':
                row['courseSections'] = 1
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


def product_files():
    """The built site, which the injections also change.

    A case that edits a deck and rebuilds leaves the product with the
    defect in it. The source file is put back, but the product is not
    rebuilt, so it keeps the card that was dropped. The next round of
    checks would then read a product nobody shipped. So the product
    is rebuilt when the run is over and compared here as well.
    """
    out = []
    base = os.path.join(ROOT, 'site')
    for dirpath, dirnames, filenames in os.walk(base):
        dirnames[:] = [d for d in dirnames if d != 'legacy']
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
        command = [PY, os.path.join(TOOLS, 'verify_content.py')]
    elif kind == 'cnap':
        command = [PY, os.path.join(TOOLS, 'verify_cnap_sources.py')]
    elif kind == 'titles':
        command = [PY, os.path.join(TOOLS, 'verify_build_titles.py')]
    elif kind == 'browser':
        # The browser checks read the built site, so the site has to be
        # built again after the edit. Without this they would look at
        # the previous build and pass whatever was broken.
        code, output = build()
        if code != 0:
            return code, output
        command = [NODE, os.path.join(TOOLS, 'verify_v34_modules.js')]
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

    watched = tracked_files() + product_files()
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

    # The built site has to come back too. A case that edits a deck
    # and rebuilds leaves the product holding the defect; the source
    # file is put back but the product is not rebuilt, so it keeps
    # the card that was dropped. The next round of checks would read
    # a product nobody shipped. So the product is rebuilt when the
    # run is over and compared here as well.
    code, output = build()
    if code != 0:
        print('\nFAIL: the site does not build again')
        print(output)
        failures.append('the site does not build again')
    after = digest_tree(watched)
    changed = [rel for rel in watched if before.get(rel) != after.get(rel)]
    if changed:
        print('\nFAIL: %d file(s) did not come back unchanged' % len(changed))
        for rel in changed[:10]:
            print('  - %s' % rel)
        failures.append('tree not clean')
    else:
        print('[ok] the tree and the built site came back clean')

    if failures:
        print('\nFAIL: %d injection(s) got through' % len(failures))
        for name in failures:
            print('  - %s' % name)
        return 1

    print('\nall %d injections were caught, the tree is clean' % len(CASES))
    return 0


if __name__ == '__main__':
    sys.exit(main())
