"""Check that the site modules still match the CNAP products they came from.

Usage:
    python tools/verify_cnap_sources.py [--source-dir <dir>]

A module in content/modules/ is a copy of a finished CNAP product: the
cards are the same cards, in the same order. This script proves it by
comparing them card by card, so a hand edit to a module cannot slip
through unnoticed and the archive stays the record of what was made.

Which product a module came from is written down in
docs/baseline/cnap-sources.json. That record is what makes the check
work: a module that no longer matches its product fails, and a module
that was never imported from the archive is simply reported.

The archive is looked for rather than hard coded, so the script still
runs on a machine that keeps it somewhere else. Pass --source-dir to
point at it explicitly.

A product that has no module yet is reported as not imported. That is
information, not a failure: the programme is filled in one subject at a
time.
"""
import argparse
import io
import json
import os
import sys

TOOLS = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(TOOLS)
if TOOLS not in sys.path:
    sys.path.insert(0, TOOLS)

import import_cnap  # noqa: E402  the parser lives with the importer

MODULES = os.path.join(ROOT, 'content', 'modules')
SOURCES = os.path.join(ROOT, 'docs', 'baseline', 'cnap-sources.json')

# Where the archive of finished products may live.
SOURCE_CANDIDATES = [
    os.path.join(ROOT, '..', '闪卡html'),
    'C:/Users/EDY/Desktop/产品侧/学术备战支持/闪卡html',
    'C:/Users/EDY/Desktop/产品侧/学术备战支持/学术备战学习游戏包/闪卡/闪卡html （初级站）/初级站',
    'D:/产品侧/学术备战支持/闪卡html',
]


def read(path):
    with io.open(path, encoding='utf-8') as fh:
        return fh.read()


def find_source_dir(explicit):
    if explicit:
        if not os.path.isdir(explicit):
            raise SystemExit('[FAIL] 不是目录：' + explicit)
        return explicit
    for candidate in SOURCE_CANDIDATES:
        if os.path.isdir(candidate):
            return candidate
    raise SystemExit(
        '[FAIL] 找不到闪卡归档目录。找过：\n  - ' + '\n  - '.join(SOURCE_CANDIDATES) +
        '\n用 --source-dir 指明。')


def products_in(source_dir):
    """Every finished product in the archive, with its cards."""
    out = []
    for dirpath, _, filenames in os.walk(source_dir):
        for name in sorted(filenames):
            if not name.endswith('.html'):
                continue
            path = os.path.join(dirpath, name)
            try:
                html = read(path)
                chapters = import_cnap.chapters_of(import_cnap.game_block(html))
            except SystemExit:
                continue
            if not chapters:
                continue
            cards = [card for _, deck in chapters for card in deck]
            if not cards:
                continue
            out.append({
                'path': path,
                'name': name,
                'cards': cards,
                'chapters': len(chapters),
            })
    return out


def locate_product(source_dir, relative):
    """The archive file a record points at, as a path.

    The record says which product a module came from. It gives the
    path the product had when the module was imported, and the archive
    is not ours to arrange: folders get renamed and files get moved.
    So the path is tried first, and when it no longer leads anywhere,
    the product is looked for by its name. Every product in the
    archive carries a distinct name, so one name leads to one file --
    and more than one match is reported rather than picked from.
    """
    direct = os.path.join(source_dir, relative.replace('/', os.sep))
    if os.path.exists(direct):
        return direct

    name = relative.rsplit('/', 1)[-1]
    hits = []
    for dirpath, _, filenames in os.walk(source_dir):
        if name in filenames:
            hits.append(os.path.join(dirpath, name))
    if len(hits) == 1:
        return hits[0]
    if len(hits) > 1:
        raise SystemExit(
            '[FAIL] 归档里有 %d 个同名成品：%s\n  请在 cnap-sources.json 里写清是哪一份'
            % (len(hits), name))
    return None


def module_cards(path):
    """The cards of a site module, in order."""
    import json
    data = json.loads(read(path))
    cards = []
    for section in data.get('sections', []):
        for level in section.get('levels', []):
            for card in level.get('cards', []):
                cards.append({'term': card.get('term'),
                              'definition': card.get('definition')})
    return cards, data


def same_cards(left, right):
    if len(left) != len(right):
        return False
    for a, b in zip(left, right):
        if a.get('term') != b.get('term'):
            return False
        if a.get('definition') != b.get('definition'):
            return False
    return True


def main():
    parser = argparse.ArgumentParser(
        description='核对站内模块与 CNAP 归档产品是否逐卡一致')
    parser.add_argument('--source-dir', default=None, help='闪卡归档目录')
    args = parser.parse_args()

    source_dir = find_source_dir(args.source_dir)
    if not os.path.exists(SOURCES):
        raise SystemExit('[FAIL] 缺来源登记表：' + SOURCES)
    records = json.loads(read(SOURCES))
    print('归档目录：%s' % source_dir)
    print('来源登记表：%d 条' % len(records))

    problems = []
    used = set()
    for module_id in sorted(records):
        relative = records[module_id]
        product_path = locate_product(source_dir, relative)
        module_path = os.path.join(MODULES, module_id + '.json')
        if product_path is None:
            problems.append('%s 的成品不在归档里：%s' % (module_id, relative))
            continue
        if not os.path.exists(module_path):
            problems.append('%s 的模块不在站内：%s' % (module_id, module_path))
            continue

        html = read(product_path)
        chapters = import_cnap.chapters_of(import_cnap.game_block(html))
        source_cards = [card for _, deck in chapters for card in deck]
        cards, data = module_cards(module_path)

        if not same_cards(cards, source_cards):
            problems.append('%s 与成品 %s 不是逐卡一致' % (module_id, relative))
            continue
        used.add(os.path.normpath(product_path))
        print('  ok   %s -> %s（%d 卡 / %d 章）'
              % (module_id, relative, len(cards),
                 len(data['sections'][0]['levels'])))

    for name in sorted(os.listdir(MODULES)):
        if not name.endswith('.json'):
            continue
        module_id = name[:-5]
        if module_id not in records:
            print('  --   %s 没有归档来源记录（不参与逐卡核对）' % module_id)

    not_imported = []
    for dirpath, _, filenames in os.walk(source_dir):
        for name in sorted(filenames):
            if not name.endswith('.html'):
                continue
            path = os.path.join(dirpath, name)
            if os.path.normpath(path) in used:
                continue
            try:
                html = read(path)
                chapters = import_cnap.chapters_of(import_cnap.game_block(html))
            except SystemExit:
                continue
            cards = [card for _, deck in chapters for card in deck]
            if cards:
                not_imported.append((name, len(cards), len(chapters)))
    if not_imported:
        print('\n归档里还没接进站的成品：')
        for name, count, chapters in not_imported:
            print('  - %s（%d 卡 / %d 章）' % (name, count, chapters))

    if problems:
        print('\nFAIL: %d problem(s)' % len(problems))
        for problem in problems:
            print('  - ' + problem)
        return 1

    print('\n每个站内模块都与它的成品逐卡一致')
    return 0


if __name__ == '__main__':
    sys.exit(main())
