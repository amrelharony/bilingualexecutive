"""Validator for the 5,000 new face reactions (R701-R5700, packs F29-F228).

  python3 -I check_face.py <part.md> --packs F29-F32     # check one part (writers, rewriters)
  python3 -I check_face.py --all [--json]                # global check of every part in parts/

Prints OK when clean. In --all mode, of each duplicate pair only the LATER id is reported.
"""
import re, sys, json, glob, unicodedata, pathlib, collections

V = pathlib.Path(__file__).resolve().parent
PARTS = V / 'parts'
FIRST_PACK, LAST_PACK, FIRST_ID, LAST_ID = 29, 228, 701, 5700

def _base(s):
    s = unicodedata.normalize('NFKC', s).lower()
    s = ''.join(ch for ch in s if unicodedata.category(ch) not in ('So', 'Sk', 'Cf', 'Mn') and ch not in '️‍')
    s = re.sub('[أإآٱ]', 'ا', s).replace('ى', 'ي').replace('ة', 'ه').replace('ـ', '')
    return s

def norm(s):
    s = re.sub(r'[\s\?\!؟،,\.…:;"\'«»()\-–—/&+=\[\]]+', '', _base(s))
    return re.sub(r'(.)\1+', r'\1', s)

FILLER = {norm(w) for w in 'والله بقى يعني طب طيب أوي قوي خالص كده بجد أهو يا عم ده دي دا يلا خلينا'.split()}
def stem(s):
    """Caption minus filler words, so 'تعبان والله' and 'تعبان' count as the same sticker."""
    toks = [norm(t) for t in re.split(r'[\s\?\!؟،,\.…:;"\'«»()\-–—/&+=]+', _base(s))]
    toks = [t for t in toks if t]
    core = [t for t in toks if t not in FILLER]
    return ''.join(core) if core else ''.join(toks)

def prior_captions():
    prior, pstem = {}, {}
    for line in (V / 'existing_all.tsv').read_text(encoding='utf-8').splitlines()[1:]:
        sid, cap = line.split('\t')[:2]
        for part in [cap] + (cap.split('/') if sid.startswith('S') and int(sid[1:]) <= 100 else []):
            if part.strip():
                prior.setdefault(norm(part), (sid, cap)); pstem.setdefault(stem(part), (sid, cap))
    prior.pop('', None); pstem.pop('', None)
    return prior, pstem

BANNED = re.compile(r'\b(disney|marvel|pok[eé]mon|pikachu|batman|superman|spider-?man|harry potter|star wars|mario|'
                    r'barbie|minion|shrek|ahly|zamalek|nike|adidas|apple logo|coca|pepsi|mcdonald|starbucks|'
                    r'shisha|hookah|cigar|cigarette|vape|beer|wine|whisky|vodka|alcohol|logo|written|lettering|'
                    r'reads |that says|saying the words|text reading|headline|subtitle|caption|speech bubble|sign with)\b', re.I)
NEUTRAL = re.compile(r'\b(no|without|free of|blank|plain|unlabeled)\s+(\w+\s+){0,2}(logos?|text|writing|letters|words|lettering)\b', re.I)
NOT_FACE = re.compile(r'\b(full[- ]body|half[- ]body|legs?|feet|foot|shoes?|knees?|waist|torso|walking|running|jumping|dancing|standing|sitting|lying|kneeling)\b', re.I)
PEOPLE = re.compile(r'\b(friends?|mother|mom|mum|dad|father|child|children|kids?|boy|girl|man|woman|men|women|crowd|people|person|wife|husband|baby|colleagues?|boss|waiter|another hand|someone|somebody|others?)\b', re.I)

def pack_ids(code):
    n = int(code[1:]); start = FIRST_ID + (n - FIRST_PACK) * 25
    return [f'R{i}' for i in range(start, start + 25)]

def long_ok_packs():
    try:
        plan = json.loads((V / 'plan.json').read_text(encoding='utf-8'))
        return {p['code'] for p in plan['packs'] if p.get('long_ok')}
    except Exception:
        return set()

def words(cap):
    return [w for w in re.split(r'\s+', re.sub(r'[\?\!؟،,\.…"\'«»]+', ' ', cap)) if w]

def caption_issues(cap, long_ok=False):
    out = []
    if not norm(cap): return ['empty caption']
    if re.search(r'[/=()\[\]{}:|]', cap): out.append('caption has / = ( ) [ ] or : (one plain utterance only)')
    if re.search(r'(\.\.|…)\s*\S', cap.strip().rstrip('.…')) : out.append('caption has a two-part ".." or "…" setup; keep one utterance')
    if any(unicodedata.category(ch) in ('So', 'Sk') for ch in cap): out.append('emoji/symbol in caption (put emoji in the Emoji column)')
    if re.search(r'[0-9٠-٩]', cap): out.append('digits in caption (cut numbers that only explain the picture)')
    n = len(words(cap)); lim = 8 if long_ok else 4
    if n > lim: out.append(f'caption is {n} words (max {lim})')
    if re.search(r'[A-Za-z]', cap) and re.search(r'[؀-ۿ]', cap) and len(words(cap)) >= 4 and long_ok is False:
        pass
    return out

def row_issues(c, long_ok=False):
    if len(c) != 7: return [f'has {len(c)} cells, need 7']
    sid, cap, fr, mean, emo, kw, prompt = c
    out = caption_issues(cap, long_ok)
    if not fr: out.append('empty Franco')
    if not 1 <= len(mean.split()) <= 10: out.append('meaning should be 1-10 words')
    toks = emo.split()
    if not 1 <= len(toks) <= 3: out.append(f'emoji cell needs 1-3 space-separated emojis, got {len(toks)}')
    elif any(re.search(r'[A-Za-z0-9؀-ۿ]', t) for t in toks): out.append('emoji cell contains letters/digits')
    kws = [k.strip() for k in kw.split(',') if k.strip()]
    if not 3 <= len(kws) <= 8: out.append(f'keywords: need 3-8, got {len(kws)}')
    if len(', '.join(kws)) > 64: out.append(f'keywords too long ({len(", ".join(kws))} > 64 chars)')
    if re.match(r'(Face|Half body|Full body)\.', prompt): out.append('face prompt must not start with a shot word; describe the face directly')
    w = len(prompt.split())
    if not 8 <= w <= 32: out.append(f'face prompt is {w} words (want 10-28)')
    clean = NEUTRAL.sub('', prompt)
    b = BANNED.search(clean)
    if b: out.append(f'banned/text-risk term in prompt: {b.group(0)!r}')
    b = NOT_FACE.search(prompt)
    if b: out.append(f'not a head-and-shoulders face: {b.group(0)!r}')
    b = PEOPLE.search(prompt)
    if b: out.append(f'other people are not allowed in face stickers: {b.group(0)!r}')
    return out

def parse(path):
    packs, cur, stray = [], None, []
    for line in pathlib.Path(path).read_text(encoding='utf-8').splitlines():
        s = line.strip()
        m = re.match(r'### (F\d+) · (.+?) · (.+)$', s)
        if m:
            cur = {'code': m.group(1), 'ar': m.group(2).strip(), 'en': m.group(3).strip(), 'tray': None, 'tray_desc': '', 'rows': []}
            packs.append(cur); continue
        m = re.match(r'> Tray: (R\d+) · (.+)$', s)
        if m and cur:
            cur['tray'], cur['tray_desc'] = m.group(1), m.group(2).strip(); continue
        if re.match(r'\| R\d{3,4} \|', s):
            c = [x.strip() for x in s.strip('|').split('|')]
            (cur['rows'] if cur else stray).append(c)
    return packs, stray

def check_file(path, packrange=None):
    issues, lok = [], long_ok_packs()
    packs, stray = parse(path)
    for c in stray: issues.append((c[0], 'row outside a pack heading'))
    if packrange:
        a, b = [int(x[1:]) for x in packrange.split('-')]
        want = [f'F{i}' for i in range(a, b + 1)]
        got = [p['code'] for p in packs]
        if got != want: issues.append(('-', f'pack codes {got} != expected {want}'))
    for p in packs:
        ids = [r[0] for r in p['rows']]
        exp = pack_ids(p['code'])
        if ids != exp: issues.append((p['code'], f'IDs must be {exp[0]}..{exp[-1]} contiguous (25 rows), got {len(ids)} rows {ids[:1]}..{ids[-1:]}'))
        if not p['tray'] or p['tray'] not in ids: issues.append((p['code'], f'tray {p["tray"]} missing or not in pack'))
        for r in p['rows']:
            for i in row_issues(r, p['code'] in lok): issues.append((r[0], i))
    return packs, issues

def dup_issue(cap, prior, pstem):
    n, s = norm(cap), stem(cap)
    if n in prior: return f'caption {cap!r} already used in existing {prior[n][0]} ({prior[n][1]})'
    if s in pstem: return f'caption {cap!r} only differs by filler words from existing {pstem[s][0]} ({pstem[s][1]})'
    return None

def main():
    args = sys.argv[1:]
    prior, pstem = prior_captions()
    if '--all' in args:
        files = sorted(glob.glob(str(PARTS / '*.md')))
        allrows, issues = [], []
        for f in files:
            packs, iss = check_file(f)
            issues += [(pathlib.Path(f).name, i, m) for i, m in iss]
            for p in packs:
                for r in p['rows']: allrows.append((pathlib.Path(f).name, r))
        ids = [r[0] for _, r in allrows]
        exp = [f'R{i}' for i in range(FIRST_ID, LAST_ID + 1)]
        if sorted(ids, key=lambda x: int(x[1:])) != exp:
            miss = sorted(set(exp) - set(ids), key=lambda x: int(x[1:]))
            dup = [i for i, n in collections.Counter(ids).items() if n > 1]
            issues.append(('-', '-', f'global IDs: {len(ids)} rows, missing {len(miss)} (first {miss[:5]}), dup {dup[:5]}'))
        seen, sseen = {}, {}
        for f, r in sorted(allrows, key=lambda x: int(x[1][0][1:])):
            if len(r) < 2: continue
            d = dup_issue(r[1], prior, pstem)
            n, s = norm(r[1]), stem(r[1])
            if d: issues.append((f, r[0], d))
            elif n in seen: issues.append((f, r[0], f'caption {r[1]!r} duplicates {seen[n]} (change this one)'))
            elif s in sseen: issues.append((f, r[0], f'caption {r[1]!r} only differs by filler words from {sseen[s]} (change this one)'))
            else: seen[n] = r[0]; sseen[s] = r[0]
        if '--json' in args:
            print(json.dumps({'rows': len(allrows), 'files': len(files),
                              'issues': [{'file': f, 'id': i, 'issue': m} for f, i, m in issues]}, ensure_ascii=False))
        else:
            print(f'rows={len(allrows)} files={len(files)} issues={len(issues)}')
            for f, i, m in issues[:300]: print(f'  {f} {i}: {m}')
            if not issues: print('OK')
        return
    path = args[0]
    pr = args[args.index('--packs') + 1] if '--packs' in args else None
    packs, issues = check_file(path, pr)
    mine, mstem = {}, {}
    for p in packs:
        for r in p['rows']:
            if len(r) < 2: continue
            d = dup_issue(r[1], prior, pstem)
            if d: issues.append((r[0], d))
            n, s = norm(r[1]), stem(r[1])
            if n in mine: issues.append((r[0], f'caption {r[1]!r} repeats {mine[n]} in this file'))
            elif s in mstem: issues.append((r[0], f'caption {r[1]!r} only differs by filler words from {mstem[s]} in this file'))
            mine.setdefault(n, r[0]); mstem.setdefault(s, r[0])
    me = pathlib.Path(path).resolve()
    for f in glob.glob(str(PARTS / '*.md')):
        if pathlib.Path(f).resolve() == me: continue
        try: op, _ = parse(f)
        except Exception: continue
        for p in op:
            for r in p['rows']:
                if len(r) < 2: continue
                hit = mine.get(norm(r[1])) or mstem.get(stem(r[1]))
                if hit: issues.append((hit, f'caption collides with {r[0]} ({r[1]}) in {pathlib.Path(f).name}: change yours'))
    n = sum(len(p['rows']) for p in packs)
    print(f'rows={n} packs={len(packs)} issues={len(issues)}')
    for i, m in issues: print(f'  {i}: {m}')
    if not issues: print('OK')

if __name__ == '__main__':
    main()
