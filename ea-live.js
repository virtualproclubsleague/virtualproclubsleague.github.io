/* VPCL automatic EA results. Public list reads Supabase vpcl_results +
   vpcl_ea_match_players (filled by the ea-sync Edge Function reading EA
   directly). Admin block (inside #adm-panel, only visible to Didac) creates
   fixtures, triggers sync and corrects scores; corrections win over EA. */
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

  /* ---------- public: Season VII automatic results ---------- */
  function renderPublic() {
    var box = document.getElementById('ea-live-results');
    if (!box) return;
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
          var corrected = r.manual_locked || (r.ea_home_score != null &&
            (r.home_score !== r.ea_home_score || r.away_score !== r.ea_away_score));
          return '<article class="step" style="margin-bottom:10px">' +
            '<p style="margin:0"><b class="notranslate">' + esc(r.home_club) + '</b> ' +
            '<b style="color:var(--pink2)">' + esc(score) + '</b> ' +
            '<b class="notranslate">' + esc(r.away_club) + '</b></p>' +
            '<p class="note" style="margin:4px 0 0">' + esc(r.competition) +
            (r.matchday ? ' · ' + esc(r.matchday) : '') + ' · ' + esc(when(r.scheduled_at)) +
            ' · ' + esc(r.status) + (corrected ? ' · corrected by admin' : '') +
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
  function renderAdmin() {
    var list = document.getElementById('ea-admin-list');
    if (!list) return;
    sb('/rest/v1/vpcl_results?order=scheduled_at.desc&limit=60&select=*')
      .then(function (rows) {
        list.innerHTML = (rows || []).map(function (r) {
          return '<article class="step" style="margin-bottom:10px">' +
            '<p style="margin:0"><b class="notranslate">' + esc(r.home_club) + '</b> vs ' +
            '<b class="notranslate">' + esc(r.away_club) + '</b> · ' + esc(when(r.scheduled_at)) +
            ' · ' + esc(r.status) + (r.ea_match_id ? ' · EA ' + esc(r.ea_home_score) + '–' +
              esc(r.ea_away_score) + ' (match ' + esc(r.ea_match_id) + ')' : ' · no EA match yet') + '</p>' +
            (r.ea_match_id
              ? '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:end;margin-top:8px">' +
                '<label>Home<input type="number" min="0" style="width:70px" data-ov-home value="' +
                esc(r.home_score == null ? '' : r.home_score) + '"></label>' +
                '<label>Away<input type="number" min="0" style="width:70px" data-ov-away value="' +
                esc(r.away_score == null ? '' : r.away_score) + '"></label>' +
                '<label>Status<select data-ov-status>' +
                ['reported', 'confirmed', 'corrected', 'void', 'default'].map(function (s) {
                  return '<option' + (r.status === s ? ' selected' : '') + '>' + s + '</option>';
                }).join('') + '</select></label>' +
                '<label>Note<input data-ov-note value="' + esc(r.admin_note || '') + '"></label>' +
                '<button class="btn small" type="button" data-ov-save="' + esc(r.ea_match_id) +
                '">Save correction</button></div>'
              : '') + '</article>';
        }).join('') || '<p class="note">No fixtures yet. Add the first one above.</p>';
        list.querySelectorAll('[data-ov-save]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            var card = btn.closest('article');
            var patch = {
              override_home_score: parseInt(card.querySelector('[data-ov-home]').value, 10),
              override_away_score: parseInt(card.querySelector('[data-ov-away]').value, 10),
              override_status: card.querySelector('[data-ov-status]').value,
              admin_note: card.querySelector('[data-ov-note]').value || null,
              manual_locked: true
            };
            sb('/rest/v1/vpcl_ea_matches?ea_match_id=eq.' + encodeURIComponent(btn.dataset.ovSave), {
              method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(patch)
            }).then(function () {
              adminStatus('Correction saved. It wins over EA and sync will not overwrite it.');
              renderAdmin(); renderPublic();
            }).catch(function (e) { adminStatus('Save failed: ' + e.message); });
          });
        });
      })
      .catch(function (e) {
        list.innerHTML = '<p class="note">EA tables not active yet (' + esc(e.message) +
          '). Run supabase/ea-auto-matches-2026-12-24.sql in Supabase first.</p>';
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
      // datetime-local is Didac's Madrid wall time; store with +01/+02 by
      // letting the browser (Madrid) convert to UTC.
      var whenLocal = new Date(v('ea-fx-when'));
      if (isNaN(whenLocal)) { adminStatus('Pick date and time.'); return; }
      sb('/rest/v1/vpcl_fixtures', {
        method: 'POST', headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({
          season: v('ea-fx-season') || 'VII',
          competition: v('ea-fx-comp') || 'Premier',
          matchday: v('ea-fx-round') || null,
          scheduled_at: whenLocal.toISOString(),
          home_club: v('ea-fx-home'), away_club: v('ea-fx-away'),
          home_ea_club_id: v('ea-fx-home-id'), away_ea_club_id: v('ea-fx-away-id'),
          ea_match_type: v('ea-fx-type') || 'friendlyMatch'
        })
      }).then(function () {
        adminStatus('Fixture saved. EA sync will report it automatically in its window.');
        renderAdmin(); renderPublic();
      }).catch(function (e) { adminStatus('Fixture failed: ' + e.message); });
    });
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
