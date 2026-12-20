"""Import the unnumbered sections of Leading Human–AI Teams into the web reader.

Run python scripts/import-human-ai-extras.py path/to/Leading_Human_AI_Teams_Kindle_Review.epub
Requires only the Python standard library. The page shell renders each title from
index.json. Numbered chapters are generated separately.
"""
import argparse
import json
import re
from pathlib import Path
from urllib.parse import urlsplit
from xml.etree import ElementTree as ET
from zipfile import ZipFile

OUTPUT = Path(__file__).resolve().parents[1] / "human-ai" / "extras"
ALLOWED = set("h2 h3 p ul ol li em strong a table caption thead tbody tr th td".split())

# The EPUB stacks repeated labels and values under a row title for Kindle.
# Retain those labels as column headings and give each row-title column a name.
FIRST_COLUMN = {
    "Question to settle": "Route",
    "Open it when you need to…": "Route",
    "Evidence the role needs": "Decision",
    "Entry retained once": "Route",
    "Owner and outcome": "Decision",
    "The decision in business language": "Term",
    "Chapter tool names": "Route",
    "Evidence to request": "Supplier review",
    "Current forty-case point": "Factor",
    "Agent human hours": "Scenario",
    "Question to connect with the applicable requirement": "FACTS principle",
}


def read_sections(book):
    package = ET.fromstring(book.read("EPUB/content.opf"))
    manifest = {item.get("id"): item.get("href") for item in package.findall(".//{*}item")}
    for entry in package.findall(".//{*}itemref"):
        path = manifest[entry.get("idref")]
        if path in ("nav.xhtml", "text/title_page.xhtml"):
            continue
        match = re.fullmatch(r"text/ch0(\d{2})\.xhtml", path)
        if not match:
            raise ValueError(f"Unexpected spine item {path}")
        root = ET.fromstring(book.read("EPUB/" + path))
        for node in root.iter():
            node.tag = node.tag.removeprefix("{http://www.w3.org/1999/xhtml}")
        section, = root.find("body")
        yield match[1], section


def route(url, sections):
    parts = urlsplit(url)
    if (parts.scheme == "https" and parts.hostname and parts.username is None
            and "\\" not in url and not re.search(r"[\s\x00-\x1f]", url)):
        return url
    match = re.fullmatch(r"ch0(\d\d)\.xhtml#([a-z0-9-]+)", url)
    if not match:
        raise ValueError(f"Unexpected link {url}")
    key, anchor = match.groups()
    section = sections[key]
    top = section.get("id")
    if top.startswith("book-chapter-"):
        destination = f"?chapter={int(top[-2:])}"
        if anchor == top or not re.fullmatch(r"(?:figure|table)-\d+-\d+", anchor):
            return destination
    else:
        destination = f"?extra={key}"
        if anchor == top:
            return destination
    if section.find(f".//*[@id='{anchor}']") is None:
        raise ValueError(f"Missing destination for {url}")
    return f"{destination}#{anchor}"


def restore_table(source):
    table = ET.Element("table")
    if source.get("class") == "book-table":
        caption, source = source
        ET.SubElement(table, "caption").text = "".join(caption.itertext())
    if source.get("class") != "stacked-table":
        raise ValueError("Unknown table format")
    headers = [dt.text for dt in source[0][1].findall("dt")]
    head = ET.SubElement(ET.SubElement(table, "thead"), "tr")
    for label in [FIRST_COLUMN[headers[0]], *headers]:
        ET.SubElement(head, "th", scope="col").text = label
    body = ET.SubElement(table, "tbody")
    for title, fields in source:
        values = fields.findall("dd")
        if headers != [dt.text for dt in fields.findall("dt")] or len(values) != len(headers):
            raise ValueError(f"Inconsistent table row {title.text}")
        row = ET.SubElement(body, "tr")
        title.tag = "th"
        title.set("scope", "row")
        row.append(title)
        for value in values:
            value.tag = "td"
            row.append(value)
    return table


def clean(element, sections):
    """Only copy the reader's markup and attributes. Escape text on serialisation."""
    for node in element.iter():
        if node.tag not in ALLOWED:
            raise ValueError(f"Unsupported element {node.tag}")
        old = dict(node.attrib)
        node.attrib.clear()
        if "id" in old:
            if not re.fullmatch(r"[a-z][a-z0-9-]*", old["id"]):
                raise ValueError(f"Unexpected ID {old['id']}")
            node.set("id", old["id"])
        if node.tag == "a":
            node.set("href", route(old["href"], sections))
            if old.get("class") == "citation":
                node.set("class", "citation")
        if node.tag == "th" and old.get("scope") in ("row", "col"):
            node.set("scope", old["scope"])
        if old.get("class") == "chapter-endnote":
            node.set("class", "source")
    return element


def blocks(section, sections):
    for i, item in enumerate(section):
        if item.tag == "section":
            yield from blocks(item, sections)
        elif item.tag in ("div", "table"):
            wrapper = ET.Element("div", {"class": "table-wrap"})
            if item.get("id"):
                wrapper.set("id", item.get("id"))
            table = item if item.tag == "table" else restore_table(item)
            wrapper.append(clean(table, sections))
            yield wrapper
        elif item.tag != "h1":
            if item.tag in ("h2", "h3"):
                item.set("id", section.get("id"))
            clean(item, sections)
            if item.tag == "p" and section[0].tag == "h1":
                if i == 1:
                    item.set("class", "lead")
                elif section.get("id") == "book-bibliography":
                    item.set("class", "source")
            yield item


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("epub", type=Path)
    args = parser.parse_args()
    with ZipFile(args.epub) as book:
        sections = dict(read_sections(book))
    index = []
    files = {}
    before = 1
    for key, section in sections.items():
        if section.get("id") == f"book-chapter-{before:02}":
            before += 1
            continue
        if section[0].tag != "h1":
            raise ValueError(f"Unexpected section {key}")
        title = "".join(section[0].itertext()).strip()
        index.append({"id": key, "title": title, "before": before})
        markup = [ET.tostring(b, encoding="unicode", method="html").strip()
                  for b in blocks(section, sections)]
        files[key + ".html"] = "\n".join(markup) + "\n"
    if before != 14 or len(index) != 17:
        raise ValueError("Expected 13 numbered chapters and 17 extra sections")
    files["index.json"] = json.dumps(index, ensure_ascii=False, indent=2) + "\n"
    OUTPUT.mkdir(parents=True, exist_ok=True)
    for filename, content in files.items():
        (OUTPUT / filename).write_bytes(content.encode("utf-8"))
    print(f"Imported {len(index)} sections into {OUTPUT}")


if __name__ == "__main__":
    main()
