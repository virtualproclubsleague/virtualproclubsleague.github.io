#!/usr/bin/env python3
"""Post-publish smoke check: every main tab serves and key markers exist.
Usage: python3 scripts/check-tabs.py [base_url]"""
import sys, urllib.request, http.client, time
base = (sys.argv[1] if len(sys.argv) > 1 else 'https://virtualproclubsleague.github.io/').rstrip('/') + '/'
def fetch(url):
    # Pages sometimes closes the connection mid-body (IncompleteRead);
    # retry, and as a last resort use the partial body received.
    last = None
    for attempt in range(4):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'vpcl-check-tabs'})
            return urllib.request.urlopen(req, timeout=30).read().decode('utf-8', 'replace')
        except http.client.IncompleteRead as e:
            last = e.partial.decode('utf-8', 'replace')
            time.sleep(1 + attempt)
    if last:
        return last
    raise RuntimeError('could not fetch ' + url)
html = fetch(base)
checks = {
 'home': 'Virtual Pro Clubs League', 'spain': 'view-spain', 'italy': 'view-italy',
 'competitions': 'view-competitions', 'calendar': 'view-calendar',
 'register': 'view-register', 'elo': 'view-rankings', 'admins': 'view-admins', 'admin-panel': 'view-admin-panel',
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

# Logo guard + Italia regolamento (Didac, 30 Dec 2026)
for name, ok in [
    ('logo-guard', '__vpclLogoGuard' in html and 'MutationObserver' in html),
    ('no-data-comma-img', '<img' not in html or 'src="data:," data-asset="assets/logos' not in html),
    ('no-same-identity-box', 'Same identity' not in html and 'Own channels' not in html),
]:
    print(('OK  ' if ok else 'FAIL'), name)
    if not ok: fail.append(name)
try:
    reg = fetch(base + 'vpcl-italia/regolamento/')
    ok = ('Regolamento VPCL Italia' in reg and 'eProClubs' in reg
          and 'VPCL España' not in reg and 'EAFC Stats' not in reg)
    print(('OK  ' if ok else 'FAIL'), 'regolamento-italia')
    if not ok: fail.append('regolamento-italia')
except Exception as e:
    print('FAIL', 'regolamento-italia', e); fail.append('regolamento-italia')

# Division names never translated (Didac, 30 Dec 2026): the translator
# must protect all five official names plus the bare labels, and the
# home page must load that translator version (no stale cache).
try:
    tr = fetch(base + 'translator.js?v=20270101-abandono')
    names = ['VPCL Premier', 'VPCL Championship', 'VPCL One', 'VPCL Two',
             'VPCL National League']
    ok = (all(n in tr for n in names) and 'DIVISION_LABELS' in tr
          and 'wrapDivisionLabels' in tr
          and 'translator.js?v=20270101-abandono' in html)
    print(('OK  ' if ok else 'FAIL'), 'divisions-notranslate')
    if not ok: fail.append('divisions-notranslate')
except Exception as e:
    print('FAIL', 'divisions-notranslate', e); fail.append('divisions-notranslate')


# Translation spaces (Didac, 1 Jan 2027): protected division/club names
# must not glue to neighbouring translated words ("VPCL Twocampeones").
try:
    import re as _re
    tr2 = fetch(base + 'translator.js?v=20270101-abandono')
    glued = _re.findall(r'(?:Premier|Championship|National League|VPCL (?:One|Two))[a-záéíóúñ]|(?<!\\)[a-záéíóúñ](?:VPCL|Premier|Championship)\b', html)
    ok = ('fixProtectedSpaces' in tr2 and 'vpcl-teamname' in tr2 and not glued)
    print(('OK  ' if ok else 'FAIL'), 'translation-spaces', glued[:3])
    if not ok: fail.append('translation-spaces')
except Exception as e:
    print('FAIL', 'translation-spaces', e); fail.append('translation-spaces')

# Division titles (Didac, 30 Dec 2026): full official name with VPCL in
# front, no trailing dot, and no description under the division title.
try:
    names = ['VPCL Premier', 'VPCL Championship', 'VPCL One', 'VPCL Two',
             'VPCL National League']
    ok = ("var displayName=kind==='division'?'VPCL '+name:name;" in html
          and "esc(displayName)+(kind==='division'?'':'<em>.</em>')" in html
          and 'No description under a division title' in html
          and all(('<h3>' + n + '</h3>') in html for n in names)
          and all(('<td class="l teamname">' + n + '</td>') in html for n in names))
    print(('OK  ' if ok else 'FAIL'), 'division-titles')
    if not ok: fail.append('division-titles')
except Exception as e:
    print('FAIL', 'division-titles', e); fail.append('division-titles')

# Intuitive tabs/navigation (Didac, 31 Dec 2026): visible labels, mobile
# bottom bar and consistent selected state must not regress to icon-only.
try:
    labels = ['Home', 'Leagues', 'Calendar', 'News', 'More', 'Register', 'Profile']
    ok = (all(('class="nav-label">' + x + '</span>') in html for x in labels)
          and 'Navigation restructure' in html and 'id="more-panel"' in html
          and 'id="section-nav"' in html and 'Explore VPCL' in html
          and 'grid-template-columns:repeat(5,1fr)' in html
          and "a.setAttribute('aria-current','page')" in html
          and 'Intuitive tabs: consistent selected state' in html)
    print(('OK  ' if ok else 'FAIL'), 'intuitive-tabs')
    if not ok: fail.append('intuitive-tabs')
except Exception as e:
    print('FAIL', 'intuitive-tabs', e); fail.append('intuitive-tabs')

# Principles translate into every language (Didac, 31 Dec 2026): base text
# follows VPCL Rules v2.1 and no principle card may be marked notranslate.
try:
    principles = html[html.index('id="principles"'):html.index('id="view-spain"')]
    ok = ('Principles translate into every language' in html
          and 'notranslate' not in principles
          and 'VPCL principle of free participation' in principles
          and 'fundamental and non-negotiable value of VPCL' in principles
          and 'section 1.1' in principles and 'section 1.4' in principles
          and 'section 1.5' in principles and 'section 1.6' in principles
          and 'section 7.1' in principles and 'section 7.4' in principles
          and 'id="view-about"' in html and 'data-nav="about"' in html
          and html.index('id="about"') > html.index('Latest Finals')
          and 'id="view-partner"' in html
          and html.index('Partner with <em>VPCL</em>') > html.index('Latest Finals')
          and 'principles-grid' in html and 'principle-num' in html
          and 'data-live-inc="players"' in html)
    print(('OK  ' if ok else 'FAIL'), 'principles-translate')
    if not ok: fail.append('principles-translate')
except ValueError:
    print('FAIL', 'principles-translate', 'section not found'); fail.append('principles-translate')


# Season VII hidden for everyone until divisions are closed (Didac, 31 Dec 2026)
try:
    ok = ('function vpclViiVisible(){return false;}' in html
          and '[data-vii-private]{display:none!important}' in html
          and '#player-stats/vii/' not in html)
    print(('OK  ' if ok else 'FAIL'), 'vii-hidden')
    if not ok: fail.append('vii-hidden')
except Exception as e:
    print('FAIL', 'vii-hidden', e); fail.append('vii-hidden')


# Interactive personalised profile + admin create club (Didac, 31 Dec 2026)
try:
    ok = ('Interactive personalised profile' in html
          and 'id="adm-create-club"' in html
          and 'automatic club profile' in html)
    print(('OK  ' if ok else 'FAIL'), 'profile-admin-club')
    if not ok: fail.append('profile-admin-club')
except Exception as e:
    print('FAIL', 'profile-admin-club', e); fail.append('profile-admin-club')


# Admin historical IDs linked to EA ID (Didac, 31 Dec 2026)
try:
    ok = ('id="adm-ph-search"' in html and 'Search historical IDs' in html)
    print(('OK  ' if ok else 'FAIL'), 'historical-ids')
    if not ok: fail.append('historical-ids')
except Exception as e:
    print('FAIL', 'historical-ids', e); fail.append('historical-ids')


# Live home numbers react to web registrations (Didac, 31 Dec 2026)
try:
    ok = ('data-live-stat="players"' in html and 'data-live-stat="clubs"' in html
          and 'data-live-stat="matches"' in html and 'live-stats.js' in html
          and '+1,557' in html and '+2,848' in html)
    print(('OK  ' if ok else 'FAIL'), 'live-stats')
    if not ok: fail.append('live-stats')
except Exception as e:
    print('FAIL', 'live-stats', e); fail.append('live-stats')


# Profile Statistics + Journey by player/ID and TransferPlay I-V loader
try:
    career = fetch(base + 'player-career.js')
    auth = fetch(base + 'auth.js')
    history = fetch(base + 'player-history-i-v.js')
    ok = ('player-career.js?v=20270102-posicion-mas-jugada' in html
          and 'data-career-stats' in auth and 'data-career-journey' in auth
          and 'Statistics · VPCL career' in career and 'Journey in VPCL' in career
          and 'player-history-i-v.js' in career
          and 'VPCL_PLAYER_HISTORY_I_V' in history
          and 'VPCL statistics tile in Overview' not in auth
          and 'data-photo-input' in auth and 'adm-photo-reviews' in html
          and 'public_player_photos' in fetch(base + 'player-profile.js'))
    print(('OK  ' if ok else 'FAIL'), 'profile-statistics-journey')
    if not ok: fail.append('profile-statistics-journey')
except Exception as e:
    print('FAIL', 'profile-statistics-journey', e); fail.append('profile-statistics-journey')

# Season bar in every division/season like Season VI (Didac, 31 Dec 2026)
try:
    ok = ('Season bar in every division and competition' in html
          and 'if(seasons.length<2)return' not in html
          and 'class="seasonbar"' in html)
    print(('OK  ' if ok else 'FAIL'), 'season-bar-all-divisions')
    if not ok: fail.append('season-bar-all-divisions')
except Exception as e:
    print('FAIL', 'season-bar-all-divisions', e); fail.append('season-bar-all-divisions')

# Admin panel own tab, separate from Administrators, only Didac's account (Didac, 31 Dec 2026)
try:
    ok = ('data-admin-only hidden' in html and 'Admin panel' in html
          and 'id="view-admins"' in html and 'id="view-admin-panel"' in html
          and 'href="#admins"' in html and 'href="#admin-panel" data-admin-only hidden' in html
          and 'id="adm-panel-wrap" hidden' in html and 'id="adm-panel-locked"' in html
          and 'href="#admin"' not in html
          and 'data-adm-jump="adm-sec-photos"' in html
          and 'id="adm-sec-registrations"' in html
          and "l[2]!=='admin'||window.VPCL_IS_ADMIN===true" in html)
    print(('OK  ' if ok else 'FAIL'), 'admin-tab-only-admin')
    if not ok: fail.append('admin-tab-only-admin')
except Exception as e:
    print('FAIL', 'admin-tab-only-admin', e); fail.append('admin-tab-only-admin')

# Bot accounts paginated in own sub-tab; each admin sub-tab own content (Didac, 31 Dec 2026)
try:
    auth=open('auth.js',encoding='utf-8').read(); adm=open('admin-site.js',encoding='utf-8').read()
    ok=('data-adm-jump="adm-sec-bots"' in html and 'id="adm-sec-bots"' in html
        and 'data-adm-jump="adm-sec-socials"' in html and 'id="adm-sec-socials"' in html
        and '#adm-panel [data-adm-group][hidden]' in html
        and 'phPageSize=25' in auth and 'data-phpage' in auth and 'Page ' in auth
        and "el.dataset.admGroup='adm-sec-registrations'" in adm)
    print(('OK  ' if ok else 'FAIL'),'admin-bots-pages-subtabs')
    if not ok: fail.append('admin-bots-pages-subtabs')
except Exception as e:
    print('FAIL','admin-bots-pages-subtabs',e);fail.append('admin-bots-pages-subtabs')

# TOTW weekly range / TOTS season range, never one day (Didac, 31 Dec 2026)
try:
    aw=open('awards.js',encoding='utf-8').read()
    ok=('aw-xi-from' in aw and 'aw-xi-to' in aw and 'Week from' in aw
        and 'Season from' in aw and 'max 7 days' in aw
        and 'aw-xi-date' not in aw and 'xiDate' not in aw
        and 'awards.js?v=20270102-posicion-mas-jugada' in html)
    print(('OK  ' if ok else 'FAIL'),'totw-tots-date-ranges')
    if not ok: fail.append('totw-tots-date-ranges')
except Exception as e:
    print('FAIL','totw-tots-date-ranges',e);fail.append('totw-tots-date-ranges')

# Admin panel hours always Europe/Madrid (Didac, 31 Dec 2026)
try:
    mk=open('market.js',encoding='utf-8').read(); ea=open('ea-live.js',encoding='utf-8').read(); au=open('auth.js',encoding='utf-8').read()
    ok=('madridInputToISO' in mk and 'madridInputToISO' in ea
        and "timeZone:'Europe/Madrid'" in au
        and 'new Date(opens).toISOString()' not in mk
        and 'new Date(until).toISOString()' not in mk
        and 'panel-horas-madrid' in html)
    print(('OK  ' if ok else 'FAIL'),'admin-panel-madrid-hours')
    if not ok: fail.append('admin-panel-madrid-hours')
except Exception as e:
    print('FAIL','admin-panel-madrid-hours',e);fail.append('admin-panel-madrid-hours')

# Writable hour:minute clock in admin panel (Didac, 31 Dec 2026)
try:
    mk=open('market.js',encoding='utf-8').read(); ea=open('ea-live.js',encoding='utf-8').read()
    ok=('clockrow' in html and 'ea-fx-hour' in html and 'ea-fx-minute' in html
        and 'clockHTML' in mk and 'readClock' in mk
        and 'datetime-local' not in html and 'datetime-local' not in mk
        and 'reloj-escribible' in html)
    print(('OK  ' if ok else 'FAIL'),'admin-writable-clock')
    if not ok: fail.append('admin-writable-clock')
except Exception as e:
    print('FAIL','admin-writable-clock',e);fail.append('admin-writable-clock')


# Admin sub-tab bar swipeable, last sub-tab fully visible (Didac, 31 Dec 2026)
try:
    adm=open('admin-site.js',encoding='utf-8').read()
    ok=('class="seasonbar adm-subtabs"' in html
        and '.adminpanel .adm-subtabs{display:flex;flex-wrap:nowrap;overflow-x:auto' in html
        and 'width:100%;max-width:100%;min-width:0;box-sizing:border-box' in html
        and '.adminpanel .adm-subtabs>*{flex:0 0 auto}' in html
        and '.adminpanel .adm-subtabs .seasonpill:last-child' in html
        and 'touch-action:pan-x pan-y' in html
        and 'nav.scrollTo({left:Math.max(0,left)' in adm
        and 'admin-subtabs-deslizables' in html)
    print(('OK  ' if ok else 'FAIL'),'admin-subtabs-swipeable')
    if not ok: fail.append('admin-subtabs-swipeable')
except Exception as e:
    print('FAIL','admin-subtabs-swipeable',e);fail.append('admin-subtabs-swipeable')

# No squad for default/no-squad clubs, only IDs that played (Didac, 1 Jan 2027)
try:
    cl=open('clubs.js',encoding='utf-8').read()
    ok=('No squad shown for this club' in cl and 'IDs who played' in cl
        and 'OFFICIAL_SQUAD_CLUBS' in cl and "'CD Real Toledo'" in cl
        and '25 EA Clubs members' not in cl
        and 'clubs.js?v=20270102-posicion-mas-jugada' in html)
    print(('OK  ' if ok else 'FAIL'),'ids-sin-plantilla-defaults')
    if not ok: fail.append('ids-sin-plantilla-defaults')
except Exception as e:
    print('FAIL','ids-sin-plantilla-defaults',e);fail.append('ids-sin-plantilla-defaults')


# Four midway-leavers load no squad/IDs at all (Didac, 1 Jan 2027)
try:
    cl=open('clubs.js',encoding='utf-8').read()
    sq=open('squads-vi-eafcstats.js',encoding='utf-8').read()
    ok=('NO_SQUAD_LOAD_CLUBS' in cl and 'No squad loaded.' in cl
        and 'left the league midway through Season VI' in cl
        and all(('VPCL_SQUADS_EAFCSTATS["'+c+'"]') not in sq
                for c in ['Los Payitos FC','CD Real Toledo','Prime Kronos','Palton City'])
        and '+1,557' in html and 'players:1557' in open('live-stats.js',encoding='utf-8').read())
    print(('OK  ' if ok else 'FAIL'),'sin-plantilla-abandonaron')
    if not ok: fail.append('sin-plantilla-abandonaron')
except Exception as e:
    print('FAIL','sin-plantilla-abandonaron',e);fail.append('sin-plantilla-abandonaron')

# "Default" club = Abandono, never "predeterminado" (Didac, 1 Jan 2027)
try:
    cl=open('clubs.js',encoding='utf-8').read()
    tr=open('translator.js',encoding='utf-8').read()
    ok=("'abandoned'" in tr and "'Abandono'" in tr and "'Abbandono'" in tr
        and 'data-vpcl-label="abandoned"' in cl
        and 'data-vpcl-label="abandoned"' in html
        and '>DEFAULT</span>' not in cl and 'Default club in Season VI' not in cl
        and '(default in Season VI)' not in cl
        and 'dropped out (default)' not in html
        and "?'by default'" not in html
        and 'predeterminado' not in html and 'predeterminado' not in cl)
    print(('OK  ' if ok else 'FAIL'),'traduccion-abandono')
    if not ok: fail.append('traduccion-abandono')
except Exception as e:
    print('FAIL','traduccion-abandono',e);fail.append('traduccion-abandono')

# Header logo removed, Home tab remains (Didac, 1 Jan 2027)
try:
    header=html[html.index('<header class="site">'):html.index('</header>')]
    ok=('class="logo"' not in header and 'data-nav="home"' in header
        and 'id="vpcl-search"' in header and 'data-nav="register"' in header
        and 'aria-label="VPCL"><img' in html)
    print(('OK  ' if ok else 'FAIL'),'header-sin-logo-home')
    if not ok: fail.append('header-sin-logo-home')
except Exception as e:
    print('FAIL','header-sin-logo-home',e);fail.append('header-sin-logo-home')


# Main VPCL position for "to be confirmed" players (Didac, 2 Jan 2027)
try:
    vp=open('vpcl-positions.js',encoding='utf-8').read()
    ok=('VPCL_MAIN_POSITION' in vp and 'VPCL_POSITION_OR' in vp
        and 'Premier 264: 352 rows' in vp and 'National League 282: 215' in vp
        and vp.count('"competition":"VPCL Premier')==352
        and vp.count('"competition":"VPCL Championship')==420
        and vp.count('"competition":"VPCL One')==312
        and vp.count('"competition":"VPCL Two')==378
        and vp.count('"competition":"VPCL National League')==215
        and 'vpcl-positions.js?v=20270102-posiciones-5-divisiones' in html
        and 'VPCL_POSITION_OR' in open('clubs.js',encoding='utf-8').read()
        and 'VPCL_POSITION_OR' in open('players.js',encoding='utf-8').read()
        and 'VPCL_POSITION_OR' in open('player-profile.js',encoding='utf-8').read()
        and 'VPCL_MAIN_POSITION' in open('awards.js',encoding='utf-8').read()
        and all(c not in vp.split('window.VPCL_POSITION_MATCHES=')[1].split('];')[0]
                for c in ['CD Real Toledo','Prime Kronos','Palton City','Los Payitos']))
    print(('OK  ' if ok else 'FAIL'),'posicion-mas-jugada-vpcl')
    if not ok: fail.append('posicion-mas-jugada-vpcl')
except Exception as e:
    print('FAIL','posicion-mas-jugada-vpcl',e);fail.append('posicion-mas-jugada-vpcl')


sys.exit(1 if fail else 0)
