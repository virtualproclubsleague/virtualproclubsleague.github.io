/* Club profiles: intro/ELO, players with C/MG roles, honours, crest history and progress. */
(function(){
 function esc(x){return String(x==null?'':x).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
 function norm(x){return String(x||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').replace(/\s+/g,' ').trim();}
 function slug(x){return norm(x).replace(/ /g,'-');}
 /* English base text so the site translator renders every language. */
 function seasonEn(x){return String(x||'').replace(/Temporada/g,'Season').replace(/Edición/g,'Edition');}
 function compEn(x){return {'Liga clasificatoria':'Qualifying League','Play-off a Primera':'Promotion play-off to Premier','Play-off a Segunda':'Promotion play-off to Championship','Play-off a Championship':'Promotion play-off to Championship','Play-off a One':'Promotion play-off to One','Play-off a VPCL Two':'Promotion play-off to VPCL Two','Supercopa':'Supercopa VPCL','Histórico VPCL':'VPCL history'}[x]||x;}
 var aliases={'notinghan prisa':'nothingan prisa','nothingam prisas':'nothingan prisa','exile':'exile reapers','rikisimo':'rikisimo splash','chile':'chile eu','black hawks':'black hawks fc','nastel fc':'nastel','nyto esports':'nyto','rovella esports':'rovella','doom reapers tv':'doom reapers','singuerlin cf':'singuerlin cp','r c recreativo esports':'r c recreativo esports','rc recreativo h':'r c recreativo esports','canateam':'canateam esports','canateam esports':'canateam esports','canateam esports esports':'canateam esports','aurum gold':'ave fenix','gladiators evo':'purple gang','purple gang':'purple gang','aguilas doradas':'aguilas doradas','axia esports':'axia esports','bl4ck arrow':'bl4ck arrow','cordoba legends':'cordoba legends','drakotitans':'helltitans cf','drakotitans cf':'helltitans cf','helltitans':'helltitans cf','la perla turca':'la perla turca','malakito':'malakito fc','maldicion dacci':'maldicion dacci','venus':'venus esports','ave fenix fc':'ave fenix','golden lions':'golden lions fc','goldenlions fc':'golden lions fc','golden lions fc fc':'golden lions fc','blacks owls fc':'black owls fc','vozka junior cf':'vozka juniors cf','troit1 fc':'troit1a lgf','troit1a':'troit1a lgf','moon wolf':'moon wolf esports','default':'vpcl default','vpcl defualt':'vpcl default','aguilas doradas':'aguilas doradas'};
 var canonicalDisplay={'purple gang':'Purple Gang','aguilas doradas':'Águilas Doradas','axia esports':'Axia Esports','bl4ck arrow':'Bl4ck Arrow','cordoba legends':'Córdoba Legends','helltitans cf':'Helltitans CF','la perla turca':'La Perla Turca','malakito fc':'Malakito FC','maldicion dacci':'Maldición Dacci','venus esports':'Venus Esports','black hawks fc':'Black Hawks FC','chile eu':'Chile EU','ave fenix':'Ave Fénix','golden lions fc':'Golden Lions FC','singuerlin cp':'Singuerlin CP','troit1a lgf':'TroiT1A LGF','nothingan prisa':'Nothingan Prisa','moon wolf esports':'Moon Wolf eSports','canateam esports':'Canateam Esports','r c recreativo esports':'R.C Recreativo Esports','black owls fc':'Black Owls FC','vozka juniors cf':'Vozka Juniors CF','vpcl default':'VPCL Default'};
 function displayNameForSeason(name,season){if(canonical(name)==='chile eu'&&seasonOrder(season)<=3)return 'Chile';if(canonical(name)==='helltitans cf'&&seasonOrder(season)<=6)return 'Drakotitans CF';return name;}
 function canonical(x){var n=norm(x);return aliases[n]||n;}
 /* Role assignment source. Add verified assignments here or as clubRole/isCaptain/isManager
    on a player-bot record: { "Club": { "EA ID": ["C","MG"] } }.
    C = Captain (in charge of the team); MG = Manager (runs the team).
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
 /* Venus Esports: official VPCL One Season VI squad, 14 registrations
    (EAFC Stats team 405). VPCL data only; Copa VPCL Season VI had
    0 registrations. Stats below are VPCL Season VI matches/rating. */
 window.VPCL_SQUADS_EAFCSTATS['Venus Esports']={'Temporada VI':[{eaId:'zapa325',club:'Venus Esports',positions:['MCD'],eaStats:{gamesPlayed:'18',ratingAve:'7.9'}},{eaId:'RL_GAUCHO',club:'Venus Esports',positions:['MC'],eaStats:{gamesPlayed:'16',ratingAve:'7.1'}},{eaId:'badaloni11',club:'Venus Esports',positions:['DC'],eaStats:{gamesPlayed:'15',ratingAve:'6.6'}},{eaId:'BlopZ_R',club:'Venus Esports',positions:['MC'],eaStats:{gamesPlayed:'15',ratingAve:'7.4'}},{eaId:'Bordelux01',club:'Venus Esports',positions:['POR','DFC'],eaStats:{gamesPlayed:'15',ratingAve:'5.9'}},{eaId:'Tana-G-B-',club:'Venus Esports',positions:['DFC'],eaStats:{gamesPlayed:'15',ratingAve:'7.1'}},{eaId:'Xx_Jimeneez_Xx',club:'Venus Esports',positions:['DC'],eaStats:{gamesPlayed:'15',ratingAve:'6.6'}},{eaId:'ASE_JOSETE',club:'Venus Esports',positions:['DFC','MC'],eaStats:{gamesPlayed:'14',ratingAve:'7.0'}},{eaId:'burpils',club:'Venus Esports',positions:['DFC','MC'],eaStats:{gamesPlayed:'14',ratingAve:'7.0'}},{eaId:'jattrickii',club:'Venus Esports',positions:['MD'],eaStats:{gamesPlayed:'14',ratingAve:'6.5'}},{eaId:'Devil_Black32',club:'Venus Esports',positions:['DFC'],eaStats:{gamesPlayed:'11',ratingAve:'7.5'}},{eaId:'Lasketo',club:'Venus Esports',positions:['MI'],eaStats:{gamesPlayed:'8',ratingAve:'6.8'}},{eaId:'TTVMariban24',club:'Venus Esports',positions:['MC','DC'],eaStats:{gamesPlayed:'5',ratingAve:'7.1'}},{eaId:'merinobejar7',club:'Venus Esports',positions:['MC'],eaStats:{gamesPlayed:'3',ratingAve:'6.4'}}]};
 /* VPCL Italia Stagione 1 founder clubs: add each confirmed club name here;
    they get the same EQUIPO FUNDADOR label as España Temporada I clubs. */
 window.VPCL_FOUNDER_CLUBS_ITALIA=window.VPCL_FOUNDER_CLUBS_ITALIA||[];
 var VPCL_SQUAD_LIMIT=25;
 /* Season VI defaulted clubs (standings defaulted list, incl. CD Real
    Toledo). Didac 2027-01-01: clubs with no official squad or that were
    defaults get NO squad/plantilla shown, only the IDs that played for
    the team in VPCL, with their VPCL matches. */
 var DEFAULT_CLUBS=['FERA eSports','Xerez CD eSports','Los Payitos FC','Los Payitos','CD Real Toledo','Macaw eSports','Syndicate FC','The Furias eSports','Águilas Doradas','Racing Spain','Futbol Papa FC','TH Original FC','Pibes Locos','Prime Kronos','Els Bous','Sin Manos CF','Palton City','Toro Loco FC'];
 function isDefaultClub(club){return DEFAULT_CLUBS.some(function(n){return sameClub(n,club.name);});}
 /* Didac 2027-01-01: these four left the league midway through Season VI
    and barely played it, so their squads/IDs are not loaded at all. */
 var NO_SQUAD_LOAD_CLUBS=['Los Payitos FC','Los Payitos','CD Real Toledo','Prime Kronos','Palton City'];
 function isNoSquadLoadClub(club){return NO_SQUAD_LOAD_CLUBS.some(function(n){return sameClub(n,club.name);});}
 /* Only clubs with verified official registrations on EAFC Stats show a
    squad/plantilla (max 25). Every other club shows only IDs that played. */
 var OFFICIAL_SQUAD_CLUBS={'Temporada VI':['Venus Esports']};
 function hasOfficialSquad(club,season){return (OFFICIAL_SQUAD_CLUBS[season]||[]).some(function(n){return sameClub(n,club.name);});}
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
  if(current){current.name=canonicalDisplay[canonical(current.name)]||current.name;return current;}
  /* Every TransferPlay club gets the same profile as a Temporada VI club,
     even if it is no longer in VI. Names are kept exactly as each source
     spells them; variants are not merged without verification. */
  var names=[];
  (window.ARCHIVE||[]).forEach(function(a){(a.teams||[]).forEach(function(t){
   var name=String(t||'').trim();
   if(name&&names.indexOf(name)<0)names.push(name);
  });});
  Object.keys(window.CLUB_LOGOS||{}).forEach(function(x){if(names.indexOf(x)<0)names.push(x);});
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
   division:{id:'historico',name:latest?compEn(latest.comp):'VPCL history',tier:latest?seasonEn(latest.season):'Seasons I–V',table:[],rounds:[]},
   pos:latest?latest.pos:'—',row:latest?latest.row:[name,0,0,0,0,0,0,0],
   latestSeason:latest?latest.season:'',latestComp:latest?latest.comp:''};
 }
 function sameClub(a,b){return canonical(a)===canonical(b);}
 function squadFor(club){
  var target=canonical(club.name);
  return (window.VPCL_PLAYER_BOTS||[]).filter(function(b){
   var bc=canonical(b.club);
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
   var entries=isNoSquadLoadClub(club)?null:configured[season],players=[];
   if(Array.isArray(entries)){
    entries.forEach(function(entry){
     var found=null;
     if(entry&&typeof entry==='object'&&entry.eaId)found=entry;
     else found=(window.VPCL_PLAYER_BOTS||[]).filter(function(b){return b.eaId===entry||b.vpclId===entry;})[0]||null;
     if(found&&players.indexOf(found)<0)players.push(found);
    });
   }else if(season==='Temporada VI'){
    /* No EAFC Stats VPCL list (Los Payitos, Águilas Doradas): no generic
       EA Clubs members as a squad, and no invented IDs. */
    players=[];
   }
   players.sort(function(a,b){return (+((b.eaStats||{}).gamesPlayed)||0)-(+((a.eaStats||{}).gamesPlayed)||0)||(+((b.eaStats||{}).ratingAve)||0)-(+((a.eaStats||{}).ratingAve)||0);});
   return {season:season,total:players.length,players:players,configured:Array.isArray(entries),official:hasOfficialSquad(club,season),idsOnly:!hasOfficialSquad(club,season),defaultClub:isDefaultClub(club),noSquadLoad:isNoSquadLoadClub(club),stats:progress.filter(function(x){return x.season===season;})};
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
   var label=r==='C'?'Captain · in charge of the team':'Manager · runs the team';
   return ' <span class="club-role club-role-'+r.toLowerCase()+'" title="'+label+'" aria-label="'+label+'">'+r+'</span>';
  }).join('');
 }
 function usualPosition(b){
  /* VPCL positions only; no EA favourite position. */
  return window.VPCL_POSITION_OR?window.VPCL_POSITION_OR(b.eaId,b.positions,'VPCL position to be confirmed'):((b.positions||[]).join(' · ')||'VPCL position to be confirmed');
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
  return isFounder(club)?' <span class="club-founder" title="VPCL founding club"><span>FOUNDING TEAM</span></span>':'';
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
  if(sameClub(club.name,'Doom Reapers'))titles.push({comp:'Supercopa VPCL',season:'Edición IV (Temporada VI)',order:6});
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
   if((r.matches||[]).some(function(x){return sameClub(x[0],club.name)||sameClub(x[2],club.name);}))viDates.push('2026-'+months[m[1]]);
  });
  viDates.sort();
  if(club.current&&canonical(club.name)==='ave fenix'){
   /* Didac confirmed 2026-12-24: Aurum Gold name/crest only in Season VI;
      Ave Fénix is back to its first crest from December 2026. */
   add('Temporada VI',window.crestSrc?window.crestSrc('Aurum Gold'):'',viDates[0]||'2026-10',viDates[viDates.length-1]||'2026-12',false);
   add('',window.crestSrc?window.crestSrc('Ave Fénix'):'','2026-12','',true);
  }else if(club.current&&canonical(club.name)==='helltitans cf'){
   /* Didac 2026-12-25: Drakotitans CF through Season VI; Helltitans CF from Season VII. */
   add('Temporada VI',window.crestSrc?window.crestSrc('Drakotitans CF'):'',viDates[0]||'2026-10',viDates[viDates.length-1]||'2026-12',false);
   add('Temporada VII',window.crestSrc?window.crestSrc('Helltitans CF'):'','2027-01','',true);
  }else if(club.current)add('Temporada VI',window.crestSrc?window.crestSrc(club.name):'',viDates[0]||'2026-10',viDates[viDates.length-1]||'',true);
  var names=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  function monthYear(ym){
   var p=/^(\d{4})-(\d{2})$/.exec(ym||'');
   return p?names[+p[2]-1]+' '+p[1]:'';
  }
  order.forEach(function(v){
   v.seasons.sort(function(a,b){return seasonOrder(a)-seasonOrder(b);});
   var from=monthYear(v.start),to=v.current?'present':monthYear(v.end);
   v.period=from&&to&&from!==to?from+' – '+to:(from||to||v.seasons.join(' · '));
  });
  if(canonical(club.name)==='ave fenix')order.forEach(function(v){
   if(v.current)v.period=(v.start&&v.start<'2026-12'?monthYear(v.start)+' – '+monthYear(v.end)+' · ':'')+'Dec 2026 – present';
   else if(v.seasons.indexOf('Temporada VI')>=0)v.period='Oct 2026 – Dec 2026';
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
 function knockoutStage(a,roundN){
  /* Stage reached in each knockout edition, checked against the recorded
     rounds (including the third-place rounds in Copa II/III and Supercopa I). */
  var stages={
   'Copa VPCL|Temporada I':{1:'Round of 32',2:'Round of 16',3:'Quarter-finals',4:'Semi-finals',5:'Final'},
   'Copa VPCL|Temporada II':{1:'Quarter-finals',2:'Semi-finals',3:'Third-place match',4:'Final'},
   'Copa VPCL|Temporada III':{1:'Round of 32',2:'Round of 16',3:'Quarter-finals',4:'Semi-finals',5:'Third-place match',6:'Final'},
   'Copa VPCL|Edición IV':{1:'Round of 32',2:'Round of 16',3:'Quarter-finals',4:'Semi-finals',5:'Final'},
   'Copa VPCL|Edición V':{1:'Round of 64',2:'Round of 32',3:'Round of 16',4:'Quarter-finals',5:'Semi-finals',6:'Final'},
   'Supercopa|Edición I':{1:'Semi-finals',2:'Third-place match',3:'Final'},
   'Supercopa|Edición II':{1:'Semi-finals',2:'Final'},
   'Supercopa|Edición III':{1:'Semi-finals',2:'Final'}
  };
  if(/^Play-off/.test(a.comp))return roundN>=2?'Final':'Semi-finals';
  return (stages[a.comp+'|'+a.season]||{})[roundN]||('Round '+roundN);
 }
 function ordinal(n){
  n=+n; if(!n)return String(n);
  var s=['th','st','nd','rd'],v=n%100;
  return n+(s[(v-20)%10]||s[v]||s[0]);
 }
 function standingsFor(club){
  /* Final standings of every competition the club played, one table at a
     time, with the club's own final position highlighted. League/group
     tables come straight from the recorded standings; knockout editions
     (Copa VPCL, Supercopa, play-offs) have no league table, so their
     final classification is ordered by the stage each club reached. */
  function priority(comp){
   if(comp==='Copa VPCL')return 2;
   if(comp==='Supercopa')return 3;
   if(/^Play-off/.test(comp))return 4;
   if(comp==='Liga clasificatoria')return 5;
   if(comp==='VPCL Tournament')return 6;
   return 1;
  }
  function display(name,season){
   return displayNameForSeason(canonicalDisplay[canonical(name)]||String(name||'').trim(),season);
  }
  var entries=[];
  if(club.current){
   entries.push({order:6,priority:1,knockout:false,season:'Temporada VI',comp:club.division.name,
    title:compEn(club.division.name)+' · Season VI',
    finish:ordinal(club.pos),
    rows:(club.division.table||[]).map(function(r,i){
     return {pos:i+1,name:display(r[0],'Temporada VI'),played:r[1],won:r[2],drawn:r[3],lost:r[4],gf:r[5],ga:r[6],points:r[7],mine:sameClub(r[0],club.name)};
    })});
   /* Supercopa VPCL Edición V (Season VI) is not in the TransferPlay
      archive, so its bracket is recorded here from EAFC Stats: two-leg
      semi-finals and the final Doom Reapers 3-2 FERA eSports
      (22 Oct 2026). Only the four clubs that played it get this entry,
      rendered as its own bracket above the Copa VPCL bracket. */
   var supercopaVI=[
    {stage:'Semi-finals',matches:[
     {home:'Doom Reapers',hg:3,away:'Golden Lions FC',ag:0},
     {home:'Doom Reapers',hg:2,away:'Golden Lions FC',ag:0},
     {home:'FERA eSports',hg:5,away:'TroiT1A LGF',ag:0},
     {home:'FERA eSports',hg:2,away:'TroiT1A LGF',ag:1}]},
    {stage:'Final',matches:[
     {date:'22 Oct 2026',home:'Doom Reapers',hg:3,away:'FERA eSports',ag:2}]}
   ];
   var supercopaTeams=['Doom Reapers','FERA eSports','Golden Lions FC','TroiT1A LGF'];
   if(supercopaTeams.some(function(t){return sameClub(t,club.name);})){
    var finishVI=sameClub(club.name,'Doom Reapers')?'Champion':
     (sameClub(club.name,'FERA eSports')?'Runner-up':'Semi-finals');
    entries.push({order:6,priority:3,knockout:true,season:'Temporada VI',comp:'Supercopa',
     title:'Supercopa VPCL · Edición V (Season VI)',finish:finishVI,rows:[],
     bracket:supercopaVI.map(function(round){
      return {stage:round.stage,matches:round.matches.map(function(m){
       return {date:m.date||'',home:m.home,hg:m.hg,away:m.away,ag:m.ag,
        mine:sameClub(m.home,club.name)||sameClub(m.away,club.name)};
      })};
     })});
   }
  }
  (window.ARCHIVE||[]).forEach(function(a){
   var season=archiveSeasonLabel(a);
   if((a.tables||[]).length){
    a.tables.forEach(function(table,gi){
     var mine=table.filter(function(r){return sameClub(r[1],club.name);})[0];
     if(!mine)return;
     entries.push({order:seasonOrder(season),priority:priority(a.comp),knockout:false,season:season,comp:a.comp,
      title:compEn(a.comp)+' · '+seasonEn(titleSeasonLabel(a))+(a.tables.length>1?' · Group '+'ABCD'[gi]:''),
      finish:ordinal(mine[0])+(a.comp==='VPCL Tournament'?' in group':''),
      rows:table.map(function(r){
       return {pos:r[0],name:display(r[1],season),played:r[2],won:r[3],drawn:r[4],lost:r[5],gf:r[6],ga:r[7],points:r[9],mine:sameClub(r[1],club.name)};
      })});
    });
    return;
   }
   if(!(a.comp==='Copa VPCL'||a.comp==='Supercopa'||/^Play-off/.test(a.comp)))return;
   if(!(a.teams||[]).some(function(t){return sameClub(t,club.name);}))return;
   var finalRound=Math.max.apply(null,(a.rounds||[]).map(function(r){return +r.n||0;}));
   var byTeam={};
   (a.rounds||[]).forEach(function(r){
    (r.matches||[]).forEach(function(m){
     [[m[1],m[2],m[4]],[m[3],m[4],m[2]]].forEach(function(side){
      var name=(a.teams||[])[side[0]]; if(!name)return;
      var rec=byTeam[side[0]]||(byTeam[side[0]]={name:name,played:0,won:0,drawn:0,lost:0,gf:0,ga:0,furthest:0,thirdGf:0,thirdGa:0});
      var gf=+side[1]||0,ga=+side[2]||0;
      rec.played++;rec.gf+=gf;rec.ga+=ga;rec.furthest=Math.max(rec.furthest,+r.n||0);
      if(gf>ga)rec.won++;else if(gf<ga)rec.lost++;else rec.drawn++;
      if(knockoutStage(a,+r.n)==='Third-place match'){rec.thirdGf+=gf;rec.thirdGa+=ga;}
     });
    });
   });
   var rows=Object.keys(byTeam).map(function(idx){
    var rec=byTeam[idx],name=rec.name,stage=knockoutStage(a,rec.furthest),finish,pos,rank;
    if(a.champion&&sameClub(a.champion,name)&&rec.furthest>=finalRound){finish='Champion';pos='1';rank=0;}
    else if(rec.furthest>=finalRound){finish='Runner-up';pos='2';rank=1;}
    else if(stage==='Third-place match'&&rec.thirdGf>rec.thirdGa){finish='3rd place';pos='3';rank=2;}
    else if(stage==='Third-place match'&&rec.thirdGf<rec.thirdGa){finish='4th place';pos='4';rank=3;}
    else{finish=stage;pos={'Semi-finals':'SF','Quarter-finals':'QF','Round of 16':'R16','Round of 32':'R32','Round of 64':'R64'}[stage]||stage;rank=10-rec.furthest;}
    return {pos:pos,name:display(name,season),played:rec.played,won:rec.won,drawn:rec.drawn,lost:rec.lost,gf:rec.gf,ga:rec.ga,points:finish,mine:sameClub(name,club.name),rank:rank,finish:finish};
   }).sort(function(x,y){return x.rank-y.rank||x.name.localeCompare(y.name,'es');});
   var myRow=rows.filter(function(r){return r.mine;})[0];
   /* Bracket drawing of the competition, shown below its classification:
      one column per round with every match and score; the club's own
      matches are highlighted. */
   var bracket=(a.rounds||[]).map(function(r){
    return {stage:knockoutStage(a,+r.n),matches:(r.matches||[]).map(function(m){
     var home=(a.teams||[])[m[1]]||'',away=(a.teams||[])[m[3]]||'';
     return {date:m[0]||'',home:display(home,season),hg:m[2],away:display(away,season),ag:m[4],
      mine:sameClub(home,club.name)||sameClub(away,club.name)};
    })};
   }).filter(function(r){return r.matches.length;});
   entries.push({order:seasonOrder(season),priority:priority(a.comp),knockout:true,season:season,comp:a.comp,
    title:compEn(a.comp)+' · '+seasonEn(titleSeasonLabel(a)),
    finish:myRow?myRow.finish:'',rows:rows,bracket:bracket});
  });
  return entries.sort(function(a,b){return b.order-a.order||a.priority-b.priority||a.title.localeCompare(b.title,'es');});
 }
 function standingsTableHTML(entry){
  var gd=function(r){var d=(+r.gf||0)-(+r.ga||0);return d>0?'+'+d:d;};
  return '<div class="tablewrap"><table><thead><tr><th scope="col">#</th><th scope="col" class="l">Team</th><th scope="col">P</th>'+
   '<th scope="col" class="opt">W</th><th scope="col" class="opt">D</th><th scope="col" class="opt">L</th>'+
   '<th scope="col" class="opt">GF</th><th scope="col" class="opt">GA</th><th scope="col">GD</th>'+
   '<th scope="col">'+(entry.knockout?'Finish':'PTS')+'</th></tr></thead><tbody>'+
   entry.rows.map(function(r){
    return '<tr'+(r.mine?' class="club-current-row" aria-current="true"':'')+'><td class="pos">'+esc(r.pos)+'</td>'+
     '<td class="l teamname"><span class="tname">'+(window.crestImg?window.crestImg(r.name):'')+
     '<span><a href="#club/'+slug(r.name)+'">'+esc(r.name)+'</a></span></span></td><td>'+esc(r.played)+'</td>'+
     '<td class="opt">'+esc(r.won)+'</td><td class="opt">'+esc(r.drawn)+'</td><td class="opt">'+esc(r.lost)+'</td>'+
     '<td class="opt">'+esc(r.gf)+'</td><td class="opt">'+esc(r.ga)+'</td><td>'+gd(r)+'</td>'+
     '<td class="pts">'+esc(r.points)+'</td></tr>';
   }).join('')+'</tbody></table></div>';
 }
 function bracketHTML(entry,club){
  /* Poster-style bracket (dark blue/purple, neon lines, crest boxes and
     the trophy at the end, like a Champions League bracket graphic)
     showing ONLY the club's road: every round it played, in order, and
     stopping where it reached — its elimination round, or the trophy
     when it won the competition. No later rounds, no other ties. */
  if(!entry.bracket||!entry.bracket.length)return '';
  var road=entry.bracket.map(function(round){
   return {stage:round.stage,matches:round.matches.filter(function(m){return m.mine;})};
  }).filter(function(round){return round.matches.length;});
  if(!road.length)return '';
  var champion=entry.finish==='Champion';
  var shortStage={'Round of 64':'R64','Round of 32':'R32','Round of 16':'R16','Quarter-finals':'QF','Semi-finals':'SF','Third-place match':'3rd','Final':'FINAL'};
  function team(name,goals,other){
   var won=+goals>+other,mine=sameClub(name,club.name);
   return '<div class="club-road-team'+(won?' winner':'')+(mine?' mine':'')+'"><span>'+(window.crestImg?window.crestImg(name):'')+
    '<a href="#club/'+slug(name)+'">'+esc(name)+'</a></span><b>'+esc(goals)+'</b></div>';
  }
  var columns=road.map(function(round,i){
   var last=i===road.length-1;
   var state=last?(champion?' champion':' out'):' through';
   return '<section class="club-road-round'+state+'">'+
    '<span class="club-road-pill">'+esc(shortStage[round.stage]||round.stage)+'</span>'+
    '<h5>'+esc(round.stage)+'</h5>'+
    '<span class="club-road-phase">Phase '+(i+1)+' of '+road.length+'</span>'+
    '<span class="club-road-rail" aria-hidden="true">'+road.map(function(_,j){
      return '<i class="'+(j<i?'done':(j===i?'now':''))+'"></i>';
     }).join('')+'</span>'+
    round.matches.map(function(m){
     return '<article class="club-road-match">'+team(m.home,m.hg,m.ag)+team(m.away,m.ag,m.hg)+
      (m.date?'<small>'+esc(m.date)+'</small>':'')+'</article>';
    }).join('')+
    '<span class="club-road-state">'+(last?(champion?'★ Champion':'✕ Out here'):'✓ Through')+'</span>'+
    '</section>'+(last?'':'<span class="club-road-link through" aria-hidden="true"><i></i></span>');
  }).join('');
  var trophy=trophyImg(entry.comp,false);
  return '<h5 class="subhead">'+esc(entry.title)+' · finished '+esc(entry.finish)+'</h5>'+
   '<div class="club-road" tabindex="0" aria-label="Bracket up to where '+esc(club.name)+' reached, swipe sideways">'+
   '<div class="club-road-head"><span class="club-road-kicker">'+esc(entry.title)+'</span>'+
   '<span class="club-road-title">BRACKET</span>'+
   '<span class="club-road-sub">Road of <b>'+esc(club.name)+'</b> · reached <b>'+esc(entry.finish)+'</b></span></div>'+
   '<div class="club-road-track">'+columns+
   '<span class="club-road-link closing '+(champion?'champion':'out')+'" aria-hidden="true"><i></i></span>'+
   '<section class="club-road-final'+(champion?' champion':' out')+'">'+
    '<span class="club-road-pill">'+(champion?'★':'✕')+'</span>'+
    (trophy||'')+
    '<span class="club-road-closing-club">'+(window.crestImg?window.crestImg(club.name):'')+
    '<strong>'+esc(club.name)+'</strong></span>'+
    '<b>'+esc(entry.finish)+'</b><span>'+(champion?'Champions · road complete':'This is where the road ended')+'</span>'+
   '</section></div></div>'+
   '<p class="note">Bracket up to where <b>'+esc(club.name)+'</b> reached: only its own ties, round by round, ending at <b>'+esc(entry.finish)+'</b>.</p>';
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
   '.club-current-row td{background:rgba(255,0,95,.30)!important;color:#fff;font-weight:800;box-shadow:inset 0 1px 0 rgba(255,0,95,.85),inset 0 -1px 0 rgba(255,0,95,.85)}'+'.club-current-row td.pos{color:#fff;font-size:16px}.club-current-row td:first-child{box-shadow:inset 5px 0 0 #ff005f,inset 0 1px 0 rgba(255,0,95,.85),inset 0 -1px 0 rgba(255,0,95,.85)}'+
   '.club-season-squad{margin:28px 0}.club-season-squad>h3{display:flex;flex-wrap:wrap;align-items:center;gap:10px}.club-squad-count{background:rgba(255,0,95,.16);border:1px solid rgba(255,0,95,.55);border-radius:999px;padding:3px 10px;font-size:13px}'+
   '.club-season-picker{margin:18px 0 6px}.club-season-picker select{min-width:min(260px,100%)}'+
   '.club-road{border:1px solid rgba(255,0,95,.55);border-radius:20px;padding:18px 16px 20px;margin:0 0 8px;overflow-x:auto;overscroll-behavior-x:contain;-webkit-overflow-scrolling:touch;color:#fff;background:radial-gradient(720px 300px at 85% -10%,rgba(255,0,95,.38),transparent 60%),radial-gradient(640px 340px at 0% 110%,rgba(64,0,255,.45),transparent 62%),linear-gradient(135deg,#070b33 0%,#150a4d 45%,#2b0650 78%,#3d0430 100%);box-shadow:inset 0 0 0 1px rgba(255,255,255,.06),0 18px 44px rgba(0,0,0,.45)}'+
   '.club-road-head{display:flex;flex-wrap:wrap;align-items:baseline;gap:6px 16px;margin:0 0 16px}.club-road-kicker{color:#ffd21f;font:800 11px ui-monospace,Menlo,monospace;letter-spacing:.16em;text-transform:uppercase}.club-road-title{font-size:clamp(30px,6vw,46px);font-weight:900;font-style:italic;letter-spacing:.02em;line-height:1;text-shadow:0 0 22px rgba(255,0,95,.75)}.club-road-sub{color:#cfd2ff}.club-road-sub b{color:#fff}'+
   '.club-road-track{display:flex;align-items:stretch;gap:0;min-width:min-content;padding:6px 2px 2px}'+
   '.club-road-round{flex:0 0 min(248px,76vw);display:flex;flex-direction:column;align-items:stretch}.club-road-round h5{margin:8px 0 10px;text-align:center;color:#fff;font:800 12px ui-monospace,Menlo,monospace;letter-spacing:.14em;text-transform:uppercase}'+
   '.club-road-pill{align-self:center;background:#ffd21f;color:#111;border-radius:6px;padding:2px 10px;font:900 11px ui-monospace,Menlo,monospace;letter-spacing:.1em;box-shadow:0 0 14px rgba(255,210,31,.55)}'+
   '.club-road-match{border:2px solid #ff2e88;border-radius:14px;background:rgba(5,6,38,.82);padding:10px 12px;margin:0 0 10px;box-shadow:0 0 18px rgba(255,0,95,.45),inset 0 0 22px rgba(64,0,255,.35)}'+
   '.club-road-round.through .club-road-match{border-color:#35d46a;box-shadow:0 0 18px rgba(53,212,106,.4),inset 0 0 22px rgba(64,0,255,.35)}'+
   '.club-road-round.out .club-road-match{border-color:#ff4040;box-shadow:0 0 18px rgba(255,64,64,.5),inset 0 0 22px rgba(64,0,255,.35)}'+
   '.club-road-round.champion .club-road-match{border-color:#ffd21f;box-shadow:0 0 24px rgba(255,210,31,.65),inset 0 0 22px rgba(255,210,31,.18)}'+
   '.club-road-team{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:5px 0;color:#aab0e8}.club-road-team span{display:flex;align-items:center;gap:9px;min-width:0}.club-road-team .crest,.club-road-team .crest-fallback{width:34px;height:34px}.club-road-team a{color:inherit;text-decoration:none}.club-road-team.mine{color:#fff;font-weight:800}.club-road-team.winner b{color:#35d46a}.club-road-team b{font-size:18px}'+
   '.club-road-match small{display:block;color:#8f96d8;margin-top:4px;text-align:center}'+
   '.club-road-state{margin-top:auto;text-align:center;font:800 11px ui-monospace,Menlo,monospace;letter-spacing:.12em;text-transform:uppercase;color:#35d46a}.club-road-round.out .club-road-state{color:#ff7070}.club-road-round.champion .club-road-state{color:#ffd21f}'+
   '.club-road-phase{align-self:center;color:#8f96d8;font:700 10px ui-monospace,Menlo,monospace;letter-spacing:.16em;text-transform:uppercase;margin:-4px 0 8px}'+
   '.club-road-rail{display:flex;align-items:center;gap:6px;margin:0 auto 12px}.club-road-rail i{width:22px;height:4px;border-radius:4px;background:rgba(255,255,255,.18)}.club-road-rail i.done{background:#35d46a;box-shadow:0 0 8px rgba(53,212,106,.7)}.club-road-rail i.now{background:#ffd21f;box-shadow:0 0 10px rgba(255,210,31,.85)}.club-road-round.out .club-road-rail i.now{background:#ff4040;box-shadow:0 0 10px rgba(255,64,64,.85)}'+
   /* Neon elbow connectors between phases: vertical drop, horizontal run
      and arrow head, coloured by what happened next (through green,
      closing gold for champions, red where the road ended). */
   '.club-road-link{flex:0 0 44px;align-self:stretch;position:relative;margin:0 -2px}'+
   '.club-road-link:before{content:"";position:absolute;left:0;right:12px;top:50%;height:3px;transform:translateY(-50%);border-radius:3px;background:linear-gradient(90deg,#ff005f,#ffd21f);box-shadow:0 0 12px rgba(255,0,95,.8)}'+
   '.club-road-link i{position:absolute;left:0;top:calc(50% - 34px);width:3px;height:68px;border-radius:3px;background:linear-gradient(180deg,transparent,#ff005f 35%,#ffd21f 65%,transparent);box-shadow:0 0 10px rgba(255,0,95,.65)}'+
   '.club-road-link:after{content:"";position:absolute;right:2px;top:50%;transform:translateY(-50%);border-left:11px solid #ffd21f;border-top:7px solid transparent;border-bottom:7px solid transparent;filter:drop-shadow(0 0 6px rgba(255,210,31,.8))}'+
   '.club-road-link.through:before{background:linear-gradient(90deg,#35d46a,#ffd21f);box-shadow:0 0 12px rgba(53,212,106,.75)}'+
   '.club-road-link.champion:before{background:linear-gradient(90deg,#ffd21f,#fff3b0);box-shadow:0 0 16px rgba(255,210,31,.9)}'+
   '.club-road-link.out:before{background:linear-gradient(90deg,#ff4040,#ff005f);box-shadow:0 0 12px rgba(255,64,64,.8)}.club-road-link.out:after{border-left-color:#ff4040}'+
   '.club-road-final{flex:0 0 min(220px,68vw);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;text-align:center;border:2px solid rgba(255,255,255,.35);border-radius:16px;background:radial-gradient(240px 180px at 50% 0%,rgba(255,0,95,.30),transparent 70%),rgba(5,6,38,.78);padding:16px 12px}.club-road-final .club-trophy{height:118px;margin:0}.club-road-final b{font-size:21px;font-style:italic;text-transform:uppercase}.club-road-final span{color:#cfd2ff;font-size:13px}'+
   '.club-road-closing-club{display:flex;align-items:center;gap:10px;color:#fff}.club-road-closing-club .crest,.club-road-closing-club .crest-fallback{width:44px;height:44px}.club-road-closing-club strong{font-size:16px;text-align:left}'+
   '.club-road-final.out{border-color:#ff4040;box-shadow:0 0 24px rgba(255,64,64,.45),inset 0 0 24px rgba(255,64,64,.12)}.club-road-final.out .club-road-pill{background:#ff4040;color:#fff;box-shadow:0 0 14px rgba(255,64,64,.7)}'+
   '.club-road-final.champion{border-color:#ffd21f;box-shadow:0 0 30px rgba(255,210,31,.55),inset 0 0 30px rgba(255,210,31,.16)}.club-road-final.champion b{color:#ffd21f}'+
   '.club-socials{display:flex;flex-wrap:wrap;gap:8px;margin:14px 0 4px}.club-socials a{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--line);border-radius:999px;padding:7px 13px;color:#fff;text-decoration:none;font-weight:700;font-size:13.5px;background:var(--panel2)}.club-socials a:hover{border-color:var(--pink)}'+
   '@media(max-width:760px){.club-intro{grid-template-columns:1fr}.club-core{border-left:0;padding-left:0}.club-stat-grid{grid-template-columns:repeat(2,1fr)}.club-tabs{overflow-x:auto;flex-wrap:nowrap}.club-tabs .tabbtn{white-space:nowrap}}';
  document.head.appendChild(style);
 }
 function loadElo(club){
  var value=document.getElementById('club-elo-value'),meta=document.getElementById('club-elo-meta');
  if(!value||!window.fetch)return;
  var season=club.current?'Temporada VI':(club.latestSeason||'Temporada VI');
  fetch('elo.json?v=20261230-elo-i-fundadores').then(function(r){if(!r.ok)throw new Error(r.status);return r.json();}).then(function(data){
   var list=(data.seasons&&data.seasons[season])||data.clubs||[];
   var found=list.filter(function(c){return sameClub(c.club,club.name);})[0];
   var total=0,totalPlayed=0,seasonsCount=0;
   Object.keys(data.seasons||{}).forEach(function(sn){((data.seasons[sn])||[]).forEach(function(c){if(sameClub(c.club,club.name)){total+=+c.elo||0;totalPlayed+=+c.played||0;seasonsCount++;}});});
   if(found){value.textContent=found.elo;if(meta)meta.textContent='ELO recorded on the profile · '+seasonEn(season)+' · '+found.played+' matches · starts at 0 every season · total ELO across all seasons: '+total+' ('+totalPlayed+' matches in '+seasonsCount+' seasons)';}
   else{value.textContent='—';if(meta)meta.textContent='Not ranked — no recorded fixtures in '+seasonEn(season);}
  }).catch(function(){value.textContent='—';if(meta)meta.textContent='ELO not available right now';});
 }
 window.vpclClubHref=function(name){return '#club/'+slug(name);};
 /* Club socials saved by the club manager (or admin): Twitch, YouTube,
    TikTok, Instagram, X. Public read; only networks that exist are shown,
    nothing is invented for clubs without socials. */
 function loadClubSocials(club){
  var box=document.getElementById('club-socials');
  var cfg=window.VPCL_SUPABASE||{};
  if(!box||!cfg.url||!window.fetch)return;
  fetch(cfg.url.replace(/\/$/,'')+'/rest/v1/club_socials?select=club,twitch,youtube,tiktok,instagram,x&limit=500',
    {headers:{apikey:cfg.anonKey}})
   .then(function(r){if(!r.ok)throw new Error(r.status);return r.json();})
   .then(function(rows){
    var row=(rows||[]).filter(function(x){return sameClub(x.club,club.name);})[0];
    if(!row)return;
    var nets=[['twitch','Twitch'],['youtube','YouTube'],['tiktok','TikTok'],
              ['instagram','Instagram'],['x','X']];
    var links=nets.filter(function(n){return /^https:\/\/(www\.)?(twitch\.tv|youtube\.com|tiktok\.com|instagram\.com|x\.com)\//.test(row[n[0]]||'');}).map(function(n){
     return '<a href="'+esc(row[n[0]])+'" target="_blank" rel="noopener noreferrer">'+
       esc(n[1])+' <span aria-hidden="true">↗</span></a>';
    });
    if(!links.length)return;
    box.innerHTML=links.join('');
    box.hidden=false;
   }).catch(function(){});
 }

 /* Automatic club profile (Didac, 31 Dec 2026): a club created in the
    admin panel (club_placeholders) gets its public profile immediately,
    even before it plays a season. Players come from its pre-created
    player profiles; no division, standings or statistics are invented. */
 function renderAutoClub(root,key){
  var cfg=window.VPCL_SUPABASE||{};
  root.innerHTML='<section class="block"><p class="note">Loading club profile…</p></section>';
  if(!cfg.url){root.innerHTML='<section class="block"><h1>Club not found</h1><p><a href="#competitions">View leagues</a></p></section>';return;}
  var headers={apikey:cfg.anonKey};
  Promise.all([
   fetch(cfg.url.replace(/\/$/,'')+'/rest/v1/club_placeholders?select=bot_id,club,claimed_by,created_at&limit=1000',{headers:headers})
     .then(function(r){return r.ok?r.json():[];}).catch(function(){return [];}),
   fetch(cfg.url.replace(/\/$/,'')+'/rest/v1/player_placeholders?select=bot_id,vpcl_id,ea_id,club,positions,claimed_at&limit=2000',{headers:headers})
     .then(function(r){return r.ok?r.json():[];}).catch(function(){return [];})
  ]).then(function(all){
   var row=(all[0]||[]).filter(function(x){return slug(x.club)===key||norm(x.club)===norm(String(key).replace(/-/g,' '));})[0];
   if(!row){root.innerHTML='<section class="block"><h1>Club not found</h1><p class="note">No VPCL club with that name yet. The admin can create it in the admin panel and its profile will appear here automatically.</p><p><a href="#competitions">View leagues</a></p></section>';return;}
   var players=(all[1]||[]).filter(function(p){return sameClub(p.club,row.club);}).slice(0,25);
   var initials=row.club.replace(/[^A-Za-z0-9 ]/g,' ').trim().split(/\s+/).slice(0,2)
     .map(function(x){return x.charAt(0).toUpperCase();}).join('')||'VP';
   root.innerHTML='<p class="crumbs"><a href="#competitions">← Leagues</a> / '+esc(row.club)+'</p>'+
    '<div class="club-intro"><div><p class="eyebrow">Club profile · VPCL</p>'+
    '<h1>'+(window.crestImg&&window.crestSrc&&window.crestSrc(row.club)?window.crestImg(row.club,'crest club-crest-large'):'<span class="profile-avatar" style="display:inline-grid;vertical-align:middle;margin-right:12px;background:var(--pink);color:#16000a">'+esc(initials)+'</span>')+'<span>'+esc(row.club)+'</span></h1>'+
    '<p class="sub">Club created on the VPCL website · pre-created club <b>'+esc(row.bot_id)+'</b>. '+
    'Its division and standings will appear here once the divisions are closed and real VPCL data exists; nothing is invented before that.</p>'+
    '<div class="club-socials" id="club-socials" hidden aria-label="Club socials"></div></div>'+
    '<aside class="club-core"><h2>Team core</h2>'+
    (players.length?'<ol>'+players.slice(0,5).map(function(p,i){
      return '<li><span>#'+(i+1)+' <a href="#player/'+encodeURIComponent(p.ea_id)+'">'+esc(p.ea_id)+'</a></span><b>'+esc(window.VPCL_POSITION_OR?window.VPCL_POSITION_OR(p.ea_id,p.positions,'Position to be confirmed'):((p.positions||[]).join(' · ')||'Position to be confirmed'))+'</b></li>';}).join('')+'</ol>'
      :'<p class="note">No players linked yet. They will appear here when their profiles are assigned to '+esc(row.club)+'.</p>')+
    '</aside></div>'+
    '<div class="tabs club-tabs" role="tablist" aria-label="Club profile">'+
    '<button class="tabbtn on" type="button" role="tab" aria-selected="true" data-club-tab="players">Players</button>'+
    '<button class="tabbtn" type="button" role="tab" aria-selected="false" data-club-tab="honours" data-vpcl-label="honours">Honours</button>'+
    '<button class="tabbtn" type="button" role="tab" aria-selected="false" data-club-tab="progress">Progress</button></div>'+
    '<section class="block club-panel" data-club-panel="players"><p class="eyebrow">Squad</p><h2 class="title">Players</h2>'+
    (players.length?'<div class="tablewrap"><table class="standings"><thead><tr><th class="l">Player (EA ID)</th><th class="l">Usual position</th><th>Profile</th></tr></thead><tbody>'+
      players.map(function(p){return '<tr><td class="l teamname"><a href="#player/'+encodeURIComponent(p.ea_id)+'">'+esc(p.ea_id)+'</a></td><td class="l">'+esc(window.VPCL_POSITION_OR?window.VPCL_POSITION_OR(p.ea_id,p.positions,'VPCL position to be confirmed'):((p.positions||[]).join(' · ')||'VPCL position to be confirmed'))+'</td><td>'+(p.claimed_at?'Claimed':'Pre-created')+'</td></tr>';}).join('')+
      '</tbody></table></div><p class="note">'+players.length+' / 25 players linked to this club.</p>'
      :'<p class="note">No players are linked to this club yet.</p>')+'</section>'+
    '<section class="block club-panel" data-club-panel="honours" hidden><p class="eyebrow">VPCL <span data-vpcl-label="honours">Honours</span></p><h2 class="title">0 titles</h2><p class="note">This club has no VPCL titles yet.</p></section>'+
    '<section class="block club-panel" data-club-panel="progress" hidden><p class="eyebrow">Progress</p><h2 class="title">Journey and matches</h2><p class="note">No matches or standings are recorded for this club yet; none are invented. They will appear here automatically from real VPCL fixtures and results.</p></section>';
   root.querySelectorAll('[data-club-tab]').forEach(function(button){
    button.addEventListener('click',function(){
     root.querySelectorAll('[data-club-tab]').forEach(function(b){var on=b===button;b.classList.toggle('on',on);b.setAttribute('aria-selected',on?'true':'false');});
     root.querySelectorAll('[data-club-panel]').forEach(function(panel){panel.hidden=panel.dataset.clubPanel!==button.dataset.clubTab;});
    });
   });
   loadClubSocials({name:row.club});
   if(window.vpclApplyLabels)window.vpclApplyLabels();
   document.title=row.club+' — VPCL';
  });
 }
 window.renderClubProfile=function(key){
  ensureStyles();
  var root=document.getElementById('club-root'); if(!root)return false;
  var club=findClub(key);
  if(!club){renderAutoClub(root,key);return true;}
  var r=club.row,squad=squadFor(club),titles=titlesFor(club),crests=crestHistoryFor(club),progress=progressFor(club),allMatches=allMatchesFor(club);
  var eaClubId=squad.length?squad[0].eaClubId:'';
  var viGroup=seasonSquadsFor(club,squad,progress).filter(function(g){return g.season==='Temporada VI';})[0];var core=((viGroup&&viGroup.players)||[]).slice().sort(function(a,b){return (+((b.eaStats||{}).ratingAve)||0)-(+((a.eaStats||{}).ratingAve)||0)||(+((b.eaStats||{}).gamesPlayed)||0)-(+((a.eaStats||{}).gamesPlayed)||0);}).slice(0,5);
  var assignedRoles=squad.reduce(function(n,b){return n+rolesFor(club,b).length;},0);

  var seasonSquads=seasonSquadsFor(club,squad,progress);
  var playersHTML='<section class="block club-panel" data-club-panel="players"><p class="eyebrow">Players by season</p><h2 class="title">Players</h2>'+
   '<p class="note">One season at a time. An official <b>squad</b> (maximum 25 registrations) is shown only where verified on EAFC Stats. Clubs with no official squad, or that abandoned the league, show <b>no squad</b>: only the IDs that played for the team in VPCL, with their VPCL matches.</p>'+
   '<p class="note"><span class="club-role club-role-c">C</span> <b>Captain</b>, in charge of the team · <span class="club-role club-role-mg">MG</span> <b>Manager</b>, runs the team.'+
   (assignedRoles?'':' This club\'s C/MG assignment is not in the verified data yet; the badge will appear next to their ID once assigned.')+'</p>'+
   (seasonSquads.length>1?'<div class="toolbar club-season-picker"><label>Season <select data-club-season-select="players" aria-label="Choose season">'+seasonSquads.map(function(group){return '<option value="'+esc(group.season)+'">'+esc(seasonEn(group.season))+'</option>';}).join('')+'</select></label></div>':'');
  seasonSquads.forEach(function(group,groupIndex){
   playersHTML+='<section class="club-season-squad" data-season-squad="'+esc(group.season)+'" data-club-season-panel="players" data-club-season="'+esc(group.season)+'"'+(groupIndex?' hidden':'')+'><h3 class="subhead">'+esc(seasonEn(group.season))+' <span class="club-squad-count">'+(group.noSquadLoad?'no squad loaded':group.official?group.players.length+' / 25 players':group.players.length+' IDs who played')+'</span></h3>';
   if(group.players.length){
    if(group.official)
     playersHTML+='<p class="note"><b>Official VPCL squad</b> registered on EAFC Stats ('+group.players.length+' registrations), with each player\'s VPCL matches. VPCL data only.</p>';
    else if(group.season==='Temporada VI')
     playersHTML+='<p class="note"><b>No squad shown for this club</b>'+(group.defaultClub?' (abandoned in Season VI)':'')+': only the IDs that played for this team in VPCL Season VI on EAFC Stats ('+group.players.length+' IDs), with their VPCL matches. VPCL data only.</p>';
    playersHTML+='<div class="tablewrap"><table class="standings"><thead><tr><th class="l">Player (EA ID)</th><th class="l">Usual position</th><th>VPCL matches played</th></tr></thead><tbody>'+
     group.players.map(function(b){
      return '<tr><td class="l teamname"><a href="#player/'+encodeURIComponent(b.eaId)+'">'+esc(b.eaId)+'</a>'+roleBadges(club,b)+'</td><td class="l">'+esc(usualPosition(b))+'</td><td><b>'+esc((b.eaStats||{}).gamesPlayed||'0')+'</b></td></tr>';}).join('')+
     '</tbody></table></div><p class="note">VPCL matches only, player by player from EAFC Stats. EA Clubs matches and other leagues are not shown.</p>';
   }else if(group.noSquadLoad&&group.season==='Temporada VI'){
    playersHTML+='<p class="note"><b>No squad loaded.</b> This club left the league midway through Season VI, so its squad and IDs are not loaded.</p>';
   }else if(group.season==='Temporada VI'){
    playersHTML+='<p class="note"><b>No squad and no IDs shown.</b> '+(isDefaultClub(club)?'This club abandoned Season VI. ':'')+'No VPCL player list for this club on EAFC Stats, so no generic EA Clubs members are shown as a squad and no IDs are invented.</p>';
   }else{
    playersHTML+='<p class="note"><b>No squad for '+esc(seasonEn(group.season))+': IDs that played are not available in the verified public source.</b> TransferPlay does not expose a reliable season-by-season squad for this club (its general player list mixes spells/clubs and full statistics sit behind the app/login), so no names are invented and no players are borrowed from another season. The club\'s matches by season and its season ELO are recorded under Progress.</p>';
   }
   playersHTML+='</section>';
  });
  playersHTML+='</section>';

  var promotions=promotionsFor(club);
  var honoursHTML='<section class="block club-panel" data-club-panel="honours" hidden><p class="eyebrow">VPCL <span data-vpcl-label="honours">Honours</span> · Spain</p><h2 class="title">'+titles.length+(titles.length===1?' title':' titles')+'</h2>'+
   (titles.length?'<h3 class="subhead" data-vpcl-label="mainCompetitions">Main competitions</h3><div class="club-honours">'+
     groupedTitles(titles).map(function(t,i){return '<article class="club-card club-honour-card">'+trophyImg(t.comp,false)+'<b>'+esc(compEn(t.comp))+(t.seasons.length>1?' ×'+t.seasons.length:'')+'</b><span>Champion · '+esc(seasonEn(t.seasons.join(' · ')))+'</span></article>';}).join('')+
    '</div>':'')+
   (promotions.length?'<h3 class="subhead" data-vpcl-label="subcompetitions">Sub-competitions</h3><div class="club-honours">'+
     groupedTitles(promotions).map(function(t,i){var clas=t.kind==='clasificatoria',tour=t.kind==='tournament';return '<article class="club-card club-honour-card club-honour-playoff"><span class="club-playoff-badge">'+(clas?'Champion':(tour?'Sub-competition won':'⬆ Promotion won'))+'</span>'+trophyImg(t.comp,!clas&&!tour)+'<b>'+esc(compEn(t.comp))+(t.seasons.length>1?' ×'+t.seasons.length:'')+'</b><span>'+(clas?'Liga clasificatoria · campeón':(tour?'Torneo colaborativo con Heaver League (liga italiana) · ganador':'Play-off de ascenso ganado'))+' · '+esc(seasonEn(t.seasons.join(' · ')))+'</span></article>';}).join('')+
    '</div>':'')+
   ((!titles.length&&!promotions.length)?'<p class="note">This club has no titles or sub-competitions won in VPCL Spain yet.</p>':'')+
   (promotions.length?'<p class="note">Sub-competitions (promotion play-offs, Qualifying League and VPCL Tournament with Heaver League) are highlighted in green; they do not count as main competition titles. Only the five divisions, Copa VPCL and Supercopa VPCL count.</p>':'')+'</section>';


  var crestsHTML='<section class="block club-panel" data-club-panel="crests" hidden><p class="eyebrow" data-vpcl-label="crestHistory">Crest history</p><h2 class="title">Crests in VPCL</h2>'+
   (crests.length?'<div class="club-crests">'+crests.map(function(c){return '<article class="club-card club-crest-card"><img src="'+esc(c.src)+'" alt="'+esc(club.name)+' crest · '+esc(c.period)+'"><b>'+esc(c.period)+'</b></article>';}).join('')+'</div>'+
   '<p class="note">Each variant appears once, with its date only: from the month and year it is recorded until it changed or the present.</p>':'<p class="note">No crest is recorded for this club yet.</p>')+'</section>';

  var standings=standingsFor(club);
  /* Progress, by season, all managed by ONE season dropdown (no selector
     when the club only played one season), in this exact order:
     1 season, 2 league standings (club's final position highlighted),
     3 play-offs bracket (only when the club played it), 4 Supercopa
     VPCL bracket in its own bracket above the Copa (only when the club
     played it), 5 Copa VPCL bracket, 6 all the matches of that season.
     Changing the season changes everything together. */
  var progressHTML='<section class="block club-panel" data-club-panel="progress" hidden><p class="eyebrow">Progress</p><h2 class="title">Journey and matches</h2>'+
   '<p class="note">One season at a time, in order: <b>league standings</b>, <b>play-offs bracket</b> and <b>Supercopa VPCL bracket</b> when the club played them, <b>Copa VPCL bracket</b> and <b>all the matches of the season</b> chosen in the dropdown.</p>'+
   (seasonSquads.length>1?'<div class="toolbar club-season-picker"><label>Season <select data-club-season-select="progress" aria-label="Choose season">'+seasonSquads.map(function(group){return '<option value="'+esc(group.season)+'">'+esc(seasonEn(group.season))+'</option>';}).join('')+'</select></label></div>':'')+
   seasonSquads.map(function(group,groupIndex){
    var seasonEntries=standings.filter(function(e){return e.season===group.season;});
    var classification=seasonEntries.filter(function(e){return !e.knockout;});
    var copa=seasonEntries.filter(function(e){return e.knockout&&e.comp==='Copa VPCL';});
    var supercopa=seasonEntries.filter(function(e){return e.knockout&&e.comp==='Supercopa';});
    var playoffs=seasonEntries.filter(function(e){return e.knockout&&e.comp!=='Copa VPCL'&&e.comp!=='Supercopa';});
    var seasonGroups=allMatches.filter(function(g){return g.season===group.season;});
    var seasonTotal=seasonGroups.reduce(function(n,g){return n+g.matches.length;},0);
    return '<section data-club-season-panel="progress" data-club-season="'+esc(group.season)+'"'+(groupIndex?' hidden':'')+'>'+
     '<h3 class="subhead">'+esc(seasonEn(group.season))+'</h3>'+
     '<h4 class="subhead">League standings · '+esc(seasonEn(group.season))+'</h4>'+
     (classification.length?classification.map(function(entry){
       return '<h5 class="subhead">'+esc(entry.title)+' · finished '+esc(entry.finish)+'</h5>'+
        standingsTableHTML(entry)+
        '<p class="note">The highlighted row is <b>'+esc(club.name)+'</b>: its final position in this competition.</p>';
      }).join('')
      :'<p class="note">No league standings are recorded for this club in '+esc(seasonEn(group.season))+'; none are invented.</p>')+
     (playoffs.length?
      '<h4 class="subhead">Play-offs bracket · '+esc(seasonEn(group.season))+'</h4>'+
      playoffs.map(function(entry){return bracketHTML(entry,club);}).join('')
      :'')+
     (supercopa.length?
      '<h4 class="subhead">Supercopa VPCL bracket · '+esc(seasonEn(group.season))+'</h4>'+
      supercopa.map(function(entry){return bracketHTML(entry,club);}).join('')
      :'')+
     '<h4 class="subhead">Copa VPCL bracket · '+esc(seasonEn(group.season))+'</h4>'+
     (copa.length?copa.map(function(entry){return bracketHTML(entry,club);}).join('')
      :'<p class="note">No Copa VPCL bracket is recorded for this club in '+esc(seasonEn(group.season))+'.</p>')+
     '<h4 class="subhead">All matches · '+esc(seasonEn(group.season))+' · '+((canonical(club.name)==='dogny esports'&&group.season==='Temporada II')?28:seasonTotal)+(((canonical(club.name)==='dogny esports'&&group.season==='Temporada II')?28:seasonTotal)===1?' match':' matches')+'</h4>'+((canonical(club.name)==='dogny esports'&&group.season==='Temporada II')?'<p class="note">Dogny eSports are recorded 16th in Season II Premier with 28 matches, every one a 0–1 defeat against them in the final table. Their individual fixtures, opponents, dates and squad are not recorded in the loaded source, so no opponents are invented.</p>':'')+
     (seasonGroups.length?seasonGroups.map(function(g){
       return '<h5 class="subhead">'+esc(compEn(g.comp))+' · '+g.matches.length+(g.matches.length===1?' match':' matches')+'</h5><div class="matches-grid">'+
        g.matches.map(function(m){return '<div class="match"><span class="mround">'+esc(m.date||('J'+m.round))+'</span><span>'+(window.crestImg?window.crestImg(m.home):'')+' '+esc(m.home)+'</span><b>'+esc(m.hg)+'–'+esc(m.ag)+'</b><span>'+esc(m.away)+' '+(window.crestImg?window.crestImg(m.away):'')+'</span></div>';}).join('')+'</div>';
      }).join('')
      :'<p class="note">No matches are recorded for this club in '+esc(seasonEn(group.season))+'; none are invented.</p>')+
     '</section>';
   }).join('')+
   '</section>';

  root.innerHTML='<p class="crumbs"><a href="#spain">← VPCL Spain</a>'+(club.current?' / <a href="#division/'+club.division.id+'/vi">'+esc(club.division.name)+'</a>':' / History')+' / '+esc(club.name)+'</p>'+
   '<div class="club-intro"><div><p class="eyebrow">Club profile · '+esc(club.division.tier)+' '+esc(club.division.name)+(club.current?' · Season VI':' · TransferPlay history')+'</p>'+
   '<h1>'+(window.crestImg?window.crestImg(club.name):'')+'<span>'+esc(club.name)+'</span>'+founderBadge(club)+(isDefaultClub(club)?' <span class="club-default" data-vpcl-label="abandoned" title="Abandoned in Season VI">Abandonment</span>':'')+'</h1>'+
   '<p class="club-elo-label">Team ELO index</p><div class="club-elo-value" id="club-elo-value">…</div>'+
   '<p class="sub"><b id="club-elo-meta">Loading VPCL ELO…</b><br>VPCL team ELO starts at 0 for every club each season, resets to 0 the next, and moves with every match according to difficulty: beating a strong opponent adds more, losing to a weak one subtracts more, and it can go negative.</p>'+
   (canonical(club.name)==='ave fenix'?'<p class="sub">Aurum Gold only in Season VI; back to Ave Fénix and its first crest from December 2026. Honours, crests and history are merged in this profile.</p>':'')+
   '<p class="sub">'+(club.pos==='—'?'':ordinal(club.pos)+' in the standings · ')+r[7]+' points'+(eaClubId?' · EA Club ID '+esc(eaClubId):'')+' · '+titles.length+(titles.length===1?' VPCL title':' VPCL titles')+'</p><div class="club-socials" id="club-socials" hidden aria-label="Club socials"></div></div>'+
   '<aside class="club-core"><h2>Team core</h2>'+(core.length?'<ol>'+core.map(function(b,i){return '<li><span>#'+(i+1)+' <a href="#player/'+encodeURIComponent(b.eaId)+'">'+esc(b.eaId)+'</a>'+roleBadges(club,b)+'</span><b>'+esc(club.row[1])+' VPCL matches'+'</b></li>';}).join('')+'</ol><p class="note">Best EA Clubs rating in the verified squad.</p>':(isNoSquadLoadClub(club)?'<p class="note">No squad loaded: this club left the league midway through Season VI.</p>':'<p class="note">No VPCL IDs verified for this club on EAFC Stats; no squad is shown.</p>'))+'</aside></div>'+
   '<div class="club-stat-grid">'+
   [['Matches',r[1]],['Wins',r[2]],['Draws',r[3]],['Losses',r[4]],['GF',r[5]],['GA',r[6]]].map(function(x){return '<div class="stat"><b>'+x[1]+'</b><span>'+x[0]+' · '+(club.current?'Season VI':esc(seasonEn(club.latestSeason||'history')))+'</span></div>';}).join('')+'</div>'+
   '<div class="tabs club-tabs" role="tablist" aria-label="Club profile">'+
   '<button class="tabbtn on" type="button" role="tab" aria-selected="true" data-club-tab="players">Players</button>'+
   '<button class="tabbtn" type="button" role="tab" aria-selected="false" data-club-tab="honours" data-vpcl-label="honours">Honours</button>'+
   '<button class="tabbtn" type="button" role="tab" aria-selected="false" data-club-tab="crests" data-vpcl-label="crestHistory">Crest history</button>'+
   '<button class="tabbtn" type="button" role="tab" aria-selected="false" data-club-tab="progress">Progress</button></div>'+
   playersHTML+honoursHTML+crestsHTML+progressHTML;

  root.querySelectorAll('[data-club-tab]').forEach(function(button){
   button.addEventListener('click',function(){
    root.querySelectorAll('[data-club-tab]').forEach(function(b){var on=b===button;b.classList.toggle('on',on);b.setAttribute('aria-selected',on?'true':'false');});
    root.querySelectorAll('[data-club-panel]').forEach(function(panel){panel.hidden=panel.dataset.clubPanel!==button.dataset.clubTab;});if(button.dataset.clubTab==='honours')loadTrophies(root);
   });
  });
  root.querySelectorAll('[data-club-season-select]').forEach(function(select){
   select.addEventListener('change',function(){
    root.querySelectorAll('[data-club-season-panel="'+select.dataset.clubSeasonSelect+'"]').forEach(function(panel){
     panel.hidden=panel.dataset.clubSeason!==select.value;
    });
   });
  });
  loadElo(club);
  loadClubSocials(club);
  if(window.requestIdleCallback)requestIdleCallback(function(){loadTrophies(root);},{timeout:2500});else setTimeout(function(){loadTrophies(root);},800);
  document.title=club.name+' — VPCL';
  return true;
 };
})();
if(location.hash.indexOf('#club/')===0)window.dispatchEvent(new Event('hashchange'));
