"""Reverse validation: break the row-title rule on purpose and make sure
the build notices.

Usage:
    python tools/verify_build_titles.py

A row's title says how many course sections the row holds. The site
reads that number off the title and shows it on the Subjects card, so a
title that says the wrong thing makes the site say the wrong thing.

This round a title may carry a name in brackets: "Section 4 (First Four
Shorter Selections)" says which readings the section holds, and the
number still comes from the part in front. The build has to accept that
and refuse the titles that would make the number disagree with the
title.

The rule has two parts, and they sit at different levels:

  * a title has to say something -- "Section 4" names one section,
    "Sections 4-5" names two. A range may start anywhere, because a
    subject can hold several rows side by side and each says which
    part of the course it carries;
  * the rows of one subject have to cover the course's sections
    between them, each of them once. A gap leaves a section nobody
    covers; an overlap makes two rows claim the same one, and the
    number the site shows would be bigger than the number of sections
    there are.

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


# (title, expected count). None means the title does not say, so there
# is no number to show next to it.
CASES = [
    ('Section 1', 1),
    ('Section 4', 1),
    ('Sections 1-3', 3),
    ('Sections 1-2', 2),
    # A range has to start at the first one. A course section is a
    # unit of study on its own, so a row covers either one of them or
    # the run of them a finished product carries -- and those run from
    # the start of the course.
    ('Sections 4-5', None),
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
    # A range that ends before it starts names nothing.
    ('Sections 3-1', None),
]

# The rows of one subject have to cover the course's sections between
# them. These are lists of titles: None means the rows do not tile.
TILING = [
    (['Section 1'], (1, 1)),
    (['Sections 1-3'], (1, 3)),
    (['Sections 1-3', 'Section 4'], (1, 4)),
    (['Sections 1-3', 'Section 4', 'Section 5'], (1, 5)),
    (['Section 1', 'Section 2', 'Section 3'], (1, 3)),
    # A gap: section 2 belongs to nobody.
    (['Section 1', 'Section 3'], None),
    (['Sections 1-3', 'Section 5'], None),
    # An overlap: two rows claim section 3.
    (['Sections 1-3', 'Section 3', 'Section 5'], None),
    (['Section 2', 'Section 2'], None),
]

# A row that says which course sections it holds in a field rather
# than in its title. (row, expected span or None, note)
ROW_FIELDS = [
    ({'id': 'a', 'title': 'The Remains of The Day', 'courseSections': [1]},
     (1, 1), 'a name in the title, the number in the field'),
    ({'id': 'a', 'title': 'Some Book', 'courseSections': [2, 3]},
     (2, 3), 'the field can name several sections'),
    ({'id': 'a', 'title': 'Sections 1-3', 'courseSections': [1, 2, 3]},
     (1, 3), 'both ways saying the same thing'),
    # The two ways have to agree. A row that claims one section in
    # its title and another in its field is saying two different
    # things, and the site would have to pick one of them.
    ({'id': 'a', 'title': 'Section 1', 'courseSections': [2]},
     None, 'the title and the field disagree'),
    ({'id': 'a', 'title': 'Sections 1-3', 'courseSections': [1]},
     None, 'the field names fewer than the title'),
    # A field that does not say which sections are covered cannot be
    # used: the site has to know the number to show it.
    ({'id': 'a', 'title': 'Some Book', 'courseSections': []},
     None, 'an empty field says nothing'),
    ({'id': 'a', 'title': 'Some Book', 'courseSections': [0]},
     None, 'zero is not a section'),
    ({'id': 'a', 'title': 'Some Book', 'courseSections': [1, 1]},
     None, 'the same section twice'),
    ({'id': 'a', 'title': 'Some Book', 'courseSections': [1, 3]},
     None, 'a gap in the middle of the field'),
    ({'id': 'a', 'title': 'Some Book', 'courseSections': 1},
     None, 'a single number instead of a list'),
    ({'id': 'a', 'title': 'Some Book', 'courseSections': ['1']},
     None, 'a number written as text'),
    ({'id': 'a', 'title': 'Some Book', 'courseSections': [True]},
     None, 'a boolean is not a section number'),
    ({'id': 'a', 'title': 'Some Book'},
     None, 'neither the title nor the field says'),
]

# The rows of one subject, some of them naming their sections in a
# field. (rows, expected span or None, note)
FIELD_TILING = [
    ([{'id': 'r1', 'title': 'The Remains of The Day',
       'courseSections': [1]}], (1, 1), 'one row, named after a book'),
    ([{'id': 'r1', 'title': 'Book A', 'courseSections': [1]},
      {'id': 'r2', 'title': 'Book B', 'courseSections': [2]}], (1, 2),
     'two rows, each named after a book'),
    ([{'id': 'r1', 'title': 'Sections 1-2'},
      {'id': 'r2', 'title': 'Book B', 'courseSections': [3]}], (1, 3),
     'the two ways of saying it used together'),
    # A gap: section 2 belongs to nobody.
    ([{'id': 'r1', 'title': 'Book A', 'courseSections': [1]},
      {'id': 'r2', 'title': 'Book C', 'courseSections': [3]}], None,
     'a gap between two named rows'),
    # An overlap: two rows claim section 2.
    ([{'id': 'r1', 'title': 'Book A', 'courseSections': [1]},
      {'id': 'r2', 'title': 'Book B', 'courseSections': [2]},
      {'id': 'r3', 'title': 'Book C', 'courseSections': [2]}], None,
     'two rows claiming one section'),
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

    print('\n=== the rule that reads a subject\'s rows together ===')
    for titles, expected in TILING:
        rows = [{'id': 'row%d' % i, 'title': t}
                for i, t in enumerate(titles)]
        try:
            got = build.subject_sections(rows)
        except Exception as exc:
            got = 'raised %s' % type(exc).__name__
        if got == expected:
            print('  ok    %-46r -> %s' % (titles, got))
        else:
            print('  FAIL  %-46r -> %s, expected %s'
                  % (titles, got, expected))
            failures.append(str(titles))

    # A row may name its course sections in a field instead of in its
    # title. That is for a row whose title is a name rather than a
    # number -- a row for one book is called after the book. The rows
    # of a subject still have to cover the course's sections between
    # them, each of them once, and the two ways of saying it have to
    # agree when a row uses both.
    print('\n=== a row that names its sections in a field ===')
    for row, expected, note in ROW_FIELDS:
        try:
            got = build.row_course_span(row)
        except Exception as exc:
            got = 'raised %s' % type(exc).__name__
        if got == expected:
            print('  ok    %-58r -> %-10s %s' % (row, got, note))
        else:
            print('  FAIL  %-58r -> %s, expected %s' % (row, got, expected))
            failures.append(str(row))

    print('\n=== rows that name their sections in a field still tile ===')
    for rows, expected, note in FIELD_TILING:
        try:
            got = build.subject_sections(rows)
        except Exception as exc:
            got = 'raised %s' % type(exc).__name__
        if got == expected:
            print('  ok    %-58s -> %-10s' % (note, got))
        else:
            print('  FAIL  %-58s -> %s, expected %s' % (note, got, expected))
            failures.append(note)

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

    # A subject whose rows leave a gap, or claim the same section
    # twice, has to stop the build as well.
    print('\n=== the build refuses rows that do not cover the sections ===')

    def with_fine_arts_titles(values):
        copy = json.loads(original)
        for subject in copy['subjects']:
            if subject['id'] != 'fine-arts':
                continue
            for row, value in zip(subject['sections'], values):
                row['title'] = value
        return render(copy)

    for values, should_fail in [
        (['Sections 1-3', 'Section 4', 'Section 5'], False),
        # A gap: section 5 belongs to nobody.
        (['Sections 1-3', 'Section 4', 'Section 6'], True),
        # An overlap: two rows claim section 4.
        (['Sections 1-3', 'Sections 3-4', 'Section 5'], True),
    ]:
        write(path, with_fine_arts_titles(values))
        crashed = False
        try:
            result = subprocess.run([PY, os.path.join(TOOLS, 'build.py')],
                                    cwd=ROOT, capture_output=True, text=True)
            output = result.stdout + result.stderr
            refused = result.returncode != 0
            said = 'do not cover the course sections' in output
            crashed = 'Traceback' in output
        except Exception:
            refused = True
            said = True
            crashed = True
        finally:
            write(path, original)

        if should_fail:
            ok = refused and said and not crashed
            print('  %s  %-46r -> the build refused it' % (
                'ok   ' if ok else 'FAIL ', values))
        else:
            ok = not refused and not crashed
            print('  %s  %-46r -> the build accepted it' % (
                'ok   ' if ok else 'FAIL ', values))
        if not ok:
            failures.append(str(values))

    # The file has to be back exactly as it was, and so does the site
    # that was built from it. The cases above rebuilt the site with a
    # title that was not ours, and putting the source file back does
    # not put the product back: the next round of checks would read a
    # site nobody shipped. So the site is built again once the file is
    # back, and the build is the proof it compiles.
    if read(path) != original:
        print('  FAIL  the site file did not come back unchanged')
        failures.append('site file not restored')
    else:
        print('  ok    the site file came back unchanged')

    result = subprocess.run([PY, os.path.join(TOOLS, 'build.py')],
                            cwd=ROOT, capture_output=True, text=True)
    if result.returncode != 0:
        print('  FAIL  the site does not build again')
        print(result.stdout + result.stderr)
        failures.append('the site does not build again')
    else:
        print('  ok    the site was built again from the restored file')

    if failures:
        print('\n%d title case(s) did not behave' % len(failures))
        for item in failures:
            print('  - %r' % item)
        return 1

    print('\nevery title rule held')
    return 0


if __name__ == '__main__':
    sys.exit(main())
