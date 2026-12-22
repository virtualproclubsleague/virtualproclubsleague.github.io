/* Searchable pre-created player bot profiles (EA Clubs verified data). */
(function(){
 var host=document.getElementById('rank-players'); if(!host)return;
 var bots=window.VPCL_PLAYER_BOTS||[];
 function esc(x){return String(x==null?'':x).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
 var clubs=[...new Set(bots.map(function(b){return b.club;}))].sort();
 host.innerHTML='<p class="note"><b>'+bots.length+' pre-created player profiles</b> from EA Clubs members/stats (checked 21 December 2026; remaining clubs pending after EA rate limit). Register with your exact EA ID; Didac assigns/replaces your bot account from the admin panel and your profile then shows club, position and statistics. Player ELO also on EAFC Stats.</p>'+
 '<div class="toolbar"><label>Search player <input id="pl-search" type="search" placeholder="EA ID"></label> <label>Club <select id="pl-club"><option value="">All clubs</option>'+clubs.map(function(c){return '<option>'+esc(c)+'</option>';}).join('')+'</select></label></div><div id="pl-list"></div>';
 function draw(){
  var q=(document.getElementById('pl-search').value||'').toLowerCase(),club=document.getElementById('pl-club').value;
  var rows=bots.filter(function(b){return (!club||b.club===club)&&(!q||b.eaId.toLowerCase().indexOf(q)>-1);})
   .sort(function(a,b){return (+b.eaStats.ratingAve||0)-(+a.eaStats.ratingAve||0)||(+b.eaStats.gamesPlayed||0)-(+a.eaStats.gamesPlayed||0);}).slice(0,100);
  document.getElementById('pl-list').innerHTML='<div class="tablewrap"><table class="standings"><thead><tr><th class="l">Player (EA ID)</th><th class="l">Club</th><th>Pos</th><th>OVR</th><th>Games</th><th>Goals</th><th>Assists</th><th>Rating</th><th>MVP</th></tr></thead><tbody>'+
   rows.map(function(b){var s=b.eaStats;return '<tr><td class="l teamname"><a href="#player/'+encodeURIComponent(b.eaId)+'">'+esc(b.eaId)+'</a>'+'<br><span class="note">'+esc(b.vpclId)+' · '+esc(b.botId)+'</span></td><td class="l">'+esc(b.club)+'</td><td>'+esc((b.positions||[]).join(' ')||'—')+'</td><td>'+esc(s.proOverall||'—')+'</td><td>'+esc(s.gamesPlayed)+'</td><td>'+esc(s.goals)+'</td><td>'+esc(s.assists)+'</td><td><b>'+esc(s.ratingAve)+'</b></td><td>'+esc(s.manOfTheMatch)+'</td></tr>';}).join('')+
   '</tbody></table></div><p class="note">Showing '+rows.length+' players. Statistics are EA Clubs career/season member stats, not invented VPCL match stats; VPCL results are in Calendar.</p>';
 }
 document.getElementById('pl-search').addEventListener('input',draw);
 document.getElementById('pl-club').addEventListener('change',draw); draw();
})();
