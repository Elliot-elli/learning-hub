"""Reverse validation: break the row-title rule on purpose and make sure
the build notices.

Usage:
    python tools/verify_build_titles.py

A row's title says how many course sections the row holds. The site
reads that number off the title and shows it on the Courses card, so a
title that says the wrong thing makes the site say the wrong thing.

This round a title may carry a name in brackets: "Section 4 (First Four
Shorter Selections)" says which readings the section holds, and the
number still comes from the part in front. The build has to accept that
and refuse the titles that would make the number disagree with the
title.

Every case here is checked against the build alone: the point is the
rule that reads the title, not what the page shows afterwards.
"""
import io
import json
import os
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOOLS = os.path.join(ROOT, 'tools')
PY = sys.executable
sys.path.insert(0, TOOLS)

import build  # noqa: E402

SITES = os.path.join(ROOT, 'content', 'sites')


def read(path):
    with io.open(path, encoding='utf-8') as fh:
        return fh.read()


def write(path, text):
    with io.open(path, 'w', encoding='utf-8', newline='\n') as fh:
        fh.write(text)


def render(data):
    return json.dumps(data, ensure_ascii=False, indent=2) + '\n'


# (title, expected count). None means the build must refuse the title:
# there is no number to show next to it.
CASES = [
    ('Section 1', 1),
    ('Section 4', 1),
    ('Sections 1-3', 3),
    ('Sections 1-2', 2),
    ('Sections 4 to 6', None),
    ('Sections 2-3', None),
    ('All Sections', None),
    ('', None),
    ('Section', None),
    ('Section 4 (First Four Shorter Selections)', 1),
    ('Sections 1-3 (Some Name)', 3),
    ('Section 4 (First Four)', 1),
    ('Section 4 (First Four Shorter Selections)  ', 1),
    ('section 4 (lower case note)', 1),
    # A second number in the brackets would compete with the one the
    # site shows. The build refuses it rather than pick one.
    ('Section 4 (2 Sections)', None),
    ('Section 4 (Sections 1-3)', None),
    ('Section 4 (Shorter Selections 1)', None),
    # Brackets in the wrong place are not a note on the title.
    ('(Section 4)', None),
    ('Section 4 (First Four) (Again)', None),
    # Unbalanced brackets are a typo, not a note.
    ('Section 4 (First Four Shorter Selections', None),
    ('Section 4 First Four Shorter Selections)', None),
]


def main():
    failures = []

    print('=== the rule that reads the title ===')
    for title, expected in CASES:
        # A rule that raises is a rule that cannot answer, and a rule
        # that cannot answer is not a rule that holds. Catch it and
        # count it as a failure, or the script would stop at the first
        # broken case and look like it had only found one.
        try:
            got = build.course_section_count(title)
        except Exception as exc:
            got = 'raised %s' % type(exc).__name__
        if got == expected:
            print('  ok    %-46r -> %s' % (title, got))
        else:
            print('  FAIL  %-46r -> %s, expected %s' % (title, got, expected))
            failures.append(title)

    # The rule is also used to refuse the whole site, so a title the
    # rule cannot read has to stop the build. This is checked on the
    # real site file, with a copy that is put back afterwards.
    print('\n=== the build refuses a site with a title it cannot read ===')
    path = os.path.join(SITES, 'ap.json')
    original = read(path)
    data = json.loads(original)

    def with_literature_title(value):
        copy = json.loads(original)
        for subject in copy['subjects']:
            if subject['id'] != 'literature':
                continue
            for row in subject['sections']:
                if row['id'] == 'literature-section4':
                    row['title'] = value
        return render(copy)

    for value, should_fail in [
        ('Section 4 (First Four Shorter Selections)', False),
        ('Section 4 (2 Sections)', True),
        ('All Sections (Whatever)', True),
    ]:
        write(path, with_literature_title(value))
        crashed = False
        try:
            result = subprocess.run([PY, os.path.join(TOOLS, 'build.py')],
                                    cwd=ROOT, capture_output=True, text=True)
            output = result.stdout + result.stderr
            refused = result.returncode != 0
            said = 'does not say how many course sections' in output
            # A build that fell over has not refused anything on
            # purpose, so it does not count as a refusal. A traceback
            # is the sign of a fall.
            crashed = 'Traceback' in output
        except Exception:
            refused = True
            said = True
            crashed = True
        finally:
            write(path, original)

        if should_fail:
            # A build that crashed has not refused anything on purpose,
            # so it does not count as a refusal.
            ok = refused and said and not crashed
            print('  %s  %-46r -> the build refused it' % (
                'ok   ' if ok else 'FAIL ', value))
        else:
            ok = not refused and not crashed
            print('  %s  %-46r -> the build accepted it' % (
                'ok   ' if ok else 'FAIL ', value))
        if not ok:
            failures.append(value)

    # The file has to be back exactly as it was.
    if read(path) != original:
        print('  FAIL  the site file did not come back unchanged')
        failures.append('site file not restored')
    else:
        print('  ok    the site file came back unchanged')

    if failures:
        print('\n%d title case(s) did not behave' % len(failures))
        for item in failures:
            print('  - %r' % item)
        return 1

    print('\nevery title rule held')
    return 0


if __name__ == '__main__':
    sys.exit(main())
