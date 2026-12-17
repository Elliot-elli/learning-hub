"""Import a plain text term list into the site's module format.

Usage:
    python tools/import_txt.py <source.txt> --game-id <module id>
        --title "AP Social Science" --subject-line "AP Social Science Section 4"
        --chapter-sizes 16,17,21,13

The finished CNAP products arrive as single file flashcard games. This
importer is for the other kind of delivery: a plain text list, one card
per line, in the shape

    Term: definition

The site module is a reshape of that list, not a rewrite: the terms and
the definitions are carried over, and the order is kept. What the
importer does touch is the layout of the source text, because a text
file arrives with line breaks and punctuation that a card cannot carry:

  * a definition that runs onto the next line is joined back together
    (a text list wraps; a card is one line)
  * a leading dash in front of a definition is a leftover separator
  * a definition starts with a capital and ends with a full stop, which
    is how every other deck in the site reads
  * a tag in square brackets at the end of a term is a note the list
    maker left on the entry, not part of the term

Those four are the whole of the cleanup. No word is added, removed or
rephrased, and the source file stays exactly as it was delivered.

A list that names a course section says which one it is: a heading line
such as "Section 4 Global Currents" names the course section the cards
below it belong to. The importer reads that heading and writes the
section the deck holds into the module.

A list names one course section, and a deck holds one course section.
A list with two headings is two lists that arrived in one delivery, so
the importer refuses it and asks for them separately: a course section
is a unit of study on its own, with its own title on the subject page
and its own place in the learner's archive. Merging two of them into
one deck gives the learner a row that stands for a stretch of the
course that no one named as one stretch.

A cut into chapters is given on the command line. A text list carries
no chapter structure, so the split is a decision and it is written into
the source record (docs/baseline/txt-sources.json) where the checker
can read it back. The cut is part of the contract with the learner's
archive: the engine files progress under chapter1, chapter2 ... so
moving a card from one chapter to the next moves every chapter after it.

The module id decides the archive key. The default is
fx_fc_v1:<模块 id>, which is the rule the whole site follows.
"""
import argparse
import io
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODULES = os.path.join(ROOT, 'content', 'modules')
SOURCES = os.path.join(ROOT, 'docs', 'baseline', 'txt-sources.json')

# A leading dash in a definition is a separator that survived from the
# source list. It is stripped, along with the space after it.
LEADING_DASH = re.compile(r'^\s*[\u2010-\u2015-]\s*')

# A closing mark that can sit at the end of a sentence: the right
# double quote, the right single quote, and the plain ASCII ones.
CLOSING_MARKS = '\u201d\u2019"\''

# A heading naming a course section: "Section 4 Global Currents". The
# number is the course section, the rest is the name the list gives it.
SECTION_HEADING = re.compile(r'^\s*Section\s+(\d+)\b[ \t]*(.*)$', re.IGNORECASE)

# A tag at the end of a term -- "[infected]" -- is a note the list
# maker left on the entry, not part of the term. No term on the site
# carries brackets, and a learner should not meet one.
TERM_TAG = re.compile(r'\s*\[[^\[\]]*\]\s*$')


def ends_sentence(text):
    """Whether the text already ends as a finished sentence.

    A full stop inside a closing quote still closes the sentence: a
    definition ending in "as." is a complete sentence, and adding a
    second full stop after the quote would print it as "as."." -- two
    stops where the site prints one.
    """
    stripped = text.rstrip()
    while stripped and stripped[-1] in CLOSING_MARKS:
        stripped = stripped[:-1]
    return stripped.endswith('.')


def read(path):
    with io.open(path, encoding='utf-8') as fh:
        return fh.read()


def split_term(line):
    """The term and the definition of one source line.

    The term is everything before the first colon, the definition
    everything after it. A line that has no colon is not a card.
    """
    if ': ' not in line:
        return None
    term, definition = line.split(': ', 1)
    return term.strip(), definition.strip()


def match_heading(line, cards, sections):
    """The course section a line names, or None if it names none.

    A word list that covers more than one course section says so, and
    the heading is what says it. Two things keep a heading from being
    read as a wrapped definition by accident:

      * a heading can only stand where a card can end -- after a card
        whose definition is a finished sentence, or at the top of the
        list. A line in the middle of a wrapped definition is part of
        that definition, whatever it starts with;
      * its number has to be above the number of the heading before it,
        so a definition that happens to begin "Section 4 ..." is not
        taken for the section it talks about.
    """
    m = SECTION_HEADING.match(line)
    if not m:
        return None
    number = int(m.group(1))
    if cards and not ends_sentence(cards[-1]['definition']):
        return None
    if sections and number <= sections[-1]['number']:
        return None
    return {'number': number, 'name': m.group(2).strip()}


def parse_source(text):
    """The source list as cards and as the course sections they sit in.

    A line without a colon continues the card above it -- unless it
    names a course section, which is a heading and says where one
    course section ends and the next begins.
    """
    cards = []
    sections = []
    for number, raw in enumerate(text.split('\n'), 1):
        line = raw.strip()
        if not line:
            continue
        parts = split_term(line)
        if parts is None:
            heading = match_heading(line, cards, sections)
            if heading is not None:
                sections.append(heading)
                continue
            if not cards:
                raise SystemExit(
                    '[FAIL] 第 %d 行是续行，但上面还没有卡片：%s' % (number, line))
            cards[-1]['definition'] = (
                cards[-1]['definition'] + ' ' + line).strip()
            continue
        term, definition = parts
        cards.append({
            'term': term,
            'definition': definition,
            'section': sections[-1]['number'] if sections else None,
        })
    return cards, sections


def tidy_term(term):
    """The term as a card carries it.

    The tag at the end of a term goes; the term itself does not.
    """
    return TERM_TAG.sub('', term).strip()


def tidy(definition):
    """The definition as a card carries it.

    Three things change and nothing else: the leftover separator dash
    goes, the first letter is capitalised, and the sentence is closed
    with a full stop. The words are untouched.
    """
    text = LEADING_DASH.sub('', definition).strip()
    if not text:
        return text
    text = text[0].upper() + text[1:]
    if not ends_sentence(text):
        text += '.'
    return text


def cards_from_source(text):
    """The source list as the site reads it: the cards, cleaned.

    This is the one place that says what a word list means. The
    importer builds the deck from it and the checker compares the deck
    with it, so the two read the list the same way.
    """
    cards, sections = parse_source(text)
    for card in cards:
        card['term'] = tidy_term(card['term'])
        card['definition'] = tidy(card['definition'])
    return cards, sections


def check_cards(cards, game_id):
    """Refuse a deck that would break the site or a learner's archive."""
    problems = []
    if not cards:
        problems.append('no cards found')
    seen = {}
    for index, card in enumerate(cards):
        term = card['term'].strip()
        definition = card['definition'].strip()
        if not term:
            problems.append('card %d has no term' % index)
        if not definition:
            problems.append('card %d (%s) has no definition' % (index, term))
        if len(definition) < 8:
            problems.append('card %d (%s) has a definition under 8 characters'
                            % (index, term))
        if term in seen:
            problems.append('card %d repeats the term %r (first at card %d)'
                            % (index, term, seen[term]))
        else:
            seen[term] = index
    if problems:
        raise SystemExit('[FAIL] %s\n  - %s' % (game_id, '\n  - '.join(problems)))


def split_chapters(cards, sizes):
    """Cut the cards into chapters of the given sizes.

    The sizes must add up to the number of cards: a chapter that holds
    a different number of cards than the record says is a cut that has
    moved, and the learner comes back to a chapter that has moved.

    A chapter also stays inside one course section. The sections are
    the course's own, and a chapter is one stretch of study; a cut
    through the middle of a section would make the two disagree.
    """
    total = sum(sizes)
    if total != len(cards):
        raise SystemExit(
            '[FAIL] 章节张数加起来是 %d，卡片有 %d 张，对不上' % (total, len(cards)))
    levels = []
    index = 0
    for number, size in enumerate(sizes, 1):
        chunk = cards[index:index + size]
        held = []
        for card in chunk:
            section = card['section']
            if section is not None and section not in held:
                held.append(section)
        if len(held) > 1:
            raise SystemExit(
                '[FAIL] 第 %d 章跨了 course section：%s'
                % (number, '、'.join('Section %d' % s for s in held)))
        levels.append({
            'id': '1.%d' % number,
            'cards': [{'term': c['term'], 'definition': c['definition']}
                      for c in chunk],
        })
        index += size
    return levels


def build_module(game_id, title, subject_line, store_key, levels, label,
                 sections=None):
    """The site module shape."""
    module = {
        'id': game_id,
        'type': 'flashcards',
        'title': title,
        'subjectLine': subject_line,
        'storeKey': store_key,
    }
    if sections:
        # The course sections this deck holds. The row title on the
        # subject page says the same thing in words, and the build
        # holds the two to each other.
        module['courseSections'] = sections
    module['sections'] = [
        {
            'num': 1,
            'label': label,
            'levels': levels,
        }
    ]
    return module


def write_json(path, data):
    text = json.dumps(data, ensure_ascii=False, indent=2) + '\n'
    with io.open(path, 'w', encoding='utf-8', newline='\n') as fh:
        fh.write(text)


def record_source(game_id, source_path, sizes):
    """Write down where the deck came from.

    The record is what lets the checker read the deck back against the
    source later. Without it a deck could be edited and nothing would
    notice, because a text list has no archive to compare with.
    """
    relative = os.path.relpath(source_path, ROOT).replace(os.sep, '/')
    records = {}
    if os.path.exists(SOURCES):
        records = json.loads(read(SOURCES))
    records[game_id] = {
        'source': relative,
        'chapterSizes': sizes,
    }
    write_json(SOURCES, records)
    return relative


def main():
    parser = argparse.ArgumentParser(
        description='把 txt 词库导入成站点模块')
    parser.add_argument('source', help='源 txt 文件')
    parser.add_argument('--game-id', required=True, help='模块 id，决定存档 key')
    parser.add_argument('--title', required=True, help='学科名')
    parser.add_argument('--subject-line', required=True, help='闪卡页欢迎标题')
    parser.add_argument('--store-key', default=None,
                        help='存档 key，缺省 fx_fc_v1:<模块 id>')
    parser.add_argument('--out', default=None,
                        help='输出路径，缺省 content/modules/<模块 id>.json')
    parser.add_argument('--force', action='store_true',
                        help='覆盖已存在的模块')
    parser.add_argument('--label', default='Section 1',
                        help='牌组内部那一组的标题：站内不显示')
    parser.add_argument('--chapter-sizes', required=True,
                        help='每章的张数，用逗号分隔，例如 16,17,21,13')
    args = parser.parse_args()

    if not re.match(r'^[a-z0-9-]+$', args.game_id):
        raise SystemExit('[FAIL] 模块 id 只能是小写字母、数字与短横线：' + args.game_id)

    try:
        sizes = [int(part) for part in args.chapter_sizes.split(',')]
    except ValueError:
        raise SystemExit('[FAIL] 章节张数要写成逗号分隔的整数：' + args.chapter_sizes)
    if not sizes or any(size < 1 for size in sizes):
        raise SystemExit('[FAIL] 每一章都要有卡片')

    source_path = os.path.abspath(args.source)
    cards, sections = cards_from_source(read(source_path))
    check_cards(cards, args.game_id)

    # A list that names two course sections is two lists that arrived
    # in one delivery. A course section is a unit of study on its own,
    # so each one gets its own deck and its own place in the archive.
    if len(sections) > 1:
        raise SystemExit(
            '[FAIL] 这份词库说了 %d 个 course section（%s），一节一个牌组，'
            '请拆成 %d 个文件再分别导入'
            % (len(sections),
               '、'.join('Section %d' % s['number'] for s in sections),
               len(sections)))

    levels = split_chapters(cards, sizes)
    held = [section['number'] for section in sections]

    store_key = args.store_key or ('fx_fc_v1:' + args.game_id)
    module = build_module(args.game_id, args.title, args.subject_line,
                           store_key, levels, args.label, held)

    out = args.out or os.path.join(MODULES, args.game_id + '.json')
    if os.path.exists(out) and not args.force:
        raise SystemExit('[FAIL] 模块已存在，要覆盖加 --force：' + out)
    write_json(out, module)

    relative = record_source(args.game_id, source_path, sizes)

    print('[OK] %s -> %s' % (os.path.basename(source_path), out))
    print('     %d 章 / %d 卡（每章 %s）'
          % (len(sizes), len(cards), ', '.join(str(s) for s in sizes)))
    print('     storeKey %s' % store_key)
    if held:
        print('     覆盖的 course section：%s'
              % '、'.join('Section %d' % s for s in held))
    print('     来源登记：%s' % relative)


if __name__ == '__main__':
    main()
