/* VPCL automatic awards, ADMIN ONLY (Didac, 2026-12-25): every
   award is made and managed in the admin panel (#admin) and is
   visible only to the admin role. No public awards section, menu
   or data: the RPC and corrections table only answer the admin
   in the database too. Awards: TOTW, POTW, match MVP, POTM, TOTS and
   derived leaders (top scorer, top assistant, best goalkeeper, most
   MVP), per division and Copa VPCL, from EA player ratings.

   Normativa v2.1 point 10 covers top scorer / top assistant / best
   goalkeeper of the league in the five divisions and the same three
   in Copa VPCL (validated statistics, completed competition; a prize
   is only denied/modified/annulled by an express justified VPCL
   resolution). TOTW/POTW/POTM/TOTS/MVP are VPCL sporting criteria
   approved by Didac -- the normativa does not mention them -- shown
   on the page and correctable by the admin.

   Eligibility is enforced in the database, not here: the public page
   only reads vpcl_award_player_stats(), which returns Season VII
   rows for registered real players with an ACCEPTED contract for
   that match and an EA rating. No contract / rejected / cancelled /
   historical bot / improper player can appear. Contracts stay
   private. A match without EA stats scores nothing; nothing is
   invented. Admin corrections (vpcl_award_corrections, public read,
   admin write) win over the automatic calculation and are marked
   "corrected by admin"; clearing one returns to automatic.
   Nothing is published publicly from here. */
(function () {
  'use strict';

  /* ---------- pure calculation (also used by tests) ---------- */
  var LINES = {
    GK: ['POR', 'GK', 'GOALKEEPER', '0'],
    DEF: ['LI', 'LD', 'DFC', 'LB', 'RB', 'CB', 'LWB', 'RWB', 'LCB', 'RCB',
      'LEFTBACK', 'RIGHTBACK', 'CENTREBACK', 'CENTERBACK', '1', '2', '3', '4', '5'],
    MID: ['MCD', 'MC', 'MI', 'MD', 'MCO', 'CDM', 'CM', 'LM', 'RM', 'CAM',
      'LDM', 'RDM', 'LCM', 'RCM', 'LAM', 'RAM', '6', '7', '8', '9', '10', '11', '12', '13', '14'],
    FWD: ['EI', 'ED', 'DC', 'LW', 'RW', 'ST', 'CF', 'LF', 'RF', 'LS', 'RS',
      '15', '16', '17', '18', '19', '20', '21', '22', '23', '24', '25', '26', '27']
  };
  function lineOf(pos) {
    var p = String(pos || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!p) return null;
    for (var line in LINES) if (LINES[line].indexOf(p) > -1) return line;
    if (/POR|GK|KEEPER/.test(p)) return 'GK';
    if (/DFC|DEF|BACK/.test(p)) return 'DEF';
    if (/MCD|MCO|MED|MID/.test(p)) return 'MID';
    if (/^DC$|DEL|FORW|STRIK|WING/.test(p)) return 'FWD';
    return null;
  }
  function rowLine(r) { return lineOf(r.ea_position) || lineOf(r.contract_position); }
  var POS_ALIAS = { GK: 'POR', GOALKEEPER: 'POR', LB: 'LI', LWB: 'LI',
    RB: 'LD', RWB: 'LD', CB: 'DFC', LCB: 'DFC', RCB: 'DFC',
    CDM: 'MCD', LDM: 'MCD', RDM: 'MCD', CM: 'MC', LCM: 'MC', RCM: 'MC',
    LM: 'MI', RM: 'MD', CAM: 'MCO', LAM: 'MCO', RAM: 'MCO',
    LW: 'EI', LF: 'EI', RW: 'ED', RF: 'ED', ST: 'DC', CF: 'DC',
    LS: 'DC', RS: 'DC' };
  function exactPosition(r) {
    var raw = String(r.ea_position || r.contract_position || '')
      .trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    return POS_ALIAS[raw] || raw || null;
  }
  /* Per player AND exact position: Didac's TOTW criterion is the best
     ratings over the 3 matches played in the SAME position that week.
     1 match wide + 2 in midfield does not compete as a winger. */
  function positionAggregate(rows) {
    var by = {};
    (rows || []).forEach(function (r) {
      var pos = exactPosition(r);
      if (!pos || !r.ea_id) return;
      var k = String(r.ea_id).toLowerCase() + '|' + pos;
      var a = by[k] || (by[k] = {
        ea_id: r.ea_id, vpcl_id: r.vpcl_id || null, club: r.club,
        position: pos, matches: 0, rating_sum: 0, ratings: [],
        goals: 0, assists: 0, red_cards: 0, saves: 0,
        clean_sheets: 0, gk_matches: pos === 'POR' ? 0 : 0, mvps: 0,
        last_at: ''
      });
      a.matches++; a.rating_sum += num(r.rating); a.ratings.push(num(r.rating));
      a.goals += num(r.goals); a.assists += num(r.assists);
      a.red_cards += num(r.red_cards); a.saves += num(r.saves);
      if (pos === 'POR') { a.gk_matches++; if (r.clean_sheet) a.clean_sheets++; }
      if (String(r.scheduled_at || '') >= a.last_at) {
        a.last_at = String(r.scheduled_at || ''); a.club = r.club;
      }
    });
    return Object.keys(by).map(function (k) {
      var a = by[k];
      a.avg_rating = a.matches ? a.rating_sum / a.matches : 0;
      a.main_line = lineOf(a.position);
      return a;
    });
  }
  function num(x) { var n = Number(x); return isFinite(n) ? n : 0; }

  /* Match MVP order: rating, EA man of the match, goals, assists,
     fewer red cards, EA ID A-Z. */
  function compareMatchRow(a, b) {
    return num(b.rating) - num(a.rating) ||
      (b.man_of_the_match ? 1 : 0) - (a.man_of_the_match ? 1 : 0) ||
      num(b.goals) - num(a.goals) ||
      num(b.assists) - num(a.assists) ||
      num(a.red_cards) - num(b.red_cards) ||
      String(a.ea_id).localeCompare(String(b.ea_id));
  }
  function mvpOf(rows) {
    if (!rows || !rows.length) return null;
    return rows.slice().sort(compareMatchRow)[0];
  }
  function aggregate(rows) {
    var by = {};
    (rows || []).forEach(function (r) {
      var k = String(r.ea_id || '').toLowerCase();
      if (!k) return;
      var a = by[k] || (by[k] = {
        ea_id: r.ea_id, vpcl_id: r.vpcl_id || null, club: r.club,
        matches: 0, rating_sum: 0, goals: 0, assists: 0, shots: 0,
        red_cards: 0, saves: 0, clean_sheets: 0, gk_matches: 0,
        mvps: 0, lines: {}, last_at: ''
      });
      a.matches++;
      a.rating_sum += num(r.rating);
      a.goals += num(r.goals); a.assists += num(r.assists);
      a.shots += num(r.shots); a.red_cards += num(r.red_cards);
      a.saves += num(r.saves);
      var line = rowLine(r);
      if (line) a.lines[line] = (a.lines[line] || 0) + 1;
      if (line === 'GK') {
        a.gk_matches++;
        if (r.clean_sheet) a.clean_sheets++;
      }
      if (String(r.scheduled_at || '') >= a.last_at) {
        a.last_at = String(r.scheduled_at || ''); a.club = r.club;
      }
    });
    return Object.keys(by).map(function (k) {
      var a = by[k];
      a.avg_rating = a.matches ? a.rating_sum / a.matches : 0;
      a.main_line = Object.keys(a.lines).sort(function (x, y) {
        return a.lines[y] - a.lines[x];
      })[0] || null;
      return a;
    });
  }
  /* Period order (POTW/POTM/TOTS/TOTW): average rating, goals,
     assists, fewer red cards, EA ID A-Z. */
  function compareAgg(a, b) {
    return b.avg_rating - a.avg_rating ||
      b.goals - a.goals || b.assists - a.assists ||
      a.red_cards - b.red_cards ||
      String(a.ea_id).localeCompare(String(b.ea_id));
  }
  var SLOTS = [
    { pos: 'POR', line: 'GK' },
    { pos: 'LI', line: 'DEF' }, { pos: 'DFC', line: 'DEF' },
    { pos: 'DFC', line: 'DEF' }, { pos: 'LD', line: 'DEF' },
    { pos: 'MC', line: 'MID' }, { pos: 'MCD', line: 'MID' },
    { pos: 'MC', line: 'MID' },
    { pos: 'EI', line: 'FWD' }, { pos: 'DC', line: 'FWD' },
    { pos: 'ED', line: 'FWD' }
  ];
  /* Best XI (4-3-3), Didac's exact criterion with his cascade:
     first, players who played the 3 matches of the week in that
     SAME exact position compete, ordered by the average rating of
     those 3. Only if nobody in that position has 3 do the players
     with 2 matches in that same position compete, ordered by the
     average of those 2, and the UI marks that they entered with 2
     because nobody had 3. Never down to 1 match. 1 match wide + 2
     in midfield never competes as a winger against 3 (or 2) wide.
     If nobody has even 2 in a position the slot stays empty and
     says so; the admin can correct it by hand. For TOTS the same
     exact-position rule applies with its proportional minimum and
     no cascade below it. */
  function pickTeam(rows, minMatches) {
    var need = minMatches || 3;
    var tiers = need === 3 ? [3, 2] : [need];
    var all = positionAggregate(rows).sort(compareAgg);
    var used = {};
    return SLOTS.map(function (slot, i) {
      var pick = null, tier = null;
      for (var t = 0; t < tiers.length && !pick; t++) {
        pick = all.filter(function (a) {
          return !used[a.ea_id.toLowerCase()] && a.position === slot.pos &&
            a.matches >= tiers[t] &&
            (t === 0 || a.matches < tiers[t - 1]);
        })[0] || null;
        if (pick) tier = tiers[t];
      }
      if (pick) {
        used[pick.ea_id.toLowerCase()] = 1;
        pick = Object.assign({}, pick, {
          entered_with: tier, fallback: tier < need
        });
      }
      return { slot: i, pos: slot.pos, line: slot.line, player: pick,
        filled: false, need: need, tier: tier };
    });
  }
  function potmMinimum(matchdaysInMonth) {
    if (!matchdaysInMonth) return 1;
    return Math.max(1, Math.min(4, Math.ceil(matchdaysInMonth / 2)));
  }
  function totsMinimum(matchdaysPlayed) {
    if (!matchdaysPlayed) return 1;
    return Math.max(1, Math.min(10, Math.ceil(matchdaysPlayed / 3)));
  }
  function leaders(aggs) {
    var by = function (fn) {
      return (aggs || []).slice().sort(fn)[0] || null;
    };
    var ea = function (a, b) { return String(a.ea_id).localeCompare(String(b.ea_id)); };
    return {
      scorer: by(function (a, b) {
        return b.goals - a.goals || b.assists - a.assists ||
          b.avg_rating - a.avg_rating || ea(a, b);
      }),
      assistant: by(function (a, b) {
        return b.assists - a.assists || b.goals - a.goals ||
          b.avg_rating - a.avg_rating || ea(a, b);
      }),
      goalkeeper: by(function (a, b) {
        return b.clean_sheets - a.clean_sheets || b.saves - a.saves ||
          b.avg_rating - a.avg_rating || ea(a, b);
      }) && (aggs || []).filter(function (a) { return a.gk_matches > 0; })
        .sort(function (a, b) {
          return b.clean_sheets - a.clean_sheets || b.saves - a.saves ||
            b.avg_rating - a.avg_rating || ea(a, b);
        })[0] || null,
      mostMvp: by(function (a, b) {
        return b.mvps - a.mvps || b.avg_rating - a.avg_rating || ea(a, b);
      })
    };
  }
  var api = {
    lineOf: lineOf, rowLine: rowLine, compareMatchRow: compareMatchRow,
    mvpOf: mvpOf, aggregate: aggregate, compareAgg: compareAgg,
    pickTeam: pickTeam, positionAggregate: positionAggregate,
    exactPosition: exactPosition, potmMinimum: potmMinimum,
    totsMinimum: totsMinimum, leaders: leaders, SLOTS: SLOTS
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window === 'undefined') return;
  window.VPCL_AWARDS = api;

  /* ---------- browser UI ---------- */
  var cfg = window.VPCL_SUPABASE || {};
  if (!cfg.url) return;
  var DIVISIONS = ['Premier', 'Championship', 'One', 'VPCL Two',
    'National League', 'Copa VPCL', 'Supercopa VPCL'];
  var state = { rows: null, corrections: {}, error: null,
    competition: 'Premier', matchday: '', month: '',
    xiType: 'TOTW', xiComp: 'Premier',
    xiRanges: { TOTW: { from: '', to: '' }, TOTS: { from: '', to: '' } },
    xiRangeInit: { TOTW: false, TOTS: false },
    xiMatchday: '',
    xiSel: ['', '', '', '', '', '', '', '', '', '', ''], xiFormation: '4-3-3',
    xiStatus: '', xiRegistering: false, xiDoneKey: '' };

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
    var headers = Object.assign(
      { apikey: cfg.anonKey, 'Content-Type': 'application/json' }, opts.headers || {});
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
  function slug(s) {
    return String(s || '').toLowerCase().normalize('NFD')
      .replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
  }
  function fmt(x) { return (Math.round(num(x) * 100) / 100).toFixed(2); }
  function crest(club) {
    return window.crestImg ? window.crestImg(club) : '';
  }
  function monthKey(iso) {
    try {
      var parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit'
      }).formatToParts(new Date(iso));
      var y = '', m = '';
      parts.forEach(function (p) {
        if (p.type === 'year') y = p.value;
        if (p.type === 'month') m = p.value;
      });
      return y + '-' + m;
    } catch (e) { return String(iso || '').slice(0, 7); }
  }
  function when(iso) {
    try {
      return new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Europe/Madrid', day: '2-digit', month: 'short',
        hour: '2-digit', minute: '2-digit'
      }).format(new Date(iso));
    } catch (e) { return iso; }
  }

  function load() {
    return Promise.all([
      sb('/rest/v1/rpc/vpcl_award_player_stats',
        { method: 'POST', body: '{}' }),
      sb('/rest/v1/vpcl_award_corrections?select=*').catch(function () { return []; })
    ]).then(function (res) {
      state.rows = res[0] || [];
      /* Season in play first; with no Season VII EA stats yet, the
         TOTW/TOTS selector loads the last completed season (VI). */
      if (!state.rows.length) return loadLastSeason().then(function () { return res; });
      return res;
    }).then(function (res) {
      state.corrections = {};
      (res[1] || []).forEach(function (c) { state.corrections[c.award_key] = c; });
      state.error = null;
    }).catch(function (e) {
      state.error = e.message;
      return loadLastSeason().then(function () {
        if (!window.VPCL_SEASON_VI_EAFCSTATS) state.rows = null;
        else if (!state.rows) state.rows = [];
      });
    });
  }

  /* Apply an admin correction to a computed winner. The corrected
     player keeps their real aggregated stats when they have any in
     scope; otherwise the correction is shown as the admin resolution
     it is, with no invented stats. */
  function corrected(key, computed, scopeAggs) {
    var c = state.corrections[key];
    if (!c) return computed;
    var found = (scopeAggs || []).filter(function (a) {
      return String(a.ea_id).toLowerCase() === String(c.ea_id).toLowerCase();
    })[0];
    var out = found ? Object.assign({}, found)
      : { ea_id: c.ea_id, club: c.club || '', matches: 0, goals: 0,
          assists: 0, avg_rating: null, clean_sheets: 0, saves: 0, mvps: 0 };
    if (c.club) out.club = c.club;
    out.corrected = true; out.correction_note = c.note || '';
    return out;
  }
  function playerLine(a, detail) {
    if (!a) return '<p class="note">No eligible player yet.</p>';
    return '<p style="margin:0">' + crest(a.club) +
      ' <b class="notranslate">' + esc(a.ea_id) + '</b>' +
      (a.club ? ' <span class="notranslate">(' + esc(a.club) + ')</span>' : '') +
      (a.corrected ? ' <span class="rolebadge">corrected by admin</span>' : '') +
      '</p><p class="note" style="margin:4px 0 0">' + esc(detail || '') +
      (a.corrected && a.correction_note ? ' · ' + esc(a.correction_note) : '') + '</p>';
  }
  function aggDetail(a) {
    if (!a || !a.matches) return 'Admin correction; no validated EA stats in this scope.';
    return 'Average rating ' + fmt(a.avg_rating) + ' · ' + a.matches +
      ' match(es) · ' + a.goals + ' goal(s) · ' + a.assists + ' assist(s)';
  }
  function teamHTML(team, keyPrefix, scopeAggs) {
    var rows = [[0], [1, 2, 3, 4], [5, 6, 7], [8, 9, 10]];
    var counts = {};
    var html = '<div class="aw-pitch" role="list" aria-label="Team of the week pitch">' +
      rows.map(function (row) {
        return '<div class="aw-row">' + row.map(function (i) {
          var s = team[i];
          var p = corrected(keyPrefix + ':' + s.slot, s.player, scopeAggs);
          if (p && p.club) counts[p.club] = (counts[p.club] || 0) + 1;
          return '<div class="aw-slot" role="listitem"><small>' + esc(s.pos) +
            '' + '</small>' +
            (p ? crest(p.club) + '<b class="notranslate">' + esc(p.ea_id) + '</b>' +
              '<span class="notranslate">' + esc(p.club || '') + '</span>' +
              '<span>' + (p.avg_rating != null && p.matches
                ? fmt(p.avg_rating) + ' avg · ' + p.matches + ' match(es)' +
                  (p.ratings && p.ratings.length
                    ? ' · ratings ' + p.ratings.map(fmt).join(' / ') : '')
                : 'corrected') +
              (p.fallback ? ' · entered with 2 matches: nobody had 3 in this position' : '') +
              (p.corrected ? ' · corrected by admin' : '') + '</span>'
              : '<b>Empty</b><span>' + (s.need === 3
              ? 'No player with 3 or 2 matches in this exact position'
              : 'No player with ' + s.need + ' match(es) in this exact position') +
              '</span>') +
            '</div>';
        }).join('') + '</div>';
      }).join('') + '</div>';
    var countList = Object.keys(counts).sort(function (a, b) {
      return counts[b] - counts[a] || a.localeCompare(b);
    }).map(function (club) {
      return 'x' + counts[club] + ' ---> <span class="notranslate">' + esc(club) + '</span>';
    }).join('<br>');
    if (countList) {
      html += '<p class="note" style="margin-top:10px">Players per club ' +
        '(historical TOTW format, adds up to 11):<br>' + countList + '</p>';
    }
    return html;
  }
  function criteriaHTML() {
    return '<section class="block"><h3 class="subhead">How each award is decided</h3>' +
      '<p class="note"><b>Eligibility:</b> only registered real players with an ' +
      'accepted contract for that Season VII match count. No contract, a rejected ' +
      'or cancelled contract, a historical bot (Season II–VI only) or an improper ' +
      'player can appear in any award. A match without EA player stats scores ' +
      'nothing; ratings are never invented.</p>' +
      '<p class="note"><b>Normativa v2.1, point 10</b> covers the individual prizes ' +
      'for top scorer, top assistant and best goalkeeper of the league in the five ' +
      'divisions, and the same three in Copa VPCL (Copa prizes are lower), with the ' +
      'competition completed, eligibility met and statistics validated. A prize is ' +
      'only denied, modified or annulled by an express justified VPCL resolution: ' +
      'that is the admin correction, marked “corrected by admin”.</p>' +
      '<p class="note"><b>TOTW, POTW, POTM, TOTS and match MVP</b> are VPCL sporting ' +
      'criteria approved by Didac; the normativa does not mention them. Match MVP: ' +
      'highest EA rating; ties broken by EA man of the match, goals, assists, fewer ' +
      'red cards, then EA ID A–Z. TOTW (Didac criterion): the best ratings over ' +
      'the 3 matches of the week played in the SAME position. To enter the TOTW ' +
      'in a position a player must have played the 3 matches that week in that ' +
      'exact position, ordered by the average of those 3 ratings (all 3 shown). ' +
      'Whoever played 1 match wide and 2 in midfield does not compete as a winger ' +
      'against whoever played 3 wide. Cascade (Didac): only if nobody in that ' +
      'position has 3 do the players with 2 matches in that same position compete, ' +
      'by the average of those 2, marked “entered with 2 matches: nobody had 3”. ' +
      'Never down to 1 match. If nobody has even 2, that slot says so and stays ' +
      'empty; the admin can correct it by hand. POTW: best average rating playing the 3 ' +
      'matches of the week. POTM: best average rating in the calendar month ' +
      '(Europe/Madrid) in one same position, with the proportional minimum shown ' +
      'on the page. TOTS: best XI over the season, each slot with the proportional ' +
      'minimum of matches in that exact position, shown on the page. Period ties: ' +
      'goals, assists, fewer red cards, EA ID A–Z.</p>' +
      '<p class="note"><b>Best goalkeeper</b> (normativa point 10): most clean ' +
      'sheets as goalkeeper (EA clean-sheet stat, or the opponent scoring 0 in the ' +
      'effective result), then most saves, then average rating. Top scorer: goals, ' +
      'then assists, then average rating. Top assistant: assists, then goals, then ' +
      'average rating. Most MVP: MVP count, then average rating. Season leaders are ' +
      'provisional until the competition is completed and statistics are validated.</p>' +
      '</section>';
  }

  function mondayKey(iso) {
    try {
      var d = new Date(iso);
      var parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit',
        day: '2-digit', weekday: 'short'
      }).formatToParts(d);
      var y, m, day, wd;
      parts.forEach(function (p) {
        if (p.type === 'year') y = +p.value;
        if (p.type === 'month') m = +p.value;
        if (p.type === 'day') day = +p.value;
        if (p.type === 'weekday') wd = p.value;
      });
      var idx = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(wd);
      var base = Date.UTC(y, m - 1, day) - (idx < 0 ? 0 : idx) * 864e5;
      return new Date(base).toISOString().slice(0, 10);
    } catch (e) { return String(iso || '').slice(0, 10); }
  }

  function madridDateKey(iso) {
    try {
      var parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit',
        day: '2-digit'
      }).formatToParts(new Date(iso));
      var y = '', m = '', d = '';
      parts.forEach(function (part) {
        if (part.type === 'year') y = part.value;
        if (part.type === 'month') m = part.value;
        if (part.type === 'day') d = part.value;
      });
      return y + '-' + m + '-' + d;
    } catch (e) { return String(iso || '').slice(0, 10); }
  }
  function addDaysKey(key, days) {
    var p = String(key || '').split('-').map(Number);
    if (p.length !== 3 || p.some(isNaN)) return '';
    return new Date(Date.UTC(p[0], p[1] - 1, p[2] + days))
      .toISOString().slice(0, 10);
  }
  function rangeDays(from, to) {
    var a = Date.parse(from + 'T12:00:00Z');
    var b = Date.parse(to + 'T12:00:00Z');
    return isNaN(a) || isNaN(b) ? NaN : Math.round((b - a) / 864e5) + 1;
  }

  /* ---------- TOTW / TOTS XI selector (admin) ----------
     Stats source: Season VII in play when EA rows exist; otherwise
     last completed Season VI (EAFC Stats, all players). Didac puts
     the 11; as soon as 11 different players are selected the XI is
     registered automatically in vpcl_award_registry (honours + ELO
     bonus TOTW +4 / TOTS +15). The table unique key prevents any
     double registration. A suggested XI is shown but never
     registered until Didac puts it. */
  function loadScript(src, ready) {
    return new Promise(function (resolve) {
      if (ready()) return resolve();
      var sc = document.createElement('script');
      sc.src = src; sc.onload = resolve; sc.onerror = resolve;
      document.head.appendChild(sc);
    });
  }
  function loadLastSeason() {
    return Promise.all([
      loadScript('season-vi-eafcstats-data.js?v=20261225-drakotitans-vi',
        function () { return !!window.VPCL_SEASON_VI_EAFCSTATS; }),
      loadScript('totw-vi-data.js?v=20261226-totw-vi',
        function () { return !!window.VPCL_TOTW_VI; }),
      loadScript('player-bots.js?v=20261221-bots',
        function () { return !!window.VPCL_PLAYER_BOTS; })
    ]);
  }
  function xiSeason() { return (state.rows && state.rows.length) ? 'VII' : 'VI'; }
  /* Didac (31 Dec 2026): never one single day. TOTW is a weekly
     range (from-to, max 7 days); TOTS is the season range
     (from-to). The chosen range filters the Season VII stats and
     is the registered period. */
  function xiRange() {
    var r = state.xiRanges[state.xiType];
    if (!state.xiRangeInit[state.xiType]) {
      state.xiRangeInit[state.xiType] = true;
      if (state.xiType === 'TOTW') {
        r.from = mondayKey(new Date().toISOString());
        r.to = addDaysKey(r.from, 6);
      } else if (xiSeason() === 'VII') {
        var dates = state.rows.map(function (row) {
          return madridDateKey(row.scheduled_at);
        }).filter(Boolean).sort();
        if (dates.length) { r.from = dates[0]; r.to = dates[dates.length - 1]; }
      }
    }
    return r;
  }
  function xiRangeError() {
    var r = xiRange();
    if (!r.from || !r.to) return state.xiType === 'TOTS'
      ? 'Put the season range first: from which date to which date.'
      : 'Put the week range first: from which date to which date.';
    var days = rangeDays(r.from, r.to);
    if (isNaN(days) || days < 1) return 'The end date cannot be before the start date.';
    if (state.xiType === 'TOTW' && days > 7) {
      return 'TOTW is weekly: choose a range of at most 7 days, from-to.';
    }
    return '';
  }
  function xiRangeLabel() {
    var r = xiRange();
    return r.from && r.to ? r.from + ' → ' + r.to : '';
  }
  function xiPool() {
    var comp = state.xiComp;
    if (xiSeason() === 'VII') {
      var rows = state.rows.filter(function (r) { return r.competition === comp; });
      /* Stats of the chosen range only: TOTW = that week,
         TOTS = that season range. No single-day scope. */
      if (xiRangeError()) rows = [];
      else {
        var range = xiRange();
        rows = rows.filter(function (r) {
          var day = madridDateKey(r.scheduled_at);
          return day >= range.from && day <= range.to;
        });
      }
      return aggregate(rows).map(function (a) {
        var pos = positionAggregate(rows.filter(function (r) {
          return String(r.ea_id).toLowerCase() === String(a.ea_id).toLowerCase();
        })).sort(compareAgg)[0];
        a.position = pos ? pos.position : '';
        return a;
      }).sort(compareAgg);
    }
    var data = window.VPCL_SEASON_VI_EAFCSTATS;
    var bots = {};
    (window.VPCL_PLAYER_BOTS || []).forEach(function (b) {
      bots[String(b.eaId).toLowerCase()] = b;
    });
    var out = [];
    ((data && data.competitions) || []).forEach(function (c) {
      if (c.name !== comp) return;
      (c.player_rows || []).filter(function(r){return ['los payitos fc','los payitos','cd real toledo','prime kronos','palton city'].indexOf(String(r.club||'').toLowerCase())<0;}).forEach(function (r) {
        var b = bots[String(r.ea_id).toLowerCase()];
        out.push({ ea_id: r.ea_id, club: r.club, matches: num(r.matches),
          goals: num(r.goals), assists: num(r.assists),
          avg_rating: num(r.avg_rating), saves: num(r.saves),
          position: (b && b.positions && b.positions[0]) || (window.VPCL_MAIN_POSITION ? window.VPCL_MAIN_POSITION(r.ea_id) : '') });
      });
    });
    return out.sort(compareAgg);
  }
  function xiSuggested(pool) {
    if (xiSeason() === 'VI' && state.xiType === 'TOTW') {
      var weeks = (window.VPCL_TOTW_VI || {})[state.xiComp] || [];
      if (weeks.length) return (weeks[0].players || []).slice(0, 11);
    }
    var used = {};
    return xiSlots().map(function (slot) {
      var pick = pool.filter(function (a) {
        return !used[String(a.ea_id).toLowerCase()] &&
          exactPosition({ ea_position: a.position }) === slot.pos &&
          a.matches >= (state.xiType === 'TOTS' ? 5 : 2);
      })[0] || pool.filter(function (a) {
        return !used[String(a.ea_id).toLowerCase()] &&
          lineOf(a.position) === slot.line;
      })[0] || null;
      if (pick) used[String(pick.ea_id).toLowerCase()] = 1;
      return pick ? pick.ea_id : '';
    });
  }

  /* EA FC 27 formations for the TOTW/TOTS drawing (Didac, 31 Dec 2026):
     pitch coordinates x/y in %, goalkeeper at the bottom. */
  var FORMATIONS = {
    '4-3-3': [['POR',50,92],['LI',14,74],['DFC',38,78],['DFC',62,78],['LD',86,74],['MC',30,52],['MCD',50,60],['MC',70,52],['EI',16,24],['DC',50,14],['ED',84,24]],
    '4-2-3-1': [['POR',50,92],['LI',14,74],['DFC',38,78],['DFC',62,78],['LD',86,74],['MCD',36,60],['MCD',64,60],['MI',16,38],['MCO',50,36],['MD',84,38],['DC',50,14]],
    '4-4-2': [['POR',50,92],['LI',14,74],['DFC',38,78],['DFC',62,78],['LD',86,74],['MI',14,46],['MC',38,52],['MC',62,52],['MD',86,46],['DC',36,16],['DC',64,16]],
    '4-1-2-1-2': [['POR',50,92],['LI',14,74],['DFC',38,78],['DFC',62,78],['LD',86,74],['MCD',50,62],['MC',30,48],['MC',70,48],['MCO',50,34],['DC',36,14],['DC',64,14]],
    '3-5-2': [['POR',50,92],['DFC',26,76],['DFC',50,80],['DFC',74,76],['MI',10,48],['MC',34,54],['MCD',50,62],['MC',66,54],['MD',90,48],['DC',36,16],['DC',64,16]],
    '3-4-2-1': [['POR',50,92],['DFC',26,76],['DFC',50,80],['DFC',74,76],['MI',10,50],['MC',38,56],['MC',62,56],['MD',90,50],['MCO',34,30],['MCO',66,30],['DC',50,13]],
    '5-3-2': [['POR',50,92],['LI',8,68],['DFC',30,78],['DFC',50,81],['DFC',70,78],['LD',92,68],['MC',30,50],['MCD',50,58],['MC',70,50],['DC',36,16],['DC',64,16]],
    '4-3-2-1': [['POR',50,92],['LI',14,74],['DFC',38,78],['DFC',62,78],['LD',86,74],['MC',28,54],['MCD',50,60],['MC',72,54],['MCO',34,30],['MCO',66,30],['DC',50,13]],
    '4-2-2-2': [['POR',50,92],['LI',14,74],['DFC',38,78],['DFC',62,78],['LD',86,74],['MCD',36,60],['MCD',64,60],['MCO',28,36],['MCO',72,36],['DC',36,14],['DC',64,14]],
    '3-4-3': [['POR',50,92],['DFC',26,76],['DFC',50,80],['DFC',74,76],['MI',10,50],['MC',38,56],['MC',62,56],['MD',90,50],['EI',16,22],['DC',50,13],['ED',84,22]]
  };
  function xiSlots() {
    return (FORMATIONS[state.xiFormation] || FORMATIONS['4-3-3']).map(function (f) {
      return { pos: f[0], line: lineOf(f[0]), x: f[1], y: f[2] };
    });
  }
  function xiPitchHTML(byEa) {
    var slots = xiSlots();
    return '<div class="xi-pitch" role="img" aria-label="' + esc(state.xiType) + ' ' +
      esc(state.xiFormation) + ' formation drawing">' +
      '<div class="xi-pitch-title">' + esc(state.xiType) + ' · ' + esc(state.xiComp) +
      ' · ' + esc(state.xiFormation) + '</div>' +
      slots.map(function (slot, i) {
        var ea = state.xiSel[i] || '';
        var a = byEa[String(ea).toLowerCase()];
        return '<div class="xi-player' + (ea ? ' filled' : '') + '" style="left:' + slot.x +
          '%;top:' + slot.y + '%"><span class="xi-pos">' + esc(slot.pos) + '</span>' +
          (ea ? '<b class="notranslate">' + esc(ea) + '</b><small>' + crest(a && a.club) + ' ' +
            esc((a && a.club) || '') + (a ? ' · ' + fmt(a.avg_rating) : '') + '</small>'
            : '<b>—</b><small>select below</small>') + '</div>';
      }).join('') + '</div>';
  }
  function xiPeriod() {
    var r = xiRange();
    return (state.xiType === 'TOTS' ? 'season_' : 'week_') +
      r.from + '_to_' + r.to;
  }
  function xiMaybeRegister(pool) {
    var sel = state.xiSel.filter(Boolean);
    var distinct = {};
    sel.forEach(function (x) { distinct[String(x).toLowerCase()] = 1; });
    if (sel.length !== 11 || Object.keys(distinct).length !== 11 ||
        state.xiRegistering) return;
    if (xiRangeError()) {
      state.xiStatus = xiRangeError() + ' The XI is not registered yet.';
      render();
      return;
    }
    var key = [state.xiType, xiSeason(), state.xiComp, xiPeriod()]
      .concat(sel.map(function (x) { return String(x).toLowerCase(); })).join('|');
    if (key === state.xiDoneKey) return;
    state.xiRegistering = true;
    state.xiStatus = 'Registering the XI automatically…';
    var byEa = {};
    pool.forEach(function (a) { byEa[String(a.ea_id).toLowerCase()] = a; });
    var bonus = state.xiType === 'TOTS' ? 15 : 4;
    Promise.all(sel.map(function (ea) {
      return sb('/rest/v1/vpcl_award_registry', {
        method: 'POST', headers: { Prefer: 'return=representation' },
        body: JSON.stringify({
          award_type: state.xiType, season: xiSeason(),
          competition: state.xiComp, period_key: xiPeriod(),
          matchday: state.xiMatchday ? +state.xiMatchday : null,
          award_date: xiRange().to, ea_id: ea,
          club: (byEa[String(ea).toLowerCase()] || {}).club || null,
          elo_bonus: bonus,
          note: 'XI selected in admin panel; auto-registered; ' +
            (state.xiType === 'TOTS' ? 'season range ' : 'week range ') +
            xiRangeLabel()
        })
      }).then(function () { return 'new'; })
        .catch(function (e) {
          return /duplicate|unique/i.test(e.message) ? 'already' : e.message;
        });
    })).then(function (res) {
      state.xiRegistering = false;
      var fresh = res.filter(function (x) { return x === 'new'; }).length;
      var already = res.filter(function (x) { return x === 'already'; }).length;
      var failed = res.filter(function (x) { return x !== 'new' && x !== 'already'; });
      if (!failed.length) state.xiDoneKey = key;
      state.xiStatus = failed.length
        ? 'Auto-register failed for ' + failed.length + ': ' + failed[0]
        : 'XI registered automatically: ' + fresh + ' new, ' + already +
          ' already registered. It counts in honours and ELO (+' + bonus + ' each).';
      render();
    });
  }
  function xiHTML() {
    var pool = xiPool();
    var suggested = xiSuggested(pool);
    var comps = xiSeason() === 'VII'
      ? DIVISIONS.filter(function (d) {
          return state.rows.some(function (r) { return r.competition === d; });
        })
      : ['Premier', 'Championship', 'One', 'VPCL Two', 'National League'];
    if (!comps.length) comps = DIVISIONS.slice();
    var byEa = {};
    pool.forEach(function (a) { byEa[String(a.ea_id).toLowerCase()] = a; });
    var stat = function (a) {
      return a ? fmt(a.avg_rating) + ' avg · ' + a.matches + ' match(es) · ' +
        a.goals + ' goal(s) · ' + a.assists + ' assist(s)' +
        (a.position ? ' · ' + a.position : '') : '';
    };
    return '<section class="block"><h3 class="subhead">Select your TOTW / TOTS XI</h3>' +
      '<p class="note">Stats loaded from ' +
      (xiSeason() === 'VII'
        ? '<b>Season VII, in play</b> (EA rows in the ' +
          (state.xiType === 'TOTW' ? 'week range' : 'season range') +
          ' you put below' +
          (xiRangeLabel() ? ': <b>' + esc(xiRangeLabel()) + '</b>' : '') + ').'
        : '<b>Season VI, last completed season</b> (EAFC Stats, all players), ' +
          'because Season VII has no EA stats yet. When VII matches arrive, ' +
          'this selector switches to VII automatically.') +
      ' Put your 11: <b>as soon as 11 different players are selected, the XI ' +
      'registers automatically</b> in honours and ELO (' +
      (state.xiType === 'TOTS' ? 'TOTS +15' : 'TOTW +4') +
      ' each), with no double counting. The suggested XI below is only a ' +
      'suggestion until you put it. <b>' +
      (state.xiType === 'TOTW'
        ? 'TOTW is weekly: put from which date to which date (max 7 days).'
        : 'TOTS is for the season: put from which date to which date.') +
      '</b></p>' +
      '<div class="toolbar" style="display:flex;gap:12px;flex-wrap:wrap">' +
      '<label>Award <select id="aw-xi-type">' +
      ['TOTW', 'TOTS'].map(function (t) {
        return '<option' + (t === state.xiType ? ' selected' : '') + '>' + t + '</option>';
      }).join('') + '</select></label>' +
      '<label>Division / competition <select id="aw-xi-comp">' +
      comps.map(function (d) {
        return '<option' + (d === state.xiComp ? ' selected' : '') + '>' + esc(d) + '</option>';
      }).join('') + '</select></label>' +
      '<label>' + (state.xiType === 'TOTW' ? 'Week from' : 'Season from') +
      ' <input id="aw-xi-from" type="date" value="' + esc(xiRange().from) + '"></label>' +
      '<label>' + (state.xiType === 'TOTW' ? 'Week to' : 'Season to') +
      ' <input id="aw-xi-to" type="date" value="' + esc(xiRange().to) + '"></label>' +
      '<label>Matchday (optional) <input id="aw-xi-md" type="number" min="1" max="40" value="' +
      esc(state.xiMatchday) + '" placeholder="—"></label>' +
      '<label>Formation (EA FC 27) <select id="aw-xi-formation">' +
      Object.keys(FORMATIONS).map(function (f) {
        return '<option' + (f === state.xiFormation ? ' selected' : '') + '>' + f + '</option>';
      }).join('') + '</select></label>' +
      '<button class="btn ghost small" type="button" id="aw-xi-suggested">' +
      'Put suggested XI</button></div>' + xiPitchHTML(byEa) +
      '<p class="note">Suggested XI (' + esc(state.xiComp) + '): ' +
      suggested.filter(Boolean).map(function (ea) {
        var a = byEa[String(ea).toLowerCase()];
        return '<span class="notranslate">' + esc(ea) + '</span>' +
          (a ? ' (' + stat(a) + ')' : '');
      }).join(' · ') + '</p>' +
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px">' +
      xiSlots().map(function (slot, i) {
        var cur = state.xiSel[i] || '';
        var a = byEa[String(cur).toLowerCase()];
        return '<div><label for="aw-xi-' + i + '">' + (i + 1) + '. ' + esc(slot.pos) +
          '</label><select id="aw-xi-' + i + '" data-xi-slot="' + i + '">' +
          '<option value="">— select player —</option>' +
          pool.map(function (p) {
            return '<option value="' + esc(p.ea_id) + '"' +
              (String(p.ea_id).toLowerCase() === String(cur).toLowerCase() ? ' selected' : '') +
              '>' + esc(p.ea_id) + ' · ' + esc(p.club || '') + ' · ' + stat(p) + '</option>';
          }).join('') + '</select>' +
          '<p class="note" style="margin:4px 0 0">' +
          (a ? crest(a.club) + ' ' + stat(a) : 'Stats appear here when selected.') +
          '</p></div>';
      }).join('') + '</div>' +
      '<p class="note" id="aw-xi-status" role="status">' +
      esc(xiRangeError() || state.xiStatus) + '</p>' +
      '</section>';
  }
  function bindXI() {
    var pool = xiPool();
    var onMeta = function (id, key) {
      var el = document.getElementById(id);
      if (el) el.addEventListener('change', function () {
        state[key] = el.value; state.xiSel = state.xiSel.map(function () { return ''; });
        state.xiStatus = ''; render();
      });
    };
    onMeta('aw-xi-type', 'xiType'); onMeta('aw-xi-comp', 'xiComp');
    var form = document.getElementById('aw-xi-formation');
    if (form) form.addEventListener('change', function () {
      state.xiFormation = form.value; render();
    });
    ['from', 'to'].forEach(function (which) {
      var el = document.getElementById('aw-xi-' + which);
      if (!el) return;
      el.addEventListener('change', function () {
        xiRange()[which] = el.value;
        state.xiSel = state.xiSel.map(function () { return ''; });
        state.xiStatus = '';
        render();
      });
    });
    var md = document.getElementById('aw-xi-md');
    if (md) md.addEventListener('change', function () { state.xiMatchday = md.value; });
    var sug = document.getElementById('aw-xi-suggested');
    if (sug) sug.addEventListener('click', function () {
      state.xiSel = xiSuggested(pool).concat(state.xiSel).slice(0, 11);
      render(); xiMaybeRegister(pool);
    });
    document.querySelectorAll('[data-xi-slot]').forEach(function (el) {
      el.addEventListener('change', function () {
        state.xiSel[+el.dataset.xiSlot] = el.value;
        render(); xiMaybeRegister(pool);
      });
    });
  }

  function render() {
    var box = document.getElementById('admin-awards-app');
    if (!box) return;
    if (state.rows === null || !state.rows.length) {
      box.innerHTML = xiHTML() +
        '<p class="note"><b>No Season VII EA award data yet.</b> Automatic ' +
        'awards generate when the first Season VII matchday closes with EA ' +
        'player stats and accepted contracts; until then the selector above ' +
        'uses Season VI stats. No winners are invented.</p>' + criteriaHTML();
      bindXI();
      renderAdmin();
      return;
    }
    var rows = state.rows;
    var comps = DIVISIONS.filter(function (d) {
      return rows.some(function (r) { return r.competition === d; });
    });
    rows.forEach(function (r) {
      if (comps.indexOf(r.competition) < 0) comps.push(r.competition);
    });
    if (!comps.length) comps = DIVISIONS.slice();
    if (comps.indexOf(state.competition) < 0) state.competition = comps[0];
    var compRows = rows.filter(function (r) {
      return r.competition === state.competition;
    });
    var matchdays = [];
    compRows.forEach(function (r) {
      if (r.matchday && matchdays.indexOf(r.matchday) < 0) matchdays.push(r.matchday);
    });
    matchdays.sort();
    if (matchdays.indexOf(state.matchday) < 0) {
      state.matchday = matchdays[matchdays.length - 1] || '';
    }
    var months = [];
    compRows.forEach(function (r) {
      var m = monthKey(r.scheduled_at);
      if (months.indexOf(m) < 0) months.push(m);
    });
    months.sort();
    if (months.indexOf(state.month) < 0) state.month = months[months.length - 1] || '';

    var compSlug = slug(state.competition);
    var mdRows = compRows.filter(function (r) { return r.matchday === state.matchday; });
    var mdAggs = aggregate(mdRows);
    /* TOTW/POTW week: Monday-Sunday (Europe/Madrid) containing the
       selected matchday -- the 3 league matches Mon-Wed. */
    var weekKey = mdRows.length ? mondayKey(mdRows[0].scheduled_at) : '';
    var weekRows = compRows.filter(function (r) {
      return mondayKey(r.scheduled_at) === weekKey;
    });
    var weekMatchdays = [];
    weekRows.forEach(function (r) {
      if (r.matchday && weekMatchdays.indexOf(r.matchday) < 0) {
        weekMatchdays.push(r.matchday);
      }
    });
    weekMatchdays.sort();
    var weekAggs = aggregate(weekRows);
    var monthRows = compRows.filter(function (r) {
      return monthKey(r.scheduled_at) === state.month;
    });
    var monthMatchdays = [];
    monthRows.forEach(function (r) {
      if (r.matchday && monthMatchdays.indexOf(r.matchday) < 0) {
        monthMatchdays.push(r.matchday);
      }
    });
    var potmMin = potmMinimum(monthMatchdays.length);
    var monthAggs = aggregate(monthRows);
    /* POTM: same-position principle, proportional minimum. */
    var potmPool = positionAggregate(monthRows)
      .filter(function (a) { return a.matches >= potmMin; })
      .sort(compareAgg);
    var seasonAggs = aggregate(compRows);
    /* MVP count per player over the season, for Most MVP. */
    var byFixture = {};
    compRows.forEach(function (r) {
      (byFixture[r.fixture_id] = byFixture[r.fixture_id] || []).push(r);
    });
    Object.keys(byFixture).forEach(function (fid) {
      var m = mvpOf(byFixture[fid]);
      var a = seasonAggs.filter(function (x) {
        return x.ea_id.toLowerCase() === String(m.ea_id).toLowerCase();
      })[0];
      if (a) a.mvps++;
    });
    var allMatchdays = matchdays.length;
    var totsMin = totsMinimum(allMatchdays);
    var lead = leaders(seasonAggs);
    var potw = weekAggs.filter(function (a) { return a.matches >= 3; })
      .sort(compareAgg)[0] || null;
    var potm = potmPool[0] || null;

    var fixtures = [];
    mdRows.forEach(function (r) {
      if (!fixtures.some(function (f) { return f.fixture_id === r.fixture_id; })) {
        fixtures.push(r);
      }
    });
    fixtures.sort(function (a, b) {
      return String(a.scheduled_at).localeCompare(String(b.scheduled_at));
    });

    box.innerHTML = xiHTML() +
      '<div class="toolbar" style="display:flex;gap:12px;flex-wrap:wrap">' +
      '<label>Division / competition <select id="aw-comp">' +
      comps.map(function (d) {
        return '<option' + (d === state.competition ? ' selected' : '') +
          '>' + esc(d) + '</option>';
      }).join('') + '</select></label>' +
      '<label>Matchday <select id="aw-md">' +
      (matchdays.length ? matchdays.map(function (d) {
        return '<option' + (d === state.matchday ? ' selected' : '') +
          '>' + esc(d) + '</option>';
      }).join('') : '<option value="">No matchday yet</option>') +
      '</select></label>' +
      '<label>Month <select id="aw-month">' +
      (months.length ? months.map(function (d) {
        return '<option' + (d === state.month ? ' selected' : '') +
          '>' + esc(d) + '</option>';
      }).join('') : '<option value="">No month yet</option>') +
      '</select></label></div>' +
      (!compRows.length
        ? '<p class="note"><b>No EA award data yet for ' + esc(state.competition) +
          '.</b> Awards generate automatically when the first matchday closes with ' +
          'EA player stats and accepted contracts. No winners are invented.</p>'
        : '') +
      '<section class="block"><h3 class="subhead">TOTW · Team of the Week · ' +
      esc(state.competition) + (weekMatchdays.length
        ? ' · ' + esc(weekMatchdays.join(' · ')) : '') +
      '</h3><p class="note">Didac criterion: best ratings over the 3 matches ' +
      'of the week played in the same exact position (average of the 3, all 3 ' +
      'shown). 1 match wide and 2 in midfield does not compete as a winger ' +
      'against 3 matches wide. Only if nobody in a position has 3 do players ' +
      'with 2 matches in that position compete, marked as entered with 2; never ' +
      '1 match. A position with nobody on 2 stays empty.</p>' +
      teamHTML(pickTeam(weekRows, 3),
        'totw:' + compSlug + ':' + slug(weekKey), weekAggs) +
      '<h3 class="subhead">POTW · Player of the Week</h3>' +
      '<p class="note">Best average rating playing the 3 matches of the week.' +
      (potw ? '' : ' Nobody has played 3 matches this week yet, so there is no POTW.') +
      '</p>' +
      playerLine(corrected('potw:' + compSlug + ':' + slug(weekKey),
        potw, weekAggs), aggDetail(corrected('potw:' + compSlug + ':' +
        slug(weekKey), potw, weekAggs))) + '</section>' +
      '<section class="block"><h3 class="subhead">Match MVP · ' +
      esc(state.matchday || 'matchday') + '</h3>' +
      (fixtures.length ? fixtures.map(function (f) {
        var m = mvpOf(mdRows.filter(function (r) {
          return r.fixture_id === f.fixture_id;
        }));
        var w = corrected('mvp:' + f.fixture_id, m, mdAggs);
        var detail = w && w.matches === undefined
          ? 'Rating ' + fmt(w.rating) + ' · ' + num(w.goals) + ' goal(s) · ' +
            num(w.assists) + ' assist(s)' +
            (w.man_of_the_match ? ' · EA man of the match' : '')
          : aggDetail(w);
        return '<article class="step" style="margin-bottom:10px">' +
          '<p class="note" style="margin:0 0 6px"><span class="notranslate">' +
          esc(f.home_club) + '</span> vs <span class="notranslate">' +
          esc(f.away_club) + '</span> · ' + esc(when(f.scheduled_at)) + '</p>' +
          playerLine(w, detail) + '</article>';
      }).join('') : '<p class="note">No match with EA stats in this matchday yet.</p>') +
      '</section>' +
      '<section class="block"><h3 class="subhead">POTM · Player of the Month · ' +
      esc(state.month || '') + '</h3><p class="note">Minimum ' + potmMin +
      ' match(es) in one same position this month (' + monthMatchdays.length +
      ' matchday(s) with EA stats; minimum is 4, or half the matchdays if fewer).' +
      (potm ? ' Position: ' + esc(potm.position) + '.' : ' Nobody reaches the minimum in one position yet, so there is no POTM.') + '</p>' +
      playerLine(corrected('potm:' + compSlug + ':' + state.month, potm, monthAggs),
        aggDetail(corrected('potm:' + compSlug + ':' + state.month, potm, monthAggs))) +
      '</section>' +
      '<section class="block"><h3 class="subhead">TOTS · Team of the Season · ' +
      esc(state.competition) + '</h3><p class="note">Minimum ' + totsMin +
      ' match(es) in that exact position (10, or a third of the ' + allMatchdays +
      ' matchday(s) played, whichever is smaller). Provisional until the season ends.</p>' +
      teamHTML(pickTeam(compRows, totsMin), 'tots:' + compSlug + ':vii', seasonAggs) +
      '</section>' +
      '<section class="block"><h3 class="subhead">Season leaders · ' +
      esc(state.competition) + ' · provisional</h3>' +
      '<p class="note">Normativa v2.1 point 10 individual prizes for this ' +
      (state.competition === 'Copa VPCL' ? 'cup' : 'division') +
      ', plus most MVP. Final only when the competition is completed and ' +
      'statistics are validated.</p>' +
      '<h4>Top scorer</h4>' + playerLine(
        corrected('top-scorer:' + compSlug + ':vii', lead.scorer, seasonAggs),
        (function (a) { return a && a.matches
          ? a.goals + ' goal(s) · ' + a.assists + ' assist(s) · ' +
            a.matches + ' match(es) · average rating ' + fmt(a.avg_rating)
          : aggDetail(a); })(corrected('top-scorer:' + compSlug + ':vii',
            lead.scorer, seasonAggs))) +
      '<h4>Top assistant</h4>' + playerLine(
        corrected('top-assistant:' + compSlug + ':vii', lead.assistant, seasonAggs),
        (function (a) { return a && a.matches
          ? a.assists + ' assist(s) · ' + a.goals + ' goal(s) · ' +
            a.matches + ' match(es) · average rating ' + fmt(a.avg_rating)
          : aggDetail(a); })(corrected('top-assistant:' + compSlug + ':vii',
            lead.assistant, seasonAggs))) +
      '<h4>Best goalkeeper</h4>' + playerLine(
        corrected('best-goalkeeper:' + compSlug + ':vii', lead.goalkeeper, seasonAggs),
        (function (a) { return a && a.matches
          ? a.clean_sheets + ' clean sheet(s) in ' + a.gk_matches +
            ' match(es) as goalkeeper · ' + a.saves + ' save(s) · average rating ' +
            fmt(a.avg_rating)
          : aggDetail(a); })(corrected('best-goalkeeper:' + compSlug + ':vii',
            lead.goalkeeper, seasonAggs))) +
      '<h4>Most MVP</h4>' + playerLine(
        corrected('most-mvp:' + compSlug + ':vii', lead.mostMvp, seasonAggs),
        (function (a) { return a && a.matches
          ? a.mvps + ' MVP award(s) · ' + a.matches +
            ' match(es) · average rating ' + fmt(a.avg_rating)
          : aggDetail(a); })(corrected('most-mvp:' + compSlug + ':vii',
            lead.mostMvp, seasonAggs))) +
      '</section>' + criteriaHTML();

    var bind = function (id, key) {
      var el = document.getElementById(id);
      if (el) el.addEventListener('change', function () {
        state[key] = el.value;
        if (key === 'competition') { state.matchday = ''; state.month = ''; }
        render();
      });
    };
    bind('aw-comp', 'competition'); bind('aw-md', 'matchday');
    bind('aw-month', 'month');
    bindXI();
    renderAdmin();
  }

  /* ---------- admin corrections ---------- */
  function awardKeys() {
    var keys = [];
    if (!state.rows) return keys;
    var comps = {};
    state.rows.forEach(function (r) { comps[r.competition] = 1; });
    Object.keys(comps).forEach(function (comp) {
      var cs = slug(comp);
      var mds = {}, months = {};
      state.rows.filter(function (r) { return r.competition === comp; })
        .forEach(function (r) {
          if (r.matchday) mds[r.matchday] = 1;
          months[monthKey(r.scheduled_at)] = 1;
          keys.push('mvp:' + r.fixture_id);
        });
      var weeks = {};
      state.rows.filter(function (r) { return r.competition === comp; })
        .forEach(function (r) { weeks[mondayKey(r.scheduled_at)] = 1; });
      Object.keys(weeks).forEach(function (wk) {
        keys.push('potw:' + cs + ':' + slug(wk));
        for (var i = 0; i < 11; i++) keys.push('totw:' + cs + ':' + slug(wk) + ':' + i);
      });
      Object.keys(months).forEach(function (m) {
        keys.push('potm:' + cs + ':' + m);
      });
      for (var j = 0; j < 11; j++) keys.push('tots:' + cs + ':vii:' + j);
      ['top-scorer', 'top-assistant', 'best-goalkeeper', 'most-mvp']
        .forEach(function (t) { keys.push(t + ':' + cs + ':vii'); });
    });
    return keys.filter(function (k, i) { return keys.indexOf(k) === i; }).sort();
  }
  function renderAdmin() {
    var box = document.getElementById('admin-awards');
    if (!box) return;
    var keys = awardKeys();
    var list = Object.keys(state.corrections).sort();
    box.innerHTML =
      '<p class="note">Correct any automatic award: pick its key, enter the ' +
      'EA ID that should win (and club/note), and save. The correction wins over ' +
      'the automatic calculation and is marked “corrected by admin”. ' +
      'Clear it to go back to automatic. TOTW/TOTS slots are numbered 0–10 ' +
      '(0 goalkeeper, 1–4 defence, 5–7 midfield, 8–10 attack).</p>' +
      '<form id="aw-corr-form" class="reg" style="display:grid;' +
      'grid-template-columns:1fr 1fr;gap:10px;margin-bottom:12px">' +
      '<div><label for="aw-corr-key">Award key</label>' +
      '<input id="aw-corr-key" list="aw-corr-keys" required ' +
      'placeholder="potw:premier:2027-01-18"><datalist id="aw-corr-keys">' +
      keys.map(function (k) { return '<option value="' + esc(k) + '">'; }).join('') +
      '</datalist></div>' +
      '<div><label for="aw-corr-ea">Winner EA ID</label>' +
      '<input id="aw-corr-ea" required placeholder="Exact EA ID"></div>' +
      '<div><label for="aw-corr-club">Club (optional)</label>' +
      '<input id="aw-corr-club" list="vpcl-clubs" placeholder="Club"></div>' +
      '<div><label for="aw-corr-note">Note (justification)</label>' +
      '<input id="aw-corr-note" placeholder="Why this correction"></div>' +
      '<div style="align-self:end"><button class="btn small" type="submit">' +
      'Save correction</button></div></form>' +
      '<p class="note" id="aw-corr-status" role="status"></p>' +
      (list.length ? list.map(function (k) {
        var c = state.corrections[k];
        return '<article class="step" style="margin-bottom:8px"><p style="margin:0">' +
          '<code>' + esc(k) + '</code> → <b class="notranslate">' + esc(c.ea_id) +
          '</b>' + (c.club ? ' <span class="notranslate">(' + esc(c.club) + ')</span>' : '') +
          (c.note ? ' · ' + esc(c.note) : '') +
          ' <button class="btn ghost small" type="button" data-aw-clear="' +
          esc(k) + '">Clear correction</button></p></article>';
      }).join('') : '<p class="note">No award corrections saved. ' +
        'Every award is automatic right now.</p>');
    var form = document.getElementById('aw-corr-form');
    var status = document.getElementById('aw-corr-status');
    if (form) form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var v = function (id) { return document.getElementById(id).value.trim(); };
      sb('/rest/v1/vpcl_award_corrections?on_conflict=award_key', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
        body: JSON.stringify({
          award_key: v('aw-corr-key'), ea_id: v('aw-corr-ea'),
          club: v('aw-corr-club') || null, note: v('aw-corr-note') || null,
          updated_at: new Date().toISOString()
        })
      }).then(function () {
        return load().then(function () {
          render();
          var s2 = document.getElementById('aw-corr-status');
          if (s2) s2.textContent = 'Correction saved. It now wins over the automatic award.';
        });
      }).catch(function (e) {
        if (status) status.textContent = /vpcl_award_corrections|schema cache/.test(e.message)
          ? 'Award corrections are not active in the database yet: run ' +
            'supabase/awards-2026-12-25.sql in Supabase first. (' + e.message + ')'
          : 'Save failed: ' + e.message;
      });
    });
    box.querySelectorAll('[data-aw-clear]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (!window.confirm('Clear this correction and go back to the automatic award?')) return;
        sb('/rest/v1/vpcl_award_corrections?award_key=eq.' +
           encodeURIComponent(btn.dataset.awClear),
           { method: 'DELETE', headers: { Prefer: 'return=representation' } })
          .then(function (rows) {
            if (!rows || !rows.length) {
              throw new Error('no correction was deleted (check you are signed in as admin)');
            }
            return load().then(render);
          })
          .catch(function (e) {
            if (status) status.textContent = 'Clear failed: ' + e.message;
          });
      });
    });
  }

  var started = false;
  function init() {
    /* Admin only: do not even ask the server for award data until
       the admin panel is open (server also refuses non-admins). */
    var panel = document.getElementById('adm-panel');
    if (!panel) return;
    var start = function () {
      if (panel.hidden || started) return;
      started = true;
      var box = document.getElementById('admin-awards-app');
      if (box) box.innerHTML = '<p class="note">Loading automatic awards…</p>';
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
