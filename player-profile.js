/* Public player profile: summary/ELO/attributes/graphs, trajectory, stats,
   club matches, honours and socials. No Competitions tab, no Drafts tab.
   Data: verified EA Clubs member stats (player-bots.js). Player ELO and
   attributes are a transparent VPCL index derived from those verified stats;
   no per-match history is invented. Trajectory history is recorded in
   window.VPCL_PLAYER_TRAJECTORY as seasons/assignments are confirmed:
   { "EA ID": [{season:"Temporada VI",club:"Club",note:""}] } */
(function(){
 function esc(x){return String(x==null?'':x).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
 function norm(x){return String(x||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();}
 function slug(x){return norm(x).replace(/ /g,'-');}
 function num(x){var n=parseFloat(x);return isNaN(n)?0:n;}
 function clamp(x,a,b){return Math.max(a,Math.min(b,x));}
 window.VPCL_PLAYER_TRAJECTORY=window.VPCL_PLAYER_TRAJECTORY||{};
 function findPlayer(key){
  var k=decodeURIComponent(key||''),nk=norm(k.replace(/-/g,' '));
  if(window.__vpclSyntheticPlayer&&String(window.__vpclSyntheticPlayer.eaId).toLowerCase()===k.toLowerCase())return window.__vpclSyntheticPlayer;
  return (window.VPCL_PLAYER_BOTS||[]).filter(function(b){
   return b.eaId===k||b.vpclId===k||b.botId===k||norm(b.eaId)===nk||slug(b.eaId)===k;
  })[0]||null;
 }
 function clubOf(b){
  var out=null,bc={'aurum gold':'ave fenix','notinghan prisa':'nothingan prisa','golden lions':'golden lions fc'}[norm(b.club)]||norm(b.club);
  (window.DIVISIONS||[]).forEach(function(d){(d.table||[]).forEach(function(r,i){
   if(norm(r[0])===bc||norm(r[0]).indexOf(bc+' ')===0||bc.indexOf(norm(r[0]))===0)
    out={name:r[0],division:d,pos:i+1,row:r};
  });});
  return out;
 }
 function attributes(b){
  var s=b.eaStats||{},g=Math.max(1,num(s.gamesPlayed));
  var ataque=clamp(Math.round((num(s.goals)/g)*55+(num(s.assists)/g)*35+num(s.ratingAve)*3),0,100);
  var pase=clamp(Math.round(num(s.passSuccessRate)*0.85+Math.min(15,num(s.passesMade)/g)),0,100);
  var defensa=clamp(Math.round(num(s.tackleSuccessRate)*0.7+Math.min(20,(num(s.cleanSheetsDef)+num(s.cleanSheetsGK))/g*60)+num(s.ratingAve)*1.5),0,100);
  var impacto=clamp(Math.round((num(s.ratingAve)-5)*28+num(s.winRate)*0.35+(num(s.manOfTheMatch)/g)*30),0,100);
  var disciplina=clamp(Math.round(100-(num(s.redCards)/g)*220),0,100);
  return [
   {k:'Attack',v:ataque,d:'Goals/match '+(num(s.goals)/g).toFixed(2)+' · Assists/match '+(num(s.assists)/g).toFixed(2)},
   {k:'Passing',v:pase,d:'Pass success % '+esc(s.passSuccessRate||'—')+'% · Passes/match '+(num(s.passesMade)/g).toFixed(1)},
   {k:'Defence',v:defensa,d:'Tackle success % '+esc(s.tackleSuccessRate||'—')+'% · Clean sheets '+(num(s.cleanSheetsDef)+num(s.cleanSheetsGK))},
   {k:'Impact',v:impacto,d:'Average rating '+esc(s.ratingAve||'—')+' · Win % '+esc(s.winRate||'—')+'% · MVP '+esc(s.manOfTheMatch||0)},
   {k:'Discipline',v:disciplina,d:'Red cards/match '+(num(s.redCards)/g).toFixed(2)+' · Red cards '+esc(s.redCards||0)}
  ];
 }
 function eloOf(b,attrs,club){
  var s=b.eaStats||{}; if(!num(s.gamesPlayed))return null;
  var avg=attrs.reduce(function(a,x){return a+x.v;},0)/attrs.length;
  var g=Math.max(1,num(s.gamesPlayed));
  var confidence=clamp(g/60,0.25,1);
  /* Negative ELO weighs low rating, failed passes/tackles and goals
     conceded (club VPCL GA/match) more than red cards. */
  var gaPerMatch=club&&club.row[1]?club.row[6]/club.row[1]:0;
  var penalty=Math.max(0,6.5-num(s.ratingAve))*160+Math.max(0,75-num(s.passSuccessRate))*2+Math.max(0,50-num(s.tackleSuccessRate))*1.5+Math.max(0,gaPerMatch-1.5)*30+(num(s.redCards)/g)*20;
  return Math.round(((num(s.ratingAve)-6.5)*110+(num(s.winRate)-50)*1.6+(avg-50)*1.2-penalty)*confidence);
 }
 function trajectory(b,club){
  var rows=(window.VPCL_PLAYER_TRAJECTORY[b.eaId]||window.VPCL_PLAYER_TRAJECTORY[b.vpclId]||[]).slice();
  if(!rows.some(function(r){return norm(r.club)===norm(b.club);}))
   rows.push({season:'Temporada VI',club:club?club.name:b.club,note:club?club.division.name+' · '+club.pos+' · '+club.row[7]+' pts':'Verified EA Clubs club'});
  return rows;
 }
 function clubMatches(club){
  if(!club)return [];
  var out=[];
  (club.division.rounds||[]).forEach(function(r){(r.matches||[]).forEach(function(m){
   if(m[0]===club.name||m[2]===club.name)out.push({round:r.n,date:r.date||'',m:m});
  });});
  return out.reverse();
 }
 function ensureStyles(){
  if(document.getElementById('pp-styles'))return;
  var st=document.createElement('style');st.id='pp-styles';
  st.textContent='.pp-head{display:flex;gap:18px;align-items:center;flex-wrap:wrap;margin:26px 0 8px}.pp-head h1{margin:0;color:#f5c86b;font-size:clamp(30px,5vw,52px)}.pp-brand{color:#fff;font-weight:900;letter-spacing:.08em}.pp-club{display:flex;gap:10px;align-items:center;color:#cfcfe0;margin:6px 0 18px}.pp-club img{width:34px;height:34px;object-fit:contain}.pp-topstats{margin-left:auto;display:flex;gap:22px;flex-wrap:wrap}.pp-topstats div{text-align:center}.pp-topstats b{display:block;color:#f5c86b;font-size:26px}.pp-topstats span{color:var(--muted);font-size:11px;text-transform:uppercase}.pp-shield{background:linear-gradient(180deg,#f5c86b,#b8860b);color:#111;border-radius:10px 10px 18px 18px;padding:10px 14px;text-align:center;font-weight:900}.pp-shield small{display:block;font-size:10px;letter-spacing:.12em}.pp-tabs{display:flex;gap:6px;flex-wrap:wrap;border-bottom:1px solid var(--line);margin:18px 0}.pp-tabs button{background:none;border:0;color:var(--muted);font:700 15px system-ui;padding:12px 14px;cursor:pointer}.pp-tabs button.on{color:#3ddc84;border-bottom:3px solid #3ddc84}.pp-panel[hidden]{display:none}.pp-elo{background:linear-gradient(135deg,rgba(20,83,45,.85),rgba(5,46,22,.65));border:1px solid rgba(61,220,132,.45);border-radius:16px;padding:22px;margin:16px 0}.pp-elo .big{font-size:54px;font-weight:900;color:#fff;line-height:1}.pp-elo h3{color:#3ddc84;letter-spacing:.08em;text-transform:uppercase;margin:0 0 10px}.pp-boxes{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin:16px 0}.pp-box{border:1px solid var(--line);background:var(--panel2);border-radius:14px;padding:18px;text-align:center}.pp-box b{display:block;font-size:34px;color:#fff}.pp-traj{display:grid;gap:10px}.pp-traj div{border-left:3px solid #3ddc84;background:var(--panel2);border-radius:10px;padding:14px 16px}@media(max-width:760px){.pp-topstats{margin-left:0}}';
  document.head.appendChild(st);
 }
 window.renderPlayerProfile=function(key){
  ensureStyles();
  var root=document.getElementById('player-root');if(!root)return false;
  var b=findPlayer(key);
  if(!b){
   root.innerHTML='<section class="block"><h1>Loading player…</h1><p class="note">Checking every verified VPCL ID and Season VI statistics.</p></section>';
   if(window.VPCL_CAREER)window.VPCL_CAREER.load().then(function(data){
     var rows=window.VPCL_CAREER.rowsFor({eaId:decodeURIComponent(key||'')},data);
     if(rows.length){window.__vpclSyntheticPlayer={eaId:rows[0].eaId,vpclId:'—',club:rows[0].club,positions:(window.VPCL_MAIN_POSITION&&window.VPCL_MAIN_POSITION(rows[0].eaId))?[window.VPCL_MAIN_POSITION(rows[0].eaId)]:[],eaStats:{}};window.renderPlayerProfile(key);}
     else root.innerHTML='<section class="block"><h1>Player not found</h1><p class="note">Search for their EA ID in the top search bar or in Rankings → Players.</p></section>';
   });
   return true;
  }
  var s=b.eaStats||{},club=clubOf(b),attrs=attributes(b),elo=eloOf(b,attrs,club),traj=trajectory(b,club),matches=clubMatches(club);
  var crest=club&&window.crestImg?window.crestImg(club.name):'';
  var head='<div class="pp-head"><img data-public-photo alt="" hidden style="width:84px;height:84px;object-fit:cover;border-radius:50%"><span class="pp-brand">VPCL</span><h1>'+esc(b.eaId)+'</h1>'+
   '<div class="pp-shield"><small>ELO VPCL</small>'+(elo===null?'No data':elo)+'</div>'+
   '</div>'+
   '<div class="pp-club">'+crest+'<span>'+(club?'<a href="#club/'+slug(club.name)+'"><b>'+esc(club.name)+'</b></a> · '+esc(club.division.name)+' · Season VI':'<b>'+esc(b.club)+'</b>')+
   ' · '+esc(b.vpclId)+' · '+esc(window.VPCL_POSITION_OR?window.VPCL_POSITION_OR(b.eaId,b.positions,'Position not recorded'):((b.positions||[]).join(' · ')||'Position not recorded'))+''+'</span></div>';
  var tabs=[['resumen','Overview'],['trayectoria','Journey'],['estadisticas','Statistics'],['partidos','Matches'],['palmares','Honours'],['redes','Socials']];
  var tabbar='<div class="pp-tabs" role="tablist">'+tabs.map(function(t,i){
   return '<button type="button" role="tab" data-pp-tab="'+t[0]+'" class="'+(i===0?'on':'')+'"'+(t[0]==='palmares'?' data-vpcl-label="honours"':'')+'>'+t[1]+'</button>';}).join('')+'</div>';
  var resumen='<section class="pp-panel" data-pp-panel="resumen">'+
   '<div class="pp-elo"><h3>Player ELO index</h3><div class="big">'+(elo===null?'No data':elo)+'</div><p id="pp-elo-breakdown" data-base="'+(elo===null?'':elo)+'"></p>'+
   '<p>Starts at <b>0</b> and rises or falls with performance; it can go negative. It is measured by: average rating (reference 6.5), win % (reference 50%), attack (goals/assists per match), passing (success % and passes/match), defence (tackle % and clean sheets), impact; on the negative side, low rating, failed passes, failed tackles and goals conceded subtract more than red cards, damped with few matches and in full from 60. Provisional index calculated from verified EA Clubs performance until a VPCL match history is recorded; the statistics shown below are only from their club\'s VPCL matches.</p></div>'+
   '<p class="note">Statistics are in the Statistics tab.</p></section>';
  var trayectoria='<section class="pp-panel" data-pp-panel="trayectoria" hidden><div data-career-journey></div></section>';
  var estadisticas='<section class="pp-panel" data-pp-panel="estadisticas" hidden><div data-career-stats></div></section>';
  var partidos='<section class="pp-panel" data-pp-panel="partidos" hidden><h2>Their club\'s matches · Season VI</h2>'+
   '<p class="note">VPCL results for '+(club?esc(club.name):esc(b.club))+' in their division. It is not claimed that they played every match until VPCL line-ups are recorded.</p>'+
   (matches.length?'<div class="tablewrap"><table class="standings"><thead><tr><th>Matchday</th><th class="l">Home</th><th></th><th class="l">Away</th></tr></thead><tbody>'+
    matches.map(function(x){return '<tr><td>'+esc(x.round)+'</td><td class="l teamname">'+esc(x.m[0])+'</td><td><b>'+esc(x.m[1])+'–'+esc(x.m[3])+'</b></td><td class="l teamname">'+esc(x.m[2])+'</td></tr>';}).join('')+
    '</tbody></table></div>':'<p class="note">No division matches loaded for this club.</p>')+'</section>';
  var honours=[];
  if(club&&club.pos===1)honours.push(club.division.name+' · Season VI');
  if(club&&norm(club.name)==='doom reapers')honours.push('Supercopa VPCL · Season VI');
  var palmares='<section class="pp-panel" data-pp-panel="palmares" hidden><h2 data-vpcl-label="honours">Honours</h2>'+
   (honours.length?'<div class="pp-traj">'+honours.map(function(h){return '<div><b>'+esc(h)+'</b><br><span class="note">Title won by their current club in Season VI; it will be confirmed as a personal title with the season squad/line-ups.</span></div>';}).join('')+'</div>'
    :'<p class="note">No VPCL titles recorded for this player yet. Titles will be added season by season as they are recorded.</p>')+'<div id="pp-award-honours" data-ea-id="'+esc(b.eaId)+'"></div></section>';
  var redes='<section class="pp-panel" data-pp-panel="redes" hidden><h2>Socials</h2>'+
   '<p class="note">Social accounts the player adds to their VPCL account will appear here only if they choose to make them public. Private contacts are never shown.</p></section>';
  root.innerHTML=head+tabbar+resumen+trayectoria+estadisticas+partidos+palmares+redes;
  if(window.VPCL_CAREER)window.VPCL_CAREER.mount(root,{eaId:b.eaId,vpclId:b.vpclId,botId:b.botId});
  /* Only a photo verified by Didac is public (public_player_photos view);
     pending uploads are private and never read here. */
  (function(){
   var cfg=window.VPCL_SUPABASE||{};if(!cfg.url||!cfg.anonKey)return;
   var q=b.vpclId&&b.vpclId!=='—'?'vpcl_id=eq.'+encodeURIComponent(b.vpclId)
     :'ea_id_norm=eq.'+encodeURIComponent(String(b.eaId||'').trim().toLowerCase());
   fetch(cfg.url.replace(/\/$/,'')+'/rest/v1/public_player_photos?'+q+'&select=approved_path&limit=1',
     {headers:{'apikey':cfg.anonKey}})
   .then(function(r){return r.ok?r.json():[];})
   .then(function(rows){
     var path=rows&&rows[0]&&rows[0].approved_path;if(!path)return;
     var img=root.querySelector('[data-public-photo]');if(!img)return;
     img.src=cfg.url.replace(/\/$/,'')+'/storage/v1/object/public/player-photos-approved/'+
       path.split('/').map(encodeURIComponent).join('/');
     img.alt='Verified profile photo of '+b.eaId;img.hidden=false;
   }).catch(function(){});
  })();

  root.querySelectorAll('[data-pp-tab]').forEach(function(btn){
   btn.addEventListener('click',function(){
    root.querySelectorAll('[data-pp-tab]').forEach(function(x){x.classList.toggle('on',x===btn);});
    root.querySelectorAll('[data-pp-panel]').forEach(function(p){p.hidden=p.dataset.ppPanel!==btn.dataset.ppTab;});
   });
  });
  return true;
 };
})();
