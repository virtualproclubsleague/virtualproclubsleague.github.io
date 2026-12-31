#!/usr/bin/env python3
"""Logo guard audit (Didac, 30 Dec 2026): logos must never break again.
Fails if: a crest map points at an asset missing from the packs, a ticker
club has no crest, an <img> uses the invalid data:, placeholder, or the
runtime logo guard (MutationObserver + pending-placeholder protection)
disappears from index.html. Run before every publish."""
import json, re, sys, unicodedata
from pathlib import Path
root = Path(__file__).resolve().parent.parent
h = (root / 'index.html').read_text()
fail = []
club = json.loads(re.search(r'var CLUB_LOGOS=(\{.*?\n\});', h, re.S).group(1))
hist = json.loads(re.search(r'var HIST_LOGOS_ALL=(\{.*?\});', h, re.S).group(1))
assets = set(re.findall(r'"(assets/[^"]+)":', (root / 'assets.js').read_text()))
assets |= set(re.findall(r'"(assets/[^"]+)":', (root / 'assets-historico.js').read_text()))
for name, path in list(club.items()) + list(hist.items()):
    if path not in assets and not path.startswith('https://'):
        fail.append(f'crest asset missing: {name} -> {path}')
def key(s):
    return re.sub(r'[^a-z0-9]', '', unicodedata.normalize('NFKD', s.lower()).encode('ascii', 'ignore').decode())
known = {key(k) for k in list(club) + list(hist)} | {'nothinganprisa', 'nothingamprisas'}
ticker = re.search(r'function renderTicker.*?var items=\[(.*?)\];', h, re.S).group(1)
names = {x for pair in re.findall(r"\['([^']+)',\d+,'([^']+)',\d+\]", ticker) for x in pair}
for n in sorted(names):
    if key(n) not in known:
        fail.append(f'ticker club without crest: {n}')
if re.search(r'<img[^>]*src="data:,"', h):
    fail.append('invalid img placeholder src="data:," present (breaks logos)')
for marker in ['__vpclLogoGuard', 'MutationObserver', 'Never replace a pack crest with initials',
               'loadCoreAssets', 'tteam notranslate',
               'img[data-asset^="assets/logos-historico/"]']:
    # last marker: hydrate() must auto-load the historic pack on ANY view
    # rendering a historic crest (home honours bug, 31 Dec 2026)
    if marker not in h:
        fail.append(f'logo guard marker missing: {marker}')
for bad in ['Same identity', 'Own channels']:
    if bad in h:
        fail.append(f'removed box back in index: {bad}')
reg = (root / 'vpcl-italia/regolamento/index.html').read_text()
for bad in ['VPCL España', 'EAFC Stats', 'translator.js']:
    if bad in reg:
        fail.append(f'regolamento Italia still contains: {bad}')
for good in ['Regolamento VPCL Italia', 'eProClubs', '25 gennaio 2027', 'Coppa VPCL Italia']:
    if good not in reg:
        fail.append(f'regolamento Italia missing: {good}')
import base64 as _b64
for pack in ['assets.js', 'assets-historico.js']:
    for path, b64 in re.findall(r'"(assets/[^"]+)":"data:image/\w+;base64,([^"]+)"', (root / pack).read_text()):
        try:
            raw = _b64.b64decode(b64, validate=True)
        except Exception:
            fail.append(f'corrupt base64 crest: {path}')
            continue
        if len(raw) > 40960:
            fail.append(f'oversized crest ({len(raw)} bytes, slows every logo): {path}')
print('FAIL\n' + '\n'.join(fail) if fail else f'OK logos: {len(club)} club + {len(hist)} historic crests, {len(names)} ticker clubs, guard present')
sys.exit(1 if fail else 0)
