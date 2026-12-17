"""Check that the site modules still match the text lists they came from.

Usage:
    python tools/verify_txt_sources.py

A module imported from a text list holds the same cards as that list,
in the same order, cut into the same chapters. This script proves it by
comparing them card by card, so a hand edit to a module cannot slip
through unnoticed and the text list stays the record of what was made.

Which list a module came from is written down in
docs/baseline/txt-sources.json, together with the chapter sizes. That
record is what makes the check work: a module that no longer matches
its list fails, and a module that was never imported from a list is
simply reported.

A module whose list is missing is a failure, not a shrug. A list that
cannot be found means the record points at nothing, and the deck then
has nothing to be checked against -- which is exactly the state where
a rename would go unnoticed.

The decks that came from the finished CNAP products are checked by
verify_cnap_sources.py, which reads the same way.
"""
import io
import json
import os
import sys

TOOLS = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(TOOLS)
if TOOLS not in sys.path:
    sys.path.insert(0, TOOLS)

import import_txt  # noqa: E402  the parser lives with the importer

MODULES = os.path.join(ROOT, 'content', 'modules')
SOURCES = os.path.join(ROOT, 'docs', 'baseline', 'txt-sources.json')


def read(path):
    with io.open(path, encoding='utf-8') as fh:
        return fh.read()


def source_cards(source_path):
    """The cards of a text list, as the importer makes them."""
    cards, _sections = import_txt.cards_from_source(read(source_path))
    return cards


def module_cards(path):
    """The cards of a site module, in order, with their chapter sizes."""
    data = json.loads(read(path))
    cards = []
    sizes = []
    for section in data.get('sections', []):
        for level in section.get('levels', []):
            sizes.append(len(level.get('cards', [])))
            for card in level.get('cards', []):
                cards.append({'term': card.get('term'),
                              'definition': card.get('definition')})
    return cards, sizes, data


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
    if not os.path.exists(SOURCES):
        raise SystemExit('[FAIL] 缺来源登记表：' + SOURCES)
    records = json.loads(read(SOURCES))
    print('来源登记表：%d 条' % len(records))

    problems = []
    for module_id in sorted(records):
        entry = records[module_id]
        source_path = os.path.join(ROOT, entry['source'].replace('/', os.sep))
        module_path = os.path.join(MODULES, module_id + '.json')
        if not os.path.exists(source_path):
            problems.append('%s 的源文件不在站内：%s' % (module_id, entry['source']))
            continue
        if not os.path.exists(module_path):
            problems.append('%s 的模块不在站内：%s' % (module_id, module_path))
            continue

        cards = source_cards(source_path)
        sizes = entry.get('chapterSizes')
        if not sizes:
            problems.append('%s 的登记里没有记章节张数' % module_id)
            continue
        if sum(sizes) != len(cards):
            problems.append('%s 登记的章节张数加起来是 %d，源文件有 %d 张卡'
                            % (module_id, sum(sizes), len(cards)))
            continue

        module_cards_found, module_sizes, data = module_cards(module_path)
        if module_sizes != sizes:
            problems.append('%s 的章节切分变了：%s -> %s'
                            % (module_id, sizes, module_sizes))
            continue
        if not same_cards(module_cards_found, cards):
            problems.append('%s 与源文件 %s 不是逐卡一致'
                            % (module_id, entry['source']))
            continue

        # A list that names its course sections says which ones the
        # deck holds, and the deck has to say the same. The two are
        # read from different places -- the list's headings and the
        # module's own field -- so they can drift apart.
        _cards, sections = import_txt.cards_from_source(read(source_path))
        named = [section['number'] for section in sections]
        held = data.get('courseSections')
        if named and held != named:
            problems.append('%s 装的是 course section %s，源文件说的是 %s'
                            % (module_id, held, named))
            continue

        print('  ok   %s -> %s（%d 卡 / %d 章）'
              % (module_id, entry['source'], len(cards), len(sizes)))

    if problems:
        print('\nFAIL: %d problem(s)' % len(problems))
        for problem in problems:
            print('  - ' + problem)
        return 1

    print('\n每个 txt 牌组都与它的源文件逐卡一致')
    return 0


if __name__ == '__main__':
    sys.exit(main())
