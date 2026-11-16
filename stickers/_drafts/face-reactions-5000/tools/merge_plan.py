"""Merge vols/V*.json into plan.json and validate the whole plan.

  python3 -I merge_plan.py                 # merge + validate everything (seeds >= --min, default 0)
  python3 -I merge_plan.py --vol V03       # show only issues that belong to V03's packs (fix those)
  python3 -I merge_plan.py --min 18        # also require at least 18 seeds per pack

Each vols/Vxx.json is {"code","ar","en","about","packs":[{"code","ar","en","brief","faces","avoid","long_ok","seeds":[...]}]}.
Cross-volume seed collisions are reported on the later pack, so the later volume changes its seed.
"""
import sys, json, pathlib, importlib.util
V = pathlib.Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('chk', V / 'check_plan.py'); chk = importlib.util.module_from_spec(spec); spec.loader.exec_module(chk)
args = sys.argv[1:]
minseeds = int(args[args.index('--min') + 1]) if '--min' in args else 0
only = args[args.index('--vol') + 1] if '--vol' in args else None
vols, packs, bad = [], [], []
for f in sorted((V / 'vols').glob('V*.json')):
    try:
        v = json.loads(f.read_text(encoding='utf-8'))
    except Exception as e:
        bad.append(('-', f'{f.name}: invalid JSON: {e}')); continue
    vols.append({k: v.get(k) for k in ('code', 'ar', 'en', 'about')} | {'packs': [p.get('code') for p in v.get('packs', [])]})
    for p in v.get('packs', []):
        packs.append({'code': p.get('code'), 'volume': v.get('code')} | {k: p.get(k) for k in ('ar', 'en', 'brief', 'faces', 'avoid', 'long_ok', 'seeds')})
plan = {'volumes': vols, 'packs': packs}
(V / 'plan.json').write_text(json.dumps(plan, ensure_ascii=False, indent=1), encoding='utf-8')
issues = bad + chk.validate(plan, full=True, minseeds=minseeds)
if only:
    mine = {p['code'] for p in packs if p['volume'] == only}
    issues = [(c, m) for c, m in issues if c in mine or (c == '-' and only in m)]
chk.report(issues, len(packs), sum(len(p.get('seeds') or []) for p in packs))
