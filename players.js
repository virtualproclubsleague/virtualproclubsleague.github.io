/* Searchable pre-created player bot profiles (EA Clubs verified data). */
(function(){
 var host=document.getElementById('rank-players'); if(!host)return;
 var bots=window.VPCL_PLAYER_BOTS||[];
 function esc(x){return String(x==null?'':x).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
 var clubs=[...new Set(bots.map(function(b){return b.club;}))].sort();
 host.innerHTML='<p class="note"><b>'+bots.length+' pre-created player profiles</b> with VPCL club; position is provisional until VPCL line-ups confirm it. The EA ID shown is the game ID of each person. Register with your exact EA ID; Didac assigns/replaces your bot account from the admin panel. Statistics shown are VPCL club matches only.</p>'+
 '<div class="toolbar"><label>Search player <input id="pl-search" type="search" placeholder="EA ID"></label> <label>Club <select id="pl-club"><option value="">All clubs</option>'+clubs.map(function(c){return '<option>'+esc(c)+'</option>';}).join('')+'</select></label></div><div id="pl-list"></div>';
 function draw(){
  var q=(document.getElementById('pl-search').value||'').toLowerCase(),club=document.getElementById('pl-club').value;
  var rows=bots.filter(function(b){return (!club||b.club===club)&&(!q||b.eaId.toLowerCase().indexOf(q)>-1);})
   .sort(function(a,b){return a.eaId.localeCompare(b.eaId);}).slice(0,100);
  function clubRow(name){var out=null;(window.DIVISIONS||[]).forEach(function(d){(d.table||[]).forEach(function(r){if(r[0].toLowerCase()===String(name).toLowerCase()||r[0].toLowerCase().indexOf(String(name).toLowerCase()+' ')===0)out=r;});});return out;}
  document.getElementById('pl-list').innerHTML='<div class="tablewrap"><table class="standings"><thead><tr><th class="l">Player (EA ID)</th><th class="l">Club</th><th class="l">Position*</th><th>Club VPCL matches</th><th>VPCL points</th></tr></thead><tbody>'+
   rows.map(function(b){var r=clubRow(b.club);return '<tr><td class="l teamname"><a class="ea-id notranslate" translate="no" style="color:#fff;font-weight:800" href="#player/'+encodeURIComponent(b.eaId)+'">'+esc(b.eaId)+'</a></td><td class="l notranslate" translate="no">'+esc(b.club)+'</td><td class="l">'+esc(window.VPCL_POSITION_OR?window.VPCL_POSITION_OR(b.eaId,b.positions,'VPCL position to be confirmed'):((b.positions||[]).join(' · ')||'VPCL position to be confirmed'))+'</td><td>'+esc(r?r[1]:'—')+'</td><td><b>'+esc(r?r[7]:'—')+'</b></td></tr>';}).join('')+
   '</tbody></table></div><p class="note">Showing '+rows.length+' players. Statistics are VPCL club matches only. *Position provisional until confirmed from VPCL line-ups.</p>';
 }
 document.getElementById('pl-search').addEventListener('input',draw);
 document.getElementById('pl-club').addEventListener('change',draw); draw();
})();
