"""Validate a pack proposal, one volume file, or the whole plan.

  python3 -I check_plan.py explore/<angle>.json             # a planner's proposal (>= 10 seeds per pack)
  python3 -I merge_plan.py [--vol V03] [--min 18]           # merge vols/V*.json -> plan.json, validate (see merge_plan.py)

Seeds must pass the caption-form rules, be unused in the 5,000 existing captions (including
filler-padded variants), and not repeat across packs. Prints OK when clean.
"""
import sys, json, re, pathlib, importlib.util
V = pathlib.Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('cf', V / 'check_face.py'); cf = importlib.util.module_from_spec(spec); spec.loader.exec_module(cf)

def existing_pack_names():
    names = {}
    for line in (V / 'existing_packs_all.md').read_text(encoding='utf-8').splitlines():
        if line.startswith('| ') and not line.startswith('| Pack |') and not line.startswith('|---'):
            cells = [c.strip() for c in line.strip('|').split('|')]
            nm = re.sub(r'\*\*|:.*$', '', cells[1])
            for part in re.split(r'\s+·\s+', nm):
                if part.strip(): names[cf.norm(part)] = cells[0]
    return names

def validate(data, full=False, minseeds=10):
    """Returns a list of (pack_code_or_'-', message). Collisions are reported on the LATER pack."""
    prior, pstem = cf.prior_captions(); pn = existing_pack_names()
    issues = []
    packs = data.get('packs', [])
    if full:
        want = [f'F{i}' for i in range(cf.FIRST_PACK, cf.LAST_PACK + 1)]
        got = [p.get('code') for p in packs]
        if got != want: issues.append(('-', f'pack codes must be F29..F228 in order; got {len(got)} packs: missing {sorted(set(want) - set(got))[:6]}, extra {sorted(set(got) - set(want))[:6]}'))
        for v in data.get('volumes', []):
            for k in ('code', 'ar', 'en', 'about', 'packs'):
                if not v.get(k): issues.append(('-', f'volume {v.get("code")}: missing {k}'))
    seen, sstem, names = {}, {}, {}
    for p in packs:
        code = p.get('code') or p.get('en') or '?'
        for k in ('ar', 'en', 'brief', 'seeds') + (('faces', 'avoid') if full else ()):
            if not p.get(k): issues.append((code, f'missing {k}'))
        for nm in (p.get('ar', ''), p.get('en', '')):
            n = cf.norm(nm)
            if not n: continue
            if n in pn: issues.append((code, f'pack name {nm!r} already used by existing pack {pn[n]}'))
            elif n in names: issues.append((code, f'pack name {nm!r} repeats {names[n]}'))
            names.setdefault(n, code)
        seeds = p.get('seeds', [])
        if len(seeds) < minseeds: issues.append((code, f'{len(seeds)} seeds, need at least {minseeds}'))
        for s in seeds:
            for i in cf.caption_issues(s, bool(p.get('long_ok'))): issues.append((code, f'seed {s!r}: {i}'))
            d = cf.dup_issue(s, prior, pstem)
            if d: issues.append((code, f'seed {d}'))
            n, st = cf.norm(s), cf.stem(s)
            if n in seen: issues.append((code, f'seed {s!r} repeats a seed in {seen[n]}'))
            elif st in sstem: issues.append((code, f'seed {s!r} only differs by filler words from a seed in {sstem[st]}'))
            seen.setdefault(n, code); sstem.setdefault(st, code)
    return issues

def report(issues, npacks, nseeds):
    print(f'packs={npacks} seeds={nseeds} issues={len(issues)}')
    for c, m in issues[:400]: print(f'  - {c}: {m}')
    if len(issues) > 400: print(f'  ... and {len(issues) - 400} more')
    if not issues: print('OK')

if __name__ == '__main__':
    data = json.loads(pathlib.Path(sys.argv[1]).read_text(encoding='utf-8'))
    iss = validate(data)
    report(iss, len(data.get('packs', [])), sum(len(p.get('seeds', [])) for p in data.get('packs', [])))
