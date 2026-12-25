/* VPCL award registry — Didac decides TOTW/POTW/POTM/TOTS/POTS privately in
   #admin and registers each appearance here. Each appearance adds its ELO
   bonus once (stored on the row, editable before saving); deleting the row
   reverses it. Public sees only registered records in player honours and
   the aggregated bonus on the ELO page. Private notes never leave admin. */
(function () {
  'use strict';
  var cfg = window.VPCL_SUPABASE || {};
  var SB_URL = (cfg.url || '').replace(/\/$/, '');
  var SB_KEY = cfg.anonKey || '';
  var DEFAULTS = { TOTW: 4, POTW: 5, POTM: 10, TOTS: 15, POTS: 20 };
  var MVP_ELO = 2; /* each match MVP adds +2 ELO (public count) */
  function esc(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function token() {
    try {
      var j = JSON.parse(localStorage.getItem('vpcl_session') || 'null');
      return j && j.access_token;
    } catch (e) { return null; }
  }
  function sb(path, opts) {
    opts = opts || {};
    var headers = { apikey: SB_KEY, 'Content-Type': 'application/json' };
    var t = token();
    if (t) headers.Authorization = 'Bearer ' + t;
    Object.assign(headers, opts.headers || {});
    return fetch(SB_URL + path, { method: opts.method || 'GET', headers: headers,
      body: opts.body }).then(function (res) {
      return res.text().then(function (txt) {
        var data = null; try { data = txt ? JSON.parse(txt) : null; } catch (e) {}
        if (!res.ok) throw new Error((data && (data.message || data.hint)) ||
          ('HTTP ' + res.status));
        return data;
      });
    });
  }

  /* Public aggregated bonuses, shared with the ELO page. */
  window.VPCL_AWARD_BONUSES = sb('/rest/v1/rpc/vpcl_award_elo_bonuses', {
    method: 'POST', body: '{}'
  }).catch(function () { return []; });

  /* Public honours injection on player profiles. */
  function fillHonours() {
    var box = document.getElementById('pp-award-honours');
    if (!box || box.dataset.done) return;
    box.dataset.done = '1';
    var ea = box.dataset.eaId || '';
    sb('/rest/v1/vpcl_award_registry_public?ea_id=eq.' + encodeURIComponent(ea) +
       '&order=award_date.desc&select=award_type,season,competition,period_key,matchday,award_date,club,elo_bonus')
      .then(function (rows) {
        if (!rows || !rows.length) { box.innerHTML = ''; return; }
        var total = rows.reduce(function (a, r) { return a + (+r.elo_bonus || 0); }, 0);
        box.innerHTML = '<h3 class="subhead">Registered awards · +' + total + ' ELO</h3>' +
          '<div class="pp-traj">' + rows.map(function (r) {
            return '<div><b class="notranslate" translate="no">' + esc(r.award_type) +
              '</b> · Season ' + esc(r.season) + ' · <span class="notranslate" translate="no">' +
              esc(r.competition) + '</span>' +
              (r.matchday ? ' · Matchday ' + r.matchday : '') +
              ' · ' + esc(r.award_date) + ' · <b>+' + (+r.elo_bonus || 0) + ' ELO</b></div>';
          }).join('') + '</div>';
        sb('/rest/v1/rpc/vpcl_public_player_stats', { method: 'POST', body: '{}' })
          .then(function (stats) {
            var mvps = (stats || []).filter(function (r) {
              return String(r.ea_id).toLowerCase() === ea.toLowerCase();
            }).reduce(function (a, r) { return a + (+r.mvps || 0); }, 0);
            var br = document.getElementById('pp-elo-breakdown');
            if (br && br.dataset.base) {
              var base = +br.dataset.base;
              br.innerHTML = 'Match ELO <b>' + base + '</b> + award bonus <b>+' + total +
                '</b> + MVP bonus <b>+' + (mvps * MVP_ELO) + '</b> (' + mvps +
                ' MVP × +' + MVP_ELO + ') = total ELO <b>' +
                (base + total + mvps * MVP_ELO) + '</b>';
            }
          }).catch(function () {});
      }).catch(function () { box.innerHTML = ''; });
  }
  setInterval(fillHonours, 1200);

  /* ---------- admin registry ---------- */
  var rows = null;
  function periodFor(type, dateStr, matchday) {
    if (type === 'TOTS' || type === 'POTS') return 'season';
    if (type === 'POTM') return (dateStr || '').slice(0, 7);
    var d = new Date((dateStr || '') + 'T12:00:00');
    if (isNaN(d)) return dateStr || '';
    var day = (d.getDay() + 6) % 7;
    d.setDate(d.getDate() - day);
    return d.toISOString().slice(0, 10);
  }
  function render() {
    var box = document.getElementById('admin-award-registry');
    if (!box) return;
    var today = new Date().toISOString().slice(0, 10);
    box.innerHTML =
      '<p class="note">You decide TOTW, POTW, MVP, POTM and TOTS privately. ' +
      'Register each appearance here: it appears in the player’s honours and ' +
      'adds its ELO bonus once. Deleting a record reverses the bonus. ' +
      'Default bonus — TOTW +' + DEFAULTS.TOTW + ', POTW +' + DEFAULTS.POTW +
      ', POTM +' + DEFAULTS.POTM + ', TOTS +' + DEFAULTS.TOTS +
      ', POTS +' + DEFAULTS.POTS + '. Each match MVP also adds +' + MVP_ELO +
      ' ELO automatically from the public MVP count. The note stays private.</p>' +
      '<form id="awreg-form" class="reg" style="display:grid;' +
      'grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:12px">' +
      '<div><label for="awreg-type">Award</label><select id="awreg-type">' +
      Object.keys(DEFAULTS).map(function (t) {
        return '<option value="' + t + '">' + t + ' (+' + DEFAULTS[t] + ' ELO)</option>';
      }).join('') + '</select></div>' +
      '<div><label for="awreg-season">Season</label><input id="awreg-season" value="VII" required></div>' +
      '<div><label for="awreg-comp">Division / competition</label>' +
      '<input id="awreg-comp" list="awreg-comps" value="Premier" required>' +
      '<datalist id="awreg-comps">' +
      ['Premier','Championship','One','VPCL Two','National League','Sixth Division','Copa VPCL']
        .map(function (c) { return '<option value="' + c + '">'; }).join('') + '</datalist></div>' +
      '<div><label for="awreg-md">Matchday (optional)</label>' +
      '<input id="awreg-md" type="number" min="1" max="40" placeholder="—"></div>' +
      '<div><label for="awreg-date">Date</label>' +
      '<input id="awreg-date" type="date" value="' + today + '" required></div>' +
      '<div><label for="awreg-ea">Player EA ID</label>' +
      '<input id="awreg-ea" required placeholder="Exact EA ID"></div>' +
      '<div><label for="awreg-club">Club (optional)</label>' +
      '<input id="awreg-club" list="vpcl-clubs" placeholder="Club"></div>' +
      '<div><label for="awreg-bonus">ELO bonus</label>' +
      '<input id="awreg-bonus" type="number" min="-500" max="500" value="' + DEFAULTS.TOTW + '" required></div>' +
      '<div><label for="awreg-note">Private note (optional)</label>' +
      '<input id="awreg-note" placeholder="Only you see this"></div>' +
      '<div style="align-self:end"><button class="btn small" type="submit">' +
      'Register award</button></div></form>' +
      '<p class="note" id="awreg-status" role="status"></p>' +
      '<div id="awreg-list">' + (rows === null
        ? '<p class="note">Loading registered awards…</p>'
        : rows.length ? rows.map(function (r) {
            return '<article class="step" style="margin-bottom:8px"><p style="margin:0">' +
              '<b>' + esc(r.award_type) + '</b> · Season ' + esc(r.season) + ' · ' +
              '<span class="notranslate" translate="no">' + esc(r.competition) + '</span> · ' +
              esc(r.period_key) + (r.matchday ? ' · MD ' + r.matchday : '') + ' · ' +
              '<b class="notranslate" translate="no">' + esc(r.ea_id) + '</b>' +
              (r.club ? ' <span class="notranslate" translate="no">(' + esc(r.club) + ')</span>' : '') +
              ' · <b>+' + (+r.elo_bonus || 0) + ' ELO</b>' +
              (r.note ? ' · <i>' + esc(r.note) + '</i>' : '') +
              ' <button class="btn ghost small" type="button" data-awreg-del="' +
              esc(r.id) + '">Delete (reverses ELO)</button></p></article>';
          }).join('')
        : '<p class="note">No awards registered yet. Nothing is published ' +
          'until you register it here.</p>') + '</div>';
    var type = document.getElementById('awreg-type');
    var bonus = document.getElementById('awreg-bonus');
    if (type && bonus) type.addEventListener('change', function () {
      bonus.value = DEFAULTS[type.value];
    });
    var form = document.getElementById('awreg-form');
    var status = document.getElementById('awreg-status');
    if (form) form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var v = function (id) { return document.getElementById(id).value.trim(); };
      var md = v('awreg-md') ? +v('awreg-md') : null;
      sb('/rest/v1/vpcl_award_registry', {
        method: 'POST', headers: { Prefer: 'return=representation' },
        body: JSON.stringify({
          award_type: v('awreg-type'), season: v('awreg-season') || 'VII',
          competition: v('awreg-comp'),
          period_key: periodFor(v('awreg-type'), v('awreg-date'), md),
          matchday: md, award_date: v('awreg-date'), ea_id: v('awreg-ea'),
          club: v('awreg-club') || null, elo_bonus: +v('awreg-bonus') || 0,
          note: v('awreg-note') || null
        })
      }).then(function () { return load(); }).then(function () {
        render();
        var s2 = document.getElementById('awreg-status');
        if (s2) s2.textContent = 'Award registered. It now counts in the ' +
          'player’s honours and ELO bonus.';
      }).catch(function (e) {
        if (status) status.textContent = /vpcl_award_registry|schema cache/.test(e.message)
          ? 'Award registry is not active in the database yet: run ' +
            'supabase/award-registry-2026-12-25.sql in Supabase first. (' + e.message + ')'
          : /duplicate|unique/i.test(e.message)
            ? 'That appearance is already registered (same award, period and player), so the ELO bonus is not counted twice.'
            : 'Save failed: ' + e.message;
      });
    });
    box.querySelectorAll('[data-awreg-del]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (!window.confirm('Delete this award record? Its ELO bonus will be reversed.')) return;
        sb('/rest/v1/vpcl_award_registry?id=eq.' + encodeURIComponent(btn.dataset.awregDel),
           { method: 'DELETE', headers: { Prefer: 'return=representation' } })
          .then(function (del) {
            if (!del || !del.length) throw new Error('nothing was deleted (check you are signed in as admin)');
            return load().then(render);
          }).catch(function (e) {
            if (status) status.textContent = 'Delete failed: ' + e.message;
          });
      });
    });
  }
  function load() {
    return sb('/rest/v1/vpcl_award_registry?order=award_date.desc,created_at.desc' +
      '&select=id,award_type,season,competition,period_key,matchday,award_date,ea_id,club,elo_bonus,note')
      .then(function (r) { rows = r || []; })
      .catch(function () { rows = []; });
  }
  function init() {
    var panel = document.getElementById('adm-panel');
    if (!panel || !document.getElementById('admin-award-registry')) return;
    var started = false;
    var start = function () {
      if (panel.hidden || started) return;
      started = true;
      render();
      load().then(render);
    };
    new MutationObserver(start).observe(panel,
      { attributes: true, attributeFilter: ['hidden'] });
    start();
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else init();
})();
