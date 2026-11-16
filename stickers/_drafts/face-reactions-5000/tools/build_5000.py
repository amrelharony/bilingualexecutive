"""Assemble the 5,000 face reactions into the repo.
  python3 -I build_5000.py           # validate only
  python3 -I build_5000.py --write   # validate, then write files (refuses if issues)
"""
import sys, json, csv, re, pathlib, importlib.util
V = pathlib.Path(__file__).resolve().parent
REPO = pathlib.Path('/home/user/bilingualexecutive/stickers')
spec = importlib.util.spec_from_file_location('cf', V / 'check_face.py'); cf = importlib.util.module_from_spec(spec); spec.loader.exec_module(cf)
plan = json.loads((V / 'plan.json').read_text(encoding='utf-8'))
pack_vol = {p['code']: p['volume'] for p in plan['packs']}
prior, pstem = cf.prior_captions()
packs, issues = {}, []
for f in sorted((V / 'parts').glob('*.md')):
    ps, iss = cf.check_file(f)
    issues += [f'{f.name} {i}: {m}' for i, m in iss]
    for p in ps:
        if p['code'] in packs: issues.append(f'{p["code"]} appears twice')
        packs[p['code']] = p
want = [f'F{i}' for i in range(cf.FIRST_PACK, cf.LAST_PACK + 1)]
if sorted(packs, key=lambda c: int(c[1:])) != want:
    issues.append(f'pack set mismatch: have {len(packs)}; missing {sorted(set(want) - set(packs))[:8]}')
seen, sseen = {}, {}
allrows = [r for c in want if c in packs for r in packs[c]['rows']]
for r in allrows:
    d = cf.dup_issue(r[1], prior, pstem); n, s = cf.norm(r[1]), cf.stem(r[1])
    if d: issues.append(f'{r[0]} {d}')
    elif n in seen: issues.append(f'{r[0]} caption {r[1]!r} duplicates {seen[n]}')
    elif s in sseen: issues.append(f'{r[0]} caption {r[1]!r} only differs by filler from {sseen[s]}')
    else: seen[n] = r[0]; sseen[s] = r[0]
words = [len(cf.words(r[1])) for r in allrows]
print(f'packs={len(packs)} rows={len(allrows)} issues={len(issues)} words<=3: {sum(w <= 3 for w in words)}')
for i in issues[:60]: print('  -', i)
if '--write' not in sys.argv or issues:
    sys.exit(0 if not issues else 1)

out_dir = REPO / 'face-reactions-5000'; out_dir.mkdir(exist_ok=True)
slug = lambda s: re.sub(r'[^a-z0-9]+', '-', s.lower()).strip('-')
HEAD = '| # | Caption | Franco | Meaning | Emoji | Keywords | Face prompt |\n|---|---|---|---|---|---|---|'
vol_rows, pack_rows = [], []
for v in plan['volumes']:
    codes = v['packs']; first = packs[codes[0]]['rows'][0][0]; last = packs[codes[-1]]['rows'][-1][0]
    fname = f'{v["code"].lower()}-{slug(v["en"])}.md'
    body = [f'# {v["code"]} · {v["ar"]} · {v["en"]} ({first}–{last})', '',
            f'> Part of the [5,000 face reactions](../face-reactions-5000.md). {len(codes)} packs, {len(codes) * 25} faces. '
            'Paste the **Face Lock** (`face-reactions-200.md`, section 2) and the addendum first, then send `R####: ` plus the Face prompt, '
            'or four at a time with the 2×2 grid prompt. Use **Emoji** as the WhatsApp tags and **Keywords** as the Telegram search keywords.', '',
            f'_{v["about"]}_', '']
    for c in codes:
        p = packs[c]
        body += [f'## {c} · {p["ar"]} · {p["en"]}', '', f'> Tray: {p["tray"]} · {p["tray_desc"]}', '', HEAD]
        body += ['| ' + ' | '.join(r) + ' |' for r in p['rows']]
        body.append('')
        pack_rows.append(f'| {c} | {p["ar"]} · {p["en"]} | {p["rows"][0][0]}–{p["rows"][-1][0]} | {p["tray"]} | [{v["code"]}](./face-reactions-5000/{fname}) |')
    (out_dir / fname).write_text('\n'.join(body) + '\n', encoding='utf-8')
    vol_rows.append(f'| [{v["code"]}](./face-reactions-5000/{fname}) | {v["ar"]} · {v["en"]} | {len(codes)} | {first}–{last} |')
n = len(allrows)
head = (V / 'header_5000.md').read_text(encoding='utf-8')
idx = (head.replace('{MATH}', f'about {-(-n // 4)} grid images (4 faces each) for all {n} faces, or {n} single images one at a time')
           .replace('{VOLUMES}', '\n'.join(vol_rows)).replace('{PACKS}', '\n'.join(pack_rows))
           .replace('{PROGRESS}', '\n'.join(f'| {v["code"]} {v["en"]} | {len(v["packs"])} | ☐ | ☐ | ☐ | ☐ |' for v in plan['volumes'])))
(REPO / 'face-reactions-5000.md').write_text(idx, encoding='utf-8')
with open(REPO / 'face-reactions-5000-captions.csv', 'w', encoding='utf-8-sig', newline='') as f:
    w = csv.writer(f)
    w.writerow(['id', 'volume', 'pack', 'pack_name', 'caption', 'franco', 'meaning_en', 'emoji', 'keywords', 'filename'])
    for c in want:
        p = packs[c]
        for r in p['rows']:
            s = re.sub(r'[^a-z0-9]+', '-', r[2].lower()).strip('-')[:40].strip('-')
            w.writerow([r[0], pack_vol[c], c, p['en'], r[1], r[2], r[3], r[4], r[5], f'{r[0].lower()}-{s}'])
print('written:', len(list(out_dir.iterdir())), 'volume files;', (REPO / 'face-reactions-5000.md').stat().st_size, 'bytes index')
