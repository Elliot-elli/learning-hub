"""Reverse validation: break each of this iteration's rules on purpose and
make sure the checks notice.

Usage:
    python tools/verify_v30_negatives.py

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
    browser   tools/verify_v30_modules.js   what the site shows
    build     tools/build.py                a deck the site cannot load

Two of the rules are new this round, and both are about how a subject's
rows add up. Every row names the course section it carries, so the
number is read off the title rather than counted from the first one.
What the build still refuses is a subject whose rows do not cover the
course's sections between them: a gap leaves a section nobody covers,
and an overlap makes two rows claim the same one, so the number the site
shows would be bigger than the number of sections there are.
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

MODULE4 = 'content/modules/ap-fine-arts-section4.json'
MODULE5 = 'content/modules/ap-fine-arts-section5.json'
PRODUCT = 'content/modules/ap-fine-arts-sections1-3.json'
SITES = 'content/sites/ap.json'
SOURCES = 'docs/baseline/txt-sources.json'

CASES = [
    {
        'name': 'a definition of Section 4 is edited by hand',
        'file': MODULE4,
        'edit': 'definition',
        'check': 'sources',
        'expect': '不是逐卡一致',
    },
    {
        'name': 'the archive key of Section 4 is changed',
        'file': MODULE4,
        'edit': 'store_key',
        'check': 'content',
        'expect': 'storeKey changed',
    },
    {
        'name': 'Section 4 is given one chapter less',
        'file': MODULE4,
        'edit': 'merge_chapters',
        'check': 'content',
        'expect': 'chapter layout changed',
    },
    {
        'name': 'a card of Section 4 is left out',
        'file': MODULE4,
        'edit': 'drop_card',
        'check': 'sources',
        'expect': ['不是逐卡一致', '章节切分变了'],
    },
    {
        'name': 'a definition of Section 5 is edited by hand',
        'file': MODULE5,
        'edit': 'definition',
        'check': 'sources',
        'expect': '不是逐卡一致',
    },
    {
        'name': 'the archive key of Section 5 is changed',
        'file': MODULE5,
        'edit': 'store_key',
        'check': 'content',
        'expect': 'storeKey changed',
    },
    {
        'name': 'Section 5 is given one chapter less',
        'file': MODULE5,
        'edit': 'merge_chapters',
        'check': 'content',
        'expect': 'chapter layout changed',
    },
    {
        'name': 'a card of Section 5 is left out',
        'file': MODULE5,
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
        'file': MODULE4,
        'edit': 'lowercase_definition',
        'check': 'browser',
        'expect': 'starts with a capital',
    },
    {
        'name': 'a definition of Section 5 ends with two full stops',
        'file': MODULE5,
        'edit': 'double_stop',
        'check': 'browser',
        'expect': 'two full stops',
    },
    {
        'name': 'the tag on a term of Section 4 is put back',
        'file': MODULE4,
        'edit': 'restore_tag',
        'check': 'browser',
        'expect': 'tag in square brackets',
    },
    {
        'name': 'the Section 4 row is renamed',
        'file': SITES,
        'edit': 'rename_row',
        'check': 'browser',
        # The build refuses a row whose title does not say how many
        # course sections it holds, so it catches this one first.
        'expect': ['Section 4 shows its own title',
                   'does not say how many course sections'],
    },
    {
        'name': 'the Section 5 row is renamed',
        'file': SITES,
        'edit': 'rename_row5',
        'check': 'browser',
        'expect': ['Section 5 shows its own title',
                   'does not say how many course sections'],
    },
    {
        'name': 'the Section 4 row names a section the deck does not hold',
        'file': SITES,
        'edit': 'wrong_section_title',
        'check': 'browser',
        # The title says one section and so does the deck, but they are
        # not the same one. Both are readable, so the build cannot
        # refuse either of them -- the two accounts of the same fact
        # have to be held to each other.
        'expect': ['the Section 4 deck says which course section it holds',
                   'holds course sections'],
    },
    {
        'name': 'a course section is left uncovered',
        'file': SITES,
        'edit': 'gap_in_sections',
        'check': 'browser',
        # Section 5 belongs to nobody now, so the rows do not cover
        # the course's sections between them.
        'expect': ['do not cover the course sections',
                   'holds course sections'],
    },
    {
        'name': 'two rows claim the same course section',
        'file': SITES,
        'edit': 'overlap_in_sections',
        'check': 'browser',
        # Both new rows name section 4, and the product's row has
        # section 3 already.
        'expect': ['do not cover the course sections',
                   'holds course sections'],
    },
    {
        'name': 'the Section 4 row points at the Section 5 deck',
        'file': SITES,
        'edit': 'wrong_module',
        'check': 'browser',
        'expect': ['Section 4 opens its own deck', 'duplicate storeKey'],
    },
    {
        'name': 'the Section 5 row is taken off the subject page',
        'file': SITES,
        'edit': 'drop_row',
        'check': 'browser',
        'expect': 'the subject page lists Section 5',
    },
    {
        'name': 'a word of Section 4 is written down twice',
        'file': MODULE4,
        'edit': 'duplicate_term',
        'check': 'build',
        'expect': 'duplicate terms',
    },
    {
        'name': 'the product deck loses a card',
        'file': PRODUCT,
        'edit': 'drop_product_card',
        'check': 'browser',
        'expect': 'the product deck is untouched',
    },
    {
        'name': 'the Section 4 deck claims to hold both sections',
        'file': MODULE4,
        'edit': 'merge_courses',
        'check': 'build',
        # The deck says it holds sections 4 and 5 while its own row
        # names a single one of them.
        'expect': 'holds course sections',
    },
    {
        'name': 'the two sections are merged back into one row',
        'file': SITES,
        'edit': 'merge_rows',
        'check': 'build',
        # The row would read "Sections 4-5" and point at both decks.
        # A range has to start at the first one, and this one does not,
        # so the build has no number to read off the title.
        'expect': 'does not say how many course sections',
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


def fine_arts(subject):
    return [s for s in subject['subjects'] if s['id'] == 'fine-arts'][0]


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
    elif kind == 'restore_tag':
        # The list maker left a note in square brackets on one term.
        # It is not part of the term, and the card must not carry it.
        data['sections'][0]['levels'][0]['cards'][9]['term'] = \
            'in Pursuit of Venus [infected]'
    elif kind == 'drop_card':
        data['sections'][0]['levels'][0]['cards'].pop()
    elif kind == 'store_key':
        data['storeKey'] = data['storeKey'] + 'x'
    elif kind == 'merge_chapters':
        levels = data['sections'][0]['levels']
        merged = levels[0]['cards'] + levels[1]['cards']
        data['sections'][0]['levels'] = [
            {'id': '1.1', 'cards': merged}
        ]
    elif kind == 'duplicate_term':
        cards = data['sections'][0]['levels'][0]['cards']
        cards.append({'term': cards[0]['term'], 'definition': cards[0]['definition']})
    elif kind == 'merge_courses':
        # The deck claims both sections while its row names one.
        data['courseSections'] = [4, 5]
    elif kind == 'wrong_sizes':
        data['ap-fine-arts-section4']['chapterSizes'] = [19, 17]
    elif kind == 'rename_row':
        subject = fine_arts(data)
        for row in subject['sections']:
            if row['id'] == 'fine-arts-section4':
                row['title'] = 'Part Two'
    elif kind == 'rename_row5':
        subject = fine_arts(data)
        for row in subject['sections']:
            if row['id'] == 'fine-arts-section5':
                row['title'] = 'Part Three'
    elif kind == 'wrong_section_title':
        # The title says one section and so does the deck, but they are
        # not the same one. Both are readable, so the build cannot
        # refuse either of them on its own -- the two accounts of the
        # same fact have to be held to each other.
        subject = fine_arts(data)
        for row in subject['sections']:
            if row['id'] == 'fine-arts-section4':
                row['title'] = 'Section 5'
    elif kind == 'gap_in_sections':
        # The rows skip section 5: the product's row covers 1-3, the
        # Section 4 row covers 4, and the Section 5 row is pushed to 6.
        subject = fine_arts(data)
        for row in subject['sections']:
            if row['id'] == 'fine-arts-section5':
                row['title'] = 'Section 6'
    elif kind == 'overlap_in_sections':
        # Both new rows take section 4 for themselves.
        subject = fine_arts(data)
        for row in subject['sections']:
            if row['id'] == 'fine-arts-section5':
                row['title'] = 'Section 4'
    elif kind == 'wrong_module':
        subject = fine_arts(data)
        for row in subject['sections']:
            if row['id'] == 'fine-arts-section4':
                row['module'] = 'ap-fine-arts-section5'
    elif kind == 'merge_rows':
        # The two sections put back into one row. The title would read
        # "Sections 4-5", which names a range that does not start at
        # the first one, so the build refuses the title outright.
        subject = fine_arts(data)
        rows = subject['sections']
        for row in rows:
            if row['id'] == 'fine-arts-section4':
                row['title'] = 'Sections 4-5'
        subject['sections'] = [r for r in rows if r['id'] != 'fine-arts-section5']
    elif kind == 'drop_row':
        subject = fine_arts(data)
        subject['sections'] = [s for s in subject['sections']
                               if s['id'] != 'fine-arts-section5']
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
        command = [NODE, os.path.join(TOOLS, 'verify_v30_modules.js')]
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
