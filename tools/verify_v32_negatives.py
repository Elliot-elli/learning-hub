"""Reverse validation: break each of this iteration's rules on purpose and
make sure the checks notice.

Usage:
    python tools/verify_v32_negatives.py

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
    txt       tools/verify_txt_sources.py    the deck against its word list
    browser   tools/verify_v32_modules.js    what the site shows
    build     tools/build.py                 a deck the site cannot load

This round put the AD site's Science subject in, and took Art History
out. So the cases fall into four groups:

  * the cards themselves: a definition edited by hand, a word changed,
    a card left out;
  * the archive contract: an archive key changed, a deck cut into
    different chapters, a chapter size written down wrong;
  * the rows on the page: a row renamed, a row pointing at the wrong
    deck, a row taken off the page, a row pointing at the other site's
    deck, a course section nobody covers, two rows claiming one
    section;
  * the subject that was taken out: its name put back in the site's
    data, and its name put back on the subject page.

The cases that touch the built site come last, so the checks that read
the content files see a site that still holds what was last built for
them.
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

MODULE1 = 'content/modules/ad-science-section1.json'
MODULE2 = 'content/modules/ad-science-section2.json'
MODULE3 = 'content/modules/ad-science-section3.json'
SITES = 'content/sites/ad.json'
SOURCES = 'docs/baseline/txt-sources.json'

CASES = [
    # ---------- the cards themselves ----------
    {
        'name': 'a definition of AD Section 1 is edited by hand',
        'file': MODULE1,
        'edit': 'definition',
        'check': 'cnap',
        'expect': '不是逐卡一致',
    },
    {
        'name': 'a definition of AD Section 2 is edited by hand',
        'file': MODULE2,
        'edit': 'definition',
        'check': 'cnap',
        'expect': '不是逐卡一致',
    },
    {
        'name': 'a definition of AD Section 3 is edited by hand',
        'file': MODULE3,
        'edit': 'definition',
        'check': 'txt',
        'expect': '不是逐卡一致',
    },
    {
        'name': 'the first word of AD Section 1 is changed',
        'file': MODULE1,
        'edit': 'first_term',
        'check': 'cnap',
        'expect': '不是逐卡一致',
    },
    {
        'name': 'a card of AD Section 3 is left out',
        'file': MODULE3,
        'edit': 'drop_card',
        'check': 'txt',
        'expect': ['不是逐卡一致', '章节切分变了'],
    },
    # ---------- the contract with the learner's archive ----------
    {
        'name': 'the archive key of AD Section 2 is changed',
        'file': MODULE2,
        'edit': 'store_key',
        'check': 'content',
        'expect': 'storeKey changed',
    },
    {
        'name': 'AD Section 1 is given a second chapter',
        'file': MODULE1,
        'edit': 'split_chapter',
        'check': 'content',
        'expect': 'chapter layout changed',
    },
    {
        'name': 'AD Section 3 is given one chapter less',
        'file': MODULE3,
        'edit': 'merge_chapters',
        'check': 'content',
        'expect': 'chapter layout changed',
    },
    {
        'name': 'the recorded chapter sizes of AD Section 3 are wrong',
        'file': SOURCES,
        'edit': 'wrong_sizes',
        'check': 'txt',
        'expect': '章节张数加起来',
    },
    # ---------- the rows on the page ----------
    {
        'name': 'the Section 1 row is renamed',
        'file': SITES,
        'edit': 'rename_row',
        'check': 'browser',
        # The build refuses a row whose title does not say how many
        # course sections it holds, so it catches this one first.
        'expect': ['Section 1 shows its own title',
                   'does not say how many course sections'],
    },
    {
        'name': 'the Section 2 row points at the Section 1 deck',
        'file': SITES,
        'edit': 'wrong_module',
        'check': 'browser',
        'expect': ['Section 2 opens its own deck', 'duplicate storeKey'],
    },
    {
        'name': 'the Section 3 row is taken off the subject page',
        'file': SITES,
        'edit': 'drop_row',
        'check': 'browser',
        # The rows still cover sections 1 and 2 without a gap, so
        # nothing but the page itself can see that Section 3 is gone.
        'expect': 'the AD subject page lists three rows',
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
    {
        'name': 'a course section is left uncovered',
        'file': SITES,
        'edit': 'gap_in_sections',
        'check': 'browser',
        # Section 3 belongs to nobody now, so the rows do not cover
        # the course's sections between them.
        'expect': ['do not cover the course sections',
                   'holds course sections'],
    },
    {
        'name': 'two rows claim the same course section',
        'file': SITES,
        'edit': 'overlap_in_sections',
        'check': 'browser',
        'expect': ['do not cover the course sections',
                   'holds course sections'],
    },
    # ---------- the subject that was taken out ----------
    {
        'name': 'the AD tagline is put back to Art History',
        'file': SITES,
        'edit': 'art_history_tagline',
        'check': 'browser',
        # The tagline is not printed on the page, so only the site's
        # own data gives it away.
        'expect': 'the AD site shows nothing of Art History',
    },
    {
        'name': 'the AD subject is renamed to Art History',
        'file': SITES,
        'edit': 'art_history_subject',
        'check': 'browser',
        'expect': ['the AD site shows nothing of Art History',
                   'the AD subject is Science'],
    },
    # ---------- the build's own refusals ----------
    {
        'name': 'a word of AD Section 3 is written down twice',
        'file': MODULE3,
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


def science(data):
    return [s for s in data['subjects'] if s['id'] == 'science'][0]


def apply_edit(text, kind):
    """Change the file in one specific way and return the new text."""
    data = json.loads(text)

    if kind == 'definition':
        data['sections'][0]['levels'][0]['cards'][0]['definition'] = 'edited by hand'
    elif kind == 'first_term':
        data['sections'][0]['levels'][0]['cards'][0]['term'] = 'Changed by hand'
    elif kind == 'drop_card':
        data['sections'][0]['levels'][1]['cards'].pop()
    elif kind == 'store_key':
        data['storeKey'] = data['storeKey'] + 'x'
    elif kind == 'split_chapter':
        # One chapter becomes two. The cards are the same cards, but
        # the cut is part of the contract with the learner's archive.
        cards = data['sections'][0]['levels'][0]['cards']
        data['sections'][0]['levels'] = [
            {'id': '1.1', 'cards': cards[:10]},
            {'id': '1.2', 'cards': cards[10:]},
        ]
    elif kind == 'merge_chapters':
        levels = data['sections'][0]['levels']
        merged = levels[0]['cards'] + levels[1]['cards']
        data['sections'][0]['levels'] = [
            {'id': '1.1', 'cards': merged}
        ]
    elif kind == 'duplicate_term':
        cards = data['sections'][0]['levels'][0]['cards']
        cards.append({'term': cards[0]['term'], 'definition': cards[0]['definition']})
    elif kind == 'wrong_sizes':
        data['ad-science-section3']['chapterSizes'] = [19, 17]
    elif kind == 'rename_row':
        subject = science(data)
        for row in subject['sections']:
            if row['id'] == 'science-section1':
                row['title'] = 'Part One'
    elif kind == 'wrong_module':
        subject = science(data)
        for row in subject['sections']:
            if row['id'] == 'science-section2':
                row['module'] = 'ad-science-section1'
    elif kind == 'drop_row':
        subject = science(data)
        subject['sections'] = [s for s in subject['sections']
                               if s['id'] != 'science-section3']
    elif kind == 'ap_module':
        # The row still opens a deck that exists, and that deck keeps
        # its own archive key -- but it is the other site's deck.
        subject = science(data)
        for row in subject['sections']:
            if row['id'] == 'science-section2':
                row['module'] = 'ap-science-section2'
    elif kind == 'gap_in_sections':
        # The rows skip section 3: sections 1 and 2 are there, and
        # section 4 takes section 3's place.
        subject = science(data)
        for row in subject['sections']:
            if row['id'] == 'science-section3':
                row['title'] = 'Section 4'
    elif kind == 'overlap_in_sections':
        # Two rows take section 1 for themselves.
        subject = science(data)
        for row in subject['sections']:
            if row['id'] == 'science-section2':
                row['title'] = 'Section 1'
    elif kind == 'art_history_tagline':
        data['tagline'] = 'Art History flashcards.'
    elif kind == 'art_history_subject':
        science(data)['title'] = 'Art History'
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
    elif kind == 'txt':
        command = [PY, os.path.join(TOOLS, 'verify_txt_sources.py')]
    elif kind == 'browser':
        # The browser checks read the built site, so the site has to be
        # built again after the edit. Without this they would look at
        # the previous build and pass whatever was broken.
        code, output = build()
        if code != 0:
            return code, output
        command = [NODE, os.path.join(TOOLS, 'verify_v32_modules.js')]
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
