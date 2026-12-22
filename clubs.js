/* Club profiles: every Season VI club, squad from verified EA Clubs player-bot data. */
(function(){
 function esc(x){return String(x==null?'':x).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
 function norm(x){return String(x||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();}
 function slug(x){return norm(x).replace(/ /g,'-');}
 var aliases={'notinghan prisa':'nothingam prisas','exile':'exile reapers','rikisimo':'rikisimo splash','js elcano':'js elcano','los inkapaces':'los inkapaces'};
 function clubList(){
  var out=[];
  (window.DIVISIONS||[]).forEach(function(d){(d.table||[]).forEach(function(r,i){out.push({name:r[0],division:d,pos:i+1,row:r});});});
  return out;
 }
 function findClub(key){
  var clubs=clubList(),n=norm(decodeURIComponent(key||'').replace(/-/g,' '));
  return clubs.filter(function(c){return norm(c.name)===n||slug(c.name)===key;})[0]||null;
 }
 function squadFor(club){
  var target=norm(club.name);
  return (window.VPCL_PLAYER_BOTS||[]).filter(function(b){
   var bc=norm(b.club); bc=aliases[bc]||bc;
   return bc===target||target.indexOf(bc+' ')===0||target.indexOf(' '+bc)>=0||bc.indexOf(target)===0;
  }).sort(function(a,b){return (+b.eaStats.gamesPlayed||0)-(+a.eaStats.gamesPlayed||0)||(+b.eaStats.ratingAve||0)-(+a.eaStats.ratingAve||0);});
 }
 function usualPosition(b){
  var f=(b.eaStats&&b.eaStats.favoritePosition)||'';
  var map={goalkeeper:'POR · Portero',defender:'Defensa',midfielder:'Centrocampista',forward:'Delantero'};
  var pos=(b.positions||[]).join(' · ');
  return (pos?pos+' — ':'')+(map[f]||f||'—');
 }
 function matchesFor(club){
  var out=[];
  (club.division.rounds||[]).forEach(function(r){(r.matches||[]).forEach(function(m){
   if(m[0]===club.name||m[2]===club.name)out.push({round:r.n,date:r.date||'',m:m});
  });});
  return out.reverse();
 }
 window.vpclClubHref=function(name){return '#club/'+slug(name);};
 window.renderClubProfile=function(key){
  var root=document.getElementById('club-root'); if(!root)return false;
  var club=findClub(key);
  if(!club){root.innerHTML='<section class="block"><h1>Club no encontrado</h1><p><a href="#rankings">Ver clubes</a></p></section>';return true;}
  var r=club.row,squad=squadFor(club),matches=matchesFor(club);
  var eaClubId=squad.length?squad[0].eaClubId:'';
  var totalGames=squad.reduce(function(a,b){return a+(+b.eaStats.gamesPlayed||0);},0);
  var html='<p class="crumbs"><a href="#spain">← VPCL España</a> / <a href="#division/'+club.division.id+'/vi">'+esc(club.division.name)+'</a> / '+esc(club.name)+'</p>'+
   '<div class="hero" style="padding-top:18px"><p class="eyebrow">Perfil del club · '+esc(club.division.tier)+' '+esc(club.division.name)+' · Temporada VI</p>'+
   '<h1>'+(window.crestImg?window.crestImg(club.name):'')+' '+esc(club.name)+'<em>.</em></h1>'+
   '<p class="sub">'+club.pos+'.º clasificado · '+r[7]+' puntos · '+r[1]+' partidos VPCL · '+r[2]+' victorias · '+r[3]+' empates · '+r[4]+' derrotas · '+r[5]+' goles a favor · '+r[6]+' en contra'+(eaClubId?' · EA Club ID '+esc(eaClubId):'')+'</p>'+
   '<div class="cta"><a class="btn small" href="#division/'+club.division.id+'/vi">Clasificación '+esc(club.division.name)+'</a><a class="btn small ghost" href="#calendar">Calendario</a><a class="btn small ghost" href="#rankings">Todos los clubes</a></div></div>'+
   '<div class="stats"><div class="stat"><b>'+squad.length+'</b><span>Jugadores en plantilla EA Clubs</span></div><div class="stat"><b>'+totalGames+'</b><span>Partidos EA Clubs sumados</span></div><div class="stat"><b>'+r[1]+'</b><span>Partidos VPCL VI</span></div><div class="stat"><b>'+r[7]+'</b><span>Puntos VPCL VI</span></div></div>'+
   '<section class="block"><p class="eyebrow">Plantilla</p><h2 class="title">Jugadores y posición habitual</h2>';
  if(squad.length){
   html+='<p class="note">Datos EA Clubs verificados el 21 de diciembre de 2026. «Partidos» son partidos del jugador en EA Clubs; la posición habitual combina su posición VPCL y su posición favorita en EA.</p>'+
   '<div class="tablewrap"><table class="standings"><thead><tr><th class="l">Jugador (EA ID)</th><th class="l">Posición habitual</th><th>Partidos</th><th>Goles</th><th>Asist.</th><th>Rating</th><th>OVR</th><th>% victorias</th><th>MVP</th><th>Porterías 0</th><th>Pases</th><th>Entradas</th><th>Rojas</th></tr></thead><tbody>'+
   squad.map(function(b){var s=b.eaStats||{};var cs=(+s.cleanSheetsDef||0)+(+s.cleanSheetsGK||0);
    return '<tr><td class="l teamname">'+esc(b.eaId)+'<br><span class="note">'+esc(b.vpclId)+'</span></td><td class="l">'+esc(usualPosition(b))+'</td><td><b>'+esc(s.gamesPlayed||0)+'</b></td><td>'+esc(s.goals||0)+'</td><td>'+esc(s.assists||0)+'</td><td>'+esc(s.ratingAve||'—')+'</td><td>'+esc(s.proOverall||'—')+'</td><td>'+esc(s.winRate||'—')+'%</td><td>'+esc(s.manOfTheMatch||0)+'</td><td>'+cs+'</td><td>'+esc(s.passesMade||0)+' ('+esc(s.passSuccessRate||'—')+'%)</td><td>'+esc(s.tacklesMade||0)+' ('+esc(s.tackleSuccessRate||'—')+'%)</td><td>'+esc(s.redCards||0)+'</td></tr>';}).join('')+
   '</tbody></table></div>';
  }else{
   html+='<p class="note"><b>Plantilla pendiente de cargar.</b> Este club aún no tiene jugadores EA Clubs verificados en la web por el límite de EA; no se inventan jugadores ni estadísticas. Su perfil, clasificación y partidos VPCL sí están completos.</p>';
  }
  html+='</section><section class="block"><p class="eyebrow">Temporada VI</p><h2 class="title">Partidos del club</h2><div class="matches-grid">'+
   matches.map(function(x){var m=x.m;return '<div class="match"><span class="mround">J'+x.round+(x.date?' · '+esc(x.date):'')+'</span><span>'+(window.crestImg?window.crestImg(m[0]):'')+' '+esc(m[0])+'</span><b>'+esc(m[1])+'–'+esc(m[3])+'</b><span>'+esc(m[2])+' '+(window.crestImg?window.crestImg(m[2]):'')+'</span></div>';}).join('')+
   '</div></section>';
  root.innerHTML=html;
  document.title=club.name+' — VPCL';
  return true;
 };
})();
if(location.hash.indexOf('#club/')===0)window.dispatchEvent(new Event('hashchange'));
