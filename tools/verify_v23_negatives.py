"""Reverse validation: break each of this iteration's rules on purpose and
make sure the checks notice.

Usage:
    python tools/verify_v23_negatives.py

Every case edits one file, rebuilds the site, runs the browser checks and
requires them to FAIL. A case that still passes proves the check cannot
see the thing it claims to check, so it is a broken test, not a pass.

The files are restored after each case, and the tree is compared with a
full digest baseline taken before the run: a case that leaks a change is
a failure of this script, not of the product.
"""
import hashlib
import io
import os
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOOLS = os.path.join(ROOT, 'tools')
PY = sys.executable
NODE = 'node'
NODE_PATH = os.environ.get('NODE_PATH', 'C:/Users/EDY/.workbuddy/binaries/node/workspace/node_modules')

# Each case: a name, the file to break, the old text, the new text, and the
# check that has to fail. The old text must be found exactly once.
CASES = [
    {
        'name': 'the sentence describing the subject comes back on the card',
        'file': 'assets/js/site.js',
        'old': '      card.appendChild(top);\n',
        'new': ('      card.appendChild(top);\n'
                "      card.appendChild(el('p', null, subject.description));\n"),
        'expect': 'the subject card says the name and the figures only',
    },
    {
        'name': 'the arrow button comes back beside the subject name',
        'file': 'assets/js/site.js',
        'old': "      top.appendChild(el('h3', null, subject.title));\n",
        'new': ("      top.appendChild(el('h3', null, subject.title));\n"
                "      var arrow = el('a', 'icon-cta tile-arrow');\n"
                '      arrow.href = subjectHref(subject);\n'
                '      top.appendChild(arrow);\n'),
        'expect': 'the subjects page carries no arrow button',
    },
    {
        'name': 'the subject card stops being the link itself',
        'file': 'assets/js/site.js',
        'old': "      var card = el('a', 'tile-card');\n",
        'new': "      var card = el('div', 'tile-card');\n",
        'expect': 'every subject card is a link to its subject page',
    },
    {
        'name': 'the section row stops being the link itself',
        'file': 'assets/js/site.js',
        'old': "      var row = el('a', 'section-row');\n",
        'new': "      var row = el('div', 'section-row');\n",
        'expect': 'the section row is the link itself',
    },
    {
        'name': 'the arrow comes back at the end of a review row',
        'file': 'assets/js/review.js',
        'old': '      rows.appendChild(row);\n    });\n',
        'new': ("      row.appendChild(el('span', 'row-arrow'));\n"
                '      rows.appendChild(row);\n    });\n'),
        'expect': 'the review centre carries no arrow button',
    },
]


def read(path):
    with io.open(path, encoding='utf-8') as fh:
        return fh.read()


def write(path, text):
    with io.open(path, 'w', encoding='utf-8', newline='\n') as fh:
        fh.write(text)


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
    return sorted(out)


def build():
    result = subprocess.run([PY, os.path.join(TOOLS, 'build.py')],
                            cwd=ROOT, capture_output=True, text=True)
    if result.returncode != 0:
        raise SystemExit('build failed:\n' + result.stdout + result.stderr)


def run_checks():
    env = dict(os.environ)
    env['NODE_PATH'] = NODE_PATH
    result = subprocess.run([NODE, os.path.join(TOOLS, 'verify_v23_ui.js')],
                            cwd=ROOT, capture_output=True, text=True, env=env)
    return result.stdout + result.stderr


def main():
    watched = tracked_files()
    before = digest_tree(watched)

    failures = []
    for case in CASES:
        rel = case['file']
        path = os.path.join(ROOT, rel)
        original = read(path)
        if original.count(case['old']) != 1:
            print('  SKIP  %s -- the text to break is not there any more' % case['name'])
            failures.append(case['name'] + ' (pattern not found)')
            continue

        write(path, original.replace(case['old'], case['new']))
        try:
            build()
            output = run_checks()
        finally:
            write(path, original)

        saw_fail = 'FAIL' in output
        right_fail = case['expect'] in output
        if saw_fail and right_fail:
            print('  ok    %s -> the check caught it' % case['name'])
        else:
            print('  FAIL  %s -> the checks still passed' % case['name'])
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
