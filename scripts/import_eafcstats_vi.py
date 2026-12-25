#!/usr/bin/env python3
"""Import Season VI EAFC Stats match sheets extracted page by page.

Input JSON (from live-browser extraction, no official export):
{"competitions":[{"name":"Premier","source_id":264,"matches":[
  {"id":123,"matchday":1,"date":"2026-10-..","home":"Aurum Gold",
   "away":"Gladiators Evo","home_goals":2,"away_goals":1,
   "home_formation":"4-3-3","away_formation":"4-4-2",
   "team_stats":{"home":{"possession":55,"shots":10,"shots_on_target":5,
     "passes_completed":200,"passes_attempted":240,"fouls":3,
     "tackles_won":12,"tackles_attempted":20},"away":{...}},
   "players":[{"ea_id":"...","club":"Aurum Gold","position":"ST",
     "rating":8.1,"goals":1,"assists":0,"mvp":true,"shots":3,
     "passes_completed":20,"passes_attempted":25,"pass_accuracy":80,
     "tackles_won":1,"tackles_attempted":2,"tackle_success":50,
     "fouls_committed":0,"fouls_won":1,"red_cards":0,"possession":4.5}]}]}]}

Canonical club names are forced (Didac 2026-12-25): old spellings from
EAFC Stats/TransferPlay map to the canonical club, never a duplicate.
Ave Fénix everywhere including VI (Aurum Gold only as crest-history
period name, handled in clubs.js); Purple Gang ex Gladiators Evo.
Matches with goals but zero shots/passes on a side are flagged
stats_incomplete and excluded from individual rankings.
Output: season-vi-eafcstats-data.js (lazy-loaded by the website).
"""
import json, sys, unicodedata, collections

CANONICAL = {
 "aurum gold":"Ave Fénix","ave fenix":"Ave Fénix","ave fenix fc":"Ave Fénix",
 "gladiators evo":"Purple Gang","purple gang":"Purple Gang",
 "aguilas doradas":"Águilas Doradas","axia esports":"Axia Esports",
 "bl4ck arrow":"Bl4ck Arrow","cordoba legends":"Córdoba Legends",
 "drakotitans":"Drakotitans CF","drakotitans cf":"Drakotitans CF",
 "la perla turca":"La Perla Turca","malakito":"Malakito FC",
 "malakito fc":"Malakito FC","maldicion dacci":"Maldición Dacci",
 "venus":"Venus Esports","venus esports":"Venus Esports",
 "black hawks":"Black Hawks FC","black hawks fc":"Black Hawks FC",
 "golden lions":"Golden Lions FC","golden lions fc":"Golden Lions FC",
 "singuerlin cf":"Singuerlin CP","singuerlin cp":"Singuerlin CP",
 "troit1a":"TroiT1A LGF","troit1 fc":"TroiT1A LGF","troit1a lgf":"TroiT1A LGF",
 "nothingam":"Nothingan Prisa","nothingan prisa":"Nothingan Prisa",
 "notinghan prisa":"Nothingan Prisa","doom reapers":"Doom Reapers",
 "black owls":"Black Owls FC","blacks owls fc":"Black Owls FC",
 "black owls fc":"Black Owls FC","moon wolf":"Moon Wolf eSports",
 "moon wolf esports":"Moon Wolf eSports","canateam":"Canateam Esports",
 "canateam esports":"Canateam Esports",
 "rc recreativo h":"R.C Recreativo Esports",
 "r c recreativo esports":"R.C Recreativo Esports",
 "vozka":"Vozka Juniors CF","vozka junior cf":"Vozka Juniors CF",
 "vozka juniors cf":"Vozka Juniors CF","chile":"Chile EU","chile eu":"Chile EU",
 "default":"VPCL Default","vpcl defualt":"VPCL Default",
 "vpcl default":"VPCL Default","-":"VPCL Default",
}
EXPECTED = {"Premier":14,"Championship":14,"One":15,"Two":15,
            "VPCL Two":15,"National League":11,"National":11}

def norm(s):
    s=unicodedata.normalize("NFD",str(s or "").lower())
    s="".join(c for c in s if not unicodedata.combining(c))
    return " ".join("".join(c if c.isalnum() else " " for c in s).split())

def canon(name):
    return CANONICAL.get(norm(name), str(name or "").strip())

def num(x):
    try: return float(x)
    except (TypeError,ValueError): return 0.0

def main(inp, outp):
    data=json.load(open(inp,encoding="utf-8"))
    comps=[]; report=[]
    for comp in data.get("competitions",[]):
        name=comp["name"]; matches=[]; clubs=set(); incomplete=[]
        agg={}
        for m in comp.get("matches",[]):
            home,away=canon(m["home"]),canon(m["away"])
            clubs.update([home,away])
            ts=m.get("team_stats") or {}
            bad=False
            for side,goals in (("home",m.get("home_goals")),("away",m.get("away_goals"))):
                s=ts.get(side) or {}
                if num(goals)>0 and num(s.get("shots"))==0 and num(s.get("passes_attempted"))==0:
                    bad=True
            players=[]
            for p in m.get("players",[]):
                q=dict(p); q["club"]=canon(p.get("club") or "")
                players.append(q)
                if bad: continue
                a=agg.setdefault((q["ea_id"],q["club"]),
                    {"ea_id":q["ea_id"],"club":q["club"],"matches":0,"goals":0,
                     "assists":0,"mvps":0,"rating_sum":0.0,"gk_matches":0,
                     "clean_sheets":0,"saves":None})
                a["matches"]+=1; a["goals"]+=num(p.get("goals"))
                a["assists"]+=num(p.get("assists"))
                a["mvps"]+=1 if p.get("mvp") else 0
                a["rating_sum"]+=num(p.get("rating"))
                if str(p.get("position","")).upper() in ("GK","POR","PT"):
                    a["gk_matches"]+=1
                    conceded=m.get("away_goals") if q["club"]==home else m.get("home_goals")
                    if num(conceded)==0: a["clean_sheets"]+=1
            mm=dict(m); mm.update(home=home,away=away,players=players,
                                  stats_incomplete=bad)
            if bad: incomplete.append(m.get("id"))
            matches.append(mm)
        rows=[]
        for a in agg.values():
            a["avg_rating"]=round(a.pop("rating_sum")/a["matches"],2) if a["matches"] else 0
            rows.append(a)
        squads=collections.defaultdict(set)
        for m in matches:
            for p in m["players"]: squads[p["club"]].add(p["ea_id"])
        comps.append({"name":name,"source_id":comp.get("source_id"),
            "matches":matches,"player_rows":rows,
            "squads":{k:sorted(v) for k,v in sorted(squads.items())},
            "incomplete_match_ids":incomplete})
        exp=EXPECTED.get(name)
        report.append(f"{name}: clubs={len(clubs)}"
            +(f"/{exp}" if exp else "")+f" matches={len(matches)} "
            f"players={len(rows)} incomplete={len(incomplete)}")
    payload={"season":"VI","source":"EAFC Stats match sheets",
             "gaps":["corners","team saves","yellow cards",
                     "individual saves (goalkeeper list uses clean sheets only)"],
             "competitions":comps}
    with open(outp,"w",encoding="utf-8") as f:
        f.write("window.VPCL_SEASON_VI_EAFCSTATS=")
        json.dump(payload,f,ensure_ascii=False,separators=(",",":"))
        f.write(";\n")
    print("\n".join(report))

if __name__=="__main__":
    main(sys.argv[1],sys.argv[2])

# --- Fetch mode (2026-12-25) -------------------------------------------------
# EAFC Stats is behind a Vercel checkpoint for automated reads: a plain
# browser-header GET of /competitions/264 returned HTTP 429
# (X-Vercel-Mitigated: challenge) on 2026-12-25, and earlier automated
# reads returned 403. This fetcher therefore: uses normal browser
# headers, waits >=2s between requests, caches every page on disk so a
# run resumes instead of re-asking, and STOPS immediately on 403/429
# without retrying or trying to bypass the checkpoint. Run it later /
# from a network the checkpoint lets through, or feed it saved HTML
# pages in the cache dir (competition-<id>.html, match-<id>.html).
COMPETITIONS = {"Premier":264,"Championship":266,"One":267,"VPCL Two":268,
  "National League":282,"Supercopa VPCL":265,
  "Playoffs Premier":583,"Playoffs Championship":585,
  "Playoffs One":584,"Playoffs VPCL Two":565}  # Copa 314 cancelled: excluded
EXPECTED_MATCHES = {"Premier":182,"Championship":182,"One":183,
  "VPCL Two":182,"National League":90}

def fetch(url, cache_path, delay=2.0):
    import os, time, urllib.request, urllib.error
    if os.path.exists(cache_path):
        return open(cache_path, encoding="utf-8", errors="replace").read()
    req = urllib.request.Request(url, headers={
        "User-Agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
          "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
        "Accept":"text/html,application/xhtml+xml",
        "Accept-Language":"es-ES,es;q=0.9"})
    time.sleep(delay)
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            body = r.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        if e.code in (403, 429):
            raise SystemExit(f"STOP: HTTP {e.code} checkpoint/rate-limit at "
              f"{url}; not retrying. Cached pages are kept for resume.")
        raise
    os.makedirs(os.path.dirname(cache_path), exist_ok=True)
    open(cache_path, "w", encoding="utf-8").write(body)
    return body

def match_ids(html):
    import re
    return sorted(set(re.findall(r"/match/(\d+)", html or "")), key=int)

def embedded_json(html):
    """Return JSON blobs embedded by the page itself (__NEXT_DATA__ etc.)."""
    import re
    out = []
    for m in re.finditer(r'<script[^>]+type="application/json"[^>]*>(.*?)</script>',
                         html or "", re.S):
        try: out.append(json.loads(m.group(1)))
        except Exception: pass
    return out
