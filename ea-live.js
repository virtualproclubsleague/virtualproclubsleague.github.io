/* VPCL automatic EA results. Public list reads Supabase vpcl_results +
   vpcl_ea_match_players (filled by the ea-sync Edge Function reading EA
   directly). Admin block (inside #adm-panel, only visible to Didac) creates
   VPCL fixtures only (always EA friendlyMatch, only VPCL matches),
   triggers sync and enters or changes any result by hand -- draws
   included, even when EA never reports the match. The manual result is
   stored on the fixture, wins over EA and sync never overwrites it. */
(function () {
  'use strict';
  var cfg = window.VPCL_SUPABASE || {};
  if (!cfg.url) return;
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function token() {
    try {
      var s = JSON.parse(localStorage.getItem('vpcl_session') || 'null');
      return s && s.access_token;
    } catch (e) { return null; }
  }
  function sb(path, opts) {
    opts = opts || {};
    var headers = Object.assign({ apikey: cfg.anonKey, 'Content-Type': 'application/json' }, opts.headers || {});
    var t = token();
    if (t && !headers.Authorization) headers.Authorization = 'Bearer ' + t;
    return fetch(cfg.url.replace(/\/$/, '') + path,
      Object.assign({}, opts, { headers: headers })).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) {
          if (!r.ok) throw new Error(j.message || j.msg || ('HTTP ' + r.status));
          return j;
        });
      });
  }
  function when(iso) {
    try {
      return new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Europe/Madrid', day: '2-digit', month: 'short',
        hour: '2-digit', minute: '2-digit'
      }).format(new Date(iso));
    } catch (e) { return iso; }
  }

  /* Admin panel hours are always Madrid wall time (Didac, 31 Dec
     2026), whatever timezone the device is in, DST included. */
  function madridParts(date) {
    var out = {};
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid',
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
    }).formatToParts(date).forEach(function (p) { out[p.type] = p.value; });
    return out;
  }
  function madridInputToISO(value) {
    var m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value || '');
    if (!m) return null;
    var want = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
    var utc = want;
    for (var i = 0; i < 3; i++) {
      var p = madridParts(new Date(utc));
      var wall = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute);
      utc += want - wall;
    }
    return new Date(utc).toISOString();
  }
  function madridInputValue(iso) {
    if (!iso) return '';
    var p = madridParts(new Date(iso));
    return p.year + '-' + p.month + '-' + p.day + 'T' + p.hour + ':' + p.minute;
  }

  /* ---------- public: Season VII automatic results ---------- */
  function renderPublic() {
    var box = document.getElementById('ea-live-results');
    if (!box) return;
    /* Season VII removed for everyone until divisions are closed
       (Didac, 31 Dec 2026): no VII fixtures/results anywhere. */
    box.innerHTML = ''; return;
    sb('/rest/v1/vpcl_results?order=scheduled_at.desc&limit=60&select=*')
      .then(function (rows) {
        if (!rows || !rows.length) {
          box.innerHTML = '<p class="note">Season VII fixtures will appear here. ' +
            'Results are reported automatically from EA after each match ' +
            '(22:20, 22:40 and 23:00, Monday to Wednesday).</p>';
          return;
        }
        box.innerHTML = rows.map(function (r) {
          var played = r.home_score != null && r.away_score != null;
          var score = played ? r.home_score + '–' + r.away_score : 'vs';
          var manual = !!r.is_manual_result;
          var corrected = manual || r.manual_locked || (r.ea_home_score != null &&
            (r.home_score !== r.ea_home_score || r.away_score !== r.ea_away_score));
          return '<article class="step" style="margin-bottom:10px">' +
            '<p style="margin:0"><b class="notranslate">' + esc(r.home_club) + '</b> ' +
            '<b style="color:var(--pink2)">' + esc(score) + '</b> ' +
            '<b class="notranslate">' + esc(r.away_club) + '</b></p>' +
            '<p class="note" style="margin:4px 0 0">' + esc(r.competition) +
            (r.matchday ? ' · ' + esc(r.matchday) : '') + ' · ' + esc(when(r.scheduled_at)) +
            ' · ' + esc(r.status) +
            (manual ? ' · manual result by admin' : corrected ? ' · corrected by admin' : '') +
            (r.ea_match_id ? ' · EA match ' + esc(r.ea_match_id) : '') + '</p>' +
            (r.ea_match_id
              ? '<button class="btn ghost small" type="button" data-ea-stats="' +
                esc(r.ea_match_id) + '">Player stats</button><div data-ea-stats-box></div>'
              : '') + '</article>';
        }).join('');
        box.querySelectorAll('[data-ea-stats]').forEach(function (btn) {
          btn.addEventListener('click', function () { loadStats(btn); });
        });
      })
      .catch(function () {
        box.innerHTML = '<p class="note">Automatic EA results are being activated ' +
          'for Season VII (18 January 2027).</p>';
      });
  }
  function loadStats(btn) {
    var target = btn.parentElement.querySelector('[data-ea-stats-box]');
    if (!target || target.dataset.loaded) { if (target) target.hidden = !target.hidden; return; }
    target.innerHTML = '<p class="note">Loading EA player stats…</p>';
    sb('/rest/v1/vpcl_ea_match_players?ea_match_id=eq.' +
       encodeURIComponent(btn.dataset.eaStats) +
       '&order=rating.desc&select=player_name,position,rating,goals,assists,shots,passes_made,pass_attempts,tackles_made,tackle_attempts,red_cards,man_of_the_match,saves')
      .then(function (rows) {
        target.dataset.loaded = '1';
        if (!rows.length) { target.innerHTML = '<p class="note">No player stats stored for this match.</p>'; return; }
        target.innerHTML = '<div style="overflow-x:auto"><table><thead><tr>' +
          '<th scope="col" class="l">Player (EA ID)</th><th scope="col">Pos</th><th scope="col">Rating</th>' +
          '<th scope="col">G</th><th scope="col">A</th><th scope="col">Shots</th><th scope="col">Passes</th>' +
          '<th scope="col">Tackles</th><th scope="col">Red</th><th scope="col">MVP</th><th scope="col">Saves</th>' +
          '</tr></thead><tbody>' + rows.map(function (p) {
            return '<tr><td class="l notranslate">' + esc(p.player_name) + '</td><td>' + esc(p.position) +
              '</td><td>' + esc(p.rating) + '</td><td>' + esc(p.goals) + '</td><td>' + esc(p.assists) +
              '</td><td>' + esc(p.shots) + '</td><td>' + esc(p.passes_made) + '/' + esc(p.pass_attempts) +
              '</td><td>' + esc(p.tackles_made) + '/' + esc(p.tackle_attempts) + '</td><td>' +
              esc(p.red_cards) + '</td><td>' + (p.man_of_the_match ? '★' : '') + '</td><td>' +
              esc(p.saves) + '</td></tr>';
          }).join('') + '</tbody></table></div>';
      })
      .catch(function (e) { target.innerHTML = '<p class="note">Stats failed: ' + esc(e.message) + '</p>'; });
  }

  /* ---------- admin: fixtures, sync, corrections ---------- */
  function clubEaIds() {
    var map = {};
    (window.VPCL_PLAYER_BOTS || []).forEach(function (b) {
      if (b.club && b.eaClubId && !map[b.club]) map[b.club] = b.eaClubId;
    });
    map['Golden Lions FC'] = map['Golden Lions FC'] || map['Golden Lions'] || '30833';
    map['Doom Reapers'] = map['Doom Reapers'] || '41941';
    return map;
  }
  function adminStatus(msg) {
    var el = document.getElementById('ea-admin-status');
    if (el) el.textContent = msg;
  }

  function renderSyncMonitor() {
    var el = document.getElementById('ea-sync-monitor');
    if (!el) return;
    sb('/rest/v1/vpcl_ea_sync_runs?order=started_at.desc&limit=5&select=started_at,finished_at,status,fixtures_checked,clubs_queried,matches_stored,detail')
      .then(function (rows) {
        if (!rows || !rows.length) { el.innerHTML = '<p class="note">EA Sync: no runs recorded yet.</p>'; return; }
        el.innerHTML = '<h4>EA Sync monitor</h4>' + rows.map(function (r) {
          var errs = r.detail && Array.isArray(r.detail.errors) ? r.detail.errors : [];
          return '<p class="note">' + esc(when(r.started_at)) + ' · ' + esc(r.status) +
            ' · fixtures ' + esc(r.fixtures_checked) + ' · clubs ' + esc(r.clubs_queried) +
            ' · matches stored ' + esc(r.matches_stored) +
            (errs.length ? ' · errors: ' + esc(errs.join('; ')) : '') + '</p>';
        }).join('');
      })
      .catch(function () { el.innerHTML = '<p class="note">EA Sync monitor unavailable (admin session required).</p>'; });
  }
  function exportCsv() {
    sb('/rest/v1/vpcl_results?order=scheduled_at.asc&limit=2000&select=season,competition,matchday,scheduled_at,home_club,away_club,home_score,away_score,status')
      .then(function (rows) {
        var cols = ['season','competition','matchday','scheduled_at','home_club','away_club','home_score','away_score','status'];
        var q = function (v) { var t = String(v == null ? '' : v); if (/^[=+\-@]/.test(t)) t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; };
        var csv = cols.join(',') + '\n' + (rows || []).map(function (r) {
          return cols.map(function (c) { return q(r[c]); }).join(',');
        }).join('\n');
        var a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }));
        a.download = 'vpcl-results.csv'; a.click(); setTimeout(function(){URL.revokeObjectURL(a.href);},4000); if(rows&&rows.length>=2000)adminStatus('Exported first 2000 rows (limit reached).');
      }).catch(function (e) { adminStatus('Export failed: ' + e.message); });
  }
  function renderAdmin() {
    renderSyncMonitor();
    var list = document.getElementById('ea-admin-list');
    if (!list) return;
    sb('/rest/v1/vpcl_results?order=scheduled_at.desc&limit=60&select=*')
      .then(function (rows) {
        list.innerHTML = (rows || []).map(function (r) {
          var played = r.home_score != null && r.away_score != null;
          var manual = !!r.is_manual_result;
          var homeVal = r.manual_home_score != null ? r.manual_home_score
            : (r.home_score != null ? r.home_score : '');
          var awayVal = r.manual_away_score != null ? r.manual_away_score
            : (r.away_score != null ? r.away_score : '');
          var statusVal = r.manual_status ||
            (['reported', 'confirmed', 'corrected', 'void', 'default'].indexOf(r.status) > -1
              ? r.status : 'reported');
          return '<article class="step" style="margin-bottom:10px">' +
            '<p style="margin:0"><b class="notranslate">' + esc(r.home_club) + '</b> ' +
            '<b style="color:var(--pink2)">' +
            esc(played ? r.home_score + '–' + r.away_score : 'vs') + '</b> ' +
            '<b class="notranslate">' + esc(r.away_club) + '</b> · ' + esc(when(r.scheduled_at)) +
            ' · ' + esc(r.status) +
            (manual ? ' · manual result' : '') +
            (r.ea_match_id ? ' · EA ' + esc(r.ea_home_score) + '–' +
              esc(r.ea_away_score) + ' (match ' + esc(r.ea_match_id) + ')'
              : ' · no EA match yet') + '</p>' +
            '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:end;margin-top:8px">' +
            '<label>Home<input type="number" min="0" step="1" inputmode="numeric" ' +
            'style="width:70px" data-manual-home value="' + esc(homeVal) + '"></label>' +
            '<label>Away<input type="number" min="0" step="1" inputmode="numeric" ' +
            'style="width:70px" data-manual-away value="' + esc(awayVal) + '"></label>' +
            '<label>Status<select data-manual-status>' +
            ['reported', 'confirmed', 'corrected', 'void', 'default'].map(function (st) {
              return '<option' + (statusVal === st ? ' selected' : '') + '>' + st + '</option>';
            }).join('') + '</select></label>' +
            '<label>Note<input data-manual-note value="' +
            esc(r.manual_note || r.admin_note || '') + '"></label>' +
            '<button class="btn small" type="button" data-manual-save="' + esc(r.fixture_id) +
            '">Save manual result</button>' +
            '<button class="btn ghost small" type="button" data-manual-clear="' +
            esc(r.fixture_id) + '"' + (manual ? '' : ' disabled') +
            '>Clear manual result</button></div>' +
            '<p class="note" data-manual-msg role="status" style="margin:6px 0 0">' +
            (manual
              ? 'Manual result saved: it wins over EA and sync will not overwrite it. ' +
                'Clear it to go back to the EA result (or no result).'
              : 'You can enter or change this result by hand, draw included ' +
                '(2–2, 0–0…), even if EA never reports the match.') +
            '</p></article>';
        }).join('') || '<p class="note">No fixtures yet. Add the first one above.</p>';
        list.querySelectorAll('[data-manual-save]').forEach(function (btn) {
          btn.addEventListener('click', function () { saveManual(btn, false); });
        });
        list.querySelectorAll('[data-manual-clear]').forEach(function (btn) {
          btn.addEventListener('click', function () { saveManual(btn, true); });
        });
      })
      .catch(function (e) {
        list.innerHTML = '<p class="note">EA tables not active yet (' + esc(e.message) +
          '). Run supabase/ea-auto-matches-2026-12-24.sql in Supabase first.</p>';
      });
  }
  function saveManual(btn, clear) {
    var card = btn.closest('article');
    var msg = card.querySelector('[data-manual-msg]');
    function say(t) { if (msg) msg.textContent = t; adminStatus(t); }
    var fixtureId = clear ? btn.dataset.manualClear : btn.dataset.manualSave;
    var patch;
    if (clear) {
      if (!window.confirm('Clear the manual result? The EA result (or no result) ' +
          'will be shown again.')) return;
      patch = {
        manual_home_score: null, manual_away_score: null, manual_status: null,
        manual_note: null, manual_locked: false,
        manual_updated_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };
    } else {
      var homeRaw = card.querySelector('[data-manual-home]').value.trim();
      var awayRaw = card.querySelector('[data-manual-away]').value.trim();
      if (!homeRaw || !awayRaw) {
        say('Enter both scores to save a manual result — a draw counts too ' +
          '(2–2, 0–0). One score on its own is not saved.');
        return;
      }
      if (!/^\d+$/.test(homeRaw) || !/^\d+$/.test(awayRaw)) {
        say('Scores must be whole numbers, 0 or more. Nothing was saved.');
        return;
      }
      patch = {
        manual_home_score: parseInt(homeRaw, 10),
        manual_away_score: parseInt(awayRaw, 10),
        manual_status: card.querySelector('[data-manual-status]').value,
        manual_note: card.querySelector('[data-manual-note]').value.trim() || null,
        manual_locked: true,
        manual_updated_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };
    }
    btn.disabled = true;
    sb('/rest/v1/vpcl_fixtures?id=eq.' + encodeURIComponent(fixtureId), {
      method: 'PATCH', headers: { Prefer: 'return=representation' },
      body: JSON.stringify(patch)
    }).then(function (rows) {
      if (!rows || !rows.length) {
        throw new Error('no fixture was updated (check you are signed in as admin)');
      }
      say(clear
        ? 'Manual result cleared. The EA result (or no result) is shown again.'
        : 'Manual result saved: ' + patch.manual_home_score + '–' +
          patch.manual_away_score + '. It wins over EA and sync will not overwrite it.');
      renderAdmin(); renderPublic();
    }).catch(function (e) {
      btn.disabled = false;
      say(/manual_/.test(e.message)
        ? 'Manual results are not active in the database yet: run ' +
          'supabase/manual-results-2026-12-25.sql in Supabase first. (' + e.message + ')'
        : 'Save failed: ' + e.message);
    });
  }
  function bindAdmin() {
    var form = document.getElementById('ea-fixture-form');
    if (!form || form.dataset.bound) return;
    form.dataset.bound = '1';
    var ids = clubEaIds();
    ['home', 'away'].forEach(function (side) {
      var name = document.getElementById('ea-fx-' + side);
      var id = document.getElementById('ea-fx-' + side + '-id');
      if (name && id) name.addEventListener('change', function () {
        if (ids[name.value.trim()]) id.value = ids[name.value.trim()];
      });
    });
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var v = function (id) { return document.getElementById(id).value.trim(); };
      // Date + writable hour:minute is Madrid wall time on any device: convert
      // with the Europe/Madrid offset (+01/+02, DST included).
      var fxHour = v('ea-fx-hour'), fxMinute = v('ea-fx-minute');
      var fxClock = /^\d{4}-\d{2}-\d{2}$/.test(v('ea-fx-date')) &&
        /^\d{1,2}$/.test(fxHour) && /^\d{1,2}$/.test(fxMinute) &&
        +fxHour <= 23 && +fxMinute <= 59
        ? v('ea-fx-date') + 'T' + (+fxHour < 10 ? '0' : '') + (+fxHour) +
          ':' + (+fxMinute < 10 ? '0' : '') + (+fxMinute) : '';
      var whenISO = madridInputToISO(fxClock);
      if (!whenISO) { adminStatus('Write date, hour 0-23 and minute 0-59.'); return; }
      sb('/rest/v1/vpcl_fixtures', {
        method: 'POST', headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({
          season: v('ea-fx-season') || 'VII',
          competition: v('ea-fx-comp') || 'Premier',
          matchday: v('ea-fx-round') || null,
          scheduled_at: whenISO,
          home_club: v('ea-fx-home'), away_club: v('ea-fx-away'),
          home_ea_club_id: v('ea-fx-home-id'), away_ea_club_id: v('ea-fx-away-id'),
          // VPCL matches only: always EA friendlyMatch, only VPCL matches.
          ea_match_type: 'friendlyMatch'
        })
      }).then(function () {
        adminStatus('Fixture saved. EA sync will report it automatically in its window.');
        renderAdmin(); renderPublic();
      }).catch(function (e) { adminStatus('Fixture failed: ' + e.message); });
    });
    var exportBtn = document.getElementById('ea-export-csv');
    if (exportBtn) exportBtn.addEventListener('click', exportCsv);
    var syncBtn = document.getElementById('ea-sync-now');
    if (syncBtn) syncBtn.addEventListener('click', function () {
      adminStatus('Syncing from EA…');
      sb('/functions/v1/ea-sync?force=1', { method: 'POST', body: '{}' })
        .then(function (r) {
          adminStatus('EA sync done: ' + (r.matchesStored || 0) + ' match(es) stored, ' +
            (r.clubsQueried || 0) + ' club(s) queried' +
            (r.errors && r.errors.length ? ' · ' + r.errors.join('; ') : '') + '.');
          renderAdmin(); renderPublic();
        })
        .catch(function (e) { adminStatus('EA sync failed: ' + e.message); });
    });
  }

  window.VPCL_EA_LIVE_REFRESH = renderPublic;
  function init() {
    renderPublic();
    bindAdmin();
    var panel = document.getElementById('adm-panel');
    if (panel) {
      var check = function () { if (!panel.hidden) renderAdmin(); };
      new MutationObserver(check).observe(panel, { attributes: true, attributeFilter: ['hidden'] });
      check();
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
