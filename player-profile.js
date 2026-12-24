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
 function radar(attrs){
  var cx=130,cy=120,R=88,pts=[],grid='';
  [0.25,0.5,0.75,1].forEach(function(f){
   var p=attrs.map(function(a,i){var t=-Math.PI/2+i*2*Math.PI/attrs.length;return (cx+Math.cos(t)*R*f).toFixed(1)+','+(cy+Math.sin(t)*R*f).toFixed(1);}).join(' ');
   grid+='<polygon points="'+p+'" fill="none" stroke="rgba(255,255,255,.18)"/>';
  });
  var labels=attrs.map(function(a,i){
   var t=-Math.PI/2+i*2*Math.PI/attrs.length,x=cx+Math.cos(t)*(R+22),y=cy+Math.sin(t)*(R+18);
   pts.push((cx+Math.cos(t)*R*a.v/100).toFixed(1)+','+(cy+Math.sin(t)*R*a.v/100).toFixed(1));
   return '<text x="'+x.toFixed(0)+'" y="'+y.toFixed(0)+'" text-anchor="middle" fill="#f5c86b" font-size="12" font-weight="700">'+a.k+'</text>';
  }).join('');
  return '<svg viewBox="0 0 260 245" class="pp-radar" role="img" aria-label="Attribute Overview">'+grid+
   '<polygon points="'+pts.join(' ')+'" fill="rgba(61,220,132,.28)" stroke="#3ddc84" stroke-width="2"/>'+labels+'</svg>';
 }
 function compareGraph(b,attrs){
  var squad=(window.VPCL_PLAYER_BOTS||[]).filter(function(x){return norm(x.club)===norm(b.club);});
  var avgs=attrs.map(function(a,i){
   if(!squad.length)return 0;
   return Math.round(squad.reduce(function(sum,x){return sum+attributes(x)[i].v;},0)/squad.length);
  });
  var W=560,H=210,pad=34,max=100;
  function pts(vals){return vals.map(function(v,i){return (pad+i*(W-2*pad)/(vals.length-1)).toFixed(1)+','+(H-30-v/max*(H-60)).toFixed(1);}).join(' ');}
  var labels=attrs.map(function(a,i){return '<text x="'+(pad+i*(W-2*pad)/(attrs.length-1)).toFixed(0)+'" y="'+(H-8)+'" text-anchor="middle" fill="#cfcfe0" font-size="11">'+a.k+'</text>';}).join('');
  return '<svg viewBox="0 0 '+W+' '+H+'" class="pp-graph" role="img" aria-label="Player versus club average">'+
   '<line x1="'+pad+'" y1="'+(H-30)+'" x2="'+(W-pad)+'" y2="'+(H-30)+'" stroke="rgba(255,255,255,.25)"/>'+
   '<polyline points="'+pts(avgs)+'" fill="none" stroke="#7dd3fc" stroke-width="2.5"/>'+
   '<polyline points="'+pts(attrs.map(function(a){return a.v;}))+'" fill="none" stroke="#3ddc84" stroke-width="3"/>'+labels+'</svg>'+
   '<p class="note"><span class="pp-dot green"></span> '+esc(b.eaId)+' &nbsp; <span class="pp-dot blue"></span> Verified squad average for '+esc(b.club)+' ('+squad.length+' players)</p>';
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
  st.textContent='.pp-head{display:flex;gap:18px;align-items:center;flex-wrap:wrap;margin:26px 0 8px}.pp-head h1{margin:0;color:#f5c86b;font-size:clamp(30px,5vw,52px)}.pp-brand{color:#fff;font-weight:900;letter-spacing:.08em}.pp-club{display:flex;gap:10px;align-items:center;color:#cfcfe0;margin:6px 0 18px}.pp-club img{width:34px;height:34px;object-fit:contain}.pp-topstats{margin-left:auto;display:flex;gap:22px;flex-wrap:wrap}.pp-topstats div{text-align:center}.pp-topstats b{display:block;color:#f5c86b;font-size:26px}.pp-topstats span{color:var(--muted);font-size:11px;text-transform:uppercase}.pp-shield{background:linear-gradient(180deg,#f5c86b,#b8860b);color:#111;border-radius:10px 10px 18px 18px;padding:10px 14px;text-align:center;font-weight:900}.pp-shield small{display:block;font-size:10px;letter-spacing:.12em}.pp-tabs{display:flex;gap:6px;flex-wrap:wrap;border-bottom:1px solid var(--line);margin:18px 0}.pp-tabs button{background:none;border:0;color:var(--muted);font:700 15px system-ui;padding:12px 14px;cursor:pointer}.pp-tabs button.on{color:#3ddc84;border-bottom:3px solid #3ddc84}.pp-panel[hidden]{display:none}.pp-elo{background:linear-gradient(135deg,rgba(20,83,45,.85),rgba(5,46,22,.65));border:1px solid rgba(61,220,132,.45);border-radius:16px;padding:22px;margin:16px 0}.pp-elo .big{font-size:54px;font-weight:900;color:#fff;line-height:1}.pp-elo h3,.pp-card h3{color:#3ddc84;letter-spacing:.08em;text-transform:uppercase;margin:0 0 10px}.pp-grid{display:grid;grid-template-columns:300px 1fr;gap:18px}.pp-card{border:1px solid var(--line);background:var(--panel);border-radius:16px;padding:20px;margin:16px 0}.pp-attrs{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px}.pp-attr{border:1px solid var(--line);background:var(--panel2);border-radius:12px;padding:14px}.pp-attr b{font-size:30px;color:#fff}.pp-attr h4{margin:0;color:#f5c86b;text-transform:uppercase;letter-spacing:.08em}.pp-bar{height:8px;background:rgba(255,255,255,.12);border-radius:99px;overflow:hidden;margin:8px 0}.pp-bar i{display:block;height:100%;background:#3ddc84}.pp-boxes{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin:16px 0}.pp-box{border:1px solid var(--line);background:var(--panel2);border-radius:14px;padding:18px;text-align:center}.pp-box b{display:block;font-size:34px;color:#fff}.pp-radar{width:100%;max-width:300px}.pp-graph{width:100%;height:auto}.pp-dot{display:inline-block;width:10px;height:10px;border-radius:50%}.pp-dot.green{background:#3ddc84}.pp-dot.blue{background:#7dd3fc}.pp-traj{display:grid;gap:10px}.pp-traj div{border-left:3px solid #3ddc84;background:var(--panel2);border-radius:10px;padding:14px 16px}@media(max-width:760px){.pp-grid{grid-template-columns:1fr}.pp-topstats{margin-left:0}}';
  document.head.appendChild(st);
 }
 window.renderPlayerProfile=function(key){
  ensureStyles();
  var root=document.getElementById('player-root');if(!root)return false;
  var b=findPlayer(key);
  if(!b){root.innerHTML='<section class="block"><h1>Player not found</h1><p class="note">Search for their EA ID in the top search bar or in Rankings → Players.</p></section>';return true;}
  var s=b.eaStats||{},club=clubOf(b),attrs=attributes(b),elo=eloOf(b,attrs,club),traj=trajectory(b,club),matches=clubMatches(club);
  var crest=club&&window.crestImg?window.crestImg(club.name):'';
  var head='<div class="pp-head"><span class="pp-brand">VPCL</span><h1>'+esc(b.eaId)+'</h1>'+
   '<div class="pp-shield"><small>ELO VPCL</small>'+(elo===null?'No data':elo)+'</div>'+
   '<div class="pp-topstats">'+
   [['Club VPCL matches',club?club.row[1]:'—'],['VPCL wins',club?club.row[2]:'—'],['VPCL draws',club?club.row[3]:'—'],['VPCL losses',club?club.row[4]:'—'],['VPCL GF',club?club.row[5]:'—'],['VPCL points',club?club.row[7]:'—']].map(function(x){
    return '<div><b>'+esc(x[1]==null?'—':x[1])+'</b><span>'+x[0]+'</span></div>';}).join('')+'</div></div>'+
   '<div class="pp-club">'+crest+'<span>'+(club?'<a href="#club/'+slug(club.name)+'"><b>'+esc(club.name)+'</b></a> · '+esc(club.division.name)+' · Season VI':'<b>'+esc(b.club)+'</b>')+
   ' · '+esc(b.vpclId)+' · '+esc((b.positions||[]).join(' · ')||'VPCL position to be confirmed')+''+'</span></div>';
  var tabs=[['resumen','Summary'],['trayectoria','Journey'],['estadisticas','Statistics'],['partidos','Matches'],['palmares','Honours'],['redes','Socials']];
  var tabbar='<div class="pp-tabs" role="tablist">'+tabs.map(function(t,i){
   return '<button type="button" role="tab" data-pp-tab="'+t[0]+'" class="'+(i===0?'on':'')+'">'+t[1]+'</button>';}).join('')+'</div>';
  var resumen='<section class="pp-panel" data-pp-panel="resumen">'+
   '<div class="pp-elo"><h3>Player ELO index</h3><div class="big">'+(elo===null?'No data':elo)+'</div>'+
   '<p>Starts at <b>0</b> and rises or falls with performance; it can go negative. It is measured by: average rating (reference 6.5), win % (reference 50%), attack (goals/assists per match), passing (success % and passes/match), defence (tackle % and clean sheets), impact; on the negative side, low rating, failed passes, failed tackles and goals conceded subtract more than red cards, damped with few matches and in full from 60. Provisional index calculated from verified EA Clubs performance until a VPCL match history is recorded; the statistics shown below are only from their club\'s VPCL matches.</p></div>'+
   '<div class="pp-boxes">'+[['Club VPCL matches',club?club.row[1]:'—'],['VPCL wins',club?club.row[2]:'—'],['VPCL goals scored',club?club.row[5]:'—'],['VPCL points',club?club.row[7]:'—']].map(function(x){
    return '<div class="pp-box"><b>'+esc(x[1]==null?'—':x[1])+'</b>'+x[0]+'</div>';}).join('')+'</div>'+
   '<p class="note">Statistics from their club\'s VPCL matches in Season VI only. Individual VPCL statistics will be added once line-ups/matches per player are recorded.</p></section>';
  var trayectoria='<section class="pp-panel" data-pp-panel="trayectoria" hidden><h2>Journey in VPCL</h2>'+
   '<p class="note">Clubs they have played for in VPCL according to the verified data. Every season and every confirmed club change is added here.</p><div class="pp-traj">'+
   traj.map(function(r){return '<div><b>'+esc(String(r.season).replace(/Temporada/g,'Season'))+'</b> — '+(window.crestImg?window.crestImg(r.club):'')+' <a href="#club/'+slug(r.club)+'"><b>'+esc(r.club)+'</b></a>'+(r.note?'<br><span class="note">'+esc(r.note)+'</span>':'')+'</div>';}).join('')+
   '</div></section>';
  var statsRows=[['Usual position',(b.positions||[]).join(' · ')||'—'],['VPCL club',club?club.name:b.club],['VPCL division',club?club.division.name:'—'],['VPCL position',club?club.pos:'—'],['Club VPCL matches',club?club.row[1]:'—'],['VPCL wins',club?club.row[2]:'—'],['VPCL draws',club?club.row[3]:'—'],['VPCL losses',club?club.row[4]:'—'],['VPCL goals scored',club?club.row[5]:'—'],['VPCL goals conceded',club?club.row[6]:'—'],['VPCL points',club?club.row[7]:'—']];
  var estadisticas='<section class="pp-panel" data-pp-panel="estadisticas" hidden><h2>VPCL statistics</h2>'+
   '<p class="note">Their club\'s VPCL matches in Season VI only. No EA Clubs statistics. Individual VPCL statistics will be added once line-ups/matches per player are recorded.</p>'+
   '<div class="pp-boxes">'+[['Club VPCL matches',club?club.row[1]:'—'],['VPCL wins',club?club.row[2]:'—'],['VPCL goals scored',club?club.row[5]:'—'],['VPCL points',club?club.row[7]:'—']].map(function(x){
    return '<div class="pp-box"><b>'+esc(x[1]==null?'—':x[1])+'</b>'+x[0]+'</div>';}).join('')+'</div>'+
   '<div class="tablewrap"><table class="standings"><tbody>'+
   statsRows.map(function(r){return '<tr><td class="l">'+esc(r[0])+'</td><td><b>'+esc(r[1]==null?'—':r[1])+'</b></td></tr>';}).join('')+
   '</tbody></table></div></section>';
  var partidos='<section class="pp-panel" data-pp-panel="partidos" hidden><h2>Their club\'s matches · Season VI</h2>'+
   '<p class="note">VPCL results for '+(club?esc(club.name):esc(b.club))+' in their division. It is not claimed that they played every match until VPCL line-ups are recorded.</p>'+
   (matches.length?'<div class="tablewrap"><table class="standings"><thead><tr><th>Matchday</th><th class="l">Home</th><th></th><th class="l">Away</th></tr></thead><tbody>'+
    matches.map(function(x){return '<tr><td>'+esc(x.round)+'</td><td class="l teamname">'+esc(x.m[0])+'</td><td><b>'+esc(x.m[1])+'–'+esc(x.m[3])+'</b></td><td class="l teamname">'+esc(x.m[2])+'</td></tr>';}).join('')+
    '</tbody></table></div>':'<p class="note">No division matches loaded for this club.</p>')+'</section>';
  var honours=[];
  if(club&&club.pos===1)honours.push(club.division.name+' · Season VI');
  if(club&&norm(club.name)==='doom reapers')honours.push('Supercopa VPCL · Season VI');
  var palmares='<section class="pp-panel" data-pp-panel="palmares" hidden><h2>Honours</h2>'+
   (honours.length?'<div class="pp-traj">'+honours.map(function(h){return '<div><b>'+esc(h)+'</b><br><span class="note">Title won by their current club in Season VI; it will be confirmed as a personal title with the season squad/line-ups.</span></div>';}).join('')+'</div>'
    :'<p class="note">No VPCL titles recorded for this player yet. Titles will be added season by season as they are recorded.</p>')+'</section>';
  var redes='<section class="pp-panel" data-pp-panel="redes" hidden><h2>Socials</h2>'+
   '<p class="note">Social accounts the player adds to their VPCL account will appear here only if they choose to make them public. Private contacts are never shown.</p></section>';
  root.innerHTML=head+tabbar+resumen+trayectoria+estadisticas+partidos+palmares+redes;
  root.querySelectorAll('[data-pp-tab]').forEach(function(btn){
   btn.addEventListener('click',function(){
    root.querySelectorAll('[data-pp-tab]').forEach(function(x){x.classList.toggle('on',x===btn);});
    root.querySelectorAll('[data-pp-panel]').forEach(function(p){p.hidden=p.dataset.ppPanel!==btn.dataset.ppTab;});
   });
  });
  return true;
 };
})();
