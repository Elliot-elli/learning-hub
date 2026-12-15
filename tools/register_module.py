"""Register a flashcard module in a site's navigation file.

Usage:
    python tools/register_module.py --site ap --subject social-science \
        --section-id social-science-section2 --title "Section 2" \
        --module ap-social-science-section2

A subject that is not in the file yet can be created in the same
command with --create-subject, which takes the subject's title and
description. Writing the entry by hand is how the file drifts: the
same subject ends up with two different spellings, or a module is
registered under a subject that does not exist.

The navigation file content/sites/<site>.json is the only truth about
what the site shows. This script edits it, so the entry is written the
same way every time and the file keeps its shape.

Registering the same section twice is refused rather than silently
accepted: a second entry with the same id would show the same deck
twice.
"""
import argparse
import io
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITES = os.path.join(ROOT, 'content', 'sites')
MODULES = os.path.join(ROOT, 'content', 'modules')


def read(path):
    with io.open(path, encoding='utf-8') as fh:
        return fh.read()


def find_subject(site, subject_id):
    for subject in site.get('subjects', []):
        if subject.get('id') == subject_id:
            return subject
    return None


def main():
    parser = argparse.ArgumentParser(description='把闪卡模块登记进站点导航')
    parser.add_argument('--site', required=True, help='站点 id：ap 或 ad')
    parser.add_argument('--subject', required=True, help='学科 id')
    parser.add_argument('--section-id', required=True, help='章节 id')
    parser.add_argument('--title', required=True, help='章节显示标题')
    parser.add_argument('--module', required=True, help='模块 id')
    parser.add_argument('--create-subject', action='store_true',
                        help='学科不存在时新建它')
    parser.add_argument('--subject-title', default=None,
                        help='新建学科的显示标题')
    parser.add_argument('--subject-description', default='',
                        help='新建学科的描述')
    args = parser.parse_args()

    path = os.path.join(SITES, args.site + '.json')
    if not os.path.exists(path):
        raise SystemExit('[FAIL] 没有这个站：' + path)

    module_path = os.path.join(MODULES, args.module + '.json')
    if not os.path.exists(module_path):
        raise SystemExit('[FAIL] 模块还没导入：' + module_path)

    site = json.loads(read(path))
    subject = find_subject(site, args.subject)

    if subject is None:
        if not args.create_subject:
            raise SystemExit('[FAIL] 站里没有这个学科：%s（要新建加 --create-subject）'
                             % args.subject)
        if not args.subject_title:
            raise SystemExit('[FAIL] 新建学科要给 --subject-title')
        subject = {
            'id': args.subject,
            'title': args.subject_title,
            'description': args.subject_description,
            'sections': [],
        }
        site.setdefault('subjects', []).append(subject)
        print('[OK] %s 新建学科 %s（%s）'
              % (args.site, args.subject, args.subject_title))

    for section in subject.get('sections', []):
        if section.get('id') == args.section_id:
            raise SystemExit('[FAIL] 这个章节已经登记过了：' + args.section_id)

    subject.setdefault('sections', []).append({
        'id': args.section_id,
        'title': args.title,
        'module': args.module,
    })

    text = json.dumps(site, ensure_ascii=False, indent=2) + '\n'
    with io.open(path, 'w', encoding='utf-8', newline='\n') as fh:
        fh.write(text)

    print('[OK] %s / %s 加了章节 %s -> %s'
          % (args.site, args.subject, args.section_id, args.module))


if __name__ == '__main__':
    main()
