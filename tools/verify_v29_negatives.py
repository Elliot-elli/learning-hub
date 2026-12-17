"""Reverse validation: break each of this iteration's rules on purpose and
make sure the checks notice.

Usage:
    python tools/verify_v29_negatives.py

Every case edits one file, rebuilds the site, runs the checks and
requires them to FAIL. A case that still passes proves the check cannot
see the thing it claims to check, so it is a broken test, not a pass.

The files are restored after each case, and the tree is compared with a
full digest baseline taken before the run: a case that leaks a change is
a failure of this script, not of the product.

Four kinds of check are used, and each case says which one it expects
to catch it:

    content   tools/verify_content.py       cards, archive keys, chapters
    sources   tools/verify_txt_sources.py   the module against its list
    browser   tools/verify_v29_modules.js   what the site shows
    build     tools/build.py                a deck the site cannot load

Literature is the awkward one this round: the Sections 1-3 product is
already on the site, and Section 4 was added beside it. Two of the
cases below are about that pair -- a list deck must not merge into the
product deck, and the product deck must not move.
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

MODULE = 'content/modules/ap-literature-section4.json'
PRODUCT = 'content/modules/ap-literature-sections1-3.json'
SITES = 'content/sites/ap.json'
SOURCES = 'docs/baseline/txt-sources.json'

CASES = [
    {
        'name': 'a definition of Section 4 is edited by hand',
        'file': MODULE,
        'edit': 'definition',
        'check': 'sources',
        'expect': '不是逐卡一致',
    },
    {
        'name': 'the archive key of Section 4 is changed',
        'file': MODULE,
        'edit': 'store_key',
        'check': 'content',
        'expect': 'storeKey changed',
    },
    {
        'name': 'Section 4 is given one chapter less',
        'file': MODULE,
        'edit': 'merge_chapters',
        'check': 'content',
        'expect': 'chapter layout changed',
    },
    {
        'name': 'a card of Section 4 is left out',
        'file': MODULE,
        'edit': 'drop_card',
        'check': 'sources',
        'expect': ['不是逐卡一致', '章节切分变了'],
    },
    {
        'name': 'the recorded chapter sizes of Section 4 are wrong',
        'file': SOURCES,
        'edit': 'wrong_sizes',
        'check': 'sources',
        'expect': '章节张数加起来',
    },
    {
        'name': 'a definition of Section 4 does not start with a capital',
        'file': MODULE,
        'edit': 'lowercase_definition',
        'check': 'browser',
        'expect': 'starts with a capital',
    },
    {
        'name': 'a definition of Section 4 ends with two full stops',
        'file': MODULE,
        'edit': 'double_stop',
        'check': 'browser',
        'expect': 'two full stops',
    },
    {
        'name': 'the Section 4 row is renamed',
        'file': SITES,
        'edit': 'rename_section4_row',
        'check': 'browser',
        # The build refuses a row whose title does not say how many
        # course sections it holds, so it catches this one first.
        'expect': ['Section 4 shows its own title',
                   'does not say how many course sections'],
    },
    {
        'name': 'a second number is put in the bracketed name',
        'file': SITES,
        'edit': 'numbered_note',
        'check': 'browser',
        # The note is allowed to name the section. A number of its own
        # is not: the site shows the one in front of the brackets, so
        # two of them means no way to choose.
        'expect': ['does not say how many course sections',
                   'duplicate storeKey'],
    },
    {
        'name': 'the Section 4 row points at the product deck',
        'file': SITES,
        'edit': 'wrong_section4_module',
        'check': 'browser',
        'expect': ['Section 4 opens its own deck', 'duplicate storeKey'],
    },
    {
        'name': 'the Section 4 row is taken off the subject page',
        'file': SITES,
        'edit': 'drop_section4_row',
        'check': 'browser',
        'expect': 'the subject page lists Section 4',
    },
    {
        'name': 'a word of Section 4 is written down twice',
        'file': MODULE,
        'edit': 'duplicate_term',
        'check': 'build',
        'expect': 'duplicate terms',
    },
    {
        'name': 'the Section 4 cards are merged into the product deck',
        'file': PRODUCT,
        'edit': 'absorb_section4',
        'check': 'browser',
        # The build refuses a deck that repeats a word, and the three
        # words Section 4 shares with the product trip that first.
        'expect': ['the product deck is untouched',
                   'the two rows open two different decks',
                   'duplicate terms'],
    },
    {
        'name': 'the product deck loses a card',
        'file': PRODUCT,
        'edit': 'drop_product_card',
        'check': 'browser',
        'expect': 'the product deck is untouched',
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
    elif kind == 'lowercase_definition':
        data['sections'][0]['levels'][0]['cards'][0]['definition'] = \
            'edited by hand.'
    elif kind == 'double_stop':
        # The rule that broke: a full stop inside a closing quote still
        # ends the sentence, so the card must not carry two of them.
        data['sections'][0]['levels'][1]['cards'][2]['definition'] = \
            'A figure of speech that compares two unlike things by using ' \
            '“like” or “as.”.'
    elif kind == 'drop_card':
        data['sections'][0]['levels'][0]['cards'].pop()
    elif kind == 'term':
        data['sections'][0]['levels'][0]['cards'][0]['term'] = 'Renamed term'
    elif kind == 'store_key':
        data['storeKey'] = 'fx_fc_v1:ap-literature-section4x'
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
        data['ap-literature-section4']['chapterSizes'] = [7, 8]
    elif kind == 'rename_section4_row':
        subject = [s for s in data['subjects'] if s['id'] == 'literature'][0]
        for row in subject['sections']:
            if row['id'] == 'literature-section4':
                row['title'] = 'Part Four'
    elif kind == 'numbered_note':
        # The bracketed name carries a number of its own. The build has
        # to refuse it: the site shows the one in front of the
        # brackets, so two of them means no way to choose.
        subject = [s for s in data['subjects'] if s['id'] == 'literature'][0]
        for row in subject['sections']:
            if row['id'] == 'literature-section4':
                row['title'] = 'Section 4 (2 Shorter Selections)'
    elif kind == 'wrong_section4_module':
        subject = [s for s in data['subjects'] if s['id'] == 'literature'][0]
        for row in subject['sections']:
            if row['id'] == 'literature-section4':
                row['module'] = 'ap-literature-sections1-3'
    elif kind == 'drop_section4_row':
        subject = [s for s in data['subjects'] if s['id'] == 'literature'][0]
        subject['sections'] = [s for s in subject['sections']
                               if s['id'] != 'literature-section4']
    elif kind == 'absorb_section4':
        # The list deck is folded into the product deck: the product
        # grows a chapter and the Section 4 row loses its own deck.
        with io.open(os.path.join(ROOT, MODULE), encoding='utf-8') as fh:
            new_deck = json.load(fh)
        cards = []
        for level in new_deck['sections'][0]['levels']:
            cards.extend(level['cards'])
        levels = data['sections'][0]['levels']
        levels.append({'id': '1.4', 'cards': cards})
    elif kind == 'drop_product_card':
        data['sections'][0]['levels'][0]['cards'].pop()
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
    elif kind == 'sources':
        command = [PY, os.path.join(TOOLS, 'verify_txt_sources.py')]
    elif kind == 'browser':
        # The browser checks read the built site, so the site has to be
        # built again after the edit. Without this they would look at
        # the previous build and pass whatever was broken.
        code, output = build()
        if code != 0:
            return code, output
        command = [NODE, os.path.join(TOOLS, 'verify_v29_modules.js')]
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

    code, output = build()
    if code != 0:
        print('\nFAIL: the site does not build again')
        print(output)
        failures.append('the site does not build again')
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
