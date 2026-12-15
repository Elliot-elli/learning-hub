"""Import a finished CNAP flashcard product into the site's module format.

Usage:
    python tools/import_cnap.py <product.html> --game-id <module id> [options]

The CNAP products are single file flashcard games. Their card data sits
in a ``const GAME`` block, in one of two shapes:

  the newer shape   chapters: [ { id: 'C.1', cards: [...] } ]
  the older shape   sections: [ { num, label, levels: [ { id, cards } ] } ]

The site engine reads a third shape, the one every module in
content/modules/ uses:

  sections: [ { num, label, levels: [ { id, cards } ] } ]

So an import is a reshape, not a rewrite: the cards are copied across
one for one and in the same order. The product's own stylesheet, script
and hint wording are left behind -- the site brings its own, and the
site's design is the one that counts.

The module id decides the archive key. The default is
fx_fc_v1:<module id>, which is the rule the whole site follows.

Some products hold several course sections in one file: their chapters
are the sections. The site keeps them in one module, so the chapters
become the levels of that module and the learner gets one row on the
subject page with one chapter button per section.

The module's own ``sections`` layer is one group of chapters. Its label
names what the group covers, so a product holding Sections 1-3 is
labelled "Sections 1-3"; it is not shown on the page, because a deck with
one group shows no group heading.

How many course sections a subject covers is a question about the site,
not about the deck: it is read from the row's own title on the subject
page. See ``course_section_count`` in tools/build.py.
"""
import argparse
import io
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODULES = os.path.join(ROOT, 'content', 'modules')

# The products spell a title with the programme prefix in it
# ("CNAP Social Science"). The site has no such prefix: it names the
# programme in the brand and the subject on the page. The title is
# therefore taken from the command line, not from the product.
_ESC = {'\\': '\\\\', "'": "\\'", '\n': ' ', '\r': ' '}


def unescape(text):
    """Undo the escaping a JavaScript single quoted string carries."""
    out = []
    index = 0
    while index < len(text):
        char = text[index]
        if char == '\\' and index + 1 < len(text):
            nxt = text[index + 1]
            if nxt == 'u' and index + 5 < len(text):
                out.append(chr(int(text[index + 2:index + 6], 16)))
                index += 6
                continue
            out.append(_ESC.get(nxt, nxt))
            index += 2
            continue
        out.append(char)
        index += 1
    return ''.join(out)


def read(path):
    with io.open(path, encoding='utf-8') as fh:
        return fh.read()


def game_block(html):
    """The literal assigned to GAME, as text."""
    match = re.search(r'const GAME = (\{.*?\n\};)', html, re.S | re.M)
    if not match:
        raise SystemExit('[FAIL] 产物里找不到 const GAME 块')
    return match.group(1)


def cards_of(block):
    """Every card in a block that holds one card list."""
    cards = []
    for match in re.finditer(
            r"\{\s*term:\s*'((?:[^'\\]|\\.)*)',\s*definition:\s*'((?:[^'\\]|\\.)*)'\s*\}",
            block, re.S):
        cards.append({
            'term': unescape(match.group(1)),
            'definition': unescape(match.group(2)),
        })
    return cards


def chapters_of(literal):
    """The chapter list, whichever shape the product uses."""
    if re.search(r'^\s*chapters\s*:', literal, re.M):
        chapters = []
        for match in re.finditer(
                r"\{\s*id:\s*'((?:[^'\\]|\\.)*)',\s*cards:\s*\[(.*?)\n      \]",
                literal, re.S):
            chapters.append((unescape(match.group(1)), cards_of(match.group(2))))
        return chapters

    chapters = []
    for section in re.finditer(
            r"\{\s*num:\s*(\d+),\s*label:\s*'((?:[^'\\]|\\.)*)',\s*levels:\s*\[(.*?)\n      \]",
            literal, re.S):
        for level in re.finditer(
                r"\{\s*id:\s*'((?:[^'\\]|\\.)*)',\s*cards:\s*\[(.*?)\n          \]",
                section.group(3), re.S):
            chapters.append((unescape(level.group(1)), cards_of(level.group(2))))
    return chapters


def check_cards(cards, game_id):
    """Refuse a deck that would break the site or a learner's archive."""
    problems = []
    if not cards:
        problems.append('no cards found')
    seen = {}
    for index, card in enumerate(cards):
        term = card['term'].strip()
        if not term:
            problems.append('card %d has no term' % index)
        if not card['definition'].strip():
            problems.append('card %d (%s) has no definition' % (index, term))
        if len(card['definition']) < 8:
            problems.append('card %d (%s) has a definition under 8 characters'
                            % (index, term))
        if term in seen:
            problems.append('card %d repeats the term %r (first at card %d)'
                            % (index, term, seen[term]))
        else:
            seen[term] = index
    if problems:
        raise SystemExit('[FAIL] %s\n  - %s' % (game_id, '\n  - '.join(problems)))


def build_module(game_id, title, subject_line, store_key, chapters, label):
    """The site module shape."""
    levels = []
    for index, (_, cards) in enumerate(chapters):
        levels.append({
            'id': '%d.%d' % (1, index + 1),
            'cards': cards,
        })
    return {
        'id': game_id,
        'type': 'flashcards',
        'title': title,
        'subjectLine': subject_line,
        'storeKey': store_key,
        'sections': [
            {
                'num': 1,
                'label': label,
                'levels': levels,
            }
        ],
    }


def write_module(path, module):
    text = json.dumps(module, ensure_ascii=False, indent=2) + '\n'
    with io.open(path, 'w', encoding='utf-8', newline='\n') as fh:
        fh.write(text)


def main():
    parser = argparse.ArgumentParser(
        description='把做好的 CNAP 闪卡产物导入成站点模块')
    parser.add_argument('source', help='CNAP 产物 .html')
    parser.add_argument('--game-id', required=True, help='模块 id，决定存档 key')
    parser.add_argument('--title', required=True, help='学科名，站内不带 CNAP 前缀')
    parser.add_argument('--subject-line', required=True, help='闪卡页欢迎标题')
    parser.add_argument('--store-key', default=None,
                        help='存档 key，缺省 fx_fc_v1:<模块 id>')
    parser.add_argument('--out', default=None,
                        help='输出路径，缺省 content/modules/<模块 id>.json')
    parser.add_argument('--force', action='store_true',
                        help='覆盖已存在的模块')
    parser.add_argument('--label', default='Section 1',
                        help='牌组内部那一组的标题：写它覆盖了哪些 course section，站内不显示')
    args = parser.parse_args()

    if not re.match(r'^[a-z0-9-]+$', args.game_id):
        raise SystemExit('[FAIL] 模块 id 只能是小写字母、数字与短横线：' + args.game_id)

    html = read(args.source)
    literal = game_block(html)
    chapters = chapters_of(literal)
    if not chapters:
        raise SystemExit('[FAIL] 没解析出任何章节 —— 产物的数据形状不认识')

    cards = [card for _, deck in chapters for card in deck]
    check_cards(cards, args.game_id)

    store_key = args.store_key or ('fx_fc_v1:' + args.game_id)
    module = build_module(args.game_id, args.title, args.subject_line,
                           store_key, chapters, args.label)

    out = args.out or os.path.join(MODULES, args.game_id + '.json')
    if os.path.exists(out) and not args.force:
        raise SystemExit('[FAIL] 模块已存在，要覆盖加 --force：' + out)

    write_module(out, module)

    per_chapter = [len(deck) for _, deck in chapters]
    print('[OK] %s -> %s' % (os.path.basename(args.source), out))
    print('     %d 章 / %d 卡（每章 %s）' % (len(chapters), len(cards), per_chapter))
    print('     storeKey %s' % store_key)


if __name__ == '__main__':
    main()
