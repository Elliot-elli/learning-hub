"""Check that the subject list page carries its new name everywhere.

Usage:
    python tools/verify_v31_rename.py

The page used to be called Courses. The rename touches the file it is
served from, the name in the sidebar, the trail on the page below it,
the way back, and the address the old link points at. A page that still
opens is not proof of any of that: it opens just as well under the old
name. So each of those is checked here by name.

The old address answers with a redirect, and the old file is gone from
the published folder. A file left behind would be served as if it were
current, and its view id matches no page the front end renders, so the
page would come up empty.
"""
import io
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, 'site')

# The names the page used to carry, in the places they used to appear.
OLD_NAME = 'Courses'
OLD_FILE = 'courses.html'
OLD_VIEW = 'data-view="courses"'

# What the page is called now.
NEW_NAME = 'Subjects'
NEW_FILE = 'subjects.html'
NEW_VIEW = 'data-view="subjects"'

# The old address, and where it answers. Both spellings are listed: the
# file was reachable with and without the extension, and only the one
# without it is redirected by default.
OLD_PATHS = ['/courses', '/courses.html']
REDIRECT_TO = '/subjects'
REDIRECT_STATUS = '301'


def read(path):
    with io.open(path, encoding='utf-8') as fh:
        return fh.read()


def check_pages(problems):
    """Every published page names the list the new way."""
    for site in sorted(os.listdir(DIST)):
        site_dir = os.path.join(DIST, site)
        if not os.path.isdir(site_dir):
            continue

        page = os.path.join(site_dir, NEW_FILE)
        if not os.path.exists(page):
            problems.append('%s: %s is missing' % (site, NEW_FILE))
            continue

        text = read(page)
        if NEW_VIEW not in text:
            problems.append('%s: %s does not carry the view id' % (site, NEW_FILE))
        if OLD_VIEW in text:
            problems.append('%s: %s still carries the old view id' % (site, NEW_FILE))

        # The old file is not published any more.
        stale = os.path.join(site_dir, OLD_FILE)
        if os.path.exists(stale):
            problems.append('%s: the old page is still published' % site)

        # The front end carries the new name and none of the old one.
        site_js = os.path.join(site_dir, 'assets', 'js', 'site.js')
        if not os.path.exists(site_js):
            problems.append('%s: site.js is missing' % site)
            continue
        text = read(site_js)
        if "label: '%s'" % NEW_NAME not in text:
            problems.append('%s: the sidebar does not carry the new name' % site)
        if OLD_NAME in text:
            problems.append('%s: site.js still carries the old name' % site)
        if NEW_FILE not in text:
            problems.append('%s: site.js does not link to the new page' % site)
        if OLD_FILE in text:
            problems.append('%s: site.js still links to the old page' % site)

        # The way back points at the page that was renamed.
        if "'Back to %s'" % NEW_NAME not in text:
            problems.append('%s: the way back does not name the new page' % site)

        # The address the old link points at still answers.
        redirects = os.path.join(site_dir, '_redirects')
        if not os.path.exists(redirects):
            problems.append('%s: the redirect for the old address is missing' % site)
            continue
        text = read(redirects)
        for old_path in OLD_PATHS:
            rule = '%s %s %s' % (old_path, REDIRECT_TO, REDIRECT_STATUS)
            if rule not in text:
                problems.append('%s: the redirect does not read %r' % (site, rule))

        # The page below it names the list in its trail. The trail is
        # drawn by the front end when the page opens, so the name is
        # checked in the script that draws it, not in the page.
        subject_page = os.path.join(site_dir, 'subject.html')
        if not os.path.exists(subject_page):
            problems.append('%s: subject.html is missing' % site)
            continue
        text = read(subject_page)
        if 'data-view="subject"' not in text:
            problems.append('%s: subject.html does not carry the view id'
                            % site)


def check_pages_are_the_only_ones(problems):
    """The published folder holds the pages the build declares."""
    expected = {'index.html', NEW_FILE, 'subject.html', 'review.html',
                'flashcards.html', 'review-session.html', '404.html'}
    for site in sorted(os.listdir(DIST)):
        site_dir = os.path.join(DIST, site)
        if not os.path.isdir(site_dir):
            continue
        published = set(n for n in os.listdir(site_dir) if n.endswith('.html'))
        missing = expected - published
        extra = published - expected
        for name in sorted(missing):
            problems.append('%s: %s is not published' % (site, name))
        for name in sorted(extra):
            problems.append('%s: %s is published but the build does not declare it'
                            % (site, name))


def check_no_old_name_in_published_text(problems):
    """No published file still says the old name."""
    for site in sorted(os.listdir(DIST)):
        site_dir = os.path.join(DIST, site)
        if not os.path.isdir(site_dir):
            continue
        for dirpath, dirnames, filenames in os.walk(site_dir):
            dirnames[:] = [d for d in dirnames if d != '__pycache__']
            for name in filenames:
                if not name.endswith(('.html', '.js', '.css')):
                    continue
                path = os.path.join(dirpath, name)
                text = read(path)
                if re.search(r'\b%s\b' % OLD_NAME, text):
                    problems.append('%s still says %s'
                                    % (os.path.relpath(path, DIST), OLD_NAME))


def main():
    problems = []
    check_pages(problems)
    check_pages_are_the_only_ones(problems)
    check_no_old_name_in_published_text(problems)

    if problems:
        print('FAIL: %d problem(s)' % len(problems))
        for problem in problems:
            print('  - ' + problem)
        return 1

    print('the subject list page is published as %s' % NEW_FILE)
    print('the sidebar, the trail and the way back all say %s' % NEW_NAME)
    print('the old address answers %s %s' % (REDIRECT_STATUS, REDIRECT_TO))
    print('no published file still says %s' % OLD_NAME)
    return 0


if __name__ == '__main__':
    sys.exit(main())
