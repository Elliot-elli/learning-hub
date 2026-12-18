"""Reverse validation: break each of this iteration's rules on purpose and
make sure the checks notice.

Usage:
    python tools/verify_v22_negatives.py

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
        'name': 'the card trail is not written into the progress record',
        'file': 'assets/js/engine.js',
        'old': '      trail: packTrail(state.trail),\n',
        'new': '',
        'expect': 'previous card control is live after a resume',
    },
    {
        'name': 'the resumed round does not restore the trail',
        'file': 'assets/js/engine.js',
        'old': '    state.trail = unpackTrail(p.trail);\n',
        'new': '    state.trail = [];\n',
        'expect': 'previous card control is live after a resume',
    },
    {
        'name': 'the round snapshot is left behind after the round ends',
        'file': 'assets/js/review-session.js',
        'old': '    clearSnapshot();\n\n    var done = el(\'div\', \'rs-done\');\n',
        'new': '    var done = el(\'div\', \'rs-done\');\n',
        'expect': 'finished round leaves no snapshot behind',
    },
    {
        'name': 'a right answer no longer makes a term mastered',
        'file': 'assets/js/review-store.js',
        'old': "          record.status = 'mastered';\n          record.nextReviewAt = 0;\n",
        'new': "          record.status = 'learning';\n          record.nextReviewAt = now + GOT_IT_INTERVAL;\n",
        'expect': 'the reviewed term is recorded as mastered',
    },
    {
        'name': 'a mastered word loses its stamp and leaves the reviewed list',
        'file': 'assets/js/review-store.js',
        'old': '            masteredAt: mastered ? when : 0,\n',
        'new': '            masteredAt: 0,\n',
        'expect': 'word mastered earlier does not vanish when it is flagged again',
    },
    {
        'name': 'the section list is replaced by the empty state again',
        'file': 'assets/js/review.js',
        'old': ("    var panel = el('section', 'panel');\n"
                "    panel.appendChild(buildSectionRows(subject));\n"
                "    main.appendChild(panel);\n"),
        'new': ("    if (!count.pending) {\n"
                "      main.appendChild(emptyBlock('All clear', 'No terms waiting for review.'));\n"
                "      return;\n"
                "    }\n"
                "    var panel = el('section', 'panel');\n"
                "    panel.appendChild(buildSectionRows(subject));\n"
                "    main.appendChild(panel);\n"),
        'expect': 'sections are still listed after a review round',
    },
    {
        'name': 'the reviewed list is not shown at all',
        'file': 'assets/js/review.js',
        'old': "    var done = group('Reviewed', groups.reviewed, subject, section);\n",
        'new': "    var done = null;\n",
        'expect': 'the reviewed term is in the reviewed list',
    },
    {
        'name': 'the engine exit button is put back on the page',
        'file': 'templates/flashcards.html',
        'old': '  <section class="view game" id="gameView" aria-label="Flashcards">\n',
        'new': ('  <section class="view game" id="gameView" aria-label="Flashcards">\n'
                '    <button class="levels-exit" id="levelsExitBtn" type="button" aria-label="Back to chapters"></button>\n'),
        'expect': 'engine exit button is not on the page',
    },
    {
        'name': 'the chapter list gets a way back of its own',
        'file': 'templates/flashcards.html',
        'old': '  <section class="view levels" id="levelsView" aria-label="Choose a chapter">\n',
        'new': ('  <section class="view levels" id="levelsView" aria-label="Choose a chapter">\n'
                '    <button class="history back-btn" id="levelsBackBtn" type="button" aria-label="Back"></button>\n'),
        'expect': 'chapter list has no way back of its own',
    },
    {
        'name': 'the path line above the title comes back',
        'file': 'templates/flashcards.html',
        'old': '      <div class="welcome-copy">\n        <h1>Flashcards</h1>\n',
        'new': ('      <div class="welcome-copy">\n'
                '        <nav class="crumbs crumbs-game" id="gameCrumbs" aria-label="Breadcrumb">\n'
                '          <span class="crumb-text">Subjects</span>\n'
                '        </nav>\n'
                '        <h1>Flashcards</h1>\n'),
        'expect': 'start screen has no path line at all',
    },
    {
        'name': 'leaving a round jumps out to the page above the deck',
        'file': 'assets/js/engine.js',
        'old': '    state.phase = phase.LEVELS;\n    openLevels();\n  }\n',
        'new': ('    state.phase = phase.LEVELS;\n'
                "    location.href = 'subject.html?subject=science';\n"
                '  }\n'),
        'expect': 'leaving a round lands on the chapter list',
    },
    {
        'name': 'leaving a round no longer asks first',
        'file': 'assets/js/player.js',
        'old': '    if (playing && typeof hub.openExitDialog === \'function\') {\n',
        'new': '    if (false && playing && typeof hub.openExitDialog === \'function\') {\n',
        'expect': 'leaving a round in progress asks first',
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
    result = subprocess.run([NODE, os.path.join(TOOLS, 'verify_v22_interactions.js')],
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
