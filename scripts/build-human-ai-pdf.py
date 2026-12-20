"""Create Book 2's complete PDF from the publisher's EPUB.

Uses Python 3, reportlab, lxml and a local copy of the Georgia and Segoe UI
TrueType font families. Run on Windows, or set BOOK_FONT_DIR to the folder
containing these fonts. No network access or changes to chapter files.
"""
import os
from io import BytesIO
from pathlib import Path
from xml.sax.saxutils import escape, quoteattr
from zipfile import ZipFile

from lxml import etree
from reportlab.lib.colors import HexColor, white
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfgen.canvas import Canvas
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (BaseDocTemplate, Flowable, Frame, Image,
    KeepTogether, PageBreak, PageTemplate, Paragraph, Spacer, Table, TableStyle)

ROOT = Path(__file__).resolve().parents[1] / 'human-ai'
BOOK = ROOT / 'leading-human-ai-teams.epub'
TITLE = 'Leading Human–AI Teams'
W, H = 468, 748.8
MARGIN = 40
WIDTH = W - MARGIN * 2
INK, GREEN, DARK, RULE, PALE = map(HexColor, [
    '#192E30', '#056B63', '#0C3937', '#C7D7D2', '#EDF6F3'])
FONTS = Path(os.getenv('BOOK_FONT_DIR', 'C:/Windows/Fonts'))
for family, file in [('Body', 'georgia'), ('UI', 'segoeui')]:
    for suffix in ['', 'b', 'i', 'z']:
        pdfmetrics.registerFont(TTFont(family + suffix, str(FONTS / (file + suffix + '.ttf'))))
    pdfmetrics.registerFontFamily(family, normal=family, bold=family+'b',
                                  italic=family+'i', boldItalic=family+'z')


def style(font='Body', size=11.15, leading=16.2, color=INK, before=0, after=7, **kw):
    return ParagraphStyle('book', fontName=font, fontSize=size, leading=leading,
        textColor=color, spaceBefore=before, spaceAfter=after,
        allowOrphans=0, allowWidows=0, **kw)


body = style()
lead = style('Body', 13, 18.6, DARK, after=10)
title = style('Bodyb', 24, 30, DARK, after=16, keepWithNext=1)
heading = style('Bodyb', 15, 19, DARK, 10, 6, keepWithNext=1)
minor = style('UIb', 12, 15, GREEN, 8, 5, keepWithNext=1)
label = style('UIb', 10.5, 14, GREEN, 9, 5, keepWithNext=1)
caption = style('UIb', 10.7, 14, DARK, 7, 6, keepWithNext=1)
note = style('UI', 10.4, 14.1, INK, 1, 7)
description = style('UI', 10.1, 13.5, DARK, 4, 10)
item = style('Body', 10.95, 15.6, leftIndent=20, bulletIndent=1, bulletFontName='UIb',
             bulletFontSize=10, bulletColor=GREEN, after=5)
cell = style('UI', 10, 13.3, after=0)
boldcell = style('UIb', 10, 13.3, DARK, after=0)
whitecell = style('UIb', 10, 13.3, white, after=0)
parts = {3, 7, 11, 14, 18}
chapters = {4, 5, 6, 8, 9, 10, 12, 13, 15, 16, 17, 19, 20}


def read_sections(z):
    ns = {'b': 'http://www.idpf.org/2007/opf'}
    package = etree.fromstring(z.read('EPUB/content.opf'))
    files = {e.get('id'):e.get('href') for e in package.findall('b:manifest/b:item', ns)}
    spine = [files[e.get('idref')] for e in package.findall('b:spine/b:itemref', ns)]
    ids = [int(path[-9:-6]) for path in spine if path.startswith('text/ch')]
    if ids != list(range(1, 31)):
        raise ValueError('Review the new edition and contents before publishing')
    for n in ids:
        content = etree.fromstring(z.read(f'EPUB/text/ch{n:03d}.xhtml'))
        for el in content.iter():
            el.tag = etree.QName(el).localname
        yield n, content.find('body/section')


def text(el):
    return ' '.join(''.join(el.itertext()).split())


def html(s):
    return escape(s or '').replace('\u2009', ' ').replace('→', '<font name="UI">→</font>')


def key(n, el):
    return f'{n}-{el.get("id")}'


def anchor(n, el):
    return f'<a name={quoteattr(key(n, el))}/>' if el.get('id') else ''


def inline(n, el):
    # Keep the destination with the citation when its opening bracket wraps.
    if el.get('class') == 'citation' and (el.text or '').startswith('['):
        value = '[' + anchor(n, el) + html(el.text[1:])
    else:
        value = anchor(n, el) + html(el.text)
    for child in el:
        inside = inline(n, child)
        if child.tag == 'a':
            href = child.get('href')
            if not href.startswith(('https://','http://')):
                file, target = href.split('#', 1)
                dest = int(file[-9:-6]) if file else n
                href = f'#{dest}-{target}'
            inside = f'<a href={quoteattr(href)} color="#006B65" underline="1">{inside}</a>'
        elif child.tag in ('em', 'strong'):
            tag = 'i' if child.tag == 'em' else 'b'
            inside = f'<{tag}>{inside}</{tag}>'
        elif child.tag != 'p':
            raise ValueError(child.tag)
        value += inside + html(child.tail)
    return value


def line(c, y):
    c.setStrokeColor(RULE)
    c.setLineWidth(.5)
    c.line(MARGIN, y, W-MARGIN, y)


def draw_text(c, x, y, value, font='UI', size=10, color=DARK, right=False):
    c.setFont(font, size)
    c.setFillColor(color)
    (c.drawRightString if right else c.drawString)(x, y, value)


def link(c, target, x, y, w, h):
    c.linkRect('', target, (x, y, x+w, y+h), relative=0, thickness=0)


class Front(Flowable):
    """A fixed-layout opening page or one of two contents pages."""
    def __init__(self, number, sections):
        super().__init__()
        self.number = number
        self.sections = sections

    def draw(self):
        c = self.canv
        c.resetTransforms()
        if self.number == 0:
            c.drawImage(str(ROOT / 'cover.jpg'), 0, 0, W, H)
            c.bookmarkPage('cover')
            c.addOutlineEntry(TITLE, 'cover')
            return
        page = self.number
        if page == 1:
            c.bookmarkPage('contents')
            c.addOutlineEntry('Contents', 'contents')
        draw_text(c, MARGIN, H-55, 'THE BILINGUAL EXECUTIVE     /     BOOK 2', 'UIb', 9, GREEN)
        draw_text(c, MARGIN, H-102, 'Contents', 'Bodyb', 30)
        draw_text(c, W-MARGIN, H-98, f'{page}   /   2', 'UIb', 10, GREEN, True)
        ids = range(1, 14) if page == 1 else range(14, 31)
        y = H-128
        step = 43 if page == 1 else 33.6
        for n in ids:
            name = text(self.sections[n][0])
            line(c, y)
            baseline = y - step/2 - 3.5
            x = MARGIN
            font = 'UIb'
            if n in chapters:
                prefix, name = name.split(' — ', 1)
                draw_text(c, x, baseline, prefix.split()[-1].zfill(2), 'UIb', 10, GREEN)
                x += 25
                font = 'UI'
            size = 11.6
            while pdfmetrics.stringWidth(name, font, size) > W-MARGIN-x-27:
                size -= .15
            draw_text(c, x, baseline, name, font, size, GREEN if n in parts else INK)
            c.saveState()
            c.translate(W-MARGIN, baseline)
            c.doForm(f'number-{n}')
            c.restoreState()
            link(c, key(n, self.sections[n]), MARGIN, y-step, WIDTH, step)
            y -= step
        line(c, y)
        draw_text(c, MARGIN, 28, 'Amr Elharony', 'UI', 9, GREEN)
        draw_text(c, W-MARGIN, 28, str(c.getPageNumber()), 'UIb', 10, DARK, True)


class SectionStart(Flowable):
    def __init__(self, n, el):
        super().__init__()
        self.n, self.el = n, el
        self.keepWithNext = 1

    def draw(self):
        n, el, c = self.n, self.el, self.canv
        name = text(el[0])
        target = key(n, el)
        if n in parts:
            c.saveState()
            c.resetTransforms()
            c.setFillColor(PALE)
            c.rect(0, 0, W, H, fill=1, stroke=0)
            c.restoreState()
        c.bookmarkPage(target)
        c.addOutlineEntry(name, target, level=int(n in chapters))
        number = c.getPageNumber()
        c.beginForm(f'number-{n}', -24, -5, 2, 16)
        draw_text(c, 0, 0, str(number), 'UIb', 10, GREEN, True)
        c.endForm()
        self._doctemplate.section = n


def decorate(c, doc):
    if doc.page <= 3:
        return
    n = doc.section
    draw_text(c, MARGIN, H-32, TITLE, 'UIb', 9, GREEN)
    name = text(doc.sections[n][0]).split(' — ')[0]
    draw_text(c, W-MARGIN, H-32, name, 'UI', 9, DARK, True)
    line(c, H-42)
    line(c, 44)
    draw_text(c, MARGIN, 25, 'Contents', 'UIb', 9, GREEN)
    link(c, 'contents', MARGIN-5, 12, 70, 29)
    draw_text(c, W-MARGIN, 25, str(doc.page), 'UIb', 10, DARK, True)


def grids(n, el, prefix):
    if el.tag == 'div' and el.get('class') == 'book-table':
        prefix += anchor(n, el)
        if el[0].tag == 'table':
            el = el[0]
        else:
            yield Paragraph(prefix + inline(n, el[0]), caption)
            prefix = ''
            el = el[1]
    if el.tag == 'table':
        yield Paragraph(prefix + inline(n, el.find('caption')), caption)
        rows = [[Paragraph(inline(n, td), whitecell if not i else
                           boldcell if td.tag == 'th' else cell) for td in tr]
                for i, tr in enumerate(el.iter('tr'))]
        yield Table(rows, colWidths=[WIDTH*.30, WIDTH*.27, WIDTH*.43], repeatRows=1,
            style=TableStyle([('VALIGN',(0,0),(-1,-1),'TOP'),
                ('BACKGROUND',(0,0),(-1,0),DARK),
                ('ROWBACKGROUNDS',(0,1),(-1,-1),[PALE, white]),
                ('TOPPADDING',(0,0),(-1,-1),5), ('BOTTOMPADDING',(0,0),(-1,-1),5)]))
        return
    assert el.get('class') == 'stacked-table'
    for idx, entry in enumerate(el):
        fields = list(entry[1])
        values = '<br/>'.join('<b>'+inline(n, k)+'</b>   '+inline(n, v)
                               for k,v in zip(fields[::2], fields[1::2]))
        yield Table([[Paragraph(prefix + inline(n, entry[0]), boldcell), Paragraph(values, cell)]],
            colWidths=[WIDTH*.315, WIDTH*.685],
            style=TableStyle([('VALIGN',(0,0),(-1,-1),'TOP'),
                ('BACKGROUND',(0,0),(-1,0),PALE if idx%2==0 else white),
                ('LINEABOVE',(0,0),(-1,0),.4,RULE),
                ('TOPPADDING',(0,0),(-1,0),7), ('BOTTOMPADDING',(0,0),(-1,0),7),
                ('LEFTPADDING',(0,0),(-1,0),8), ('RIGHTPADDING',(0,0),(-1,0),8)]))
        prefix = ''


def blocks(z, n, el, opening=False):
    children_iter = enumerate(el)
    for index, e in children_iter:
        tag, cls = e.tag, e.get('class')
        if n == 29 and index >= 2:
            # Each finder entry links a chapter to its three lines of guidance.
            if e.find('strong/a') is not None:
                yield KeepTogether([Paragraph(inline(n, e), minor)] + [
                    Paragraph(inline(n, part), note) for part in el[index+1:index+4]])
        elif tag == 'section':
            children = blocks(z, n, e)
            if index == len(el)-1 and opening and n in (22, 24, 27):
                yield KeepTogether(list(children))
            else:
                yield from children
        elif tag.startswith('h'):
            if opening:
                full = text(e)
                if ' — ' in full:
                    kicker, full = full.split(' — ', 1)
                    yield Paragraph(html(kicker.upper()), label)
                yield Paragraph(html(full), title)
            else:
                fmt = label if text(e).isupper() else minor if el.get('class')=='level4' else heading
                yield Paragraph(anchor(n, el)+inline(n, e), fmt)
        elif tag == 'p':
            fmt = (description if cls == 'figure-description' else
                   note if cls == 'chapter-endnote' or n == 26 else
                   lead if (index == 1 and opening and n in chapters | parts | {2,21}) else body)
            if n == 26 and index >= 2:
                # Keep each reference with its chapter links.
                if index % 2 == 0:
                    refs = inline(n, e) + '<br/>' + inline(n, el[index+1])
                    yield KeepTogether([Paragraph(refs, note)])
            elif cls == 'chapter-endnote' and index > 1:
                yield KeepTogether([Paragraph(inline(n, e), note)])
            else:
                yield Paragraph(inline(n, e), fmt)
        elif tag in ('ul','ol'):
            for j, li in enumerate(e, 1):
                yield Paragraph(inline(n, li), item, bulletText='•' if tag == 'ul' else str(j)+'.')
        elif tag == 'figure':
            src = e.find('img').get('src')
            assert src.startswith('../media/')
            img = Image(BytesIO(z.read('EPUB/'+src[3:])))
            img.drawWidth = WIDTH
            img.drawHeight = WIDTH * img.imageHeight / img.imageWidth
            group = [Paragraph(anchor(n, e)+inline(n, e.find('figcaption')), caption), img]
            # The EPUB places the accessible description immediately after the figure.
            following = e.getnext()
            if following is not None and following.get('class') == 'figure-description':
                next(children_iter)
                group.append(Paragraph(inline(n, following), description))
            yield KeepTogether(group)
        elif tag in ('div','table'):
            yield from grids(n, e, '')
            yield Spacer(1, 7)
        else:
            raise ValueError(tag)


class BookCanvas(Canvas):
    def linkURL(self, url, rect, *args, **kwargs):
        # A wrapped URL can leave a zero-width annotation on the preceding line.
        if rect[0] != rect[2] and rect[1] != rect[3]:
            return super().linkURL(url, rect, *args, **kwargs)


def build():
    with ZipFile(BOOK) as z:
        sections = dict(read_sections(z))
        flow = []
        for i in range(3):
            flow.extend([Front(i, sections), PageBreak()])
        for n, section in sections.items():
            if n > 1:
                flow.append(PageBreak())
            flow.append(SectionStart(n, section))
            if n in parts:
                flow.append(Spacer(1, 105))
            flow.extend(blocks(z, n, section, opening=True))
        output = BOOK.with_suffix('.pdf')
        doc = BaseDocTemplate(str(output), pagesize=(W,H), title=TITLE, author='Amr Elharony',
            subject='A Practical Playbook for Banking and Transformation Leaders',
            creator='The Bilingual Executive', lang='en-GB', invariant=True, pageCompression=1)
        doc.sections = sections
        doc.section = 1
        frame = Frame(MARGIN, 57, WIDTH, H-116, leftPadding=0, rightPadding=0, topPadding=0, bottomPadding=0)
        doc.addPageTemplates([PageTemplate('reading', [frame], onPageEnd=decorate)])
        doc.build(flow, canvasmaker=BookCanvas)
        print(f'{doc.page} pages, {output.stat().st_size:,} bytes')


if __name__ == '__main__':
    build()
