"""Build reader fragments and individual EPUBs from the 13 chapter PDFs.

Run with --full-epub PATH to install the supplied book byte for byte. By default
the existing leading-human-ai-teams.epub is read only. --generate-full creates a
separate chapters-only fallback called leading-human-ai-teams.generated.epub.

Run python scripts/import-human-ai.py from the repository. Requires Python 3.10+
and PyMuPDF (tested with 1.27.2.3). No network requests. --directory selects a
different folder with the same cover.jpg and chapters/01.pdf ... 13.pdf layout.

These PDFs use a consistent print template. Text blocks mark paragraphs, the
table row fills give their exact bounds, and the image descriptions follow the
figures. Validate those conventions and all text before writing any chapters.
"""

import argparse
from bisect import bisect_right
from collections import Counter
from dataclasses import dataclass
from datetime import datetime, timezone
from html import escape
from pathlib import Path
import re
import shutil
from urllib.parse import urlsplit
from xml.etree import ElementTree as ET
from zipfile import ZIP_DEFLATED, ZIP_STORED, ZipFile, ZipInfo

import pymupdf as pdf


BOOK = "The Bilingual Executive: Leading Human–AI Teams"
AUTHOR = "Amr Elharony"
DEFAULT_DIR = Path(__file__).resolve().parents[1] / "human-ai"
LINK_COLOR = 0x0A655F
CITATION = re.compile(r"\[(\d+)\]")


@dataclass
class Chapter:
    number: str
    title: str
    body: str
    images: dict[str, bytes]

    @property
    def label(self):
        return f"Chapter {int(self.number)} — {self.title}"


def first(line):
    return line["spans"][0]


def size(line):
    return round(first(line)["size"], 1)


def plain(lines):
    return " ".join("".join(s["text"] for s in line["spans"]).strip() for line in lines)


def inline(lines, links=()):
    """Preserve inline emphasis and match source URLs by their PDF rectangles."""
    result = []
    for line in lines:
        runs = []
        for span in line["spans"]:
            value = escape(span["text"], quote=False)
            if span["font"].endswith("-Bold"):
                value = f"<strong>{value}</strong>"
            elif span["font"].endswith("-Italic"):
                value = f"<em>{value}</em>"
            for link in links:
                if span["color"] == LINK_COLOR and pdf.Rect(span["bbox"]).intersects(link["from"]):
                    url = link["uri"]
                    parts = urlsplit(url)
                    if parts.scheme != "https" or not parts.hostname or parts.username:
                        raise ValueError(f"Unexpected source link for {value}")
                    value = f'<a href="{escape(url)}">{value}</a>'
                    break
            runs.append(value)
        result.append("".join(runs).strip())
    return " ".join(result).replace("</strong> <strong>", " ").replace("</em> <em>", " ")


def exhibit_id(title):
    """Preserve the supplied EPUB's anchors for its figures and tables index."""
    kind, chapter, number = re.match(r"(Table|Figure) (\d+)\.(\d+)\.", title).groups()
    return f"{kind.lower()}-{chapter}-{number}"


def table(page, title, lines):
    # Each row has a solid background. Header labels are aligned to the left
    # even for columns containing right-aligned numbers.
    rows = [d["rect"] for d in page.get_drawings() if d["type"] == "f"]
    starts = sorted({first(line)["origin"][0] for line in lines if size(line) == 8.6})
    cells = [[[] for _ in starts] for _ in rows]
    for line in lines:
        x, y = first(line)["origin"]
        r = next(i for i, row in enumerate(rows) if row.y0 < y < row.y1)
        c = bisect_right(starts, x + 0.1) - 1
        cells[r][c].append(line)
    if not rows or len(starts) < 2 or not all(cell for row in cells for cell in row):
        raise ValueError(f"Unexpected table geometry in {title}")

    html = [f'<div class="table-wrap" id="{exhibit_id(title)}"><table>',
            f"<caption>{escape(title)}</caption>", "<thead><tr>"]
    for cell in cells[0]:
        html.append(f'<th scope="col">{escape(plain(cell))}</th>')
    html.append("</tr></thead><tbody>")
    for row in cells[1:]:
        html.append(f'<tr><th scope="row">{escape(plain(row[0]))}</th>')
        for cell in row[1:]:
            html.append(f"<td>{inline(cell)}</td>")
        html.append("</tr>")
    html.append("</tbody></table></div>")
    return "\n".join(html)


def figure(page, title, description, number, images):
    (info,) = page.get_image_info(xrefs=True)
    image = page.parent.extract_image(info["xref"])
    if image["ext"] != "png":
        raise ValueError(f"Unexpected file type in {title}")
    filename = f"chapters/{number}-{len(images) + 1}.png"
    images[filename] = image["image"]
    # The visible caption already includes a prose description of the diagram.
    return (
        f'<figure id="{exhibit_id(title)}"><img src="{filename}" alt="{escape(title)}" '
        f'width="{image["width"]}" height="{image["height"]}" />'
        f'<figcaption><strong>{escape(title)}</strong> {escape(description)}</figcaption></figure>'
    )


def source_note(lines, links, prefix, counts):
    text = inline(lines, links)
    marker = CITATION.match(text)
    if marker is None:
        raise ValueError(f"Unnumbered source in {prefix}")
    number = marker[1]
    content, marker, _ = text.rpartition(" Return to citation")
    if not marker or not counts[number]:
        raise ValueError(f"Missing source backlink in {text}")
    anchor = f"{prefix}-ref{number}"
    if counts[number] == 1:
        back = f'<a href="#{anchor}-1">Return to citation</a>'
    else:
        back = "Return to citation " + ", ".join(
            f'<a href="#{anchor}-{i}">{i}</a>' for i in range(1, counts[number] + 1)
        )
    return f'<p class="source" id="{prefix}-note{number}">{content} {back}.</p>'


def read_chapter(doc, number):
    prefix = f"ch{number}"
    counts = Counter()
    images = {}
    html = []
    original = []
    urls = []
    heading = 0
    list_tag = None
    title = None

    def citation(match):
        key = match[1]
        counts[key] += 1
        return (f'<a class="citation" id="{prefix}-ref{key}-{counts[key]}" '
                f'href="#{prefix}-note{key}">[{key}]</a>')

    for page in doc:
        links = [link for link in page.get_links() if link["kind"] == pdf.LINK_URI]
        urls.extend(link["uri"] for link in links)
        flags = pdf.TEXTFLAGS_DICT & ~pdf.TEXT_PRESERVE_IMAGES
        blocks = [b["lines"] for b in page.get_text("dict", flags=flags)["blocks"]]
        footer = blocks.pop()
        if size(footer[0]) != 8.0 or not re.fullmatch(rf"Chapter {int(number)} \d+", plain(footer)):
            raise ValueError(f"Unexpected footer in {number} on page {page.number + 1}")
        if page.number == 0:
            label = plain(blocks.pop(0))
            title = plain(blocks.pop(0))
            if f"{label.title()} — {title}" != doc.get_toc()[0][1]:
                raise ValueError(f"Unexpected chapter heading in {number}")
        for block in blocks:
            # List markers are rendered by ol/ul rather than copied as text.
            marker = size(block[0]) == 9 and first(block[0])["color"] == 0
            original.append(plain(block[1:] if marker else block))

        i = 0
        while i < len(blocks):
            lines = blocks[i]
            i += 1
            point = size(lines[0])
            text = plain(lines)
            if point == 9 and first(lines[0])["color"] == 0:
                marker = plain(lines[:1])
                tag = "ul" if marker == "•" else "ol"
                if tag != list_tag:
                    if list_tag:
                        html.append(f"</{list_tag}>")
                    html.append(f"<{tag}>")
                    list_tag = tag
                html.append(f"<li>{CITATION.sub(citation, inline(lines[1:]))}</li>")
                continue
            if list_tag:
                html.append(f"</{list_tag}>")
                list_tag = None

            if point == 13.5:
                heading += 1
                html.append(f'<h2 id="{prefix}-s{heading}">{escape(text)}</h2>')
            elif point == 11.1 and first(lines[0])["font"] == "LiberationSans-Bold":
                html.append(f"<h3>{escape(text)}</h3>")
            elif point == 9.6 and text.startswith("Table "):
                cells = []
                while i < len(blocks) and size(blocks[i][0]) in (8.6, 9.0) and first(blocks[i][0])["color"]:
                    cells.extend(blocks[i])
                    i += 1
                html.append(table(page, text, cells))
            elif point == 9.6 and text.startswith("Figure "):
                html.append(figure(page, text, plain(blocks[i]), number, images))
                i += 1
            elif point == 9.1:
                html.append(source_note(lines, links, prefix, counts))
            elif point == 11.1:
                value = CITATION.sub(citation, inline(lines))
                # In this edition, paragraphs continued over a page break all
                # start with a lowercase word on the following page.
                if i == 1 and page.number and text[0].islower() and html[-1].endswith("</p>"):
                    html[-1] = html[-1][:-4] + f" {value}</p>"
                else:
                    lead = ' class="lead"' if not html else ""
                    html.append(f"<p{lead}>{value}</p>")
            else:
                raise ValueError(f"Unknown block on {number}, page {page.number + 1}: {text}")

    body = "\n".join(html) + "\n"
    root = ET.fromstring(f"<article>{body}</article>")
    if "\ufffd" in body or "".join(root.itertext()).split() != " ".join(original).split():
        raise ValueError(f"Content changed during import of chapter {number}")
    ids = [el.attrib["id"] for el in root.iter() if "id" in el.attrib]
    if len(ids) != len(set(ids)):
        raise ValueError(f"Duplicate id in {number}")
    targets = [el.attrib["href"] for el in root.iter("a")]
    if any(t[1:] not in ids for t in targets if t.startswith("#")):
        raise ValueError(f"Missing citation target in {number}")
    if Counter(t for t in targets if not t.startswith("#")) != Counter(urls):
        raise ValueError(f"Link mismatch in {number}")
    return Chapter(number, title, body, images)



CONTAINER = """<?xml version="1.0" encoding="utf-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
<rootfiles><rootfile full-path="EPUB/book.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>
"""

CSS = """
body { line-height: 1.5; margin: 0 5%; }
p { margin: 0.75em 0; orphans: 2; widows: 2; }
h1, h2, h3, .number, caption { font-family: sans-serif; line-height: 1.25; text-align: left; page-break-after: avoid; }
h1 { margin: 0.35em 0 0.8em; font-size: 1.95em; }
h2 { margin: 1.75em 0 0.75em; font-size: 1.32em; }
h3 { margin: 1.5em 0 0.6em; font-size: 1.12em; }
.number { font-weight: bold; letter-spacing: 0.1em; font-size: 0.82em; margin-top: 2em; }
.lead { font-size: 1.1em; }
ul, ol { padding-left: 1.4em; }
li { margin-bottom: 0.5em; }
nav ol { list-style-type: none; padding: 0; }
nav li { line-height: 1.23; page-break-inside: avoid; }
a, .number { color: #167f7a; }
nav a { text-decoration: none; }
img { display: block; width: 100%; height: auto; }
.cover { margin: 0; text-align: center; }
.cover img { margin: auto; width: auto; max-width: 100%; max-height: 96vh; }
figure { margin: 1.5em 0; page-break-inside: avoid; }
figcaption, .source { font-size: 0.9em; text-align: left; overflow-wrap: anywhere; }
figcaption { margin-top: 0.5em; }
figcaption strong { display: block; margin-bottom: 0.3em; }
.citation { font-size: 0.85em; }
table { width: 100%; margin: 1.6em 0; border-collapse: collapse; font-size: 0.85em; line-height: 1.35; }
caption { text-align: left; font-size: 1.1em; font-weight: bold; padding-bottom: 0.5em; }
tr { page-break-inside: avoid; }
th, td { text-align: left; vertical-align: top; padding: 0.45em; border-bottom: 1px solid #8397a0; hyphens: auto; overflow-wrap: anywhere; }
thead th { background: #102842; color: #fff; }
"""


def xhtml(title, content):
    return f"""<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="en-GB" xml:lang="en-GB">
<head><title>{escape(title)}</title><link rel="stylesheet" type="text/css" href="book.css" /></head>
<body>{content}</body>
</html>"""


def write_epub(path, chapters, modified, cover=None):
    """Package EPUB 3 with the same XHTML and images used by the web reader."""
    full = cover is not None
    title = BOOK if full else f"{BOOK} — {chapters[0].label}"
    identifier = "leading-human-ai-teams" + ("" if full else "-" + chapters[0].number)
    files = {}
    manifest = []
    spine = []
    toc = []

    def add(name, filename, mime, data, properties="", linear=False):
        attrs = f' properties="{properties}"' if properties else ""
        manifest.append(f'<item id="{name}" href="{filename}" media-type="{mime}"{attrs}/>')
        if linear:
            spine.append(f'<itemref idref="{name}"/>')
        files[filename] = data

    page_type = "application/xhtml+xml"
    add("css", "book.css", "text/css", CSS)
    if full:
        add("art", "cover.jpg", "image/jpeg", cover, "cover-image")
        image = f'<div class="cover"><img src="cover.jpg" alt="{escape(BOOK)} by {AUTHOR}" /></div>'
        add("cover", "cover.xhtml", page_type, xhtml(BOOK, image), linear=True)
        toc.extend(f'<li><a href="ch{ch.number}.xhtml">{escape(ch.label)}</a></li>' for ch in chapters)
    else:
        ch = chapters[0]
        root = ET.fromstring(f"<article>{ch.body}</article>")
        toc.append(f'<li><a href="ch{ch.number}.xhtml">{escape(ch.label)}</a></li>')
        for item in root.findall("h2"):
            href = f'ch{ch.number}.xhtml#{item.attrib["id"]}'
            toc.append(f'<li><a href="{href}">{escape(item.text)}</a></li>')
    nav = ('<nav epub:type="toc" id="toc"><h1>Contents</h1><ol>\n' +
           "\n".join(toc) + "\n</ol></nav>")
    add("contents", "nav.xhtml", page_type, xhtml("Contents", nav), "nav", linear=full)
    for ch in chapters:
        name = f"ch{ch.number}"
        # Fixed image dimensions reserve space on the web but override
        # responsive CSS in some EPUB readers, cropping the figures.
        root = ET.fromstring(f"<article>{ch.body}</article>")
        for image in root.iter("img"):
            image.attrib.pop("width", None)
            image.attrib.pop("height", None)
        content = ET.tostring(root, encoding="unicode")[len("<article>"):-len("</article>")]
        chapter = (f'<section epub:type="chapter"><p class="number">CHAPTER {int(ch.number)}</p>'
                   f'<h1>{escape(ch.title)}</h1>\n{content}</section>')
        add(name, f"{name}.xhtml", page_type, xhtml(ch.label, chapter), linear=True)
        for i, (src, data) in enumerate(ch.images.items()):
            add(f"{name}-fig{i + 1}", src, "image/png", data)

    files["book.opf"] = f"""<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="book-id">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:identifier id="book-id">amr-elharony-{identifier}</dc:identifier>
<dc:title>{escape(title)}</dc:title>
<dc:language>en-GB</dc:language>
<dc:creator>{AUTHOR}</dc:creator>
<meta property="dcterms:modified">{modified}</meta>
</metadata>
<manifest>{"".join(manifest)}</manifest>
<spine>{"".join(spine)}</spine>
</package>"""
    with ZipFile(path, "w") as archive:
        # The mimetype must be first and uncompressed. Fixed ZIP timestamps
        # keep repeated exports of unchanged inputs byte-for-byte identical.
        archive.writestr(ZipInfo("mimetype"), "application/epub+zip", ZIP_STORED)
        archive.writestr(ZipInfo("META-INF/container.xml"), CONTAINER, ZIP_DEFLATED)
        for name, data in files.items():
            if name.endswith((".xhtml", ".opf")):
                ET.fromstring(data)
            archive.writestr(ZipInfo("EPUB/" + name), data, ZIP_DEFLATED)


def table_values(table):
    return [[" ".join("".join(cell.itertext()).split()) for cell in row]
            for row in table.findall("{*}tbody/{*}tr")]


def use_book_table_labels(source, chapters):
    """The book revises Table 3.3's caption and headings, retaining its data.

    Use labels from the book's native tables after verifying the PDF import.
    Other exhibits use stacked definitions in the book and keep the PDF grid.
    """
    with ZipFile(source) as book:
        if book.read("mimetype") != b"application/epub+zip" or book.testzip():
            raise ValueError(f"Invalid EPUB: {source}")
        for name in book.namelist():
            if not name.endswith(".xhtml"):
                continue
            doc = ET.fromstring(book.read(name))
            for wrapper in doc.findall('.//{*}div[@class="book-table"]'):
                original = wrapper.find("{*}table")
                key = wrapper.get("id", "")
                match = re.fullmatch(r"table-(\d+)-\d+", key)
                if original is None or not match:
                    continue
                chapter = chapters[int(match[1]) - 1]
                article = ET.fromstring(f"<article>{chapter.body}</article>")
                grid = article.find(f'div[@id="{key}"]/table')
                if grid is None or table_values(grid) != table_values(original):
                    raise ValueError(f"Book and chapter data differ for {key}")
                labels = [original.find("{*}caption"), *original.findall("{*}thead/{*}tr/{*}th")]
                targets = [grid.find("caption"), *grid.findall("thead/tr/th")]
                for label, target in zip(labels, targets, strict=True):
                    target.text = " ".join("".join(label.itertext()).split())
                chapter.body = ET.tostring(article, encoding="unicode")[len("<article>"):-len("</article>")]


def build(directory, full_epub=None, generate_full=False):
    folder = directory / "chapters"
    canonical = directory / "leading-human-ai-teams.epub"
    cover = directory / "cover.jpg"
    chapters = []
    inputs = [folder / f"{i:02}.pdf" for i in range(1, 14)]
    for path in inputs:
        with pdf.open(path) as doc:
            chapters.append(read_chapter(doc, path.stem))
    if full_epub is not None or canonical.exists():
        source = full_epub or canonical
        use_book_table_labels(source, chapters)
        if source.resolve() != canonical.resolve():
            shutil.copy2(source, canonical)
        inputs.append(canonical)
    latest = max(p.stat().st_mtime for p in [cover, *inputs])
    modified = datetime.fromtimestamp(latest, timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    for ch in chapters:
        (folder / f"{ch.number}.html").write_text(ch.body, encoding="utf-8", newline="\n")
        for src, data in ch.images.items():
            (directory / src).write_bytes(data)
        write_epub(folder / f"{ch.number}.epub", [ch], modified)
        print(f"{ch.number}  tables={ch.body.count('<table>')}  figures={len(ch.images)}")
    if generate_full:
        fallback = directory / "leading-human-ai-teams.generated.epub"
        write_epub(fallback, chapters, modified, cover.read_bytes())


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--directory", type=Path, default=DEFAULT_DIR)
    parser.add_argument("--full-epub", type=Path, help="Install the supplied whole-book EPUB unchanged")
    parser.add_argument("--generate-full", action="store_true", help="Export a separate chapters-only EPUB")
    args = parser.parse_args()
    build(args.directory, args.full_epub, args.generate_full)
