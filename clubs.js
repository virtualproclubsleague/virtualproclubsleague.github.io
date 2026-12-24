/* Club profiles: intro/ELO, players with C/MG roles, honours, crest history and progress. */
(function(){
 function esc(x){return String(x==null?'':x).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
 function norm(x){return String(x||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').replace(/\s+/g,' ').trim();}
 function slug(x){return norm(x).replace(/ /g,'-');}
 var aliases={'notinghan prisa':'nothingam prisas','exile':'exile reapers','rikisimo':'rikisimo splash','chile':'chile eu','black hawks fc':'black hawks','nastel fc':'nastel','nyto esports':'nyto','rovella esports':'rovella','doom reapers tv':'doom reapers','singuerlin cp':'singuerlin cf','r c recreativo esports':'rc recreativo h','canateam esports':'canateam'};
 var canonicalDisplay={'black hawks':'Black Hawks','chile eu':'Chile EU'};
 function displayNameForSeason(name,season){if(canonical(name)==='chile eu'&&seasonOrder(season)<=3)return 'Chile';return name;}
 function canonical(x){var n=norm(x);return aliases[n]||n;}
 /* Role assignment source. Add verified assignments here or as clubRole/isCaptain/isManager
    on a player-bot record: { "Club": { "EA ID": ["C","MG"] } }.
    C = Capitán (encargado del equipo); MG = Manager (gestiona el equipo).
    No badge is guessed when no assignment is recorded. */
 window.VPCL_CLUB_ROLES=window.VPCL_CLUB_ROLES||{};
 /* Season squads are separate: a player in Temporada III is not mixed with
    Temporada VI. Add verified season rosters here as EA IDs or player
    objects: { "Club": { "Temporada III": ["EA ID", ...] } }.
    VPCL allows at most 25 players per club and season. */
 window.VPCL_CLUB_SEASON_SQUADS=window.VPCL_CLUB_SEASON_SQUADS||{};
 /* Official VPCL squad (max 25) per EAFC Stats, by club and season:
    { "Club": { "Temporada VI": ["EA ID", ...] } }. When present it
    overrides the EA Clubs member list, which can exceed 25. */
 window.VPCL_SQUADS_EAFCSTATS=window.VPCL_SQUADS_EAFCSTATS||{};
 /* VPCL Italia Stagione 1 founder clubs: add each confirmed club name here;
    they get the same EQUIPO FUNDADOR label as España Temporada I clubs. */
 window.VPCL_FOUNDER_CLUBS_ITALIA=window.VPCL_FOUNDER_CLUBS_ITALIA||[];
 var VPCL_SQUAD_LIMIT=25;
 /* Didac confirmed 2026-12-24: these Season VI clubs are default;
    no EA squad/bots are pending for them. */
 var DEFAULT_CLUBS=['The Furias eSports','Prime Kronos'];
 function isDefaultClub(club){return DEFAULT_CLUBS.some(function(n){return sameClub(n,club.name);});}
 function clubList(){
  var out=[];
  (window.DIVISIONS||[]).forEach(function(d){(d.table||[]).forEach(function(r,i){out.push({name:r[0],division:d,pos:i+1,row:r,current:true});});});
  return out;
 }
 function archiveSeasonLabel(a){
  if(!a)return '';
  if(a.comp==='Supercopa')return {'Edición I':'Temporada III','Edición II':'Temporada IV','Edición III':'Temporada V'}[a.season]||a.season;
  if(a.comp==='Copa VPCL'&&/^Edición/.test(a.season))return a.season.replace('Edición','Temporada');
  if(a.comp==='VPCL Tournament')return 'Temporada II';
  return a.season;
 }
 function titleSeasonLabel(a){
  if(a.comp==='Supercopa')return a.season+' ('+archiveSeasonLabel(a)+')';
  if(a.comp==='Copa VPCL'&&/^Edición/.test(a.season))return a.season+' ('+archiveSeasonLabel(a)+')';
  return a.season;
 }
 function findClub(key){
  var clubs=clubList(),n=norm(decodeURIComponent(key||'').replace(/-/g,' '));
  var current=clubs.filter(function(c){return canonical(c.name)===canonical(n)||slug(c.name)===key;})[0];
  if(current)return current;
  /* Every TransferPlay club gets the same profile as a Temporada VI club,
     even if it is no longer in VI. Names are kept exactly as each source
     spells them; variants are not merged without verification. */
  var names=[];
  (window.ARCHIVE||[]).forEach(function(a){(a.teams||[]).forEach(function(t){
   var name=String(t||'').trim();
   if(name&&names.indexOf(name)<0)names.push(name);
  });});
  var name=names.filter(function(x){return norm(x)===n||slug(x)===key||canonical(x)===canonical(n);})[0];
  if(!name)return null;
  name=canonicalDisplay[canonical(name)]||name;
  var latest=null;
  (window.ARCHIVE||[]).forEach(function(a){
   (a.tables||[]).forEach(function(table){table.forEach(function(r){
    if(sameClub(r[1],name)){
     var cand={season:archiveSeasonLabel(a),comp:a.comp,pos:+r[0]||r[0],row:[name,+r[2]||0,+r[3]||0,+r[4]||0,+r[5]||0,+r[6]||0,+r[7]||0,+r[9]||0],order:seasonOrder(archiveSeasonLabel(a))};
     if(!latest||cand.order>=latest.order)latest=cand;
    }
   });});
  });
  return {name:name,historical:true,current:false,
   division:{id:'historico',name:latest?latest.comp:'Histórico VPCL',tier:latest?latest.season:'Temporadas I–V',table:[],rounds:[]},
   pos:latest?latest.pos:'—',row:latest?latest.row:[name,0,0,0,0,0,0,0],
   latestSeason:latest?latest.season:'',latestComp:latest?latest.comp:''};
 }
 function sameClub(a,b){return canonical(a)===canonical(b);}
 function squadFor(club){
  var target=norm(club.name);
  return (window.VPCL_PLAYER_BOTS||[]).filter(function(b){
   var bc=norm(b.club); bc=aliases[bc]||bc;
   return bc===target||target.indexOf(bc+' ')===0||target.indexOf(' '+bc)>=0||bc.indexOf(target)===0;
  }).sort(function(a,b){return (+b.eaStats.gamesPlayed||0)-(+a.eaStats.gamesPlayed||0)||(+b.eaStats.ratingAve||0)-(+a.eaStats.ratingAve||0);});
 }
 function seasonSquadsFor(club,squad,progress){
  var seasons=[],seen={};
  /* One separate squad section for every season the club actually played,
     from TransferPlay participation (league, Copa, Supercopa, play-offs)
     and, for current clubs, EAFC Stats Temporada VI. */
  (window.ARCHIVE||[]).forEach(function(a){
   if((a.teams||[]).some(function(t){return sameClub(t,club.name);})){
    var season=archiveSeasonLabel(a);
    if(season&&!seen[season]){seen[season]=1;seasons.push(season);}
   }
  });
  progress.forEach(function(p){if(!seen[p.season]){seen[p.season]=1;seasons.push(p.season);}});
  if(club.current&&!seen['Temporada VI'])seasons.unshift('Temporada VI');
  seasons.sort(function(a,b){return seasonOrder(b)-seasonOrder(a);});
  var configured=Object.assign({},window.VPCL_CLUB_SEASON_SQUADS[club.name]||{},window.VPCL_SQUADS_EAFCSTATS[club.name]||{});
  return seasons.map(function(season){
   var entries=configured[season],players=[];
   if(Array.isArray(entries)){
    entries.forEach(function(entry){
     var found=null;
     if(entry&&typeof entry==='object'&&entry.eaId)found=entry;
     else found=(window.VPCL_PLAYER_BOTS||[]).filter(function(b){return b.eaId===entry||b.vpclId===entry;})[0]||null;
     if(found&&players.indexOf(found)<0)players.push(found);
    });
   }else if(season==='Temporada VI'){
    players=squad.slice();
   }
   players.sort(function(a,b){return (+((b.eaStats||{}).gamesPlayed)||0)-(+((a.eaStats||{}).gamesPlayed)||0)||(+((b.eaStats||{}).ratingAve)||0)-(+((a.eaStats||{}).ratingAve)||0);});
   return {season:season,total:players.length,players:players.slice(0,VPCL_SQUAD_LIMIT),configured:Array.isArray(entries),stats:progress.filter(function(x){return x.season===season;})};
  });
 }
 function rolesFor(club,b){
  var roles=[];
  function add(r){r=String(r||'').toUpperCase();if((r==='C'||r==='MG')&&roles.indexOf(r)<0)roles.push(r);}
  if(b.isCaptain||norm(b.clubRole)==='captain'||norm(b.clubRole)==='capitan')add('C');
  if(b.isManager||norm(b.clubRole)==='manager'||norm(b.role)==='manager')add('MG');
  (Array.isArray(b.clubRoles)?b.clubRoles:[]).forEach(add);
  var byClub=window.VPCL_CLUB_ROLES[club.name]||{};
  var assigned=byClub[b.eaId]||byClub[b.vpclId]||[];
  (Array.isArray(assigned)?assigned:[assigned]).forEach(add);
  return roles;
 }
 function roleBadges(club,b){
  return rolesFor(club,b).map(function(r){
   var label=r==='C'?'Capitán · encargado del equipo':'Manager · gestiona el equipo';
   return ' <span class="club-role club-role-'+r.toLowerCase()+'" title="'+label+'" aria-label="'+label+'">'+r+'</span>';
  }).join('');
 }
 function usualPosition(b){
  /* VPCL positions only; no EA favourite position. */
  return (b.positions||[]).join(' · ')||'Posición VPCL por confirmar';
 }
 function allMatchesFor(club){
  /* Every VPCL match of the club, all seasons/competitions. */
  var groups=[];
  (window.ARCHIVE||[]).forEach(function(a){
   var list=[];
   (a.rounds||[]).forEach(function(r){(r.matches||[]).forEach(function(m){
    var home=(a.teams||[])[m[1]],away=(a.teams||[])[m[3]];
    if(home&&away&&(sameClub(home,club.name)||sameClub(away,club.name))){
     var seasonLabel=archiveSeasonLabel(a);
     list.push({date:m[0]||'',home:displayNameForSeason(home,seasonLabel),hg:m[2],away:displayNameForSeason(away,seasonLabel),ag:m[4],round:r.n||''});
    }
   });});
   if(list.length)groups.push({season:archiveSeasonLabel(a),comp:a.comp,order:seasonOrder(archiveSeasonLabel(a)),matches:list});
  });
  if(club.current){
   var vi=[];
   (club.division.rounds||[]).forEach(function(r){(r.matches||[]).forEach(function(m){
    if(sameClub(m[0],club.name)||sameClub(m[2],club.name))vi.push({date:r.date||'',home:m[0],hg:m[1],away:m[2],ag:m[3],round:r.n});
   });});
   if(vi.length)groups.push({season:'Temporada VI',comp:club.division.name,order:6,matches:vi});
  }
  return groups.sort(function(a,b){return b.order-a.order||a.comp.localeCompare(b.comp,'es');});
 }
 function matchesFor(club){
  var out=[]; if(!club.current)return out;
  (club.division.rounds||[]).forEach(function(r){(r.matches||[]).forEach(function(m){
   if(m[0]===club.name||m[2]===club.name)out.push({round:r.n,date:r.date||'',m:m});
  });});
  return out.reverse();
 }
 function seasonOrder(label){
  var m=/(VI|IV|V|III|II|I)\s*$/.exec(label||'');
  return {I:1,II:2,III:3,IV:4,V:5,VI:6}[m&&m[1]]||0;
 }
 function isFounder(club){
  /* España: only the first 10 clubs of Temporada I (Premier I, the only
     division then; Copa VPCL Temporada I does not count). Italia:
     confirmed Stagione 1 club. */
  if((window.VPCL_FOUNDER_CLUBS_ITALIA||[]).some(function(n){return sameClub(n,club.name);}))return true;
  return (window.ARCHIVE||[]).some(function(a){
   return a.comp==='Premier'&&archiveSeasonLabel(a)==='Temporada I'&&(a.teams||[]).slice(0,10).some(function(t){return sameClub(t,club.name);});
  });
 }
 function founderBadge(club){
  return isFounder(club)?' <span class="club-founder" title="Equipo fundador de VPCL">EQUIPO FUNDADOR</span>':'';
 }
 var trophiesLoading=false;
 function loadTrophies(root){
  if(window.VPCL_TROPHIES||trophiesLoading)return;
  trophiesLoading=true;
  var sc=document.createElement('script');
  sc.src='trophies.js?v=20261222-trofeos-foto-webp1';
  sc.onload=function(){
   root.querySelectorAll('img.club-trophy[data-trophy-key]').forEach(function(img){
    var src=(window.VPCL_TROPHIES||{})[img.dataset.trophyKey];
    if(src)img.src=src;
   });
  };
  sc.onerror=function(){trophiesLoading=false;};
  document.head.appendChild(sc);
 }
 function titlesFor(club){
  var titles=[];
  /* TransferPlay called it "Supercopa"; on EAFC Stats it is the same
     competition, "Supercopa VPCL", so both names count as one title. */
  function compName(comp){return comp==='Supercopa'?'Supercopa VPCL':comp;}
  (window.ARCHIVE||[]).forEach(function(a){
   if(/^Play-off/.test(a.comp)||a.comp==='Liga clasificatoria'||a.comp==='VPCL Tournament')return; /* sub-competitions are not main titles */
   if(a.champion&&sameClub(a.champion,club.name))titles.push({comp:compName(a.comp),season:titleSeasonLabel(a),order:seasonOrder(archiveSeasonLabel(a))});
  });
  if(club.current&&club.pos===1)titles.push({comp:club.division.name,season:'Temporada VI',order:6});
  if(sameClub(club.name,'Doom Reapers'))titles.push({comp:'Supercopa VPCL',season:'Edición V (Temporada VI)',order:6});
  return titles.sort(function(a,b){return a.order-b.order||a.comp.localeCompare(b.comp,'es');});
 }
 function groupedTitles(titles){
  /* Repeated titles in the same competition share one card, with every
     season they were won joined underneath. */
  var groups={},order=[];
  titles.forEach(function(t){
   var g=groups[t.comp];
   if(!g){g=groups[t.comp]={comp:t.comp,seasons:[],order:t.order,kind:t.kind||''};order.push(g);}
   if(g.seasons.indexOf(t.season)<0)g.seasons.push(t.season);
  });
  return order;
 }

 function promotionsFor(club){
  /* Sub-competitions (promotion play-offs, the qualifying league and the
     VPCL Tournament with Heaver League) are highlighted separately from
     main-competition titles: only the five divisions, Copa VPCL and
     Supercopa VPCL count as main titles. */
  var wins=[];
  (window.ARCHIVE||[]).forEach(function(a){
   if((/^Play-off/.test(a.comp)||a.comp==='Liga clasificatoria'||a.comp==='VPCL Tournament')&&a.champion&&sameClub(a.champion,club.name))
    wins.push({comp:a.comp,season:archiveSeasonLabel(a),order:seasonOrder(archiveSeasonLabel(a)),kind:a.comp==='Liga clasificatoria'?'clasificatoria':(a.comp==='VPCL Tournament'?'tournament':'playoff')});
  });
  var vi={'Nastel':'Play-off a Primera','NYTO':'Play-off a Championship','Rovella':'Play-off a One','Zenithf FCB':'Play-off a VPCL Two'};
  Object.keys(vi).forEach(function(name){
   if(sameClub(club.name,name))wins.push({comp:vi[name],season:'Temporada VI',order:6,kind:'playoff'});
  });
  return wins.sort(function(a,b){return a.order-b.order||a.comp.localeCompare(b.comp,'es');});
 }
 function trophyImg(comp,playoff){
  /* Exact trophy images supplied by Didac (trophies.js), transparent PNG.
     Copa VPCL is the black trophy with the V; Supercopa is the VPCL trophy. */
  /* Only the exact trophies Didac supplied. Competitions without a supplied
     trophy (VPCL Two, National League, VPCL Tournament) get no substitute. */
  var key='';
  if(/Supercopa/.test(comp))key='supercopa';
  else if(/Copa VPCL/.test(comp))key='copa';
  else if(/Premier|Primera/.test(comp))key='premier';
  else if(/Championship|Segunda/.test(comp))key='championship';
  else if(/(^| )One( |$)/.test(comp))key='one';
  if(!key)return '';
  var src=(window.VPCL_TROPHIES||{})[key]||'';
  return '<span class="club-trophy-wrap"><img class="club-trophy" data-trophy-key="'+key+'"'+(src?' src="'+src+'"':'')+' alt="Trofeo '+esc(comp)+'" loading="lazy" decoding="async">'+
   (playoff?'<span class="club-trophy-arrow" aria-hidden="true">⬆</span>':'')+'</span>';
 }
 function crestHistoryFor(club){
  /* One card per crest variant: the same crest used in several competitions
     or seasons is grouped, labelled month/year from when it first appears
     in VPCL until it changes, or "actualidad" if it is the current crest. */
  var variants={},order=[];
  function add(season,src,start,end,current){
   if(!src)return;
   var v=variants[src];
   if(!v){v=variants[src]={src:src,start:start||'',end:end||'',current:false,seasons:[]};order.push(v);}
   if(start&&(!v.start||start<v.start))v.start=start;
   if(end&&(!v.end||end>v.end))v.end=end;
   if(current)v.current=true;
   if(season&&v.seasons.indexOf(season)<0)v.seasons.push(season);
  }
  (window.ARCHIVE||[]).forEach(function(a){
   var idx=-1;
   (a.teams||[]).forEach(function(t,i){if(sameClub(t,club.name))idx=i;});
   if(idx<0)return;
   var logos=(window.HIST_LOGOS||{})[a.comp+'|'+a.season]||{};
   var src=window.crestLookup?(window.crestLookup(logos,club.name)||window.crestLookup(logos,a.teams[idx])):'';
   if(!src)return;
   var dates=[];
   (a.rounds||[]).forEach(function(r){(r.matches||[]).forEach(function(m){
    if(/^\d{4}-\d{2}-\d{2}/.test(m[0]||'')&&(m[1]===idx||m[3]===idx))dates.push(m[0].slice(0,7));
   });});
   if(!dates.length)(a.rounds||[]).forEach(function(r){(r.matches||[]).forEach(function(m){
    if(/^\d{4}-\d{2}-\d{2}/.test(m[0]||''))dates.push(m[0].slice(0,7));
   });});
   dates.sort();
   add(a.season,src,dates[0]||'',dates[dates.length-1]||'',false);
  });
  var months={ene:'01',feb:'02',mar:'03',abr:'04',may:'05',jun:'06',jul:'07',ago:'08',sep:'09',oct:'10',nov:'11',dic:'12'};
  var viDates=[];
  (club.division.rounds||[]).forEach(function(r){
   var m=/(ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic)/.exec(r.date||'');
   if(!m)return;
   if((r.matches||[]).some(function(x){return x[0]===club.name||x[2]===club.name;}))viDates.push('2026-'+months[m[1]]);
  });
  viDates.sort();
  if(club.current)add('Temporada VI',window.crestSrc?window.crestSrc(club.name):'',viDates[0]||'2026-10',viDates[viDates.length-1]||'',true);
  var names=['ene.','feb.','mar.','abr.','may.','jun.','jul.','ago.','sep.','oct.','nov.','dic.'];
  function monthYear(ym){
   var p=/^(\d{4})-(\d{2})$/.exec(ym||'');
   return p?names[+p[2]-1]+' '+p[1]:'';
  }
  order.forEach(function(v){
   v.seasons.sort(function(a,b){return seasonOrder(a)-seasonOrder(b);});
   var from=monthYear(v.start),to=v.current?'actualidad':monthYear(v.end);
   v.period=from&&to&&from!==to?from+' – '+to:(from||to||v.seasons.join(' · '));
  });
  /* Current crest first, then older crests going down. */
  return order.sort(function(a,b){
   return (b.current?1:0)-(a.current?1:0)||(b.end||b.start||'').localeCompare(a.end||a.start||'')||(b.start||'').localeCompare(a.start||'');
  });
 }
 function progressFor(club){
  var rows=[];
  (window.ARCHIVE||[]).forEach(function(a){
   (a.tables||[]).forEach(function(table){
    table.forEach(function(r){
     if(sameClub(r[1],club.name))rows.push({season:archiveSeasonLabel(a),comp:a.comp,pos:r[0],played:r[2],won:r[3],drawn:r[4],lost:r[5],gf:r[6],ga:r[7],points:r[9],order:seasonOrder(archiveSeasonLabel(a))});
    });
   });
  });
  if(club.current){var r=club.row;
  rows.push({season:'Temporada VI',comp:club.division.name,pos:club.pos,played:r[1],won:r[2],drawn:r[3],lost:r[4],gf:r[5],ga:r[6],points:r[7],order:6});}
  return rows.sort(function(a,b){return b.order-a.order||a.comp.localeCompare(b.comp,'es');});
 }
 function standingsHTML(club){
  return '<div class="tablewrap"><table class="standings"><thead><tr><th>#</th><th class="l">Club</th><th>PJ</th><th>PG</th><th>PE</th><th>PP</th><th>GF</th><th>GC</th><th>Pts</th></tr></thead><tbody>'+
   club.division.table.map(function(r,i){
    var current=sameClub(r[0],club.name);
    return '<tr'+(current?' class="club-current-row"':'')+'><td>'+(i+1)+'</td><td class="l teamname"><a href="#club/'+slug(r[0])+'">'+(window.crestImg?window.crestImg(r[0]):'')+' '+esc(r[0])+'</a></td><td>'+r[1]+'</td><td>'+r[2]+'</td><td>'+r[3]+'</td><td>'+r[4]+'</td><td>'+r[5]+'</td><td>'+r[6]+'</td><td><b>'+r[7]+'</b></td></tr>';
   }).join('')+'</tbody></table></div>';
 }
 function ensureStyles(){
  if(document.getElementById('club-profile-styles'))return;
  var style=document.createElement('style');style.id='club-profile-styles';
  style.textContent=
   '.club-intro{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(230px,.7fr);gap:28px;align-items:start;padding:24px 0 8px}'+
   '.club-intro h1{display:flex;align-items:center;gap:16px}.club-intro h1 .crest,.club-intro h1 .crest-fallback{width:76px;height:76px}'+
   '.club-elo-label{color:#9be15d;font:800 12px ui-monospace,Menlo,monospace;letter-spacing:.14em;text-transform:uppercase}'+
   '.club-elo-value{font-size:clamp(52px,8vw,84px);font-weight:900;line-height:1;margin:8px 0}'+
   '.club-core{border-left:1px solid var(--line);padding-left:22px}.club-core h2{color:#9be15d;font:800 12px ui-monospace,Menlo,monospace;letter-spacing:.14em;text-transform:uppercase}'+
   '.club-core ol{list-style:none;padding:0;margin:14px 0}.club-core li{display:flex;justify-content:space-between;gap:14px;padding:7px 0;border-bottom:1px solid var(--line)}'+
   '.club-stat-grid{display:grid;grid-template-columns:repeat(6,1fr);gap:10px;margin:22px 0}.club-stat-grid .stat{border:1px solid var(--line);border-radius:14px}'+
   '.club-tabs{position:sticky;top:0;z-index:5;background:rgba(8,8,14,.94);padding:14px 0;border-bottom:1px solid var(--line)}'+
   '.club-role{display:inline-flex;align-items:center;justify-content:center;min-width:24px;height:24px;padding:0 6px;border-radius:999px;font:900 11px system-ui,sans-serif;vertical-align:2px}'+
   '.club-default{display:inline-flex;align-items:center;background:#5a5a69;color:#fff;border-radius:999px;padding:5px 12px;font:900 12px system-ui,sans-serif;letter-spacing:.08em;vertical-align:middle;white-space:nowrap}.club-founder{display:inline-flex;align-items:center;background:#ffd21f;color:#000;border:2px solid #000;border-radius:999px;padding:5px 12px;font:900 12px system-ui,sans-serif;letter-spacing:.08em;vertical-align:middle;white-space:nowrap}.club-role-c{background:#ffd21f;color:#111}.club-role-mg{background:#fff;color:#111;border:1px solid #ddd}'+
   '.club-honours,.club-crests,.club-progress{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:14px}'+
   '.club-card{border:1px solid var(--line);border-radius:16px;background:var(--panel);padding:20px}.club-card b{font-size:20px}.club-card span{display:block;color:var(--muted);margin-top:6px}'+
   '.club-crest-card{text-align:center}.club-crest-card img{width:112px;height:112px;object-fit:contain;margin:8px auto 14px;display:block}'+
   '.club-honour-card{text-align:center}.club-trophy-wrap{position:relative;display:block}.club-trophy{height:170px;width:auto;max-width:100%;object-fit:contain;display:block;margin:2px auto 12px;filter:drop-shadow(0 10px 18px rgba(0,0,0,.45))}.club-trophy-arrow{position:absolute;top:2px;right:12%;width:42px;height:42px;border-radius:50%;background:#35d46a;color:#07130b;font:900 24px/42px system-ui,sans-serif}'+
   '.club-honour-playoff{border:2px solid #35d46a;background:linear-gradient(160deg,rgba(53,212,106,.20),var(--panel) 55%);box-shadow:0 0 0 1px rgba(53,212,106,.35),0 12px 32px rgba(53,212,106,.14)}'+
   '.club-trophy-copa{filter:drop-shadow(0 0 14px rgba(255,0,95,.45)) drop-shadow(0 10px 18px rgba(0,0,0,.6))}'+
   '.club-playoff-badge{display:inline-block;background:#35d46a;color:#07130b;font:900 11px system-ui,sans-serif;letter-spacing:.08em;text-transform:uppercase;border-radius:999px;padding:4px 10px;margin-bottom:8px}'+
   '.club-current-row{background:rgba(255,0,95,.16);font-weight:800}'+
   '.club-season-squad{margin:28px 0}.club-season-squad>h3{display:flex;flex-wrap:wrap;align-items:center;gap:10px}.club-squad-count{background:rgba(255,0,95,.16);border:1px solid rgba(255,0,95,.55);border-radius:999px;padding:3px 10px;font-size:13px}'+
   '@media(max-width:760px){.club-intro{grid-template-columns:1fr}.club-core{border-left:0;padding-left:0}.club-stat-grid{grid-template-columns:repeat(2,1fr)}.club-tabs{overflow-x:auto;flex-wrap:nowrap}.club-tabs .tabbtn{white-space:nowrap}}';
  document.head.appendChild(style);
 }
 function loadElo(club){
  var value=document.getElementById('club-elo-value'),meta=document.getElementById('club-elo-meta');
  if(!value||!window.fetch)return;
  var season=club.current?'Temporada VI':(club.latestSeason||'Temporada VI');
  fetch('elo.json?v=20261222-elo-recalc').then(function(r){if(!r.ok)throw new Error(r.status);return r.json();}).then(function(data){
   var list=(data.seasons&&data.seasons[season])||data.clubs||[];
   var found=list.filter(function(c){return sameClub(c.club,club.name);})[0];
   var total=0,totalPlayed=0,seasonsCount=0;
   Object.keys(data.seasons||{}).forEach(function(sn){((data.seasons[sn])||[]).forEach(function(c){if(sameClub(c.club,club.name)){total+=+c.elo||0;totalPlayed+=+c.played||0;seasonsCount++;}});});
   if(found){value.textContent=found.elo;if(meta)meta.textContent='ELO registrado en el perfil · '+season+' · '+found.played+' partidos · parte de 0 cada temporada · ELO total sumando todas las temporadas: '+total+' ('+totalPlayed+' partidos en '+seasonsCount+' temporadas)';}
   else{value.textContent='0';if(meta)meta.textContent='ELO registrado en el perfil · '+season+' · parte de 0 esta temporada';}
  }).catch(function(){value.textContent='—';if(meta)meta.textContent='ELO no disponible en este momento';});
 }
 window.vpclClubHref=function(name){return '#club/'+slug(name);};
 window.renderClubProfile=function(key){
  ensureStyles();
  var root=document.getElementById('club-root'); if(!root)return false;
  var club=findClub(key);
  if(!club){root.innerHTML='<section class="block"><h1>Club no encontrado</h1><p><a href="#rankings">Ver clubes</a></p></section>';return true;}
  var r=club.row,squad=squadFor(club),matches=matchesFor(club),titles=titlesFor(club),crests=crestHistoryFor(club),progress=progressFor(club),allMatches=allMatchesFor(club);
  var eaClubId=squad.length?squad[0].eaClubId:'';
  var core=squad.slice().sort(function(a,b){return (+b.eaStats.ratingAve||0)-(+a.eaStats.ratingAve||0)||(+b.eaStats.gamesPlayed||0)-(+a.eaStats.gamesPlayed||0);}).slice(0,5);
  var assignedRoles=squad.reduce(function(n,b){return n+rolesFor(club,b).length;},0);

  var seasonSquads=seasonSquadsFor(club,squad,progress);
  var playersHTML='<section class="block club-panel" data-club-panel="players"><p class="eyebrow">Plantilla por temporadas</p><h2 class="title">Jugadores</h2>'+
   '<p class="note">Cada temporada va en un apartado separado, con un máximo de <b>25 jugadores por club</b>. Los jugadores de una temporada no se mezclan con los de otra.</p>'+
   '<p class="note"><span class="club-role club-role-c">C</span> <b>Capitán</b>, encargado del equipo · <span class="club-role club-role-mg">MG</span> <b>Manager</b>, gestiona el equipo.'+
   (assignedRoles?'':' Todavía no consta la asignación C/MG de este club en los datos verificados; la etiqueta aparecerá junto a su ID cuando se asigne.')+'</p>';
  seasonSquads.forEach(function(group){
   playersHTML+='<section class="club-season-squad" data-season-squad="'+esc(group.season)+'"><h3 class="subhead">'+esc(group.season)+' <span class="club-squad-count">'+group.players.length+' / 25 jugadores</span></h3>';
   if(group.stats&&group.stats.length){
    playersHTML+='<h4 class="subhead">Estadísticas del club · '+esc(group.season)+'</h4><div class="tablewrap"><table class="standings"><thead><tr><th class="l">Competición</th><th>Pos.</th><th>PJ</th><th>PG</th><th>PE</th><th>PP</th><th>GF</th><th>GC</th><th>Pts</th></tr></thead><tbody>'+
     group.stats.map(function(x){return '<tr><td class="l">'+esc(x.comp)+'</td><td>'+esc(x.pos)+'º</td><td>'+esc(x.played)+'</td><td>'+esc(x.won)+'</td><td>'+esc(x.drawn)+'</td><td>'+esc(x.lost)+'</td><td>'+esc(x.gf)+'</td><td>'+esc(x.ga)+'</td><td><b>'+esc(x.points)+'</b></td></tr>';}).join('')+
     '</tbody></table></div>';
   }
   if(group.players.length){
    if(group.season==='Temporada VI'&&!group.configured)
     playersHTML+='<p class="note">Plantilla VPCL de 25 jugadores según EAFC Stats. Mientras se carga la plantilla oficial de EAFC Stats, se muestran 25 miembros EA Clubs verificados el 21 de diciembre de 2026, ordenados por partidos EA; «Partidos» son partidos del jugador en EA Clubs.</p>';
    if(group.total>VPCL_SQUAD_LIMIT)
     playersHTML+='<p class="note">Constan '+group.total+' miembros EA verificados para este club; por el límite VPCL se muestran 25, ordenados por partidos EA, hasta confirmar la inscripción exacta de la temporada.</p>';
    playersHTML+='<div class="tablewrap"><table class="standings"><thead><tr><th class="l">Jugador (EA ID)</th><th class="l">Posición habitual</th><th>Partidos VPCL del club</th></tr></thead><tbody>'+
     group.players.map(function(b){
      return '<tr><td class="l teamname"><a href="#player/'+encodeURIComponent(b.eaId)+'">'+esc(b.eaId)+'</a>'+roleBadges(club,b)+'</td><td class="l">'+esc(usualPosition(b))+'</td><td><b>'+esc(club.row[1])+'</b></td></tr>';}).join('')+
     '</tbody></table></div><p class="note">Estadísticas solo de partidos VPCL. Las estadísticas individuales VPCL se añadirán cuando consten alineaciones/partidos VPCL por jugador; no se muestran estadísticas EA Clubs.</p>';
   }else if(group.season==='Temporada VI'){
    playersHTML+=isDefaultClub(club)?'<p class="note"><b>Club default en Temporada VI.</b> No tiene plantilla ni cuentas bot pendientes; no se le asignan jugadores ni estadísticas individuales.</p>':'<p class="note"><b>Plantilla pendiente de cargar.</b> Este club aún no tiene jugadores EA Clubs verificados en la web por el límite de EA; no se inventan jugadores, capitanes, managers ni estadísticas.</p>';
   }else{
    playersHTML+='<p class="note"><b>Plantilla y estadísticas individuales de '+esc(group.season)+' no disponibles en la fuente pública verificada.</b> TransferPlay no expone una plantilla fiable separada por temporada para este club (su lista general de jugadores mezcla etapas/clubes y las estadísticas completas quedan tras app/login), así que no se inventan nombres ni se reparten jugadores de otra temporada. Sí constan arriba las estadísticas del club y, en Progreso, sus partidos y ELO de la temporada.</p>';
   }
   playersHTML+='</section>';
  });
  playersHTML+='</section>';

  var promotions=promotionsFor(club);
  var honoursHTML='<section class="block club-panel" data-club-panel="honours" hidden><p class="eyebrow">Palmarés VPCL · España</p><h2 class="title">'+titles.length+(titles.length===1?' título':' títulos')+'</h2>'+
   (titles.length?'<h3 class="subhead">Competiciones principales</h3><div class="club-honours">'+
     groupedTitles(titles).map(function(t,i){return '<article class="club-card club-honour-card">'+trophyImg(t.comp,false)+'<b>'+esc(t.comp)+(t.seasons.length>1?' ×'+t.seasons.length:'')+'</b><span>Campeón · '+esc(t.seasons.join(' · '))+'</span></article>';}).join('')+
    '</div>':'')+
   (promotions.length?'<h3 class="subhead">Subcompeticiones</h3><div class="club-honours">'+
     groupedTitles(promotions).map(function(t,i){var clas=t.kind==='clasificatoria',tour=t.kind==='tournament';return '<article class="club-card club-honour-card club-honour-playoff"><span class="club-playoff-badge">'+(clas?'Primer clasificado':(tour?'Subcompetición ganada':'⬆ Ascenso ganado'))+'</span>'+trophyImg(t.comp,!clas&&!tour)+'<b>'+esc(t.comp)+(t.seasons.length>1?' ×'+t.seasons.length:'')+'</b><span>'+(clas?'Liga clasificatoria · primer clasificado':(tour?'Torneo colaborativo con Heaver League (liga italiana) · ganador':'Play-off de ascenso ganado'))+' · '+esc(t.seasons.join(' · '))+'</span></article>';}).join('')+
    '</div>':'')+
   ((!titles.length&&!promotions.length)?'<p class="note">Este club todavía no tiene títulos ni subcompeticiones ganadas en VPCL España.</p>':'')+
   (promotions.length?'<p class="note">Las subcompeticiones (play-offs de ascenso, liga clasificatoria y VPCL Tournament con Heaver League) se remarcan en verde; no suman como título de competición principal. Solo suman las cinco divisiones, la Copa VPCL y la Supercopa VPCL.</p>':'')+'</section>';

  var crestsHTML='<section class="block club-panel" data-club-panel="crests" hidden><p class="eyebrow">Historial de escudos</p><h2 class="title">Escudos en VPCL</h2>'+
   (crests.length?'<div class="club-crests">'+crests.map(function(c){return '<article class="club-card club-crest-card"><img src="'+esc(c.src)+'" alt="Escudo de '+esc(club.name)+' · '+esc(c.period)+'"><b>'+esc(c.period)+'</b></article>';}).join('')+'</div>'
    :'<p class="note">No consta un escudo histórico verificado para este club.</p>')+
   '<p class="note">Cada variante aparece una sola vez, solo con su fecha: desde el mes y año en que consta hasta su cambio o la actualidad.</p></section>';

  var progressHTML='<section class="block club-panel" data-club-panel="progress" hidden><p class="eyebrow">Progreso</p><h2 class="title">Trayectoria, clasificación y partidos</h2>'+
   '<h3 class="subhead">Cómo quedó en cada competición</h3><div class="club-progress">'+progress.map(function(p){
    return '<article class="club-card"><b>'+esc(p.pos)+'.º · '+esc(p.comp)+'</b><span>'+esc(p.season)+' · '+esc(p.points)+' puntos</span><span>'+esc(p.played)+' PJ · '+esc(p.won)+' PG · '+esc(p.drawn)+' PE · '+esc(p.lost)+' PP · '+esc(p.gf)+' GF · '+esc(p.ga)+' GC</span></article>';
   }).join('')+'</div>'+
   (club.current?'<h3 class="subhead">Clasificación · '+esc(club.division.name)+' · Temporada VI</h3>'+standingsHTML(club)+
   '<h3 class="subhead">Partidos · Temporada VI</h3><div class="matches-grid">'+
   matches.map(function(x){var m=x.m;return '<div class="match"><span class="mround">J'+x.round+(x.date?' · '+esc(x.date):'')+'</span><span>'+(window.crestImg?window.crestImg(m[0]):'')+' '+esc(m[0])+'</span><b>'+esc(m[1])+'–'+esc(m[3])+'</b><span>'+esc(m[2])+' '+(window.crestImg?window.crestImg(m[2]):'')+'</span></div>';}).join('')+
   '</div>':'')+
   '<h3 class="subhead">Todos los partidos VPCL · '+allMatches.reduce(function(n,g){return n+g.matches.length;},0)+'</h3>'+
   allMatches.map(function(g){return '<h4 class="subhead">'+esc(g.comp)+' · '+esc(g.season)+' · '+g.matches.length+' partidos</h4><div class="matches-grid">'+
    g.matches.map(function(m){return '<div class="match"><span class="mround">'+esc(m.date||('J'+m.round))+'</span><span>'+(window.crestImg?window.crestImg(m.home):'')+' '+esc(m.home)+'</span><b>'+esc(m.hg)+'–'+esc(m.ag)+'</b><span>'+esc(m.away)+' '+(window.crestImg?window.crestImg(m.away):'')+'</span></div>';}).join('')+'</div>';}).join('')+
   '</section>';

  root.innerHTML='<p class="crumbs"><a href="#spain">← VPCL España</a>'+(club.current?' / <a href="#division/'+club.division.id+'/vi">'+esc(club.division.name)+'</a>':' / Histórico')+' / '+esc(club.name)+'</p>'+
   '<div class="club-intro"><div><p class="eyebrow">Perfil del club · '+esc(club.division.tier)+' '+esc(club.division.name)+(club.current?' · Temporada VI':' · histórico TransferPlay')+'</p>'+
   '<h1>'+(window.crestImg?window.crestImg(club.name):'')+'<span>'+esc(club.name)+'</span>'+founderBadge(club)+(isDefaultClub(club)?' <span class="club-default" title="Club default en Temporada VI">DEFAULT</span>':'')+'</h1>'+
   '<p class="club-elo-label">Índice ELO del equipo</p><div class="club-elo-value" id="club-elo-value">…</div>'+
   '<p class="sub"><b id="club-elo-meta">Cargando ELO VPCL…</b><br>El ELO de equipos VPCL empieza en 0 para cada club en cada temporada, se reinicia a 0 la siguiente y se mueve con cada partido según la dificultad: ganar a un rival fuerte suma más, perder con uno débil resta más, y puede quedar en negativo.</p>'+
   '<p class="sub">'+(club.pos==='—'?'':club.pos+'.º clasificado · ')+r[7]+' puntos'+(eaClubId?' · EA Club ID '+esc(eaClubId):'')+' · '+titles.length+(titles.length===1?' título VPCL':' títulos VPCL')+'</p></div>'+
   '<aside class="club-core"><h2>Núcleo del equipo</h2>'+(core.length?'<ol>'+core.map(function(b,i){return '<li><span>#'+(i+1)+' <a href="#player/'+encodeURIComponent(b.eaId)+'">'+esc(b.eaId)+'</a>'+roleBadges(club,b)+'</span><b>'+esc(club.row[1])+' PJ VPCL'+'</b></li>';}).join('')+'</ol><p class="note">Mejor rating EA Clubs de la plantilla verificada.</p>':(isDefaultClub(club)?'<p class="note">Club default en Temporada VI: sin plantilla ni bots pendientes.</p>':'<p class="note">Plantilla EA Clubs pendiente de cargar.</p>'))+'</aside></div>'+
   '<div class="club-stat-grid">'+
   [['Partidos',r[1]],['Victorias',r[2]],['Empates',r[3]],['Derrotas',r[4]],['GF',r[5]],['GC',r[6]]].map(function(x){return '<div class="stat"><b>'+x[1]+'</b><span>'+x[0]+' · '+(club.current?'Temporada VI':esc(club.latestSeason||'histórico'))+'</span></div>';}).join('')+'</div>'+
   '<div class="tabs club-tabs" role="tablist" aria-label="Perfil del club">'+
   '<button class="tabbtn on" type="button" role="tab" aria-selected="true" data-club-tab="players">Jugadores</button>'+
   '<button class="tabbtn" type="button" role="tab" aria-selected="false" data-club-tab="honours">Palmarés</button>'+
   '<button class="tabbtn" type="button" role="tab" aria-selected="false" data-club-tab="crests">Escudos</button>'+
   '<button class="tabbtn" type="button" role="tab" aria-selected="false" data-club-tab="progress">Progreso</button></div>'+
   playersHTML+honoursHTML+crestsHTML+progressHTML;

  root.querySelectorAll('[data-club-tab]').forEach(function(button){
   button.addEventListener('click',function(){
    root.querySelectorAll('[data-club-tab]').forEach(function(b){var on=b===button;b.classList.toggle('on',on);b.setAttribute('aria-selected',on?'true':'false');});
    root.querySelectorAll('[data-club-panel]').forEach(function(panel){panel.hidden=panel.dataset.clubPanel!==button.dataset.clubTab;});if(button.dataset.clubTab==='honours')loadTrophies(root);
   });
  });
  loadElo(club);
  if(window.requestIdleCallback)requestIdleCallback(function(){loadTrophies(root);},{timeout:2500});else setTimeout(function(){loadTrophies(root);},800);
  document.title=club.name+' — VPCL';
  return true;
 };
})();
if(location.hash.indexOf('#club/')===0)window.dispatchEvent(new Event('hashchange'));
