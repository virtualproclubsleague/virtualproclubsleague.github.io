/* VPCL public player statistics by season and division (Didac,
   2026-12-25). Public lists: top scorer, top assistant, best
   goalkeeper, most MVP and best rating.

   Season VII source is the VPCL website itself: VPCL fixtures
   created on this website, results/player statistics read
   automatically from EA, and only registered real players with an
   ACCEPTED contract for that match. The public RPC returns only
   aggregates (EA ID, club, competition and totals); contracts,
   contacts and VPCL IDs never leave the server. TOTW/POTW/POTM/
   TOTS and award corrections stay admin-only in awards.js.

   Seasons I-VI: the sources already loaded on this website are
   TransferPlay club tables/matches (I-V) and EAFC Stats club
   tables/matches (VI). Neither loaded source contains reliable
   individual goals/assists/goalkeeper/MVP/rating by season and
   division, and the EA Clubs aggregates in player-bots.js are not
   Season VI division statistics, so historical lists say so
   instead of inventing or mixing competitions. */
(function () {
  'use strict';

  var SEASONS = [
    { key: 'vii', label: 'Season VII', source: 'VPCL website · EA match data',
      divisions: ['Premier', 'Championship', 'One', 'VPCL Two',
        'National League', 'Sixth Division', 'Copa VPCL'] },
    { key: 'vi', label: 'Season VI', source: 'EAFC Stats · players by team, Season VI (all players); saves top 20 from EAFC Stats Ranking',
      divisions: ['Premier', 'Championship', 'One', 'VPCL Two', 'National League', 'Supercopa VPCL'] },
    { key: 'v', label: 'Season V', source: 'TransferPlay archive loaded on this website',
      divisions: ['Premier', 'Championship', 'One', 'Copa VPCL'] },
    { key: 'iv', label: 'Season IV', source: 'TransferPlay archive loaded on this website',
      divisions: ['Premier', 'Championship', 'Copa VPCL'] },
    { key: 'iii', label: 'Season III', source: 'TransferPlay archive loaded on this website',
      divisions: ['Premier', 'Championship', 'Copa VPCL'] },
    { key: 'ii', label: 'Season II', source: 'TransferPlay archive loaded on this website',
      divisions: ['Premier', 'Championship', 'Copa VPCL'] },
    { key: 'i', label: 'Season I', source: 'TransferPlay archive loaded on this website',
      divisions: ['Premier', 'Copa VPCL'] }
  ];

  function num(x) { var n = Number(x); return isFinite(n) ? n : 0; }
  function canonicalCompetition(name) {
    var n = String(name || '').trim();
    var low = n.toLowerCase();
    if (low === 'two' || low === 'vpcl two' || low === '4th division') return 'VPCL Two';
    if (low === 'national' || low === 'national league') return 'National League';
    if (/^(6th|sixth|sexta)/.test(low)) return 'Sixth Division';
    if (/^copa/.test(low)) return 'Copa VPCL';
    return n;
  }
  function ratingMinimum(rows) {
    var matchdays = 0;
    (rows || []).forEach(function (r) {
      matchdays = Math.max(matchdays, num(r.competition_matchdays));
    });
    return Math.max(1, Math.ceil(matchdays / 3));
  }
  function byEa(a, b) {
    return String(a.ea_id).localeCompare(String(b.ea_id)) ||
      String(a.club || '').localeCompare(String(b.club || ''));
  }
  function leaders(rows) {
    var list = (rows || []).slice();
    var min = ratingMinimum(list);
    function top(filter, compare) {
      return list.filter(filter).sort(compare).slice(0, 10);
    }
    return {
      ratingMinimum: min,
      scorer: top(function () { return true; }, function (a, b) {
        return num(b.goals) - num(a.goals) ||
          num(b.assists) - num(a.assists) ||
          num(b.avg_rating) - num(a.avg_rating) || byEa(a, b);
      }),
      assistant: top(function () { return true; }, function (a, b) {
        return num(b.assists) - num(a.assists) ||
          num(b.goals) - num(a.goals) ||
          num(b.avg_rating) - num(a.avg_rating) || byEa(a, b);
      }),
      goalkeeper: top(function (a) { return num(a.gk_matches) > 0; },
        function (a, b) {
          return num(b.clean_sheets) - num(a.clean_sheets) ||
            num(b.saves) - num(a.saves) ||
            num(b.avg_rating) - num(a.avg_rating) || byEa(a, b);
        }),
      mostMvp: top(function () { return true; }, function (a, b) {
        return num(b.mvps) - num(a.mvps) ||
          num(b.avg_rating) - num(a.avg_rating) || byEa(a, b);
      }),
      rating: top(function (a) { return num(a.matches) >= min; },
        function (a, b) {
          return num(b.avg_rating) - num(a.avg_rating) ||
            num(b.goals) - num(a.goals) ||
            num(b.assists) - num(a.assists) || byEa(a, b);
        })
    };
  }

  var api = { SEASONS: SEASONS, canonicalCompetition: canonicalCompetition,
    ratingMinimum: ratingMinimum, leaders: leaders };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window === 'undefined') return;
  window.VPCL_PLAYER_STATS = api;

  var cfg = window.VPCL_SUPABASE || {};
  function isAdmin() { return window.VPCL_IS_ADMIN === true; }
  function visibleSeasons() {
    /* Season VII hidden for everyone until divisions are closed (Didac, 31 Dec 2026). */
    return SEASONS.filter(function (x) { return x.key !== 'vii'; });
  }
  var state = { season: 'vi', division: 'Premier', rows: null, error: null, viRows: null, viRankings: null, viLoading: false };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function crest(club) {
    return window.crestImg ? window.crestImg(club) : '';
  }
  function season() {
    return visibleSeasons().filter(function (s) { return s.key === state.season; })[0] ||
      visibleSeasons()[0];
  }
  function divisionsFor(s) {
    var out = s.divisions.slice();
    if (s.key === 'vii' && state.rows) {
      state.rows.forEach(function (r) {
        var c = canonicalCompetition(r.competition);
        if (c && out.indexOf(c) < 0) out.push(c);
      });
    }
    return out;
  }
  function fromHash() {
    var parts = String(location.hash || '').replace(/^#/, '').split('/');
    if (parts[0] !== 'player-stats') return;
    if (parts[1] && visibleSeasons().some(function (s) { return s.key === parts[1]; })) {
      state.season = parts[1];
    } else if (parts[1] === 'vii') {
      state.season = 'vi';
    }
    if (parts[2]) {
      var wanted = decodeURIComponent(parts.slice(2).join('/')).toLowerCase();
      var found = divisionsFor(season()).filter(function (d) {
        return d.toLowerCase() === wanted ||
          d.toLowerCase().replace(/[^a-z0-9]+/g, '-') === wanted;
      })[0];
      if (found) state.division = found;
    }
  }
  function loadVi() {
    if (state.viRows !== null || state.viLoading) return;
    state.viLoading = true;
    var sc = document.createElement('script');
    sc.src = 'season-vi-eafcstats-data.js?v=20261225-drakotitans-vi';
    var settled = false;
    function finish(rows) {
      if (settled) return;
      settled = true;
      state.viRows = rows; state.viLoading = false; render();
      document.querySelectorAll('[data-vi-stats-embed]').forEach(function (el) {
        renderEmbed(el, 'vi', el.getAttribute('data-vi-stats-embed'));
      });
    }
    sc.onload = function () {
      var data = window.VPCL_SEASON_VI_EAFCSTATS || {};
      var rows = [];
      (data.competitions || []).forEach(function (c) {
        var md = 0;
        (c.matches || []).forEach(function (m) { md = Math.max(md, num(m.matchday)); });
        (c.player_rows || []).forEach(function (r) {
          var row = Object.assign({}, r);
          row.competition = c.name; row.competition_matchdays = md;
          rows.push(row);
        });
      });
      var rankings = {};
      (data.competitions || []).forEach(function (c) {
        if (c.rankings) rankings[canonicalCompetition(c.name)] = c.rankings;
      });
      state.viRankings = rankings;
      finish(rows);
    };
    sc.onerror = function () { state.viRankings = {}; finish([]); };
    setTimeout(function () { state.viRankings = state.viRankings || {}; finish([]); }, 8000);
    document.head.appendChild(sc);
    var ts = document.createElement('script');
    ts.src = 'totw-vi-data.js?v=20261226-totw-vi';
    ts.onload = function () { render(); };
    document.head.appendChild(ts);
  }
  function totwHTML(division) {
    var all = window.VPCL_TOTW_VI || {};
    var weeks = all[canonicalCompetition(division)] || [];
    if (!weeks.length) return '';
    return '<section class="block" style="padding-top:8px"><h3 class="subhead">TOTW · Team of the Week · Season VI</h3>' +
      '<p class="note">Published TOTWs from EAFC Stats for this division (' + weeks.length + '). TOTS is empty in EAFC Stats; MVP has no list there.</p>' +
      weeks.map(function (w) {
        return '<p class="note"><b>' + esc(w.title) + '</b><br>' +
          w.players.map(function (n) { return '<span class="notranslate" translate="no">' + esc(n) + '</span>'; }).join(' · ') + '</p>';
      }).join('') + '</section>';
  }
  function rowsForSelection() {
    if (state.season === 'vi') {
      loadVi();
      return (state.viRows || []).filter(function (r) {
        return canonicalCompetition(r.competition) === state.division;
      });
    }
    if (state.season !== 'vii' || !state.rows) return [];
    return state.rows.filter(function (r) {
      return canonicalCompetition(r.competition) === state.division;
    });
  }
  function viLists(division) {
    if (!state.viRankings) return null;
    var r = state.viRankings[canonicalCompetition(division)];
    if (!r) return null;
    var min = canonicalCompetition(division) === 'National League' ? 6 : 9;
    var rating = (r.rating || []).slice().sort(function (a, b) {
      var ea = num(a.matches) >= min ? 0 : 1;
      var eb = num(b.matches) >= min ? 0 : 1;
      return ea - eb || num(b.avg_rating) - num(a.avg_rating) ||
        num(b.matches) - num(a.matches) || byEa(a, b);
    });
    return { scorer: r.scorer || [], assistant: r.assistant || [],
      goalkeeper: r.goalkeeper || [], mostMvp: [], rating: rating,
      ratingMinimum: min };
  }
  function valueText(kind, a) {
    if (kind === 'scorer') return num(a.goals) + ' goals';
    if (kind === 'assistant') return num(a.assists) + ' assists';
    if (kind === 'goalkeeper') {
      if (a.clean_sheets == null) return num(a.saves) + ' saves';
      return num(a.clean_sheets) + ' clean sheets' + (a.saves == null ? '' : ' · ' + num(a.saves) + ' saves');
    }
    if (kind === 'mostMvp') return num(a.mvps) + ' MVP';
    return (Math.round(num(a.avg_rating) * 100) / 100).toFixed(2) + ' rating';
  }
  function listHTML(kind, title, criteria, rows, emptyText) {
    var body;
    if (!rows.length) {
      body = '<p class="note">' + esc(emptyText) + '</p>';
    } else {
      body = '<div class="tablewrap"><table class="standings"><thead><tr>' +
        '<th>#</th><th class="l">Player (EA ID)</th><th class="l">Club</th>' +
        '<th>Value</th><th>Matches</th></tr></thead><tbody>' +
        rows.map(function (a, i) {
          return '<tr><td>' + (i + 1) + '</td>' +
            '<td class="l teamname"><a class="notranslate" translate="no" ' +
            'style="color:#fff;font-weight:800" href="#player/' +
            encodeURIComponent(a.ea_id) + '">' + esc(a.ea_id) + '</a></td>' +
            '<td class="l"><span class="tname">' + crest(a.club) +
            '<span class="notranslate" translate="no">' + esc(a.club || '') +
            '</span></span></td><td><b>' + esc(valueText(kind, a)) +
            '</b></td><td>' + num(a.matches) + '</td></tr>';
        }).join('') + '</tbody></table></div>';
    }
    return '<section class="block" style="padding-top:8px">' +
      '<h3 class="subhead">' + esc(title) + '</h3>' +
      '<p class="note">' + esc(criteria) + '</p>' + body + '</section>';
  }
  function criteriaHTML(min) {
    return '<section class="block"><h3 class="subhead">How these statistics are decided</h3>' +
      '<p class="note"><b>Season VII source: VPCL website · EA match data.</b> ' +
      'Fixtures are created on this website, results and player statistics are ' +
      'read automatically from EA, and only registered real players with an ' +
      'accepted contract for that match count. No EAFC Stats or external source ' +
      'is used for Season VII. A match without EA player stats scores nothing; ' +
      'ratings are never invented.</p>' +
      '<p class="note"><b>Top scorer:</b> goals, then assists, then average rating. ' +
      '<b>Top assistant:</b> assists, then goals, then average rating. ' +
      '<b>Best goalkeeper:</b> clean sheets as goalkeeper, then saves, then ' +
      'average rating. <b>Most MVP:</b> match MVP count, then average rating ' +
      '(each match MVP adds +2 ELO; POTS is a separate private award); ' +
      'match MVP is the highest EA rating, ties broken by EA man of the match, ' +
      'goals, assists, fewer red cards, then EA ID A–Z. <b>Best rating:</b> ' +
      'average rating with at least ' + min + ' match(es) in this division ' +
      '(one third of the matchdays played, rounded up), then goals and assists.</p>' +
      '<p class="note">Normativa v2.1, point 10 covers top scorer, top assistant ' +
      'and best goalkeeper in the league divisions and separately in Copa VPCL, ' +
      'with the competition completed, eligibility met and statistics validated. ' +
      'Season VII lists are provisional until the competition is completed. ' +
      'TOTW, POTW, POTM, TOTS and award corrections remain admin-only.</p></section>';
  }
  function render() {
    var box = document.getElementById('player-stats-app');
    if (!box) return;
    fromHash();
    var s = season();
    var divisions = divisionsFor(s);
    if (divisions.indexOf(state.division) < 0) state.division = divisions[0];
    var rows = rowsForSelection();
    var lead = leaders(rows);
    var vi = state.season === 'vi' ? viLists(state.division) : null;
    if (vi) lead = vi;
    var historical = state.season !== 'vii' && state.season !== 'vi';
    var emptyHistorical = 'No reliable individual data in the loaded source for ' +
      s.label + ' · ' + state.division + '. The source loaded on this website ' +
      'contains club tables and matches, not player goals, assists, goalkeeper, ' +
      'MVP or rating by division, so this list is not filled with estimates.';
    var emptyVii = state.error
      ? 'Season VII statistics are being activated on the VPCL website. No player ' +
        'statistics are shown until the public aggregate source answers.'
      : 'No Season VII player statistics yet for ' + state.division + '. They ' +
        'appear automatically after the first VPCL matchday with EA player stats ' +
        'and accepted contracts; none are invented.';
    var empty = historical ? emptyHistorical : (state.season === 'vi'
      ? (state.viRows === null ? 'Loading Season VI player statistics from EAFC Stats match sheets…'
        : 'No Season VI individual statistics loaded yet for ' + state.division +
          '. EAFC Stats Ranking is being imported; no rows are invented.')
      : emptyVii);

    box.innerHTML =
      '<div class="toolbar" style="display:flex;gap:12px;flex-wrap:wrap">' +
      '<label>Season <select id="ps-season">' + visibleSeasons().map(function (x) {
        return '<option value="' + x.key + '"' +
          (x.key === state.season ? ' selected' : '') + '>' + esc(x.label) +
          '</option>';
      }).join('') + '</select></label>' +
      '<label>Division / competition <select id="ps-division">' +
      divisions.map(function (d) {
        return '<option' + (d === state.division ? ' selected' : '') + '>' +
          esc(d) + '</option>';
      }).join('') + '</select></label></div>' +
      '<p class="note"><b>' + esc(s.label) + ' · ' + esc(state.division) +
      '</b>. Players are shown by EA ID; ' +
      'VPCL IDs are private and never shown here.</p>' +
      listHTML('scorer', 'Top scorer', 'Goals, then assists, then average rating.',
        historical ? [] : lead.scorer, empty) +
      listHTML('assistant', 'Top assistant',
        'Assists, then goals, then average rating.',
        historical ? [] : lead.assistant, empty) +
      listHTML('goalkeeper', 'Best goalkeeper',
        state.season === 'vi' ? 'Saves (Paradas), top 20 from EAFC Stats Ranking — the ranking does not paginate, so saves are top 20 while goals, assists and rating include every player.' :
        'Clean sheets as goalkeeper, then saves, then average rating.',
        historical ? [] : lead.goalkeeper,
        state.season === 'vi' ? 'No saves data for Season VI · ' + state.division + ' in the EAFC Stats Ranking source; nothing is invented.' : empty) +
      listHTML('mostMvp', 'Most MVP', 'Match MVP count, then average rating.',
        historical ? [] : lead.mostMvp,
        state.season === 'vi' ? 'No MVP data in the EAFC Stats team export for Season VI; this list is not invented.' : empty) +
      listHTML('rating', 'Best rating',
        state.season === 'vi'
          ? 'Average rating from EAFC Stats. Players with at least ' + lead.ratingMinimum + ' matches in this division rank first; every player is still listed below.'
          : 'Average rating, minimum ' + lead.ratingMinimum +
            ' match(es) in this division, then goals and assists.',
        historical ? [] : lead.rating, empty) +
      (state.season === 'vi' ? totwHTML(state.division) : '') +
      criteriaHTML(lead.ratingMinimum);

    document.getElementById('ps-season').addEventListener('change', function () {
      state.season = this.value;
      state.division = season().divisions[0];
      location.hash = '#player-stats/' + state.season + '/' +
        encodeURIComponent(state.division);
      render();
    });
    document.getElementById('ps-division').addEventListener('change', function () {
      state.division = this.value;
      location.hash = '#player-stats/' + state.season + '/' +
        encodeURIComponent(state.division);
      render();
    });
    if (window.__vpclHydrateLogos) window.__vpclHydrateLogos();
  }

  function compactList(kind, title, rows, empty) {
    var body = rows.length ? '<div class="tablewrap"><table class="standings"><thead><tr>' +
      '<th>#</th><th class="l">Player (EA ID)</th><th class="l">Club</th><th>Value</th><th>Matches</th>' +
      '</tr></thead><tbody>' + rows.slice(0, 10).map(function (a, i) {
        return '<tr><td>' + (i + 1) + '</td><td class="l teamname">' +
          '<a class="notranslate" translate="no" style="color:#fff;font-weight:800" href="#player/' +
          encodeURIComponent(a.ea_id) + '">' + esc(a.ea_id) + '</a></td>' +
          '<td class="l"><span class="tname">' + crest(a.club) +
          '<span class="notranslate" translate="no">' + esc(a.club || '') + '</span></span></td>' +
          '<td><b>' + esc(valueText(kind, a)) + '</b></td><td>' + num(a.matches) + '</td></tr>';
      }).join('') + '</tbody></table></div>'
      : '<p class="note">' + esc(empty) + '</p>';
    return '<h3 class="subhead">' + esc(title) + '</h3>' + body;
  }
  /* Embedded beside the standings in each division view (Didac,
     2026-12-25): standings left, these individual stats right,
     matchdays below. Historical lists stay honestly empty until
     TransferPlay/EAFC Stats rows are loaded into this same place. */
  function renderEmbed(el, seasonKey, divisionName) {
    if (!el) return;
    var s = SEASONS.filter(function (x) { return x.key === seasonKey; })[0];
    if (!s) { el.innerHTML = ''; return; }
    if (s.key === 'vii') { el.innerHTML = ''; el.hidden = true; return; }
    var division = canonicalCompetition(divisionName);
    var historical = s.key !== 'vii' && s.key !== 'vi';
    if (s.key === 'vi') { el.setAttribute('data-vi-stats-embed', division); loadVi(); }
    var sourceRows = s.key === 'vi' ? state.viRows : state.rows;
    var rows = historical || !sourceRows ? [] : sourceRows.filter(function (r) {
      return canonicalCompetition(r.competition) === division;
    });
    var lead = leaders(rows);
    var viE = s.key === 'vi' ? viLists(division) : null;
    if (viE) lead = viE;
    var empty = historical
      ? 'No reliable individual data in the loaded source for ' + s.label + ' · ' +
        division + ' yet.'
      : (sourceRows === null
        ? 'Loading player statistics…'
        : (s.key === 'vi'
          ? 'No Season VI individual statistics loaded yet for ' + division +
            '. EAFC Stats Ranking is being imported; no rows are invented.'
          : 'No Season VII player statistics yet for ' + division +
            '. They appear automatically after the first VPCL matchday with EA ' +
            'player stats and accepted contracts.'));
    el.innerHTML = '<p class="eyebrow">Player statistics · ' + esc(s.label) + '</p>' +
      '<h2 class="title">Individual <em>stats</em></h2>' +
'' +
      compactList('scorer', 'Top scorer', historical ? [] : lead.scorer, empty) +
      compactList('assistant', 'Top assistant', historical ? [] : lead.assistant, empty) +
      compactList('goalkeeper', 'Best goalkeeper', historical ? [] : lead.goalkeeper,
        s.key === 'vi' ? 'No saves data in the EAFC Stats Ranking source; not invented.' : empty) +
      compactList('mostMvp', 'Most MVP', historical ? [] : lead.mostMvp,
        s.key === 'vi' ? 'No MVP data in the EAFC Stats team export; not invented.' : empty) +
      compactList('rating', 'Best rating', historical ? [] : lead.rating, empty) +
      '<p class="note"><a href="#player-stats/' + s.key + '/' +
      encodeURIComponent(division) + '">Full player statistics · ' +
      esc(division) + ' · ' + esc(s.label) + ' →</a></p>';
    if (window.__vpclHydrateLogos) window.__vpclHydrateLogos();
    if (s.key === 'vii' && state.rows === null) {
      var tries = 0;
      var timer = setInterval(function () {
        tries++;
        if (state.rows !== null || tries > 40 || !document.body.contains(el)) {
          clearInterval(timer);
          if (document.body.contains(el)) renderEmbed(el, seasonKey, divisionName);
        }
      }, 250);
    }
  }
  api.renderEmbed = renderEmbed;
  api.refreshAdminGate = function () {
    if (state.season === 'vii') state.season = 'vi';
    if (isAdmin() && state.rows === null) load();
    render();
    document.querySelectorAll('[data-player-stats-embed]').forEach(function (el) {
      el.hidden = false;
      renderEmbed(el, el.dataset.season, el.dataset.division);
    });
  };
  function load() {
    if (!isAdmin()) { state.rows = []; render(); return; }
    if (!cfg.url) { state.rows = []; render(); return; }
    fetch(cfg.url.replace(/\/$/, '') + '/rest/v1/rpc/vpcl_public_player_stats', {
      method: 'POST',
      headers: { apikey: cfg.anonKey, 'Content-Type': 'application/json' },
      body: '{}'
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) throw new Error(j.message || j.msg || ('HTTP ' + r.status));
        return j;
      });
    }).then(function (rows) {
      state.rows = rows || []; state.error = null; render();
    }).catch(function (e) {
      state.rows = []; state.error = e.message; render();
    });
  }
  window.addEventListener('hashchange', function () {
    if (/^#player-stats(\/|$)/.test(location.hash)) render();
  });
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { render(); load(); });
  } else { render(); load(); }
})();
