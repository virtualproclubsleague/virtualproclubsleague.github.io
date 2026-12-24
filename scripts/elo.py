#!/usr/bin/env python3
"""VPCL club ELO by season from results embedded in index.html.
Every club starts each season at 0; ELO resets to 0 next season.
Each match moves ELO by 40*(score-expected), weighted by difficulty:
beating a strong rival gains most, losing to a weak rival loses most,
and ELO can go negative. Output: elo.json with per-season rankings,
the latest season (VI) as the main ranking and its weekly rises."""
import json, re, pathlib, unicodedata, datetime
ROOT = pathlib.Path(__file__).resolve().parent.parent
ALIASES = {"black hawks fc": "black hawks", "chile": "chile eu", "troi1a": "troit1a lgf",
           # Mundillo clasificatoria spellings of the same clubs
           "doom reapers tv": "doom reapers", "singuerlin cp": "singuerlin cf",
           "r.c recreativo esports": "rc recreativo h", "canateam esports": "canateam"}
DISPLAY = {"black hawks": "Black Hawks", "chile eu": "Chile EU", "doom reapers": "Doom Reapers",
           "singuerlin cf": "SINGUERLIN CF", "rc recreativo h": "RC Recreativo H",
           "canateam": "Canateam", "ave fenix fc": "AVE FENIX FC"}
SEASON_ORDER = ["Temporada I","Temporada II","Temporada III","Temporada IV","Temporada V","Temporada VI"]
def norm(n):
    n = unicodedata.normalize("NFKD", n).encode("ascii", "ignore").decode().strip().lower()
    n = " ".join(n.split())
    return ALIASES.get(n, n)
def load(name, html):
    return json.loads(re.search(r"var " + name + r" = (\[.*?\]);\n", html, re.S).group(1))
def season_of(comp):
    if comp["comp"] == "Supercopa":
        return {"Edición I":"Temporada III","Edición II":"Temporada IV","Edición III":"Temporada V"}.get(comp["season"], comp["season"])
    if comp["comp"] == "Copa VPCL" and comp["season"].startswith("Edición"):
        return comp["season"].replace("Edición", "Temporada")
    if comp["comp"] == "VPCL Tournament":
        return "Temporada II"
    return comp["season"]
def gain(score, expected):
    return 40 * (score - expected)
def main():
    html = (ROOT / "index.html").read_text(encoding="utf-8")
    matches = []  # (date, season, home, hg, away, ag)
    for comp in load("ARCHIVE", html):
        season = season_of(comp)
        for r in comp["rounds"]:
            for m in r["matches"]:
                matches.append((m[0] or "9999", season, comp["teams"][m[1]], m[2], comp["teams"][m[3]], m[4]))
    months = {"ene":1,"feb":2,"mar":3,"abr":4,"may":5,"jun":6,"jul":7,"ago":8,"sep":9,"oct":10,"nov":11,"dic":12}
    for div in load("DIVISIONS", html):
        for r in div["rounds"]:
            dm = re.search(r"(\d+) (ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic)", r.get("date") or "")
            date = f"2026-{months[dm.group(2)]:02d}-{int(dm.group(1)):02d}" if dm else "2026-10-18"
            for m in r["matches"]:
                if m[4] == "jugado":
                    matches.append((date, "Temporada VI", m[0], m[1], m[2], m[3]))
    matches.sort(key=lambda x: (SEASON_ORDER.index(x[1]) if x[1] in SEASON_ORDER else 99, x[0]))
    seasons, gains = {}, []
    for season in SEASON_ORDER:
        elo, played, names = {}, {}, {}
        for date, s, h, hg, a, ag in matches:
            if s != season: continue
            kh, ka = norm(h), norm(a)
            names.setdefault(kh, DISPLAY.get(kh, h)); names.setdefault(ka, DISPLAY.get(ka, a))
            rh, ra = elo.get(kh, 0.0), elo.get(ka, 0.0)
            eh = 1 / (1 + 10 ** ((ra - rh) / 400))
            sh = 1.0 if hg > ag else 0.5 if hg == ag else 0.0
            gh, ga = gain(sh, eh), gain(1 - sh, 1 - eh)
            elo[kh] = rh + gh; elo[ka] = ra + ga
            gains.append((date, season, kh, gh, names[kh])); gains.append((date, season, ka, ga, names[ka]))
            played[kh] = played.get(kh, 0) + 1; played[ka] = played.get(ka, 0) + 1
        seasons[season] = [{"club": names[k], "elo": round(v), "played": played[k]}
                           for k, v in sorted(elo.items(), key=lambda x: -x[1])]
    latest = "Temporada VI"
    def weekly_for(season):
        dated = [g for g in gains if g[1] == season and re.match(r"\d{4}-\d{2}-\d{2}", g[0])]
        if not dated:
            return {"season": season, "from": "", "to": "", "clubs": [], "fallers": []}
        last = max(datetime.date.fromisoformat(g[0]) for g in dated)
        week_start = last - datetime.timedelta(days=6)
        weekly, wnames = {}, {}
        for date, s, k, g, name in dated:
            wnames[k] = name
            if datetime.date.fromisoformat(date) >= week_start:
                weekly[k] = weekly.get(k, 0) + g
        elo_season = {norm(c["club"]): c["elo"] for c in seasons[season]}
        rows = [{"club": wnames[k], "gain": round(v), "elo": elo_season.get(k, 0)}
                for k, v in sorted(weekly.items(), key=lambda x: -x[1])]
        return {"season": season, "from": str(week_start), "to": str(last),
                "clubs": rows[:10], "fallers": list(reversed(rows[-10:]))}
    weekly_by_season = {season: weekly_for(season) for season in SEASON_ORDER}
    weekly_latest = weekly_by_season[latest]
    weekly_rows = weekly_latest["clubs"]
    out = {"weekly": weekly_latest, "weeklyBySeason": weekly_by_season,
           "method": "VPCL team ELO by season: every club starts each season at 0 (resets next season), moves every match by 40*(score-expected), weighted by rival difficulty, can go negative",
           "matches": len(matches), "season": latest, "clubs": seasons[latest], "seasons": seasons}
    (ROOT / "elo.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    print(len(matches), "matches; VI top:", seasons[latest][:3], "; weekly:", weekly_rows[:3])
if __name__ == "__main__":
    main()
