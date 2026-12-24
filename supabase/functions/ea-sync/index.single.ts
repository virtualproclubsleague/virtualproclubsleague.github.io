// Single-file deploy version for Supabase dashboard editor (ea-core inlined).
// Pure EA match matching/normalisation. Shared by the Supabase Edge Function
// and node tests. No network, no secrets, no third-party league data: the
// input is EA's own clubs/matches JSON.

function eaMatchUrl(clubId, matchType = 'friendlyMatch', platform = 'common-gen5') {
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
function normaliseEaMatch(raw, fixture = null) {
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
function matchFixture(fixture, eaMatches, takenMatchIds = new Set()) {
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
function inMadridWindow(date = new Date(), start = '21:55', end = '23:35') {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(date);
  const hh = parts.find((p) => p.type === 'hour').value;
  const mm = parts.find((p) => p.type === 'minute').value;
  const cur = `${hh}:${mm}`;
  return cur >= start && cur <= end;
}

// VPCL EA auto-sync. Reads matches DIRECTLY from EA
// (proclubs.ea.com/api/fc/clubs/matches), never from another league site.
// Trigger: pg_cron every 5 minutes (function no-ops outside 21:55-23:35
// Europe/Madrid unless ?force=1) or the admin panel "Sync EA now" button.
// Auth: service-role bearer (cron) or Didac's admin JWT. EA is undocumented
// and may answer 403/429 from servers: that is logged in vpcl_ea_sync_runs
// and the run stops; no result is ever invented.

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;

const cors = {
  'Access-Control-Allow-Origin': 'https://virtualproclubsleague.github.io',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

async function sb(path: string, opts: RequestInit = {}) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1${path}`, {
    ...opts,
    headers: {
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
      'Content-Type': 'application/json',
      ...(opts.headers || {}),
    },
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Supabase ${r.status}: ${JSON.stringify(body).slice(0, 300)}`);
  return body;
}

async function authorised(req: Request): Promise<boolean> {
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) return false;
  if (token === SERVICE_KEY) return true; // cron
  const u = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: ANON_KEY, Authorization: `Bearer ${token}` },
  });
  if (!u.ok) return false;
  const user = await u.json();
  const rows = await sb(`/profiles?id=eq.${user.id}&select=role`);
  return rows?.[0]?.role === 'admin';
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  if (!(await authorised(req))) return json({ error: 'Admin only' }, 401);

  const force = new URL(req.url).searchParams.get('force') === '1';
  if (!force && !inMadridWindow()) return json({ skipped: 'outside 21:55-23:35 Europe/Madrid' });

  const run = (await sb('/vpcl_ea_sync_runs', {
    method: 'POST', headers: { Prefer: 'return=representation' }, body: '{}',
  }))[0];
  const detail: Record<string, unknown> = { errors: [] as string[] };
  let fixturesChecked = 0, clubsQueried = 0, matchesStored = 0;

  try {
    // Fixtures kicking off in the last 3 hours or next 30 minutes, not void.
    const from = new Date(Date.now() - 3 * 3600e3).toISOString();
    const to = new Date(Date.now() + 30 * 60e3).toISOString();
    const fixtures = await sb(
      `/vpcl_fixtures?scheduled_at=gte.${from}&scheduled_at=lte.${to}` +
      `&status=neq.void&order=scheduled_at.asc&select=*`);
    fixturesChecked = fixtures.length;

    const existing = await sb('/vpcl_ea_matches?select=ea_match_id,fixture_id,manual_locked');
    const taken = new Set(existing.map((m: any) => String(m.ea_match_id)));
    const doneFixtures = new Set(existing.filter((m: any) => m.fixture_id).map((m: any) => m.fixture_id));
    const pending = fixtures.filter((f: any) => !doneFixtures.has(f.id));

    // One EA request per club+type, sequential with a pause (EA rate limits).
    const queries = new Map<string, { clubId: string; type: string; platform: string }>();
    for (const f of pending) {
      for (const clubId of [f.home_ea_club_id, f.away_ea_club_id]) {
        queries.set(`${clubId}|${f.ea_match_type}|${f.platform}`,
          { clubId, type: f.ea_match_type, platform: f.platform });
      }
    }
    const eaByClub = new Map<string, any[]>();
    for (const q of queries.values()) {
      const r = await fetch(eaMatchUrl(q.clubId, q.type, q.platform), {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36',
          Referer: 'https://www.ea.com/games/ea-sports-fc/clubs/rankings',
        },
      });
      clubsQueried++;
      if (r.status === 403 || r.status === 429) {
        (detail.errors as string[]).push(`EA ${r.status} for club ${q.clubId}; stopping this run`);
        break; // hard stop on EA block/rate limit, retry next cron tick
      }
      if (!r.ok) {
        (detail.errors as string[]).push(`EA ${r.status} for club ${q.clubId}`);
        continue;
      }
      const matches = await r.json().catch(() => []);
      eaByClub.set(q.clubId, Array.isArray(matches) ? matches : []);
      await sleep(1200);
    }

    for (const f of pending) {
      const pool = [...(eaByClub.get(String(f.home_ea_club_id)) || []),
                    ...(eaByClub.get(String(f.away_ea_club_id)) || [])];
      const raw = matchFixture(f, pool, taken);
      if (!raw) continue;
      const norm = normaliseEaMatch(raw, f);
      if (!norm) continue;
      taken.add(norm.match.ea_match_id);
      // Upsert EA fields only: override_* / manual_locked are never sent,
      // so an admin correction can never be overwritten by a later sync.
      await sb('/vpcl_ea_matches?on_conflict=ea_match_id', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify(norm.match),
      });
      if (norm.players.length) {
        await sb('/vpcl_ea_match_players?on_conflict=ea_match_id,ea_club_id,ea_player_id', {
          method: 'POST',
          headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: JSON.stringify(norm.players),
        });
      }
      await sb(`/vpcl_fixtures?id=eq.${f.id}`, {
        method: 'PATCH', headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({ status: 'reported', updated_at: new Date().toISOString() }),
      });
      matchesStored++;
    }

    await sb(`/vpcl_ea_sync_runs?id=eq.${run.id}`, {
      method: 'PATCH', headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({
        finished_at: new Date().toISOString(),
        status: (detail.errors as string[]).length ? 'partial' : 'ok',
        fixtures_checked: fixturesChecked, clubs_queried: clubsQueried,
        matches_stored: matchesStored, detail,
      }),
    });
    return json({ fixturesChecked, clubsQueried, matchesStored, errors: detail.errors });
  } catch (e) {
    await sb(`/vpcl_ea_sync_runs?id=eq.${run.id}`, {
      method: 'PATCH', headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({
        finished_at: new Date().toISOString(), status: 'error',
        fixtures_checked: fixturesChecked, clubs_queried: clubsQueried,
        matches_stored: matchesStored, detail: { ...detail, fatal: String(e) },
      }),
    }).catch(() => {});
    return json({ error: String(e), fixturesChecked, clubsQueried, matchesStored }, 500);
  }
});
