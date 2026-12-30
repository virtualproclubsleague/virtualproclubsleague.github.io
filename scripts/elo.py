#!/usr/bin/env python3
"""VPCL club ELO by season from results embedded in index.html.
Every club starts each season at 0; ELO resets to 0 next season.
Each match moves ELO by 40*(score-expected), weighted by difficulty:
beating a strong rival gains most, losing to a weak rival loses most,
and ELO can go negative. Output: elo.json with per-season rankings,
the latest season (VI) as the main ranking and its weekly rises."""
import json, re, pathlib, unicodedata, datetime
ROOT = pathlib.Path(__file__).resolve().parent.parent
ALIASES = {"black hawks": "black hawks fc", "chile": "chile eu",
           "aurum gold": "ave fenix", "ave fenix fc": "ave fenix",
           "golden lions": "golden lions fc", "goldenlions fc": "golden lions fc",
           "blacks owls fc": "black owls fc", "vozka junior cf": "vozka juniors cf",
           "troit1 fc": "troit1a lgf", "troi1a": "troit1a lgf",
           "nothingam prisas": "nothingan prisa", "notinghan prisa": "nothingan prisa",
           "moon wolf": "moon wolf esports", "canateam": "canateam esports",
           "rc recreativo h": "r c recreativo esports",
           "default": "vpcl default", "vpcl defualt": "vpcl default", "-": "vpcl default",
           # Mundillo clasificatoria spellings of the same clubs
           "doom reapers tv": "doom reapers", "singuerlin cf": "singuerlin cp",
           "r.c recreativo esports": "r c recreativo esports", "canateam esports": "canateam esports"}
DISPLAY = {"black hawks fc": "Black Hawks FC", "chile eu": "Chile EU", "doom reapers": "Doom Reapers",
           "singuerlin cp": "Singuerlin CP", "r c recreativo esports": "R.C Recreativo Esports",
           "canateam esports": "Canateam Esports", "ave fenix": "Ave Fénix",
           "golden lions fc": "Golden Lions FC", "troit1a lgf": "TroiT1A LGF",
           "nothingan prisa": "Nothingan Prisa", "moon wolf esports": "Moon Wolf eSports",
           "black owls fc": "Black Owls FC", "vozka juniors cf": "Vozka Juniors CF",
           "vpcl default": "VPCL Default", "malakito fc": "Malakito FC",
           "drakotitans cf": "Drakotitans CF", "aguilas doradas": "Águilas Doradas",
           "cordoba legends": "Córdoba Legends", "la perla turca": "La Perla Turca",
           "maldicion dacci": "Maldición Dacci", "venus esports": "Venus Esports",
           "axia esports": "Axia Esports", "bl4ck arrow": "Bl4ck Arrow"}
SEASON_ORDER = ["Temporada I","Temporada II","Temporada III","Temporada IV","Temporada V","Temporada VI"]
# Season I started with these 10 founding clubs (Premier I). Clubs that only
# entered the Copa I are not Season I league clubs and are not ranked in the
# Season I ELO list (Didac, 2026-12-30: "no salen los 10 clubes de inicio,
# salen 33"). Their matches still count in the 2,848 total.
SEASON_I_FOUNDERS = {"kady city", "cdc esports", "the expend4bles",
                     "strongest team", "zanganos spors", "easy money cf",
                     "inazum4 eleven", "puebloblancotm", "nazgul nation",
                     "black hawks fc"}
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
    # Season VI Supercopa (5) and promotion play-offs (20): real results
    # already published on the site / verified on EAFC Stats 2026-12-20.
    # Same criterion as Seasons I-V, where Copa/Supercopa/play-offs count.
    extra_vi = [
        # Supercopa VI, 22 Oct 2026: two-legged semi-finals + final
        ("2026-10-22", "Doom Reapers", 3, "Golden Lions FC", 0),
        ("2026-10-22", "Doom Reapers", 2, "Golden Lions FC", 0),
        ("2026-10-22", "FERA eSports", 5, "TroiT1A LGF", 0),
        ("2026-10-22", "FERA eSports", 2, "TroiT1A LGF", 1),
        ("2026-10-22", "Doom Reapers", 3, "FERA eSports", 2),
        # Play-offs to VPCL Two, 10 Dec 2026 (aggregate 4-1 and 6-2)
        ("2026-12-10", "Los Argamusinos FC", 3, "Sin Manos CF", 1),
        ("2026-12-10", "Sin Manos CF", 0, "Los Argamusinos FC", 1),
        ("2026-12-10", "Zenithf FCB", 5, "FC Tiempo Extra", 1),
        ("2026-12-10", "Zenithf FCB", 1, "FC Tiempo Extra", 1),
        ("2026-12-10", "Los Argamusinos FC", 0, "Zenithf FCB", 1),
        # Play-offs to Premier, 17 Dec 2026
        ("2026-12-17", "Black Owls FC", 1, "Nórdika eSports", 0),
        ("2026-12-17", "Nórdika eSports", 0, "Black Owls FC", 0),
        ("2026-12-17", "Nastel FC", 3, "DPR eSports", 0),
        ("2026-12-17", "DPR eSports", 1, "Nastel FC", 3),
        ("2026-12-17", "Black Owls FC", 0, "Nastel FC", 2),
        # Play-offs to Championship, 17 Dec 2026
        ("2026-12-17", "NYTO eSports", 1, "ADICTOS CF", 0),
        ("2026-12-17", "ADICTOS CF", 0, "NYTO eSports", 0),
        ("2026-12-17", "Novaskil FC", 2, "Sinsajo Imperial", 0),
        ("2026-12-17", "Sinsajo Imperial", 0, "Novaskil FC", 1),
        ("2026-12-17", "NYTO eSports", 2, "Novaskil FC", 0),
        # Play-offs to One, 17 Dec 2026
        ("2026-12-17", "Albacete Pomada", 2, "Audaces FC", 3),
        ("2026-12-17", "Audaces FC", 2, "Albacete Pomada", 3),
        ("2026-12-17", "Rovella eSports", 4, "Biota FC", 1),
        ("2026-12-17", "Biota FC", 4, "Rovella eSports", 1),
        ("2026-12-17", "Audaces FC", 1, "Rovella eSports", 2),
    ]
    matches += [(d, "Temporada VI", h, hg, a, ag) for d, h, hg, a, ag in extra_vi]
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
        # VPCL Default rows are distinct placeholder slots, not one club:
        # they stay renamed in tables but are not ranked as a club in ELO.
        seasons[season] = [{"club": names[k], "elo": round(v), "played": played[k]}
                           for k, v in sorted(elo.items(), key=lambda x: -x[1])
                           if k != "vpcl default"
                           and (season != "Temporada I" or k in SEASON_I_FOUNDERS)]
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
                for k, v in sorted(weekly.items(), key=lambda x: -x[1])
                if k != "vpcl default"
                and (season != "Temporada I" or k in SEASON_I_FOUNDERS)]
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
