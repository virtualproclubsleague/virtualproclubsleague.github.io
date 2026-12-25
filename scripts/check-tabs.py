#!/usr/bin/env python3
"""Post-publish smoke check: every main tab serves and key markers exist.
Usage: python3 scripts/check-tabs.py [base_url]"""
import sys, urllib.request
base = (sys.argv[1] if len(sys.argv) > 1 else 'https://virtualproclubsleague.github.io/').rstrip('/') + '/'
html = urllib.request.urlopen(base, timeout=30).read().decode('utf-8', 'replace')
checks = {
 'home': 'Virtual Pro Clubs League', 'spain': 'view-spain', 'italy': 'view-italy',
 'competitions': 'view-competitions', 'calendar': 'view-calendar',
 'register': 'view-register', 'elo': 'data-nav="rankings"', 'admin': 'view-admin',
 'profile': 'view-profile', 'news': 'view-news', 'shop': 'view-shop',
 'transparency': 'view-transparency', 'contact': 'view-contact',
 'privacy': 'view-privacy', 'terms': 'view-terms',
 'player-stats': 'player-stats-app', 'og-png': 'og-image.svg',
 'no-heaver-desc': None, 'lazy-bots': 'VPCL_loadBots',
}
fail = []
for name, marker in checks.items():
    if name == 'no-heaver-desc':
        ok = 'Heaver League' not in html
    else:
        ok = marker in html
    print(('OK  ' if ok else 'FAIL'), name)
    if not ok: fail.append(name)
for asset in ['player-stats.js', 'clubs.js', 'og-image.svg']:
    try:
        r = urllib.request.urlopen(base + asset, timeout=30)
        print('OK  ', asset, r.status)
    except Exception as e:
        print('FAIL', asset, e); fail.append(asset)
sys.exit(1 if fail else 0)
