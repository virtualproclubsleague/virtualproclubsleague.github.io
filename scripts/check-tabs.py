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
 'player-stats': 'player-stats-app', 'og-png': 'og-image.png',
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
# News rule (Didac, 27 Dec 2026): maximum 10 post cards, always; adding a
# new post at the top means deleting the last card, and the same post on
# several networks is one card with one link per network.
try:
    news = html[html.index('id="view-news"'):html.index('id="view-shop"')]
    news_cards = news.count('<article class="newscard')
    ok = news_cards <= 10
    print(('OK  ' if ok else 'FAIL'), 'news-max-10', news_cards)
    if not ok: fail.append('news-max-10')
except ValueError:
    print('FAIL', 'news-max-10', 'section not found'); fail.append('news-max-10')
for asset in ['player-stats.js', 'clubs.js', 'og-image.svg']:
    try:
        r = urllib.request.urlopen(base + asset, timeout=30)
        print('OK  ', asset, r.status)
    except Exception as e:
        print('FAIL', asset, e); fail.append(asset)
sys.exit(1 if fail else 0)
