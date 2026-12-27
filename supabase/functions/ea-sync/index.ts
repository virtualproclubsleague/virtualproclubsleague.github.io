// VPCL EA auto-sync. Reads matches DIRECTLY from EA
// (proclubs.ea.com/api/fc/clubs/matches), never from another league site.
// Trigger: pg_cron every 5 minutes (function no-ops outside 21:55-23:35
// Europe/Madrid unless ?force=1) or the admin panel "Sync EA now" button.
// Auth: service-role bearer (cron) or Didac's admin JWT. EA is undocumented
// and may answer 403/429 from servers: that is logged in vpcl_ea_sync_runs
// and the run stops; no result is ever invented.
import { eaMatchUrl, matchFixture, normaliseEaMatch, inMadridWindow } from '../_shared/ea-core.js';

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

    // sync_state exists only after hardening SQL; tolerate its absence.
    let existing: any[];
    try {
      existing = await sb('/vpcl_ea_matches?select=ea_match_id,fixture_id,manual_locked,sync_state');
    } catch {
      existing = await sb('/vpcl_ea_matches?select=ea_match_id,fixture_id,manual_locked');
    }
    const taken = new Set(existing.filter((m: any) => !m.sync_state || m.sync_state === 'complete')
      .map((m: any) => String(m.ea_match_id)));
    const doneFixtures = new Set(existing
      .filter((m: any) => m.fixture_id && (!m.sync_state || m.sync_state === 'complete'))
      .map((m: any) => m.fixture_id));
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
      const upsertMatch = (extra: Record<string, unknown>) => sb('/vpcl_ea_matches?on_conflict=ea_match_id', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({ ...norm.match, ...extra }),
      });
      // Incomplete first: if player import fails, next run retries this fixture.
      try { await upsertMatch({ sync_state: 'incomplete' }); }
      catch { await upsertMatch({}); }
      if (norm.players.length) {
        await sb('/vpcl_ea_match_players?on_conflict=ea_match_id,ea_club_id,ea_player_id', {
          method: 'POST',
          headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: JSON.stringify(norm.players),
        });
      }
      try { await upsertMatch({ sync_state: 'complete' }); } catch { /* pre-SQL */ }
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
