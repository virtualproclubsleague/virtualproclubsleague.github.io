#!/usr/bin/env python3
"""VPCL club ELO from Seasons I-VI results embedded in index.html.
Method: every club starts at 0 and only grows. Each match adds points
weighted by difficulty (expected score from the rating gap): win
20+20*(1-expected), draw 8+12*(1-expected), loss 2+8*(1-expected),
so playing more matches and stronger rivals earns more. Chronological
(archive by date, then Season VI
rounds). Name matching is case-insensitive; renamed clubs keep separate
histories unless listed in ALIASES. Output: elo.json next to index.html."""
import json, re, pathlib, unicodedata
ROOT = pathlib.Path(__file__).resolve().parent.parent
ALIASES = {"black hawks": "black hawks fc", "troi1a": "troit1a lgf"}
def norm(n):
    n = unicodedata.normalize("NFKD", n).encode("ascii", "ignore").decode().strip().lower()
    return ALIASES.get(n, n)
def load(name, html):
    return json.loads(re.search(r"var " + name + r" = (\[.*?\]);\n", html, re.S).group(1))
def main():
    html = (ROOT / "index.html").read_text(encoding="utf-8")
    matches = []  # (sortkey, home, hg, away, ag)
    for comp in load("ARCHIVE", html):
        for r in comp["rounds"]:
            for m in r["matches"]:
                matches.append((m[0] or "9999", comp["teams"][m[1]], m[2], comp["teams"][m[3]], m[4]))
    matches.sort(key=lambda x: x[0])
    for i, div in enumerate(load("DIVISIONS", html)):
        for r in div["rounds"]:
            for m in r["matches"]:
                if m[4] == "jugado":
                    matches.append((f"VI-{i}-{r['n']:02d}", m[0], m[1], m[2], m[3]))
    elo, played, names = {}, {}, {}
    for _, h, hg, a, ag in matches:
        kh, ka = norm(h), norm(a)
        names.setdefault(kh, h); names.setdefault(ka, a)
        rh, ra = elo.get(kh, 0.0), elo.get(ka, 0.0)
        eh = 1 / (1 + 10 ** ((ra - rh) / 400))
        sh = 1.0 if hg > ag else 0.5 if hg == ag else 0.0
        def gain(score, expected):
            if score == 1.0: return 20 + 20 * (1 - expected)
            if score == 0.5: return 8 + 12 * (1 - expected)
            return 2 + 8 * (1 - expected)
        elo[kh] = rh + gain(sh, eh); elo[ka] = ra + gain(1 - sh, 1 - eh)
        played[kh] = played.get(kh, 0) + 1; played[ka] = played.get(ka, 0) + 1
    rows = [{"club": names[k], "elo": round(v), "played": played[k]}
            for k, v in sorted(elo.items(), key=lambda x: -x[1])]
    out = {"method": "VPCL team ELO: start 0, grows every match, points weighted by rival difficulty (win 20-40, draw 8-20, loss 2-10), Seasons I-VI results in index.html",
           "matches": len(matches), "clubs": rows}
    (ROOT / "elo.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    print(len(matches), "matches,", len(rows), "clubs; top:", rows[:3])
if __name__ == "__main__":
    main()
