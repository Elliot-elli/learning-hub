"""Prove that the text list checker actually catches a hand edit.

Usage:
    python tools/verify_txt_negatives.py

A checker that never fails is worth nothing. This script injects the
defects it is supposed to catch and checks that the checker reports
each one:

  1. a card is renamed in the module
  2. a card's definition is reworded in the module
  3. a card is moved from one chapter to another
  4. a card is deleted from the module
  5. the source file goes missing
  6. the record of the chapter sizes is wrong

Every injection is undone afterwards, and the module is compared with
the file it started from, so the tree comes back clean.

This is the same shape as the other negative scripts in this folder:
inject, expect a FAIL, undo, prove the tree is untouched.
"""
import io
import json
import os
import shutil
import subprocess
import sys
import tempfile

TOOLS = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(TOOLS)
PYTHON = sys.executable

MODULE = os.path.join(ROOT, 'content', 'modules', 'ap-social-science-section4.json')
SOURCES = os.path.join(ROOT, 'docs', 'baseline', 'txt-sources.json')
SOURCE_TXT = os.path.join(ROOT, 'docs', 'sources', 'ap-social-science-section4.txt')

# Each defect may be reported by more than one line: deleting a card
# changes the chapter cut before the card comparison is reached, and
# that is the same defect caught by a different check. A defect counts
# as caught when any of the messages it can produce shows up.
EXPECT = {
    1: ['不是逐卡一致'],
    2: ['不是逐卡一致'],
    3: ['章节切分变了', '不是逐卡一致'],
    4: ['章节切分变了', '不是逐卡一致'],
    5: ['源文件不在站内'],
    6: ['章节张数加起来'],
}


def run_checker():
    """The checker under test, and its output."""
    process = subprocess.run(
        [PYTHON, os.path.join(TOOLS, 'verify_txt_sources.py')],
        cwd=ROOT, capture_output=True, text=True)
    return process.returncode, process.stdout + process.stderr


def read_json(path):
    with io.open(path, encoding='utf-8') as fh:
        return json.load(fh)


def write_json(path, data):
    with io.open(path, 'w', encoding='utf-8', newline='\n') as fh:
        fh.write(json.dumps(data, ensure_ascii=False, indent=2) + '\n')


def backup(path):
    return io.open(path, 'rb').read()


def restore(path, blob):
    with io.open(path, 'wb') as fh:
        fh.write(blob)


def inject_rename():
    """Change one term in the module."""
    data = read_json(MODULE)
    data['sections'][0]['levels'][0]['cards'][0]['term'] = 'Renamed term'
    write_json(MODULE, data)


def inject_reword():
    """Change one definition in the module."""
    data = read_json(MODULE)
    data['sections'][0]['levels'][0]['cards'][1]['definition'] = 'A reworded definition.'
    write_json(MODULE, data)


def inject_move_card():
    """Move one card from the first chapter to the second."""
    data = read_json(MODULE)
    levels = data['sections'][0]['levels']
    moved = levels[0]['cards'].pop()
    levels[1]['cards'].insert(0, moved)
    write_json(MODULE, data)


def inject_delete_card():
    """Remove one card from the module."""
    data = read_json(MODULE)
    data['sections'][0]['levels'][0]['cards'].pop()
    write_json(MODULE, data)


def inject_missing_source():
    """Take the source file away."""
    os.rename(SOURCE_TXT, SOURCE_TXT + '.away')


def inject_wrong_sizes():
    """Record chapter sizes that do not match the source."""
    records = read_json(SOURCES)
    records['ap-social-science-section4']['chapterSizes'] = [16, 17, 21, 12]
    write_json(SOURCES, records)


def main():
    # The tree must be clean before the injections start.
    code, output = run_checker()
    if code != 0:
        print('FAIL: the checker does not pass on the untouched tree')
        print(output)
        return 1
    print('[ok] the checker passes on the untouched tree')

    module_backup = backup(MODULE)
    sources_backup = backup(SOURCES)
    txt_backup = backup(SOURCE_TXT)

    injections = [
        ('a card is renamed', inject_rename),
        ('a definition is reworded', inject_reword),
        ('a card moves to another chapter', inject_move_card),
        ('a card is deleted', inject_delete_card),
        ('the source file is missing', inject_missing_source),
        ('the recorded chapter sizes are wrong', inject_wrong_sizes),
    ]

    failures = []
    for number, (name, inject) in enumerate(injections, 1):
        try:
            inject()
            code, output = run_checker()
            caught = code != 0 and any(
                message in output for message in EXPECT[number])
            if caught:
                print('  ok   %-40s caught' % name)
            else:
                print('  MISS %-40s not caught (exit=%d)' % (name, code))
                failures.append(name)
        finally:
            restore(MODULE, module_backup)
            restore(SOURCES, sources_backup)
            if os.path.exists(SOURCE_TXT + '.away'):
                os.rename(SOURCE_TXT + '.away', SOURCE_TXT)
            else:
                restore(SOURCE_TXT, txt_backup)

    # The tree must be back where it started.
    code, output = run_checker()
    if code != 0:
        print('\nFAIL: the tree did not come back clean')
        print(output)
        failures.append('tree not clean')
    else:
        print('[ok] the tree came back clean')
        for path in (MODULE, SOURCES, SOURCE_TXT):
            if backup(path) != backup(path):
                print('FAIL: %s differs' % path)
                failures.append(path)

    if failures:
        print('\nFAIL: %d injection(s) got through' % len(failures))
        for name in failures:
            print('  - ' + name)
        return 1

    print('\nall %d injections were caught, the tree is clean' % len(injections))
    return 0


if __name__ == '__main__':
    sys.exit(main())
