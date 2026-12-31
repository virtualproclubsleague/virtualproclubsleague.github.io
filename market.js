/* VPCL Season VII squad management with a CLOSED market (Didac,
   2026-12-25): squads are 12-25 registered real players (historical
   Season II-VI bots never count and are never signable). The market
   is closed by default; only the admin opens/closes it, optionally
   with dates. While closed a manager cannot sign or release anyone
   and the server rejects it too. Signing: manager offers to a free
   registered player, the player accepts/rejects in their profile.
   Release: manager requests it, the admin authorises it, only then
   is the player free and their future match contracts cancelled.
   Players are identified by EA ID (the name in letters) everywhere
   here; the private VPCL ID is never selected or shown. All limits
   are enforced again by RLS/RPCs in Supabase
   (supabase/squad-market-2026-12-25.sql); this file only renders.
   Note: normativa v2.1 point 2.3 still says "open market" in the
   PDF; the closed market is Didac's current Season VII criterion
   on the website and does not rewrite the PDF. */
(function () {
  'use strict';
  var cfg = window.VPCL_SUPABASE || {};
  if (!cfg.url) return;
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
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
  function rpc(name, args) {
    return sb('/rest/v1/rpc/' + name, {
      method: 'POST', body: JSON.stringify(args || {})
    });
  }
  function when(iso) {
    if (!iso) return '';
    try {
      return new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Europe/Madrid', weekday: 'short', day: '2-digit', month: 'short',
        hour: '2-digit', minute: '2-digit'
      }).format(new Date(iso));
    } catch (e) { return iso; }
  }
  function notActive(e) {
    return /vpcl_market|vpcl_signing|vpcl_release|vpcl_squad|relation|schema cache|does not exist/i
      .test(e.message || '');
  }
  function activatingHTML(title) {
    return '<p class="eyebrow">Squad market</p><h2>' + esc(title) + '</h2>' +
      '<p class="note">The closed squad market is being activated on the server. ' +
      'Nothing can be signed or released until the admin finishes activating it.</p>';
  }
  var me = null;
  function loadMe() {
    var s = session();
    if (!s || !s.id) return Promise.resolve(null);
    return sb('/rest/v1/profiles?id=eq.' + encodeURIComponent(s.id) +
      '&select=id,ea_id,club,role,link_state')
      .then(function (rows) { me = (rows && rows[0]) || null; return me; })
      .catch(function () { return null; });
  }
  function marketStatus() {
    return rpc('vpcl_market_status', {}).then(function (rows) {
      return (rows && rows[0]) || { effective_open: false };
    });
  }
  function statusHTML(st) {
    var open = !!st.effective_open;
    var dates = '';
    if (st.opens_at) dates += ' Opens ' + esc(when(st.opens_at)) + ' (Madrid).';
    if (st.closes_at) dates += ' Closes ' + esc(when(st.closes_at)) + ' (Madrid).';
    return '<p class="note" style="border-left:3px solid ' + (open ? '#3ddc84' : '#ff6b6b') +
      ';padding-left:10px"><b>Market ' + (open ? 'OPEN' : 'CLOSED') + '</b> — ' +
      (open
        ? 'the admin has opened the market: managers may sign free registered players and request releases.'
        : 'signings and releases only happen when the admin opens the market. Nobody can sign or release a player right now.') +
      dates + (st.note ? ' ' + esc(st.note) : '') + '</p>';
  }
  function countHTML(n) {
    var warn = n < 12
      ? ' <b style="color:#ffb020">Below the minimum of 12 registered players.</b>'
      : (n >= 25 ? ' <b style="color:#ff6b6b">Squad full: maximum 25 reached, no more signings.</b>' : '');
    return '<p class="note"><b>Registered squad: ' + n + '/25</b> (minimum 12, maximum 25). ' +
      'Only real registered Season VII players count; historical Season II–VI bots never count.' +
      warn + '</p>';
  }
  function offerStatus(st) {
    return {
      pending: 'Waiting for the player to accept',
      accepted: 'Accepted — player joined the squad',
      rejected: 'Rejected by the player',
      cancelled: 'Cancelled',
      expired: 'Expired'
    }[st] || st;
  }
  function releaseStatus(st) {
    return {
      pending: 'Pending admin authorisation — player is NOT free yet',
      approved: 'Authorised by the admin — player is free',
      rejected: 'Rejected by the admin — player stays in the club',
      cancelled: 'Cancelled'
    }[st] || st;
  }
  function sanctionTag(w) {
    return w ? ' <span class="squadtag" style="border-color:#ffb020;color:#ffb020">' +
      'Sanction warning — admin review, no automatic sanction</span>' : '';
  }

  /* ---------------- player: signing offers + my release ---------------- */
  function renderPlayerMarket() {
    var box = document.getElementById('player-market');
    if (!box || !me) return;
    Promise.all([
      marketStatus(),
      sb('/rest/v1/vpcl_signing_offers?player_id=eq.' + encodeURIComponent(me.id) +
         '&order=created_at.desc&limit=20&select=id,club,ea_id,status,created_at,sanction_warning'),
      sb('/rest/v1/vpcl_release_requests?player_id=eq.' + encodeURIComponent(me.id) +
         '&order=requested_at.desc&limit=20&select=id,club,ea_id,status,requested_at,cancelled_contracts,sanction_warning')
    ]).then(function (res) {
      var st = res[0], offers = res[1] || [], releases = res[2] || [];
      if (!offers.length && !releases.length && me.role !== 'Player') {
        box.hidden = true; return;
      }
      box.hidden = false;
      var pending = offers.filter(function (o) { return o.status === 'pending'; });
      box.innerHTML =
        '<p class="eyebrow">Squad market</p><h2>Your signing offers and release</h2>' +
        statusHTML(st) +
        '<p class="note">A club manager can only offer to sign you while the market is open ' +
        'and only if you are free (no club, or freed by an admin-authorised release). ' +
        'You accept or reject here; nothing joins you to a club without your acceptance. ' +
        'A release requested by your manager does not free you until the admin authorises it.</p>' +
        (pending.length
          ? '<h3>Waiting for your answer (' + pending.length + ')</h3>' + pending.map(function (o) {
              return '<article class="step" style="margin-bottom:10px">' +
                '<p style="margin:0"><b class="notranslate">' + esc(o.ea_id) + '</b> · signing offer from ' +
                '<b class="notranslate">' + esc(o.club) + '</b>' + sanctionTag(o.sanction_warning) + '</p>' +
                '<p class="note" style="margin:4px 0 0">' + esc(offerStatus(o.status)) +
                ' · sent ' + esc(when(o.created_at)) + ' (Madrid)</p>' +
                '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">' +
                '<button class="btn small" type="button" data-offer-accept="' + esc(o.id) + '"' +
                (st.effective_open ? '' : ' disabled title="Market closed"') +
                '>Accept signing</button>' +
                '<button class="btn ghost small" type="button" data-offer-reject="' + esc(o.id) +
                '">Reject</button></div></article>';
            }).join('')
          : '<p class="note">No signing offer is waiting for your answer right now.</p>') +
        (offers.filter(function (o) { return o.status !== 'pending'; }).length
          ? '<h3>Offer history</h3>' + offers.filter(function (o) { return o.status !== 'pending'; })
              .map(function (o) {
                return '<p class="note"><b class="notranslate">' + esc(o.ea_id) + '</b> · ' +
                  '<span class="notranslate">' + esc(o.club) + '</span> · ' +
                  esc(offerStatus(o.status)) + ' · ' + esc(when(o.created_at)) + '</p>';
              }).join('')
          : '') +
        (releases.length
          ? '<h3>Your release</h3>' + releases.map(function (r) {
              return '<p class="note"><b class="notranslate">' + esc(r.ea_id) + '</b> · ' +
                '<span class="notranslate">' + esc(r.club) + '</span> · ' +
                esc(releaseStatus(r.status)) +
                (r.status === 'approved'
                  ? ' · ' + (r.cancelled_contracts || 0) + ' future match contract(s) cancelled'
                  : '') + sanctionTag(r.sanction_warning) + '</p>';
            }).join('')
          : '') +
        '<p class="note" data-market-msg role="status"></p>';
      box.querySelectorAll('[data-offer-accept],[data-offer-reject]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var accept = btn.hasAttribute('data-offer-accept');
          var id = accept ? btn.dataset.offerAccept : btn.dataset.offerReject;
          btn.disabled = true;
          rpc('vpcl_respond_signing', { p_offer: id, p_accept: accept })
            .then(function () { renderPlayerMarket(); renderManagerMarket(); })
            .catch(function (e) {
              btn.disabled = false;
              var m = box.querySelector('[data-market-msg]');
              if (m) m.textContent = 'Could not save your answer: ' + e.message;
            });
        });
      });
    }).catch(function (e) {
      if (notActive(e)) { box.hidden = true; return; }
      box.hidden = false;
      box.innerHTML = '<p class="eyebrow">Squad market</p><h2>Your signing offers and release</h2>' +
        '<p class="note">Market could not be loaded (' + esc(e.message) + ').</p>';
    });
  }

  /* ---------------- manager: squad, sign, release ---------------- */
  function renderManagerMarket() {
    var box = document.getElementById('manager-market');
    if (!box || !me) return;
    if (me.role !== 'Manager' || !me.club || me.link_state !== 'Approved') {
      box.hidden = true; return;
    }
    var club = me.club;
    Promise.all([
      marketStatus(),
      rpc('vpcl_market_squad', { p_club: club }),
      sb('/rest/v1/vpcl_signing_offers?club=eq.' + encodeURIComponent(club) +
         '&order=created_at.desc&limit=30&select=id,club,ea_id,status,created_at,sanction_warning'),
      sb('/rest/v1/vpcl_release_requests?club=eq.' + encodeURIComponent(club) +
         '&order=requested_at.desc&limit=30&select=id,club,ea_id,status,requested_at,cancelled_contracts,sanction_warning')
    ]).then(function (res) {
      var st = res[0], squad = res[1] || [], offers = res[2] || [], releases = res[3] || [];
      var open = !!st.effective_open;
      var pendingRelease = {};
      releases.forEach(function (r) {
        if (r.status === 'pending') pendingRelease[r.ea_id] = r;
      });
      box.hidden = false;
      box.innerHTML =
        '<p class="eyebrow">Manager · Squad market</p><h2>Sign and release players</h2>' +
        statusHTML(st) + countHTML(squad.length) +
        '<p class="note">Closed market: you can only sign or release players when the admin ' +
        'opens the market. Signing offers go only to free registered players (no club, or freed ' +
        'by an admin-authorised release) and the player must accept in their profile. ' +
        'A release you request stays pending until the admin authorises it; only then is the ' +
        'player free and their future match contracts cancelled. Historical Season II–VI bots ' +
        'are never signable and never count towards 12–25.</p>' +
        '<h3>Sign a free registered player</h3>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
        '<input id="mkt-search" autocomplete="off" placeholder="Search free players by EA ID" ' +
        'style="flex:1 1 220px;min-width:0;box-sizing:border-box;background:var(--panel2);color:#fff;' +
        'border:1px solid var(--line);border-radius:9px;padding:10px"' +
        (open && squad.length < 25 ? '' : ' disabled') + '>' +
        '<button class="btn small" type="button" id="mkt-search-btn"' +
        (open && squad.length < 25 ? '' : ' disabled') + '>Search</button></div>' +
        '<div id="mkt-free"></div>' +
        (offers.length
          ? '<h3>Signing offers sent</h3>' + offers.map(function (o) {
              return '<p class="note"><b class="notranslate">' + esc(o.ea_id) + '</b> · ' +
                esc(offerStatus(o.status)) + ' · ' + esc(when(o.created_at)) +
                sanctionTag(o.sanction_warning) +
                (o.status === 'pending'
                  ? ' <button class="btn ghost small" type="button" data-offer-cancel="' +
                    esc(o.id) + '">Cancel offer</button>' : '') + '</p>';
            }).join('')
          : '<p class="note">No signing offers sent yet.</p>') +
        '<h3>Your registered squad (' + squad.length + '/25)</h3>' +
        (squad.length
          ? '<div class="squadgrid">' + squad.map(function (p) {
              var rel = pendingRelease[p.ea_id];
              return '<div class="squadplayer"><b class="notranslate">' + esc(p.ea_id) + '</b>' +
                '<span class="squadmeta">' +
                esc((p.positions || []).join(' · ') || 'Position not set') +
                ' · ' + esc(p.member_role) + ' · ' + esc(p.link_state) + '</span>' +
                sanctionTag(p.sanction_warning) +
                (rel
                  ? '<span class="squadtag">Release pending admin authorisation</span>' +
                    '<div style="margin-top:8px"><button class="btn ghost small" type="button" ' +
                    'data-release-cancel="' + esc(rel.id) + '">Cancel release request</button></div>'
                  : '<div style="margin-top:8px"><button class="btn ghost small" type="button" ' +
                    'data-release="' + esc(p.profile_id) + '" data-ea="' + esc(p.ea_id) + '"' +
                    (open ? '' : ' disabled title="Market closed"') +
                    '>Request release</button></div>') +
                '</div>';
            }).join('') + '</div>'
          : '<p class="note">No registered players in this squad yet.</p>') +
        (releases.length
          ? '<h3>Release requests</h3>' + releases.map(function (r) {
              return '<p class="note"><b class="notranslate">' + esc(r.ea_id) + '</b> · ' +
                esc(releaseStatus(r.status)) + ' · ' + esc(when(r.requested_at)) +
                sanctionTag(r.sanction_warning) + '</p>';
            }).join('')
          : '') +
        '<p class="note" data-market-msg role="status"></p>';
      function msg(t) {
        var m = box.querySelector('[data-market-msg]');
        if (m) m.textContent = t;
      }
      var searchBtn = box.querySelector('#mkt-search-btn');
      if (searchBtn) searchBtn.addEventListener('click', function () {
        var q = (box.querySelector('#mkt-search') || {}).value || '';
        var host = box.querySelector('#mkt-free');
        host.innerHTML = '<p class="note">Searching free registered players…</p>';
        rpc('vpcl_free_players', { p_query: q }).then(function (rows) {
          rows = rows || [];
          host.innerHTML = rows.length
            ? rows.map(function (p) {
                return '<p class="note"><b class="notranslate">' + esc(p.ea_id) + '</b> · ' +
                  esc((p.positions || []).join(' · ') || 'Position not set') +
                  sanctionTag(p.sanction_warning) +
                  ' <button class="btn small" type="button" data-sign="' + esc(p.profile_id) +
                  '" data-ea="' + esc(p.ea_id) + '">Send signing offer</button></p>';
              }).join('')
            : '<p class="note">No free registered player matches that EA ID. ' +
              'A player with a club cannot be signed until an authorised release frees them.</p>';
          host.querySelectorAll('[data-sign]').forEach(function (btn) {
            btn.addEventListener('click', function () {
              btn.disabled = true;
              rpc('vpcl_offer_signing', { p_club: club, p_player: btn.dataset.sign })
                .then(function () {
                  msg('Signing offer sent to ' + btn.dataset.ea +
                      '. They must accept it in their profile.');
                  renderManagerMarket();
                })
                .catch(function (e) { btn.disabled = false; msg('Could not send offer: ' + e.message); });
            });
          });
        }).catch(function (e) { host.innerHTML = '<p class="note">' + esc(e.message) + '</p>'; });
      });
      box.querySelectorAll('[data-offer-cancel]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          btn.disabled = true;
          rpc('vpcl_cancel_signing', { p_offer: btn.dataset.offerCancel })
            .then(function () { renderManagerMarket(); })
            .catch(function (e) { btn.disabled = false; msg(e.message); });
        });
      });
      box.querySelectorAll('[data-release]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          if (!window.confirm('Request the release of ' + btn.dataset.ea +
              '? It stays pending until the admin authorises it; the player is not free yet.')) return;
          btn.disabled = true;
          rpc('vpcl_request_release', { p_club: club, p_player: btn.dataset.release })
            .then(function () {
              msg('Release requested for ' + btn.dataset.ea +
                  '. Pending admin authorisation.');
              renderManagerMarket();
            })
            .catch(function (e) { btn.disabled = false; msg('Could not request release: ' + e.message); });
        });
      });
      box.querySelectorAll('[data-release-cancel]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          btn.disabled = true;
          rpc('vpcl_cancel_release', { p_release: btn.dataset.releaseCancel })
            .then(function () { renderManagerMarket(); })
            .catch(function (e) { btn.disabled = false; msg(e.message); });
        });
      });
    }).catch(function (e) {
      box.hidden = false;
      box.innerHTML = notActive(e) ? activatingHTML('Sign and release players')
        : '<p class="eyebrow">Manager · Squad market</p><h2>Sign and release players</h2>' +
          '<p class="note">Market could not be loaded (' + esc(e.message) + ').</p>';
    });
  }

  /* ---------------- admin: open/close, decide, correct ---------------- */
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
  function localInputValue(iso) {
    if (!iso) return '';
    var p = madridParts(new Date(iso));
    return p.year + '-' + p.month + '-' + p.day + 'T' + p.hour + ':' + p.minute;
  }

  /* Writable clock (Didac, 31 Dec 2026): date + hour : minute in
     separate easy boxes, 24h Madrid. */
  function clockHTML(id, label, iso) {
    var v = localInputValue(iso);
    var date = v ? v.slice(0, 10) : '', hour = v ? v.slice(11, 13) : '',
        minute = v ? v.slice(14, 16) : '';
    return '<div><label for="' + id + '-date">' + label + '</label>' +
      '<div class="clockrow"><input id="' + id + '-date" type="date" value="' + esc(date) + '">' +
      '<input id="' + id + '-hour" class="clocknum" type="text" inputmode="numeric" ' +
      'pattern="[0-9]*" maxlength="2" value="' + esc(hour) + '" placeholder="22" ' +
      'aria-label="Hour, 0 to 23"><span class="clocksep">:</span>' +
      '<input id="' + id + '-minute" class="clocknum" type="text" inputmode="numeric" ' +
      'pattern="[0-9]*" maxlength="2" value="' + esc(minute) + '" placeholder="20" ' +
      'aria-label="Minute, 0 to 59"></div></div>';
  }
  function readClock(box, id) {
    var get = function (suffix) {
      var el = box.querySelector('#' + id + suffix);
      return el ? el.value.trim() : '';
    };
    var date = get('-date'), hour = get('-hour'), minute = get('-minute');
    if (!date && !hour && !minute) return '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{1,2}$/.test(hour) ||
        !/^\d{1,2}$/.test(minute) || +hour > 23 || +minute > 59) return null;
    var pad = function (n) { return (n < 10 ? '0' : '') + n; };
    return date + 'T' + pad(+hour) + ':' + pad(+minute);
  }
  function renderAdminMarket() {
    var box = document.getElementById('admin-market');
    if (!box || !me || me.role !== 'admin') return;
    Promise.all([
      marketStatus(),
      rpc('vpcl_admin_squad_counts', {}),
      sb('/rest/v1/vpcl_signing_offers?order=created_at.desc&limit=40' +
         '&select=id,club,ea_id,status,created_at,sanction_warning'),
      sb('/rest/v1/vpcl_release_requests?order=requested_at.desc&limit=40' +
         '&select=id,club,ea_id,status,requested_at,cancelled_contracts,sanction_warning'),
      sb('/rest/v1/vpcl_squad_movements?order=created_at.desc&limit=40' +
         '&select=movement_type,club,ea_id,from_club,to_club,actor_role,details,sanction_warning,created_at')
    ]).then(function (res) {
      var st = res[0], counts = res[1] || [], offers = res[2] || [],
          releases = res[3] || [], moves = res[4] || [];
      var pendingReleases = releases.filter(function (r) { return r.status === 'pending'; });
      box.innerHTML =
        statusHTML(st) +
        '<div class="reg" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(200px,100%),1fr));gap:10px">' +
        clockHTML('mkt-opens', 'Opens at (Madrid, optional) · hour : minute', st.opens_at) +
        clockHTML('mkt-closes', 'Closes at (Madrid, optional) · hour : minute', st.closes_at) +
        '<div><label for="mkt-note">Note for managers (optional)</label>' +
        '<input id="mkt-note" autocomplete="off" value="' + esc(st.note || '') +
        '" placeholder="e.g. Winter market"></div></div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;margin:12px 0">' +
        '<button class="btn" type="button" id="mkt-open">Open market</button>' +
        '<button class="btn ghost" type="button" id="mkt-close">Close market</button></div>' +
        '<h4>Squads by club (registered players, 12–25)</h4>' +
        (counts.length
          ? counts.map(function (c) {
              return '<p class="note"><b class="notranslate">' + esc(c.club) + '</b>: ' +
                c.players + '/25' +
                (c.players < 12 ? ' <b style="color:#ffb020">below minimum 12</b>' : '') +
                (c.players >= 25 ? ' <b style="color:#ff6b6b">full</b>' : '') + '</p>';
            }).join('')
          : '<p class="note">No club has registered squad players yet.</p>') +
        '<h4>Releases pending your authorisation (' + pendingReleases.length + ')</h4>' +
        (pendingReleases.length
          ? pendingReleases.map(function (r) {
              return '<p class="note"><b class="notranslate">' + esc(r.ea_id) + '</b> · ' +
                '<span class="notranslate">' + esc(r.club) + '</span> · requested ' +
                esc(when(r.requested_at)) + sanctionTag(r.sanction_warning) +
                ' <button class="btn small" type="button" data-rel-approve="' + esc(r.id) +
                '">Authorise release</button>' +
                ' <button class="btn ghost small" type="button" data-rel-reject="' + esc(r.id) +
                '">Reject</button></p>';
            }).join('')
          : '<p class="note">No release is waiting for your authorisation.</p>') +
        '<h4>Signing offers</h4>' +
        (offers.length
          ? offers.map(function (o) {
              return '<p class="note"><b class="notranslate">' + esc(o.ea_id) + '</b> → ' +
                '<span class="notranslate">' + esc(o.club) + '</span> · ' +
                esc(offerStatus(o.status)) + ' · ' + esc(when(o.created_at)) +
                sanctionTag(o.sanction_warning) +
                (o.status === 'pending'
                  ? ' <button class="btn ghost small" type="button" data-adm-offer-cancel="' +
                    esc(o.id) + '">Cancel</button>' : '') + '</p>';
            }).join('')
          : '<p class="note">No signing offers yet.</p>') +
        '<h4>Correct a squad move by hand (any time, market open or closed)</h4>' +
        '<div class="reg" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(200px,100%),1fr));gap:10px">' +
        '<div><label for="mkt-move-ea">Player EA ID</label>' +
        '<input id="mkt-move-ea" autocomplete="off" placeholder="EA ID exactly as registered"></div>' +
        '<div><label for="mkt-move-club">Move to club (empty = free)</label>' +
        '<input id="mkt-move-club" list="vpcl-clubs" autocomplete="off" placeholder="Club or empty"></div>' +
        '<div><label for="mkt-move-note">Reason</label>' +
        '<input id="mkt-move-note" autocomplete="off" placeholder="Why this correction"></div></div>' +
        '<div style="margin:12px 0"><button class="btn" type="button" id="mkt-move">Apply correction</button></div>' +
        '<h4>Sanction warning marker</h4>' +
        '<div class="reg" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(200px,100%),1fr));gap:10px">' +
        '<div><label for="mkt-san-ea">Player EA ID</label>' +
        '<input id="mkt-san-ea" autocomplete="off" placeholder="EA ID exactly as registered"></div>' +
        clockHTML('mkt-san-until', 'Sanctioned until (Madrid, empty = clear) · hour : minute', null) +
        '<div><label for="mkt-san-note">Note</label>' +
        '<input id="mkt-san-note" autocomplete="off" placeholder="Internal note"></div></div>' +
        '<div style="margin:12px 0"><button class="btn ghost" type="button" id="mkt-san">Save sanction marker</button></div>' +
        '<h4>Movement history</h4>' +
        (moves.length
          ? moves.map(function (m) {
              return '<p class="note">' + esc(when(m.created_at)) + ' · ' +
                esc(m.movement_type.replace(/_/g, ' ')) +
                (m.ea_id ? ' · <b class="notranslate">' + esc(m.ea_id) + '</b>' : '') +
                (m.from_club ? ' · from <span class="notranslate">' + esc(m.from_club) + '</span>' : '') +
                (m.to_club ? ' · to <span class="notranslate">' + esc(m.to_club) + '</span>' : '') +
                (m.details ? ' · ' + esc(m.details) : '') +
                sanctionTag(m.sanction_warning) + '</p>';
            }).join('')
          : '<p class="note">No market movements yet.</p>') +
        '<p class="note" data-market-msg role="status"></p>';
      function msg(t) {
        var m = box.querySelector('[data-market-msg]');
        if (m) m.textContent = t;
      }
      function setMarket(open) {
        var opens = readClock(box, 'mkt-opens');
        var closes = readClock(box, 'mkt-closes');
        if (opens === null || closes === null) {
          msg('Write the clock correctly: date, hour 0-23 and minute 0-59.');
          return;
        }
        rpc('vpcl_market_set', {
          p_open: open,
          p_opens_at: opens ? madridInputToISO(opens) : null,
          p_closes_at: closes ? madridInputToISO(closes) : null,
          p_note: (box.querySelector('#mkt-note') || {}).value || null
        }).then(function () { renderAdminMarket(); })
          .catch(function (e) { msg('Could not change the market: ' + e.message); });
      }
      box.querySelector('#mkt-open').addEventListener('click', function () { setMarket(true); });
      box.querySelector('#mkt-close').addEventListener('click', function () { setMarket(false); });
      box.querySelectorAll('[data-rel-approve],[data-rel-reject]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var approve = btn.hasAttribute('data-rel-approve');
          var id = approve ? btn.dataset.relApprove : btn.dataset.relReject;
          if (approve && !window.confirm(
            'Authorise this release? The player becomes free and their future ' +
            'pending/accepted match contracts are cancelled.')) return;
          btn.disabled = true;
          rpc('vpcl_decide_release', { p_release: id, p_approve: approve, p_note: null })
            .then(function () { renderAdminMarket(); })
            .catch(function (e) { btn.disabled = false; msg(e.message); });
        });
      });
      box.querySelectorAll('[data-adm-offer-cancel]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          btn.disabled = true;
          rpc('vpcl_cancel_signing', { p_offer: btn.dataset.admOfferCancel })
            .then(function () { renderAdminMarket(); })
            .catch(function (e) { btn.disabled = false; msg(e.message); });
        });
      });
      box.querySelector('#mkt-move').addEventListener('click', function () {
        var ea = ((box.querySelector('#mkt-move-ea') || {}).value || '').trim();
        var club = ((box.querySelector('#mkt-move-club') || {}).value || '').trim();
        if (!ea) { msg('Enter the player EA ID first.'); return; }
        if (!window.confirm('Move ' + ea + ' to ' + (club || 'free agent') +
            '? This is an admin correction and is recorded in the history.')) return;
        rpc('vpcl_admin_move_player', {
          p_ea_id: ea, p_to_club: club || null,
          p_note: (box.querySelector('#mkt-move-note') || {}).value || null
        }).then(function () { renderAdminMarket(); })
          .catch(function (e) { msg('Could not apply correction: ' + e.message); });
      });
      box.querySelector('#mkt-san').addEventListener('click', function () {
        var ea = ((box.querySelector('#mkt-san-ea') || {}).value || '').trim();
        var until = readClock(box, 'mkt-san-until');
        if (until === null) {
          msg('Write the clock correctly: date, hour 0-23 and minute 0-59, or leave it empty.');
          return;
        }
        if (!ea) { msg('Enter the player EA ID first.'); return; }
        rpc('vpcl_admin_set_sanction', {
          p_ea_id: ea,
          p_until: until ? madridInputToISO(until) : null,
          p_note: (box.querySelector('#mkt-san-note') || {}).value || null
        }).then(function () { msg('Sanction marker saved for ' + ea + '.'); })
          .catch(function (e) { msg('Could not save sanction marker: ' + e.message); });
      });
    }).catch(function (e) {
      box.innerHTML = notActive(e)
        ? '<p class="note">The closed squad market is being activated on the server: ' +
          'run supabase/squad-market-2026-12-25.sql in Supabase to enable it.</p>'
        : '<p class="note">Market could not be loaded (' + esc(e.message) + ').</p>';
    });
  }

  function renderAll() {
    loadMe().then(function () {
      if (!me) return;
      renderPlayerMarket();
      renderManagerMarket();
      renderAdminMarket();
    });
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', renderAll);
  } else {
    renderAll();
  }
  window.addEventListener('hashchange', function () {
    if (location.hash === '#profile' || location.hash === '#admin-panel') renderAll();
  });
  window.__vpclMarket = { render: renderAll };
})();
