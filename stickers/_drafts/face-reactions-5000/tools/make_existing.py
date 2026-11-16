"""Build existing_all.tsv (all 5,000 captions) and existing_packs_all.md (all 200 existing packs)."""
import re, pathlib
R = pathlib.Path('/home/user/bilingualexecutive/stickers')
V = pathlib.Path(__file__).resolve().parent
def rows(text, pre):
    for line in text.splitlines():
        if re.match(rf'\| {pre}\d{{3,4}} \|', line):
            yield [x.strip() for x in line.strip().strip('|').split('|')]
out = ['id\tcaption\tfranco\tmeaning']
seen = set()
sp = (R/'sticker-project.md').read_text(encoding='utf-8')
for c in rows(sp, 'S'):
    if c[0] in seen: continue
    seen.add(c[0]); out.append('\t'.join([c[0], c[1], c[2], c[3]]))
for f in ('face-reactions-200.md', 'face-reactions-500.md'):
    for c in rows((R/f).read_text(encoding='utf-8'), 'R'):
        out.append('\t'.join([c[0], c[1], c[2], c[3]]))
for c in rows((R/'stickers-1300.md').read_text(encoding='utf-8'), 'S'):
    out.append('\t'.join([c[0], c[1], c[2], c[3]]))
for p in sorted((R/'expansion-2900').glob('*.md')):
    for c in rows(p.read_text(encoding='utf-8'), 'S'):
        out.append('\t'.join([c[0], c[1], c[2], c[3]]))
(V/'existing_all.tsv').write_text('\n'.join(out) + '\n', encoding='utf-8')
print('captions', len(out) - 1)

packs = ['| Pack | Name (AR · EN) | IDs | Set |', '|---|---|---|---|']
for line in sp.splitlines():
    m = re.match(r'\| ([1-4]) \| (.+?) \| (S\d+–S\d+) \|', line)
    if m: packs.append(f'| Pack {m.group(1)} | {m.group(2).replace(" / ", " · ")} | {m.group(3)} | first 100 (mixed shots) |')
for f, label in (('face-reactions-200.md', 'face: pure emotions'), ('face-reactions-500.md', 'face: situations')):
    for line in (R/f).read_text(encoding='utf-8').splitlines():
        m = re.match(r'\| (F\d+) \| (.+?) \| (R\d+–R\d+) \|', line)
        if m: packs.append(f'| {m.group(1)} | {m.group(2)} | {m.group(3)} | {label} |')
for line in (R/'stickers-1300.md').read_text(encoding='utf-8').splitlines():
    m = re.match(r'\| (P\d+) \| (.+?) \| (S\d+–S\d+) \| S\d+ \| (.+?) \|$', line)
    if m: packs.append(f'| {m.group(1)} | {m.group(2)} | {m.group(3)} | 1300 set: {m.group(4)} |')
for line in (R/'stickers-2900.md').read_text(encoding='utf-8').splitlines():
    m = re.match(r'\| (P\d+) \| (.+?) \| (S\d+–S\d+) \| S\d+ \| \[(V\d+)\]', line)
    if m: packs.append(f'| {m.group(1)} | {m.group(2)} | {m.group(3)} | 2900 set {m.group(4)} |')
(V/'existing_packs_all.md').write_text('# All 200 existing packs (5,000 stickers)\n\n' + '\n'.join(packs) + '\n', encoding='utf-8')
print('packs', len(packs) - 2)
