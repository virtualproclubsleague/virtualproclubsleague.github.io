# VPCL historical EA stats I–VI — source evidence, 2026-12-25

Order: load squads and individual stats II–V from TransferPlay match by
match, expanded to all EA stats in every match I–VI (I–V TransferPlay,
VI EAFC Stats), team and player, without inventing fields.

## Known matches on the website

- I: Premier 10 clubs / 90 matches; Copa 28 clubs listed locally / 28
  matches (TransferPlay header says 32 cup slots).
- II: Premier 15 / 210; Championship 12 / 132; Copa 8 / 16. Total 358.
- III: Premier 16 / 240; Championship 12 / 132; Copa 29 listed locally /
  32 matches (TransferPlay header says 32 clubs). Total 404.
- IV: Premier 14 / 182; Championship 14 slots incl. defaults / 182
  (local count said 13 clubs); Copa 28 listed locally / 31 matches
  (32 cup slots). Total 395.
- V: Premier 14 / 182; Championship 14 / 182; One 12 / 132; Copa 52
  listed locally / 63 matches (64 cup slots). Total 559.
- VI: 69 clubs, five divisions (14/14/15/15/11), final club tables
  loaded; Copa VI cancelled.

## What public source text actually exposes

TransferPlay I–V league pages expose standings (PJ/G/E/P/GF/GC/DG/Pts),
news chronicles and a “Played matches” heading with no match rows or
match links in public text. Copa pages expose “Player stats” tabs
(Goals, Assists, Avg Score from III/IV/V, MVP, Red Cards in some) with
no player rows in public text. Club/player pages say full statistics
require the app or login; club Players List is current/mixed, not a
season squad (e.g. Quovadis 35, Doom Reapers current list missing IV
goalkeeper Dark_anonymousGk).

Chronicles prove TransferPlay stored some individual match data:
goals, assists, completed passes, tackles, saves, MVP and rating
mentions in III–V. They do not prove complete lineups for every match,
uniform coverage, or team possession/fouls/corners/offside.

EAFC Stats VI known URLs return HTTP 403 in public text fetch and are
not indexed; whether match sheets/export exist inside is unverified.

## Fields

Documented TransferPlay sync from EA: result, player goals, assists,
passes, tackles, saves, ratings; tracked games, goals, assists, MOTM,
average rating, pass and tackle accuracy.

EA match schema already used for VII: player name, position bucket,
rating, goals, assists, shots, passes made/attempts, tackles
made/attempts, red cards, man of the match, saves, clean sheets
defence/goalkeeper, seconds played, plus raw JSON. EA does not publish
shots on target, possession %, fouls, offside, corners, yellow cards,
formation, exact tactical lineup or substitutions in that schema.
Interceptions/dribbles are not verified exposed fields.

EA only returns the last 10 matches per type/club, so I–VI history can
only come from what TransferPlay/EAFC Stats stored at the time.

## Blocker / exact live-browser verification needed

No historical individual rows were loaded or published from this check,
because no verified rows were accessible publicly and inventing or
mixing current squads would be false. Parent/live browser must, with
Didac's TransferPlay session if needed, open Played matches and Player
stats in I–V, open sample matches in every competition, record exact
team/player columns and whether all 11+11 players are listed, and
check export. For VI, open eafcstats.es organizer/competition/match
sheet and check fields/export/login. Only then import season by season,
reconciling analysed matches against the counts above.

## Season VI extraction attempt 2026-12-25 (outside browser)
- Competition IDs verified live: Premier 264, Championship 266, One 267,
  VPCL Two 268, National League 282, Supercopa 265, playoffs
  583/585/584/565; Copa 314 cancelled, excluded. Expected: 69 clubs
  14/14/15/15/11, 819 league matches (182/182/183/182/90), Supercopa
  3 sheets, playoffs 20 entries / 13 with /match/<id>.
- Automated read with normal browser headers of
  https://eafcstats.es/competitions/264 returned HTTP 429, Vercel
  Security Checkpoint (X-Vercel-Mitigated: challenge); earlier
  automated reads returned 403. No bypass attempted; extraction
  stopped per rate-limit rule. Sample sheet verified live in browser:
  https://eafcstats.es/match/118676536180338
- Importer scripts/import_eafcstats_vi.py: canonical names forced
  (Aurum Gold->Ave Fénix also VI, Gladiators Evo->Purple Gang, other
  fixed merges), incomplete matches (goals with 0 shots/passes)
  flagged and excluded from individual rankings, goalkeeper list by
  clean sheets (no individual saves in source), fetch mode with
  >=2s pacing, disk cache/resume and immediate stop on 403/429.
  Synthetic test passed. Website player-stats.js lazy-loads
  season-vi-eafcstats-data.js for VI lists/embed beside standings.
- Missing: the 819+3+13 match sheets themselves. Next step is a
  live-browser extraction (parent agent) saving competition/match
  HTML or JSON into the importer cache/input, then running the
  importer and publishing season-vi-eafcstats-data.js. No rows invented.
