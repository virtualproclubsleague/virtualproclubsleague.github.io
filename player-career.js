/* Player career: rich Statistics + Journey for the signed-in profile and
   every public player/ID profile (Didac, 31 Dec 2026).

   Verified sources only:
   - Season VI individual rows + saves rankings + TOTW (EAFC Stats data
     already loaded by player-stats.js).
   - The linked historical player ID (player-bots.js): club/positions and
     its EA Clubs snapshot. That archive covers Seasons II-VI but does not
     record the exact season for each ID, so the journey says so instead
     of inventing a season.
   - Manual confirmed trajectory entries in window.VPCL_PLAYER_TRAJECTORY.
   Season VII stays hidden until divisions are closed. */
(function () {
  'use strict';
  function esc(x) {
    return String(x == null ? '' : x).replace(/[&<>\"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function norm(x) {
    return String(x || '').toLowerCase().normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  }
  function slug(x) { return norm(x).replace(/ /g, '-'); }
  function num(x) { var n = Number(x); return isFinite(n) ? n : 0; }
  function fmt(x, d) { return num(x).toFixed(d == null ? 2 : d); }
  function idSpan(x) {
    return '<span class="notranslate" translate="no">' + esc(x || '—') + '</span>';
  }
  function clubLink(club) {
    return (window.crestImg ? window.crestImg(club) : '') +
      ' <a class="notranslate" translate="no" href="#club/' + slug(club) + '"><b>' +
      esc(club || '—') + '</b></a>';
  }
  function divisionName(name) {
    var n = String(name || '').trim();
    if (/^vpcl /i.test(n)) return n;
    if (/^(premier|championship|one|two|national league)$/i.test(n)) return 'VPCL ' + n;
    return n;
  }
  function ensureStyles() {
    if (document.getElementById('vpcl-career-styles')) return;
    var st = document.createElement('style');
    st.id = 'vpcl-career-styles';
    st.textContent =
      '.career-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(118px,1fr));gap:10px;margin:14px 0}' +
      '.career-kpi{border:1px solid var(--line);border-radius:16px;padding:16px;background:linear-gradient(145deg,rgba(255,0,95,.14),rgba(255,255,255,.03));text-align:center}' +
      '.career-kpi b{display:block;font-size:32px;line-height:1;color:#fff}.career-kpi small{display:block;margin-top:7px;color:var(--dim);font:900 10px ui-monospace,Menlo,monospace;letter-spacing:.1em;text-transform:uppercase}' +
      '.career-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px;margin:14px 0}' +
      '.career-card{border:1px solid var(--line);border-radius:16px;padding:16px;background:rgba(255,255,255,.03)}' +
      '.career-card h4{margin:0 0 12px}.career-bar{margin:11px 0}.career-bar-head{display:flex;justify-content:space-between;gap:12px;font-size:13px}' +
      '.career-track{height:9px;border-radius:99px;background:rgba(255,255,255,.09);overflow:hidden;margin-top:5px}' +
      '.career-fill{height:100%;border-radius:99px;background:linear-gradient(90deg,var(--profile-accent,#ff005f),#3ddc84)}' +
      '.career-ranks{display:grid;gap:8px}.career-rank{display:flex;justify-content:space-between;gap:12px;border-bottom:1px solid var(--line);padding:8px 0}' +
      '.career-rank:last-child{border-bottom:0}.career-rank b{color:#3ddc84;white-space:nowrap}' +
      '.career-timeline{position:relative;display:grid;gap:12px;margin:16px 0;padding-left:22px}' +
      '.career-timeline:before{content:"";position:absolute;left:7px;top:8px;bottom:8px;width:2px;background:linear-gradient(var(--profile-accent,#ff005f),#3ddc84)}' +
      '.career-stop{position:relative;border:1px solid var(--line);border-radius:16px;padding:16px;background:rgba(255,255,255,.03)}' +
      '.career-stop:before{content:"";position:absolute;left:-21px;top:20px;width:12px;height:12px;border-radius:50%;background:#3ddc84;box-shadow:0 0 0 4px rgba(61,220,132,.16)}' +
      '.career-stop-head{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.career-season{color:#3ddc84;font:900 11px ui-monospace,Menlo,monospace;letter-spacing:.1em;text-transform:uppercase}' +
      '.career-stop-stats{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}.career-chip{border:1px solid var(--line);border-radius:99px;padding:5px 9px;font-size:12px;background:rgba(255,255,255,.04)}' +
      '.career-table{min-width:680px}@media(max-width:560px){.career-kpi b{font-size:26px}.career-timeline{padding-left:18px}.career-stop:before{left:-17px}}';
    document.head.appendChild(st);
  }

  var loadPromise = null;
  function loadScript(src, ready) {
    return new Promise(function (resolve) {
      if (ready()) { resolve(true); return; }
      var sc = document.createElement('script');
      var done = false;
      function finish(ok) { if (!done) { done = true; resolve(ok); } }
      sc.src = src;
      sc.onload = function () { finish(true); };
      sc.onerror = function () { finish(false); };
      setTimeout(function () { finish(ready()); }, 9000);
      document.head.appendChild(sc);
    });
  }
  function load() {
    ensureStyles();
    if (!loadPromise) {
      loadPromise = Promise.all([
        loadScript('season-vi-eafcstats-data.js?v=20261225-drakotitans-vi',
          function () { return !!window.VPCL_SEASON_VI_EAFCSTATS; }),
        loadScript('totw-vi-data.js?v=20261226-totw-vi',
          function () { return !!window.VPCL_TOTW_VI; }),
        loadScript('player-history-i-v.js?v=20261231-eafcstats-ii-premier',
          function () { return !!window.VPCL_PLAYER_HISTORY_I_V; })
      ]).then(function () { return careerData(); });
    }
    return loadPromise;
  }
  function careerData() {
    var data = window.VPCL_SEASON_VI_EAFCSTATS || {};
    var competitions = (data.competitions || []).map(function (c) {
      var matchdays = 0;
      (c.matches || []).forEach(function (m) { matchdays = Math.max(matchdays, num(m.matchday)); });
      return { name: c.name, division: divisionName(c.name), matchdays: matchdays,
        rows: (c.player_rows || []).filter(function(r){return ['los payitos fc','los payitos','cd real toledo','prime kronos','palton city'].indexOf(String(r.club||'').toLowerCase())<0;}), rankings: c.rankings || {} };
    });
    return { competitions: competitions, totw: window.VPCL_TOTW_VI || {},
      history: (window.VPCL_PLAYER_HISTORY_I_V || {}).rows || [] };
  }
  function findBot(identity) {
    identity = identity || {};
    var ea = String(identity.eaId || identity.ea_id || '').toLowerCase();
    return (window.VPCL_PLAYER_BOTS || []).filter(function (b) {
      return (identity.botId && b.botId === identity.botId) ||
        (identity.playerBotId && b.botId === identity.playerBotId) ||
        (identity.vpclId && b.vpclId === identity.vpclId) ||
        (ea && String(b.eaId || '').toLowerCase() === ea);
    })[0] || null;
  }
  function rowsFor(identity, data) {
    var bot = findBot(identity);
    var ea = String((identity && (identity.eaId || identity.ea_id)) || (bot && bot.eaId) || '').toLowerCase();
    var out = [];
    if (!ea) return out;
    data.competitions.forEach(function (c) {
      c.rows.forEach(function (r) {
        if (String(r.ea_id || '').toLowerCase() === ea) {
          out.push({ season: 'Season VI', competition: c.name, division: c.division,
            matchdays: c.matchdays, eaId: r.ea_id, club: r.club,
            matches: num(r.matches), goals: num(r.goals), assists: num(r.assists),
            rating: num(r.avg_rating) });
        }
      });
    });
    (data.history || []).forEach(function (r) {
      if (String(r.ea_id || '').toLowerCase() === ea) {
        out.push({ season: 'Season ' + r.season, seasonKey: r.season,
          competition: r.competition || '', division: divisionName(r.competition || ''),
          matchdays: 0, eaId: r.ea_id, club: r.club, matches: num(r.matches),
          goals: num(r.goals), assists: num(r.assists), rating: num(r.avg_rating),
          saves: num(r.saves), mvps: num(r.mvps), starts: num(r.starts), positions: r.positions || [],
          source: r.source || 'TransferPlay' });
      }
    });
    var order = { I: 1, II: 2, III: 3, IV: 4, V: 5 };
    return out.sort(function (a, b) {
      return (order[a.seasonKey] || 6) - (order[b.seasonKey] || 6);
    });
  }
  function rankIn(competition, ea, metric, qualifiedOnly) {
    var min = Math.max(1, Math.ceil(num(competition.matchdays) / 3));
    var rows = competition.rows.filter(function (r) {
      return !qualifiedOnly || num(r.matches) >= min;
    });
    var mine = rows.filter(function (r) {
      return String(r.ea_id || '').toLowerCase() === ea;
    })[0];
    if (!mine) return null;
    var value = num(mine[metric]);
    return { rank: 1 + rows.filter(function (r) { return num(r[metric]) > value; }).length,
      total: rows.length, value: value, minimum: min };
  }
  function savesFor(identity, data) {
    var bot = findBot(identity);
    var ea = String((identity && (identity.eaId || identity.ea_id)) || (bot && bot.eaId) || '').toLowerCase();
    var out = [];
    data.competitions.forEach(function (c) {
      ((c.rankings && c.rankings.goalkeeper) || []).filter(function(r){return ['los payitos fc','los payitos','cd real toledo','prime kronos','palton city'].indexOf(String(r.club||'').toLowerCase())<0;}).forEach(function (r, i) {
        if (String(r.ea_id || '').toLowerCase() === ea) {
          out.push({ division: c.division, club: r.club, saves: num(r.saves),
            matches: num(r.matches), rank: i + 1 });
        }
      });
    });
    return out;
  }
  function totwFor(identity, data) {
    var bot = findBot(identity);
    var ea = String((identity && (identity.eaId || identity.ea_id)) || (bot && bot.eaId) || '').toLowerCase();
    var out = [];
    Object.keys(data.totw || {}).forEach(function (division) {
      (data.totw[division] || []).forEach(function (week) {
        if ((week.players || []).some(function (n) { return String(n).toLowerCase() === ea; })) {
          out.push({ division: divisionName(division), title: week.title });
        }
      });
    });
    return out;
  }
  function aggregate(rows) {
    var matches = rows.reduce(function (a, r) { return a + r.matches; }, 0);
    var goals = rows.reduce(function (a, r) { return a + r.goals; }, 0);
    var assists = rows.reduce(function (a, r) { return a + r.assists; }, 0);
    var weighted = rows.reduce(function (a, r) { return a + r.rating * r.matches; }, 0);
    return { matches: matches, goals: goals, assists: assists,
      involvements: goals + assists,
      rating: matches ? weighted / matches : 0,
      goalsPerMatch: matches ? goals / matches : 0,
      assistsPerMatch: matches ? assists / matches : 0,
      involvementsPerMatch: matches ? (goals + assists) / matches : 0 };
  }
  function bar(label, value, max, display) {
    var pct = Math.max(0, Math.min(100, max ? (value / max) * 100 : 0));
    return '<div class="career-bar"><div class="career-bar-head"><span>' + esc(label) +
      '</span><b>' + esc(display) + '</b></div><div class="career-track">' +
      '<div class="career-fill" style="width:' + pct.toFixed(1) + '%"></div></div></div>';
  }
  function eaSnapshotHTML(bot) {
    var s = bot && bot.eaStats;
    if (!s || !num(s.gamesPlayed)) return '';
    var items = [
      ['EA Clubs matches', s.gamesPlayed], ['Goals', s.goals], ['Assists', s.assists],
      ['Average rating', s.ratingAve], ['MVP', s.manOfTheMatch], ['Win rate', num(s.winRate) + '%'],
      ['Pass success', num(s.passSuccessRate) + '%'], ['Tackle success', num(s.tackleSuccessRate) + '%'],
      ['Clean sheets', num(s.cleanSheetsDef) + num(s.cleanSheetsGK)], ['Red cards', s.redCards]
    ];
    return '<section class="career-card"><h4>Linked EA Clubs snapshot</h4>' +
      '<p class="note">Performance snapshot linked to this historical ID. It is shown separately and is not mixed into the VPCL Season VI statistics above.</p>' +
      '<div class="career-ranks">' + items.map(function (x) {
        return '<div class="career-rank"><span>' + esc(x[0]) + '</span><b>' + esc(x[1] == null ? '—' : x[1]) + '</b></div>';
      }).join('') + '</div></section>';
  }
  function statsHTML(identity, data) {
    ensureStyles();
    var bot = findBot(identity);
    var rows = rowsFor(identity, data);
    var saves = savesFor(identity, data);
    var totw = totwFor(identity, data);
    if (!rows.length) {
      return '<h3>Statistics</h3><p class="note">No individual VPCL statistics are recorded for ' +
        idSpan((identity && identity.eaId) || (bot && bot.eaId) || 'this ID') +
        ' in the verified EAFC Stats Seasons I–V / Season VI data loaded on this website. Nothing is invented: when this ID plays a recorded VPCL season, matches, goals, assists and rating will appear here by season, club and division.</p>' +
        '<div class="career-grid">' + eaSnapshotHTML(bot) + '</div>';
    }
    var total = aggregate(rows);
    var ea = String(rows[0].eaId || '').toLowerCase();
    var rankRows = [];
    rows.forEach(function (r) {
      var comp = data.competitions.filter(function (c) { return c.name === r.competition; })[0];
      if (!comp) return;
      [['Goals', 'goals', false], ['Assists', 'assists', false], ['Rating', 'avg_rating', true]]
        .forEach(function (m) {
          var rank = rankIn(comp, ea, m[1], m[2]);
          rankRows.push('<div class="career-rank"><span>' + esc(m[0]) + ' · ' +
            '<span class="notranslate" translate="no">' + esc(r.division) + '</span></span><b>' +
            (rank ? '#' + rank.rank + ' of ' + rank.total : 'Not qualified yet') + '</b></div>');
        });
    });
    saves.forEach(function (s) {
      rankRows.push('<div class="career-rank"><span>Saves · <span class="notranslate" translate="no">' +
        esc(s.division) + '</span></span><b>#' + s.rank + ' · ' + s.saves + ' saves</b></div>');
    });
    if (totw.length) {
      rankRows.push('<div class="career-rank"><span>Team of the Week appearances</span><b>' +
        totw.length + '</b></div>');
    }
    return '<h3>Statistics · VPCL career</h3>' +
      '<p class="note">Verified individual statistics for ' + idSpan(rows[0].eaId) +
      ' by season, club and division (EAFC Stats Seasons I–V squads/stats/XIs when loaded, TransferPlay clubs/standings; EAFC Stats Season VI). Rating is weighted by matches when a player appears for more than one club/division.</p>' +
      '<div class="career-kpis">' +
      [['Matches', total.matches], ['Goals', total.goals], ['Assists', total.assists],
       ['Goal involvements', total.involvements], ['Average rating', fmt(total.rating)],
       ['TOTW', totw.length]].map(function (x) {
        return '<div class="career-kpi"><b>' + esc(x[1]) + '</b><small>' + esc(x[0]) + '</small></div>';
      }).join('') + '</div>' +
      '<div class="career-grid"><section class="career-card"><h4>Performance per match</h4>' +
      bar('Goals per match', total.goalsPerMatch, 1.5, fmt(total.goalsPerMatch)) +
      bar('Assists per match', total.assistsPerMatch, 1, fmt(total.assistsPerMatch)) +
      bar('Goal involvements per match', total.involvementsPerMatch, 2, fmt(total.involvementsPerMatch)) +
      bar('Average rating', total.rating, 10, fmt(total.rating) + ' / 10') +
      '</section><section class="career-card"><h4>Division rankings</h4><div class="career-ranks">' +
      rankRows.join('') + '</div><p class="note">Rating ranking uses the same minimum-match rule as the public player statistics.</p></section></div>' +
      '<h4>By club and division</h4><div class="tablewrap"><table class="standings career-table"><thead><tr>' +
      '<th class="l">Season</th><th class="l">Division</th><th class="l">Club</th><th>Matches</th><th>Goals</th><th>Assists</th><th>Involvements</th><th>Rating</th>' +
      '</tr></thead><tbody>' + rows.map(function (r) {
        return '<tr><td class="l">' + esc(r.season) + '</td><td class="l notranslate" translate="no">' + esc(r.division) +
          '</td><td class="l"><span class="tname">' + clubLink(r.club) + '</span></td><td>' + r.matches +
          '</td><td>' + r.goals + '</td><td>' + r.assists + '</td><td>' + (r.goals + r.assists) +
          '</td><td><b>' + fmt(r.rating) + '</b></td></tr>';
      }).join('') + '</tbody></table></div>' +
      (totw.length ? '<p class="note"><b>Team of the Week:</b> ' + totw.map(function (x) {
        return esc(x.title) + ' · <span class="notranslate" translate="no">' + esc(x.division) + '</span>';
      }).join(' · ') + '</p>' : '') +
      '<div class="career-grid">' + eaSnapshotHTML(bot) + '</div>';
  }
  function clubSeasonNote(club) {
    var found = null;
    (window.DIVISIONS || []).forEach(function (d) {
      (d.table || []).forEach(function (row, i) {
        if (norm(row[0]) === norm(club)) {
          found = { division: divisionName(d.name), position: i + 1, points: row[7], played: row[1] };
        }
      });
    });
    return found;
  }
  function journeyEntries(identity, data, options) {
    options = options || {};
    var bot = findBot(identity);
    var rows = rowsFor(identity, data);
    var entries = [];
    var manual = [];
    var trajectory = window.VPCL_PLAYER_TRAJECTORY || {};
    [identity && identity.eaId, identity && identity.vpclId, bot && bot.eaId, bot && bot.vpclId]
      .forEach(function (key) {
        if (key && trajectory[key]) manual = manual.concat(trajectory[key]);
      });
    manual.forEach(function (r) {
      entries.push({ order: 20, season: String(r.season || 'VPCL').replace(/Temporada/g, 'Season'),
        club: r.club, note: r.note || '', chips: [] });
    });
    if (bot && bot.club && !rows.length) {
      entries.push({ order: 10, season: 'Historical ID · Seasons II–VI archive', club: bot.club,
        note: 'Club linked to this historical VPCL ID. The archive does not record the exact season for this ID, so no single season is claimed here.',
        chips: [(window.VPCL_POSITION_OR ? window.VPCL_POSITION_OR(bot.eaId, bot.positions, '') : (bot.positions || []).join(' · ')), bot.vpclId, bot.botId].filter(Boolean) });
    } else if (bot && bot.club && !rows.length) {
      entries.push({ order: 10, season: 'Historical ID · Seasons II–VI archive', club: bot.club,
        note: 'Club linked to this historical VPCL ID. The archive does not record the exact season for this ID, so no single season is claimed here.',
        chips: [(window.VPCL_POSITION_OR ? window.VPCL_POSITION_OR(bot.eaId, bot.positions, '') : (bot.positions || []).join(' · ')), bot.vpclId, bot.botId].filter(Boolean) });
    }
    rows.forEach(function (r) {
      var club = clubSeasonNote(r.club);
      var romanOrder = { I: 11, II: 12, III: 13, IV: 14, V: 15 };
      entries.push({ order: romanOrder[r.seasonKey] || 30, season: r.season, club: r.club,
        division: r.division,
        note: r.seasonKey ? ('Verified ' + (r.source || 'TransferPlay') + ' squad/statistics row' +
            ((r.positions || []).length ? ' · ' + r.positions.join(' · ') : (window.VPCL_MAIN_POSITION && window.VPCL_MAIN_POSITION(r.eaId) ? ' · ' + window.VPCL_MAIN_POSITION(r.eaId) : '')))
          : (club ? club.division + ' · finished ' + club.position + (['th','st','nd','rd'][(club.position%100>10&&club.position%100<14)?0:Math.min(club.position%10,4)]||'th') + ' · ' + club.points + ' pts' : r.division),
        chips: [r.matches + (r.matches===1?' match':' matches'), r.goals + (r.goals===1?' goal':' goals'), r.assists + (r.assists===1?' assist':' assists'),
          fmt(r.rating) + ' rating'].concat(r.saves ? [r.saves + ' saves'] : [])
          .concat(r.mvps ? [r.mvps + ' MVP'] : []).concat(r.starts ? [r.starts + ' starts'] : []) });
    });
    if (options.currentClub) {
      entries.push({ order: 40, season: 'Current registered club', club: options.currentClub,
        note: 'Club currently assigned to this VPCL account. Competition assignment appears in My competitions when it is confirmed.',
        chips: [identity && identity.vpclId].filter(Boolean) });
    }
    var seen = {};
    return entries.filter(function (e) {
      var key = e.order + '|' + norm(e.season) + '|' + norm(e.club) + '|' + norm(e.division || '');
      if (seen[key]) return false;
      seen[key] = 1;
      return true;
    }).sort(function (a, b) { return b.order - a.order; });
  }
  function journeyHTML(identity, data, options) {
    ensureStyles();
    var entries = journeyEntries(identity, data, options);
    if (!entries.length) {
      return '<h3>Journey in VPCL</h3><p class="note">No VPCL club journey is recorded for this ID yet. When a club/season is verified or assigned to this account, it will appear here as a timeline.</p>';
    }
    return '<h3>Journey in VPCL</h3>' +
      '<p class="note">Every verified VPCL club and season linked to this player/ID, newest first. Historical IDs whose exact season is not recorded are labelled as archive instead of inventing a season.</p>' +
      '<div class="career-timeline">' + entries.map(function (e) {
        return '<article class="career-stop"><div class="career-stop-head"><span class="career-season">' +
          esc(e.season) + '</span>' +
          (e.division ? '<span class="notranslate" translate="no">' + esc(e.division) + '</span>' : '') +
          '</div><div class="career-stop-head" style="margin-top:8px"><span class="tname">' +
          clubLink(e.club) + '</span></div>' +
          (e.note ? '<p class="note" style="margin:8px 0 0">' + esc(e.note) + '</p>' : '') +
          (e.chips && e.chips.length ? '<div class="career-stop-stats">' + e.chips.map(function (c) {
            return '<span class="career-chip notranslate" translate="no">' + esc(c) + '</span>';
          }).join('') + '</div>' : '') + '</article>';
      }).join('') + '</div>';
  }
  function mount(root, identity, options) {
    if (!root) return Promise.resolve(false);
    ensureStyles();
    var statsBox = root.querySelector('[data-career-stats]');
    var journeyBox = root.querySelector('[data-career-journey]');
    if (!statsBox && !journeyBox) return Promise.resolve(false);
    if (statsBox) statsBox.innerHTML = '<h3>Statistics</h3><p class="note">Loading verified VPCL statistics…</p>';
    if (journeyBox) journeyBox.innerHTML = '<h3>Journey in VPCL</h3><p class="note">Loading club journey…</p>';
    return load().then(function (data) {
      if (statsBox && document.contains(statsBox)) statsBox.innerHTML = statsHTML(identity, data);
      if (journeyBox && document.contains(journeyBox)) journeyBox.innerHTML = journeyHTML(identity, data, options);
      return true;
    }).catch(function () {
      var msg = '<p class="note">Verified career data could not be loaded right now. Reload the page to try again.</p>';
      if (statsBox) statsBox.innerHTML = '<h3>Statistics</h3>' + msg;
      if (journeyBox) journeyBox.innerHTML = '<h3>Journey in VPCL</h3>' + msg;
      return false;
    });
  }
  window.VPCL_CAREER = { load: load, data: careerData, rowsFor: rowsFor,
    statsHTML: statsHTML, journeyHTML: journeyHTML, journeyEntries: journeyEntries,
    mount: mount, findBot: findBot };
})();
