// Pure EA match matching/normalisation. Shared by the Supabase Edge Function
// and node tests. No network, no secrets, no third-party league data: the
// input is EA's own clubs/matches JSON.

export function eaMatchUrl(clubId, matchType = 'friendlyMatch', platform = 'common-gen5') {
  const u = new URL('https://proclubs.ea.com/api/fc/clubs/matches');
  u.searchParams.set('platform', platform);
  u.searchParams.set('clubIds', String(clubId));
  u.searchParams.set('matchType', matchType);
  u.searchParams.set('maxResultCount', '10'); // EA caps this at 10.
  return u.toString();
}

const int = (v) => {
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? n : null;
};

// Normalise one EA match object. Home/away follow the fixture orientation
// when a fixture is given, otherwise EA's club order.
export function normaliseEaMatch(raw, fixture = null) {
  const clubIds = Object.keys(raw.clubs || {});
  if (clubIds.length !== 2) return null;
  let [homeId, awayId] = clubIds;
  if (fixture && String(fixture.away_ea_club_id) === homeId &&
      String(fixture.home_ea_club_id) === awayId) {
    [homeId, awayId] = [awayId, homeId];
  }
  const home = raw.clubs[homeId] || {};
  const away = raw.clubs[awayId] || {};
  const players = [];
  for (const [clubId, squad] of Object.entries(raw.players || {})) {
    for (const [playerId, p] of Object.entries(squad || {})) {
      players.push({
        ea_match_id: String(raw.matchId),
        ea_club_id: String(clubId),
        ea_player_id: String(playerId),
        player_name: p.playername || null,
        position: p.pos || null,
        namespace: p.namespace || null,
        rating: p.rating != null ? Number(p.rating) : null,
        goals: int(p.goals), assists: int(p.assists), shots: int(p.shots),
        passes_made: int(p.passesmade), pass_attempts: int(p.passattempts),
        tackles_made: int(p.tacklesmade), tackle_attempts: int(p.tackleattempts),
        red_cards: int(p.redcards),
        man_of_the_match: p.mom === '1' || p.mom === 1,
        saves: int(p.saves),
        clean_sheets_def: int(p.cleansheetsdef),
        clean_sheets_gk: int(p.cleansheetsgk),
        seconds_played: int(p.secondsPlayed),
        raw: p,
      });
    }
  }
  return {
    match: {
      ea_match_id: String(raw.matchId),
      fixture_id: fixture ? fixture.id : null,
      ea_timestamp: new Date(Number(raw.timestamp) * 1000).toISOString(),
      ea_match_type: fixture ? fixture.ea_match_type : null,
      home_club: fixture ? fixture.home_club : (home.details?.name || null),
      away_club: fixture ? fixture.away_club : (away.details?.name || null),
      home_ea_club_id: String(homeId),
      away_ea_club_id: String(awayId),
      ea_home_score: int(home.score ?? home.goals),
      ea_away_score: int(away.score ?? away.goals),
      home_dnf: home.winnerByDnf === '1' && int(home.result) !== 1 ? true : false,
      away_dnf: away.winnerByDnf === '1' && int(away.result) !== 1 ? true : false,
      raw,
      synced_at: new Date().toISOString(),
    },
    players,
  };
}

// A match belongs to a fixture only if BOTH EA club IDs are exactly the
// fixture pair (either orientation) and EA's timestamp is in the window
// around kickoff. Closest kickoff wins; one EA match per fixture.
export function matchFixture(fixture, eaMatches, takenMatchIds = new Set()) {
  const kickoff = new Date(fixture.scheduled_at).getTime();
  const from = kickoff - 20 * 60 * 1000;      // started a bit early
  const to = kickoff + 100 * 60 * 1000;       // late start / long match
  const pair = new Set([String(fixture.home_ea_club_id), String(fixture.away_ea_club_id)]);
  let best = null;
  for (const raw of eaMatches || []) {
    if (takenMatchIds.has(String(raw.matchId))) continue;
    const ids = Object.keys(raw.clubs || {});
    if (ids.length !== 2 || !ids.every((id) => pair.has(String(id)))) continue;
    const t = Number(raw.timestamp) * 1000;
    if (!Number.isFinite(t) || t < from || t > to) continue;
    const dist = Math.abs(t - kickoff);
    if (!best || dist < best.dist) best = { raw, dist };
  }
  return best ? best.raw : null;
}

// Europe/Madrid wall-clock check for the 22:00-23:00 reporting window.
export function inMadridWindow(date = new Date(), start = '21:55', end = '23:35') {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(date);
  const hh = parts.find((p) => p.type === 'hour').value;
  const mm = parts.find((p) => p.type === 'minute').value;
  const cur = `${hh}:${mm}`;
  return cur >= start && cur <= end;
}
