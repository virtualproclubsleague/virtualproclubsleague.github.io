/* VPCL match call-ups with player acceptance (Didac, 2026-12-25).
   Manager (approved, own club only; the Manager role is granted only
   by the admin): picks a VPCL fixture, formation, 11 starters by
   position + substitutes from the registered squad, sends one
   contract per player. Season VII contracts go ONLY to registered
   real players: player bots are Season II-VI history, are never
   offered here and the server rejects a contract without a real
   profile. The manager always has 999 match contracts, a fixed
   non-consumable balance that never goes down.
   Player: sees only their own contracts in #profile, accepts/rejects.
   Call-up locks 30 minutes before kickoff for the manager; the admin
   can correct at any time and sees a possible-improper-lineup warning
   when EA player stats arrive. Nothing sanctions anyone automatically.
   All limits are enforced again by RLS/triggers in Supabase
   (supabase/match-callups-2026-12-25.sql); this file only renders. */
(function () {
  'use strict';
  var cfg = window.VPCL_SUPABASE || {};
  if (!cfg.url) return;
  var FORMATIONS = {
    '4-3-3': [['POR'], ['LI', 'DFC', 'DFC', 'LD'], ['MC', 'MCD', 'MC'], ['EI', 'DC', 'ED']],
    '4-2-3-1': [['POR'], ['LI', 'DFC', 'DFC', 'LD'], ['MCD', 'MCD'], ['MI', 'MCO', 'MD'], ['DC']],
    '3-5-2': [['POR'], ['DFC', 'DFC', 'DFC'], ['MI', 'MC', 'MCD', 'MC', 'MD'], ['DC', 'DC']],
    '4-4-2': [['POR'], ['LI', 'DFC', 'DFC', 'LD'], ['MI', 'MC', 'MC', 'MD'], ['DC', 'DC']]
  };
  var SUB_SLOTS = 5;
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function norm(x) { return String(x || '').trim().toLowerCase(); }
  function session() {
    try {
      var s = JSON.parse(localStorage.getItem('vpcl_session') || 'null');
      return (s && s.access_token) ? s : null;
    } catch (e) { return null; }
  }
  function sb(path, opts) {
    opts = opts || {};
    var headers = Object.assign({ apikey: cfg.anonKey, 'Content-Type': 'application/json' }, opts.headers || {});
    var s = session();
    if (s && !headers.Authorization) headers.Authorization = 'Bearer ' + s.access_token;
    return fetch(cfg.url.replace(/\/$/, '') + path,
      Object.assign({}, opts, { headers: headers })).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) {
          if (!r.ok) throw new Error(j.message || j.msg || j.hint || ('HTTP ' + r.status));
          return j;
        });
      });
  }
  function when(iso) {
    try {
      return new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Europe/Madrid', weekday: 'short', day: '2-digit', month: 'short',
        hour: '2-digit', minute: '2-digit'
      }).format(new Date(iso));
    } catch (e) { return iso; }
  }
  function statusLabel(st) {
    return {
      pending: 'Waiting for the player to accept',
      accepted: 'Accepted',
      rejected: 'Rejected by the player',
      cancelled: 'Cancelled'
    }[st] || st;
  }
  function balanceHTML() {
    return '<p class="note"><b>999 match contracts</b> — your fixed manager balance. ' +
      'It never goes down when you send contracts and never blocks sending.</p>';
  }
  function notActive(e) {
    return /vpcl_callup|relation|schema cache|does not exist/i.test(e.message || '');
  }
  var me = null; // own profile row, read from the server

  function loadMe() {
    var s = session();
    if (!s || !s.id) return Promise.resolve(null);
    return sb('/rest/v1/profiles?id=eq.' + encodeURIComponent(s.id) +
      '&select=id,ea_id,club,role,link_state,player_bot_id')
      .then(function (rows) { me = (rows && rows[0]) || null; return me; })
      .catch(function () { return null; });
  }

  /* ---------------- player: my contracts ---------------- */
  /* Players are identified by EA ID (the name in letters) in every
     contract/call-up view. The VPCL ID is private: it is not selected,
     sent or shown here, in the manager view or in the admin list. */
  function renderPlayerContracts() {
    var box = document.getElementById('player-contracts');
    if (!box || !me) return;
    sb('/rest/v1/vpcl_callup_contracts?profile_id=eq.' + encodeURIComponent(me.id) +
       '&status=neq.cancelled&order=sent_at.desc&limit=40' +
       '&select=id,ea_id,club,position,squad_role,status,sent_at,responded_at,' +
       'vpcl_callups(fixture_id,formation,closes_at)')
      .then(function (contracts) {
        var fixtureIds = {};
        (contracts || []).forEach(function (c) {
          if (c.vpcl_callups) fixtureIds[c.vpcl_callups.fixture_id] = 1;
        });
        var ids = Object.keys(fixtureIds);
        var fxReq = ids.length
          ? sb('/rest/v1/vpcl_results?fixture_id=in.(' + ids.join(',') + ')' +
               '&select=fixture_id,home_club,away_club,scheduled_at,competition,matchday')
          : Promise.resolve([]);
        return fxReq.then(function (fixtures) {
          var fx = {};
          (fixtures || []).forEach(function (f) { fx[f.fixture_id] = f; });
          box.hidden = false;
          var pending = (contracts || []).filter(function (c) { return c.status === 'pending'; });
          var history = (contracts || []).filter(function (c) { return c.status !== 'pending'; });
          function card(c, answerable) {
            var f = c.vpcl_callups ? fx[c.vpcl_callups.fixture_id] : null;
            return '<article class="step" style="margin-bottom:10px">' +
              '<p style="margin:0"><b class="notranslate">' + esc(c.ea_id) + '</b> · ' +
              '<b class="notranslate">' + esc(c.club) + '</b> contract · ' +
              esc(c.squad_role === 'starter' ? 'Starter' : 'Substitute') + ' · ' + esc(c.position) +
              (c.vpcl_callups ? ' · formation ' + esc(c.vpcl_callups.formation) : '') + '</p>' +
              '<p class="note" style="margin:4px 0 0">' +
              (f ? '<span class="notranslate">' + esc(f.home_club) + '</span> vs ' +
                   '<span class="notranslate">' + esc(f.away_club) + '</span> · ' +
                   esc(f.competition) + (f.matchday ? ' · ' + esc(f.matchday) : '') +
                   ' · ' + esc(when(f.scheduled_at)) + ' (Madrid)' : 'Match to be confirmed') +
              '<br>' + esc(statusLabel(c.status)) +
              (c.vpcl_callups && c.vpcl_callups.closes_at
                ? ' · Call-up closes ' + esc(when(c.vpcl_callups.closes_at)) + ' (Madrid)'
                : '') + '</p>' +
              (answerable
                ? '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">' +
                  '<button class="btn small" type="button" data-contract-accept="' + esc(c.id) +
                  '">Accept contract</button>' +
                  '<button class="btn ghost small" type="button" data-contract-reject="' + esc(c.id) +
                  '">Reject</button></div>'
                : '') +
              '</article>';
          }
          box.innerHTML =
            '<p class="eyebrow">Match contracts</p><h2>Your call-ups</h2>' +
            '<p class="note">When your manager calls you up for a VPCL match, the contract ' +
            'appears here. Accept it to confirm you will play in that position; reject it if ' +
            'you cannot play, so your manager can call someone else before the call-up closes ' +
            '(30 minutes before kickoff). Only you see your contracts.</p>' +
            (pending.length
              ? '<h3>Waiting for your answer (' + pending.length + ')</h3>' +
                pending.map(function (c) { return card(c, true); }).join('')
              : '<p class="note">No contract is waiting for your answer right now.</p>') +
            (history.length
              ? '<h3>History</h3>' + history.map(function (c) { return card(c, false); }).join('')
              : '') +
            '<p class="note" data-contract-msg role="status"></p>';
          box.querySelectorAll('[data-contract-accept],[data-contract-reject]').forEach(function (btn) {
            btn.addEventListener('click', function () {
              var accept = btn.hasAttribute('data-contract-accept');
              var id = accept ? btn.dataset.contractAccept : btn.dataset.contractReject;
              btn.disabled = true;
              sb('/rest/v1/vpcl_callup_contracts?id=eq.' + encodeURIComponent(id), {
                method: 'PATCH', headers: { Prefer: 'return=representation' },
                body: JSON.stringify({
                  status: accept ? 'accepted' : 'rejected',
                  responded_at: new Date().toISOString()
                })
              }).then(function (rows) {
                if (!rows || !rows.length) throw new Error('the contract was not updated');
                renderPlayerContracts();
              }).catch(function (e) {
                btn.disabled = false;
                var m = box.querySelector('[data-contract-msg]');
                if (m) m.textContent = 'Could not save your answer: ' + e.message;
              });
            });
          });
        });
      })
      .catch(function (e) {
        if (notActive(e)) { box.hidden = true; return; }
        box.hidden = false;
        box.innerHTML = '<p class="eyebrow">Match contracts</p><h2>Your call-ups</h2>' +
          '<p class="note">Contracts could not be loaded (' + esc(e.message) + ').</p>';
      });
  }

  /* ---------------- manager: send call-up ---------------- */
  var mgr = { fixtures: [], squad: [], callup: null, contracts: [], fixture: null };

  function renderManagerCallups() {
    var box = document.getElementById('manager-callups');
    if (!box) return;
    if (!me || me.role !== 'Manager' || !me.club) { box.hidden = true; box.innerHTML = ''; return; }
    box.hidden = false;
    box.innerHTML = '<p class="eyebrow">Manager · Match call-up</p><h2>Send contracts for a match</h2>' +
      '<p class="note">Loading your club fixtures…</p>';
    var clubQ = encodeURIComponent(me.club);
    Promise.all([
      sb('/rest/v1/vpcl_results?or=(home_club.eq.' + clubQ + ',away_club.eq.' + clubQ + ')' +
         '&order=scheduled_at.asc&limit=30' +
         '&select=fixture_id,home_club,away_club,scheduled_at,competition,matchday,ea_match_id'),
      sb('/rest/v1/rpc/vpcl_squad_for_manager', {
        method: 'POST', body: JSON.stringify({ p_club: me.club })
      })
    ]).then(function (res) {
      var now = Date.now();
      mgr.fixtures = (res[0] || []).filter(function (f) {
        return new Date(f.scheduled_at).getTime() > now - 3 * 3600 * 1000;
      });
      mgr.squad = (res[1] || []).filter(function (p) { return !!p.profile_id; });
      if (!mgr.fixtures.length) {
        box.innerHTML = '<p class="eyebrow">Manager · Match call-up</p><h2>Send contracts for a match</h2>' +
          '<p class="note">No upcoming VPCL fixture for <span class="notranslate">' + esc(me.club) +
          '</span> yet. When the admin creates your match, you will be able to call up your ' +
          'registered players here: 11 starters by position plus substitutes, one contract ' +
          'per player. Season VII contracts only go to registered real players; player bots ' +
          'are Season II–VI history and cannot be contracted.</p>' + balanceHTML();
        return;
      }
      box.innerHTML =
        '<p class="eyebrow">Manager · Match call-up</p><h2>Send contracts for a match</h2>' +
        '<p class="note">Pick the match, the formation and your registered players, then send ' +
        'the contracts. Each player accepts or rejects in their own profile. Season VII ' +
        'contracts only go to registered real players: player bots belong to the historical ' +
        'Season II–VI squads, are not offered here and cannot be contracted. If a player ' +
        'registers with an EA ID that matches a historical bot, that bot is replaced by the ' +
        'real person and they can then receive contracts. You can change players until the ' +
        'call-up closes, ' +
        '<b>30 minutes before kickoff</b>; after that only the admin can change it. ' +
        'Only players contracted for this match may play it. The Manager role is granted only ' +
        'by the admin; a manager cannot name another manager.</p>' + balanceHTML() +
        '<label>Match <select id="callup-fixture">' +
        mgr.fixtures.map(function (f, i) {
          return '<option value="' + i + '">' + esc(f.home_club) + ' vs ' + esc(f.away_club) +
            ' · ' + esc(when(f.scheduled_at)) + (f.matchday ? ' · ' + esc(f.matchday) : '') +
            '</option>';
        }).join('') + '</select></label>' +
        '<div id="callup-editor" style="margin-top:14px"></div>';
      var sel = document.getElementById('callup-fixture');
      sel.addEventListener('change', function () { loadCallup(+sel.value); });
      loadCallup(0);
    }).catch(function (e) {
      box.innerHTML = '<p class="eyebrow">Manager · Match call-up</p><h2>Send contracts for a match</h2>' +
        '<p class="note">' + (notActive(e)
          ? 'Match call-ups are being activated in the database. Try again after reloading.'
          : 'Call-ups could not be loaded (' + esc(e.message) + ').') + '</p>';
    });
  }

  function loadCallup(index) {
    var host = document.getElementById('callup-editor');
    if (!host) return;
    mgr.fixture = mgr.fixtures[index];
    mgr.callup = null; mgr.contracts = [];
    host.innerHTML = '<p class="note">Loading call-up…</p>';
    sb('/rest/v1/vpcl_callups?fixture_id=eq.' + encodeURIComponent(mgr.fixture.fixture_id) +
       '&club=eq.' + encodeURIComponent(me.club) +
       '&select=id,fixture_id,club,formation,status,closes_at,sent_at')
      .then(function (rows) {
        mgr.callup = (rows && rows[0]) || null;
        if (!mgr.callup) { drawEditor(); return; }
        return sb('/rest/v1/vpcl_callup_contracts?callup_id=eq.' +
          encodeURIComponent(mgr.callup.id) + '&status=neq.cancelled&order=slot.asc' +
          '&select=id,ea_id,profile_id,position,squad_role,slot,status')
          .then(function (contracts) { mgr.contracts = contracts || []; drawEditor(); });
      })
      .catch(function (e) {
        host.innerHTML = '<p class="note">Call-up could not be loaded (' + esc(e.message) + ').</p>';
      });
  }

  function drawEditor() {
    var host = document.getElementById('callup-editor');
    if (!host) return;
    var f = mgr.fixture;
    var closesAt = mgr.callup && mgr.callup.closes_at
      ? new Date(mgr.callup.closes_at)
      : new Date(new Date(f.scheduled_at).getTime() - 30 * 60 * 1000);
    var closed = Date.now() >= closesAt.getTime();
    var formation = (mgr.callup && mgr.callup.formation) || '4-3-3';
    var bySlot = {};
    mgr.contracts.forEach(function (c) { if (c.slot != null) bySlot[c.slot] = c; });
    function playerOptions(selectedEa) {
      return '<option value="">— Empty —</option>' + mgr.squad.map(function (p) {
        var label = p.ea_id;
        return '<option value="' + esc(p.ea_id) + '"' +
          (norm(p.ea_id) === norm(selectedEa) ? ' selected' : '') + '>' + esc(label) + '</option>';
      }).join('');
    }
    function pitchHTML(formationName) {
      var idx = 0;
      return FORMATIONS[formationName].map(function (row) {
        return '<div class="pitchrow">' + row.map(function (pos) {
          var i = idx++;
          var c = bySlot[i];
          return '<div class="slot"><label>' + pos + '</label>' +
            '<select data-callup-slot="' + i + '" data-pos="' + pos + '"' +
            (closed ? ' disabled' : '') + '>' +
            playerOptions(c ? c.ea_id : '') + '</select>' +
            (c ? '<span class="slot-status">' + esc(statusLabel(c.status)) + '</span>' : '') +
            '</div>';
        }).join('') + '</div>';
      }).join('');
    }
    function subsHTML() {
      var out = '';
      for (var k = 0; k < SUB_SLOTS; k++) {
        var slot = 11 + k;
        var c = bySlot[slot];
        out += '<div class="slot"><label>Substitute ' + (k + 1) + '</label>' +
          '<select data-callup-slot="' + slot + '" data-pos="SUB"' +
          (closed ? ' disabled' : '') + '>' + playerOptions(c ? c.ea_id : '') + '</select>' +
          (c ? '<span class="slot-status">' + esc(statusLabel(c.status)) + '</span>' : '') + '</div>';
      }
      return '<div class="pitchrow">' + out + '</div>';
    }
    host.innerHTML =
      '<p class="note"><b class="notranslate">' + esc(f.home_club) + '</b> vs ' +
      '<b class="notranslate">' + esc(f.away_club) + '</b> · ' + esc(when(f.scheduled_at)) +
      ' (Madrid) · Call-up closes <b>' + esc(when(closesAt.toISOString())) + '</b> (Madrid), ' +
      '30 minutes before kickoff.' +
      (closed
        ? ' <b>This call-up is closed:</b> you can no longer change it. ' +
          'Only the admin can change it now.'
        : ' You can still change players and re-send contracts.') + '</p>' +
      '<label>Formation <select id="callup-formation"' + (closed ? ' disabled' : '') + '>' +
      Object.keys(FORMATIONS).map(function (name) {
        return '<option' + (name === formation ? ' selected' : '') + '>' + name + '</option>';
      }).join('') + '</select></label>' +
      '<div class="pitch" id="callup-pitch" style="margin-top:14px">' + pitchHTML(formation) + '</div>' +
      '<h3>Substitutes</h3><div class="pitch" id="callup-subs">' + subsHTML() + '</div>' +
      '<p class="note" id="callup-status" role="status"></p>' +
      (closed ? '' : '<button class="btn small" type="button" id="callup-send">' +
        'Send contracts to these players</button>') +
      (mgr.contracts.length
        ? '<h3>Contracts sent (' + mgr.contracts.length + ')</h3>' +
          mgr.contracts.map(function (c) {
            return '<p class="note" style="margin:4px 0"><b class="notranslate">' + esc(c.ea_id) +
              '</b> · ' + esc(c.squad_role) + ' · ' + esc(c.position) + ' · ' +
              esc(statusLabel(c.status)) + '</p>';
          }).join('')
        : '<p class="note">No contracts sent for this match yet.</p>');
    function dedupe(changed) {
      host.querySelectorAll('[data-callup-slot]').forEach(function (sel) {
        if (sel !== changed && changed.value && sel.value === changed.value) sel.value = '';
      });
    }
    host.querySelectorAll('[data-callup-slot]').forEach(function (sel) {
      sel.addEventListener('change', function () { dedupe(sel); });
    });
    var formationSel = document.getElementById('callup-formation');
    if (formationSel) formationSel.addEventListener('change', function () {
      document.getElementById('callup-pitch').innerHTML = pitchHTML(formationSel.value);
      host.querySelectorAll('[data-callup-slot]').forEach(function (sel) {
        sel.addEventListener('change', function () { dedupe(sel); });
      });
    });
    var send = document.getElementById('callup-send');
    if (send) send.addEventListener('click', function () { sendContracts(send); });
  }

  function sendContracts(btn) {
    var host = document.getElementById('callup-editor');
    var status = document.getElementById('callup-status');
    function say(t) { if (status) status.textContent = t; }
    var picks = [];
    host.querySelectorAll('[data-callup-slot]').forEach(function (sel) {
      if (!sel.value) return;
      var player = mgr.squad.filter(function (p) { return norm(p.ea_id) === norm(sel.value); })[0];
      if (!player) return;
      picks.push({
        slot: +sel.dataset.callupSlot,
        position: sel.dataset.pos,
        squad_role: +sel.dataset.callupSlot < 11 ? 'starter' : 'substitute',
        player: player
      });
    });
    var starters = picks.filter(function (p) { return p.squad_role === 'starter'; }).length;
    if (!starters) { say('Pick at least your starting players before sending contracts.'); return; }
    btn.disabled = true;
    say('Sending contracts…');
    var formation = document.getElementById('callup-formation').value;
    var callupReq = mgr.callup
      ? sb('/rest/v1/vpcl_callups?id=eq.' + encodeURIComponent(mgr.callup.id), {
          method: 'PATCH', headers: { Prefer: 'return=representation' },
          body: JSON.stringify({ formation: formation, status: 'sent' })
        }).then(function (rows) { return rows[0]; })
      : sb('/rest/v1/vpcl_callups', {
          method: 'POST', headers: { Prefer: 'return=representation' },
          body: JSON.stringify({
            fixture_id: mgr.fixture.fixture_id, club: me.club,
            formation: formation, status: 'sent', sent_by: me.id
          })
        }).then(function (rows) { return rows[0]; });
    callupReq.then(function (callup) {
      mgr.callup = callup;
      var pickedEa = {};
      picks.forEach(function (p) { pickedEa[norm(p.player.ea_id)] = p; });
      var existingByEa = {};
      mgr.contracts.forEach(function (c) { existingByEa[norm(c.ea_id)] = c; });
      var jobs = [];
      // Cancel contracts of players no longer called up.
      mgr.contracts.forEach(function (c) {
        if (!pickedEa[norm(c.ea_id)]) {
          jobs.push(sb('/rest/v1/vpcl_callup_contracts?id=eq.' + encodeURIComponent(c.id), {
            method: 'PATCH', headers: { Prefer: 'return=minimal' },
            body: JSON.stringify({ status: 'cancelled' })
          }));
        }
      });
      // Send new contracts; move kept players if their slot/position changed.
      picks.forEach(function (p) {
        var existing = existingByEa[norm(p.player.ea_id)];
        if (existing) {
          if (existing.slot !== p.slot || existing.position !== p.position ||
              existing.squad_role !== p.squad_role) {
            jobs.push(sb('/rest/v1/vpcl_callup_contracts?id=eq.' +
              encodeURIComponent(existing.id), {
              method: 'PATCH', headers: { Prefer: 'return=minimal' },
              body: JSON.stringify({
                slot: p.slot, position: p.position, squad_role: p.squad_role
              })
            }));
          }
          return;
        }
        jobs.push(sb('/rest/v1/vpcl_callup_contracts', {
          method: 'POST', headers: { Prefer: 'return=minimal' },
          body: JSON.stringify({
            callup_id: callup.id, fixture_id: mgr.fixture.fixture_id, club: me.club,
            ea_id: p.player.ea_id,
            profile_id: p.player.profile_id || null,
            position: p.position, squad_role: p.squad_role, slot: p.slot,
            status: 'pending'
          })
        }));
      });
      return Promise.all(jobs);
    }).then(function () {
      say('Contracts sent. Each player accepts or rejects in their profile. ' +
          'Your balance stays at 999 match contracts; sending never uses it up.');
      loadCallup(mgr.fixtures.indexOf(mgr.fixture));
    }).catch(function (e) {
      btn.disabled = false;
      say('Contracts could not be sent: ' + e.message);
    });
  }

  /* ---------------- admin: all call-ups + improper-lineup flag ---------------- */
  function renderAdminCallups() {
    var box = document.getElementById('admin-callups');
    if (!box || !me || me.role !== 'admin') return;
    box.innerHTML = '<p class="note">Loading call-ups…</p>';
    Promise.all([
      sb('/rest/v1/vpcl_callups?order=created_at.desc&limit=60' +
         '&select=id,fixture_id,club,formation,status,closes_at,sent_at'),
      sb('/rest/v1/vpcl_callup_contracts?status=neq.cancelled&order=slot.asc&limit=1000' +
         '&select=id,callup_id,fixture_id,club,ea_id,position,squad_role,slot,status'),
      sb('/rest/v1/vpcl_results?order=scheduled_at.desc&limit=60' +
         '&select=fixture_id,home_club,away_club,home_ea_club_id,away_ea_club_id,' +
         'scheduled_at,competition,matchday,ea_match_id,home_score,away_score')
    ]).then(function (res) {
      var callups = res[0] || [], contracts = res[1] || [], fixtures = res[2] || [];
      var fx = {};
      fixtures.forEach(function (f) { fx[f.fixture_id] = f; });
      var byCallup = {};
      contracts.forEach(function (c) {
        (byCallup[c.callup_id] = byCallup[c.callup_id] || []).push(c);
      });
      // EA players for fixtures EA already reported, to flag anyone who
      // played without a contract (or after rejecting / for the other club).
      var eaFixtures = fixtures.filter(function (f) { return f.ea_match_id; });
      var eaReq = eaFixtures.length
        ? sb('/rest/v1/vpcl_ea_match_players?ea_match_id=in.(' +
             eaFixtures.map(function (f) { return encodeURIComponent(f.ea_match_id); }).join(',') +
             ')&select=ea_match_id,ea_club_id,player_name,position&limit=2000')
        : Promise.resolve([]);
      return eaReq.then(function (eaPlayers) {
        var warnings = {}; // fixture_id -> [text]
        eaFixtures.forEach(function (f) {
          var fixtureContracts = contracts.filter(function (c) {
            return c.fixture_id === f.fixture_id;
          });
          (eaPlayers || []).filter(function (p) {
            return p.ea_match_id === f.ea_match_id;
          }).forEach(function (p) {
            var playedFor = String(p.ea_club_id) === String(f.home_ea_club_id)
              ? f.home_club
              : String(p.ea_club_id) === String(f.away_ea_club_id) ? f.away_club : null;
            var contract = fixtureContracts.filter(function (c) {
              return norm(c.ea_id) === norm(p.player_name);
            })[0];
            var why = null;
            if (!contract) why = 'played with no contract for this match';
            else if (playedFor && contract.club !== playedFor) {
              why = 'has a contract with ' + contract.club + ' but played for ' + playedFor;
            } else if (contract.status === 'rejected') {
              why = 'rejected the contract but played anyway';
            }
            if (why) {
              (warnings[f.fixture_id] = warnings[f.fixture_id] || []).push(
                p.player_name + ' (' + (playedFor || 'EA club ' + p.ea_club_id) + '): ' + why);
            }
          });
        });
        if (!callups.length && !Object.keys(warnings).length) {
          box.innerHTML = '<p class="note">No manager has sent a call-up yet. When they do, ' +
            'every call-up appears here with each contract state, and any player who plays ' +
            'without a contract is flagged here for your review. Nothing is sanctioned ' +
            'automatically.</p>';
          return;
        }
        var html = '';
        Object.keys(warnings).forEach(function (fixtureId) {
          var f = fx[fixtureId];
          html += '<article class="step" style="margin-bottom:10px;border-color:#ff6b6b">' +
            '<p style="margin:0"><b>Possible improper lineup — review it yourself</b>' +
            (f ? ' · <span class="notranslate">' + esc(f.home_club) + '</span> vs ' +
                 '<span class="notranslate">' + esc(f.away_club) + '</span> · ' +
                 esc(when(f.scheduled_at)) : '') + '</p>' +
            warnings[fixtureId].map(function (w) {
              return '<p class="note" style="margin:4px 0">⚠ <span class="notranslate">' +
                esc(w) + '</span></p>';
            }).join('') +
            '<p class="note" style="margin:4px 0 0">This is only a warning from the EA ' +
            'player list versus the contracts. Check the evidence and apply the normativa ' +
            'yourself; the website never sanctions or changes a result on its own.</p></article>';
        });
        html += callups.map(function (cu) {
          var f = fx[cu.fixture_id];
          var list = byCallup[cu.id] || [];
          var counts = {};
          list.forEach(function (c) { counts[c.status] = (counts[c.status] || 0) + 1; });
          return '<article class="step" style="margin-bottom:10px">' +
            '<p style="margin:0"><b class="notranslate">' + esc(cu.club) + '</b> call-up · ' +
            esc(cu.formation) + ' · ' + esc(cu.status) +
            (f ? ' · <span class="notranslate">' + esc(f.home_club) + '</span> vs ' +
                 '<span class="notranslate">' + esc(f.away_club) + '</span> · ' +
                 esc(when(f.scheduled_at)) : '') +
            (cu.closes_at ? ' · closes ' + esc(when(cu.closes_at)) : '') + '</p>' +
            '<p class="note" style="margin:4px 0">' + list.length + ' contract(s)' +
            Object.keys(counts).map(function (st) {
              return ' · ' + counts[st] + ' ' + st;
            }).join('') + '</p>' +
            list.map(function (c) {
              return '<p class="note" style="margin:4px 0"><b class="notranslate">' +
                esc(c.ea_id) + '</b> · ' + esc(c.squad_role) + ' · ' + esc(c.position) +
                ' · ' + esc(statusLabel(c.status)) +
                ' <button class="btn ghost small" type="button" data-admin-cancel-contract="' +
                esc(c.id) + '">Cancel contract</button></p>';
            }).join('') +
            '</article>';
        }).join('');
        box.innerHTML = html +
          '<p class="note" data-admin-callup-msg role="status"></p>';
        box.querySelectorAll('[data-admin-cancel-contract]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            if (!window.confirm('Cancel this contract? The player will no longer be ' +
                'called up for this match.')) return;
            btn.disabled = true;
            sb('/rest/v1/vpcl_callup_contracts?id=eq.' +
               encodeURIComponent(btn.dataset.adminCancelContract), {
              method: 'PATCH', headers: { Prefer: 'return=representation' },
              body: JSON.stringify({ status: 'cancelled' })
            }).then(function (rows) {
              if (!rows || !rows.length) throw new Error('no contract was cancelled');
              renderAdminCallups();
            }).catch(function (e) {
              btn.disabled = false;
              var m = box.querySelector('[data-admin-callup-msg]');
              if (m) m.textContent = 'Cancel failed: ' + e.message;
            });
          });
        });
      });
    }).catch(function (e) {
      box.innerHTML = '<p class="note">' + (notActive(e)
        ? 'Match call-ups are not active in the database yet: run ' +
          'supabase/match-callups-2026-12-25.sql in Supabase first.'
        : 'Call-ups could not be loaded (' + esc(e.message) + ').') + '</p>';
    });
  }

  function init() {
    if (!session()) return;
    loadMe().then(function () {
      if (!me) return;
      renderPlayerContracts();
      renderManagerCallups();
      var panel = document.getElementById('adm-panel');
      if (panel && me.role === 'admin') {
        var check = function () { if (!panel.hidden) renderAdminCallups(); };
        new MutationObserver(check).observe(panel, { attributes: true, attributeFilter: ['hidden'] });
        check();
      }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
