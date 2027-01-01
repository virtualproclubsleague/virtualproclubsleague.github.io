/* VPCL translator: page translation only.
   - One selector, shared by every page of the site (home + SEO pages).
   - It translates the whole page into the chosen language, nothing else:
     no word-by-word popup/tooltip, no loose-word translation, and proper
     names (clubs, EA IDs, VPCL division names) are never translated.
   - Mobile auto-detects the device time zone/region when no choice is saved;
     desktop keeps the saved choice or the browser language. */
(function(){
var LANGS=[['en','🇬🇧','English'],['es','🇪🇸','Español'],['ca','🇪🇸','Català'],['eu','🇪🇸','Euskara'],['gl','🇪🇸','Galego'],['it','🇮🇹','Italiano'],['fr','🇫🇷','Français'],['pt','🇵🇹','Português'],['de','🇩🇪','Deutsch'],['ch','🇨🇭','Schweizerdeutsch'],['nl','🇳🇱','Nederlands'],['lb','🇱🇺','Lëtzebuergesch'],['ga','🇮🇪','Gaeilge'],['cy','🇬🇧','Cymraeg'],['da','🇩🇰','Dansk'],['sv','🇸🇪','Svenska'],['no','🇳🇴','Norsk'],['fi','🇫🇮','Suomi'],['is','🇮🇸','Íslenska'],['et','🇪🇪','Eesti'],['lv','🇱🇻','Latviešu'],['lt','🇱🇹','Lietuvių'],['pl','🇵🇱','Polski'],['cs','🇨🇿','Čeština'],['sk','🇸🇰','Slovenčina'],['sl','🇸🇮','Slovenščina'],['hr','🇭🇷','Hrvatski'],['bs','🇧🇦','Bosanski'],['sr','🇷🇸','Српски'],['sq','🇦🇱','Shqip'],['mk','🇲🇰','Македонски'],['bg','🇧🇬','Български'],['ro','🇷🇴','Română'],['hu','🇭🇺','Magyar'],['el','🇬🇷','Ελληνικά'],['mt','🇲🇹','Malti'],['tr','🇹🇷','Türkçe'],['uk','🇺🇦','Українська'],['ru','🇷🇺','Русский'],['be','🇧🇾','Беларуская'],['hy','🇦🇲','Հայերեն'],['ka','🇬🇪','ქართული'],['az','🇦🇿','Azərbaycan']];
var CODES=LANGS.map(function(x){return x[0];}),loaded=false,pending=null,current=null,reTimer=null;
/* Language the page itself is written in (home: en, SEO pages: es/it).
   The whole page is translated from that language into the chosen one. */
var BASE=(document.documentElement.lang||'en').toLowerCase().split('-')[0];
if(CODES.indexOf(BASE)<0)BASE='en';
current=BASE;
/* Schweizerdeutsch is its own selector choice with the Swiss flag; Google
   Translate has no separate Swiss German code, so it translates through
   German (de-CH). */
var GT={ch:'de'};function gt(l){return GT[l]||l;}

/* Controlled sports labels. "Abandoned" (a club that left/defaulted) is
   controlled too: Google rendered "Default" as "predeterminado" in
   Spanish; Didac corrected it to "Abandono" (1 Jan 2027). Google Translate renders the ambiguous
   "Honours"/"Competitions" as honours/contests in some languages, so these
   four labels are never left to it: every offered language has its exact
   sporting equivalent here (es: Palmarés / Competiciones /
   Subcompeticiones), and tagged elements are marked notranslate. */
var LABEL_KEYS=['honours','competitions','subcompetitions','mainCompetitions','crestHistory','abandoned'];
var LABELS={
en:['Honours','Competitions','Sub-competitions','Main competitions','Crest history','Abandonment'],
es:['Palmarés','Competiciones','Subcompeticiones','Competiciones principales','Historia de escudos','Abandono'],
ca:['Palmarès','Competicions','Subcompeticions','Competicions principals','Història dels escuts','Abandonament'],
eu:['Palmaresa','Lehiaketak','Azpilehiaketak','Lehiaketa nagusiak','Armarrien historia','Uztea'],
gl:['Palmarés','Competicións','Subcompeticións','Competicións principais','Historia dos escudos','Abandono'],
it:['Palmarès','Competizioni','Competizioni secondarie','Competizioni principali','Storia degli stemmi','Abbandono'],
fr:['Palmarès','Compétitions','Sous-compétitions','Compétitions principales','Histoire des blasons','Abandon'],
pt:['Palmarés','Competições','Subcompetições','Competições principais','História dos emblemas','Abandono'],
de:['Erfolge','Wettbewerbe','Unterwettbewerbe','Hauptwettbewerbe','Wappengeschichte','Rückzug'],
ch:['Erfolge','Wettbewerbe','Unterwettbewerbe','Hauptwettbewerbe','Wappengeschichte','Rückzug'],
nl:['Erelijst','Competities','Subcompetities','Hoofdcompetities','Geschiedenis van de emblemen','Terugtrekking'],
lb:['Palmarès','Kompetitiounen','Ënnerkompetitiounen','Haaptkompetitiounen','Geschicht vun de Wopen','Opgiwen'],
ga:['Onóracha','Comórtais','Fo-chomórtais','Príomhchomórtais','Stair na suaitheantas','Tarraingt siar'],
cy:['Anrhydeddau','Cystadlaethau','Is-gystadlaethau','Prif gystadlaethau','Hanes y bathodynnau','Tynnu\'n ôl'],
da:['Titler','Turneringer','Underturneringer','Hovedturneringer','Klublogoets historie','Tilbagetrækning'],
sv:['Meriter','Tävlingar','Undertävlingar','Huvudtävlingar','Klubbmärkets historia','Tillbakadragande'],
no:['Meritter','Konkurranser','Underkonkurranser','Hovedkonkurranser','Klubbmerkehistorie','Tilbaketrekking'],
fi:['Saavutukset','Kilpailut','Alakilpailut','Pääkilpailut','Seuratunnuksen historia','Luovutus'],
is:['Afrek','Keppnir','Undirkeppnir','Aðalkeppnir','Saga skjaldarmerkisins','Fráfall'],
et:['Tiitlid','Võistlused','Alamvõistlused','Põhivõistlused','Klubi vapi ajalugu','Loobumine'],
lv:['Tituli','Sacensības','Apakšsacensības','Galvenās sacensības','Kluba ģerboņa vēsture','Atteikšanās'],
lt:['Titulai','Varžybos','Antrinės varžybos','Pagrindinės varžybos','Klubo herbo istorija','Pasitraukimas'],
pl:['Sukcesy','Rozgrywki','Rozgrywki podrzędne','Główne rozgrywki','Historia herbów','Wycofanie'],
cs:['Úspěchy','Soutěže','Podsoutěže','Hlavní soutěže','Historie znaků','Odstoupení'],
sk:['Úspechy','Súťaže','Podsúťaže','Hlavné súťaže','História znakov','Odstúpenie'],
sl:['Lovorike','Tekmovanja','Podtekmovanja','Glavna tekmovanja','Zgodovina grbov','Odstop'],
hr:['Trofeji','Natjecanja','Podnatjecanja','Glavna natjecanja','Povijest grbova','Odustajanje'],
bs:['Trofeji','Takmičenja','Podtakmičenja','Glavna takmičenja','Historija grbova','Odustajanje'],
sr:['Трофеји','Такмичења','Подтакмичења','Главна такмичења','Историја грбова','Одустајање'],
sq:['Trofe','Garat','Nën-garat','Garat kryesore','Historia e stemave','Tërheqje'],
mk:['Трофеи','Натпреварувања','Поднатпреварувања','Главни натпреварувања','Историја на грбовите','Повлекување'],
bg:['Трофеи','Състезания','Подсъстезания','Основни състезания','История на гербовете','Оттегляне'],
ro:['Palmares','Competiții','Subcompetiții','Competiții principale','Istoria stemelor','Retragere'],
hu:['Trófeák','Versenyek','Alversenyek','Főversenyek','Címertörténet','Visszalépés'],
el:['Τίτλοι','Διοργανώσεις','Υποδιοργανώσεις','Κύριες διοργανώσεις','Ιστορία εμβλημάτων','Αποχώρηση'],
mt:['Unuri','Kompetizzjonijiet','Subkompetizzjonijiet','Kompetizzjonijiet ewlenin','Storja tal-istemmi','Irtirar'],
tr:['Başarılar','Müsabakalar','Alt müsabakalar','Ana müsabakalar','Arma tarihi','Çekilme'],
uk:['Трофеї','Змагання','Підзмагання','Основні змагання','Історія гербів','Відмова'],
ru:['Трофеи','Соревнования','Подсоревнования','Основные соревнования','История гербов','Снятие'],
be:['Трафеі','Спаборніцтвы','Падспаборніцтвы','Асноўныя спаборніцтвы','Гісторыя гербаў','Зняцце'],
hy:['Գավաթներ','Մրցումներ','Ենթամրցումներ','Հիմնական մրցումներ','Զինանշանների պատմություն','Հրաժարում'],
ka:['ტიტულები','შეჯიბრებები','ქვეშეჯიბრებები','ძირითადი შეჯიბრებები','გერბების ისტორია','მოხსნა'],
az:['Kuboklar','Yarışlar','Alt yarışlar','Əsas yarışlar','Gerblərin tarixi','Çəkilmə']};
function applyLabels(){
  var vals=LABELS[current]||LABELS.en;
  document.querySelectorAll('[data-vpcl-label]').forEach(function(el){
    var i=LABEL_KEYS.indexOf(el.getAttribute('data-vpcl-label'));
    if(i<0)return;
    el.classList.add('notranslate');el.setAttribute('translate','no');
    if(el.textContent!==vals[i])el.textContent=vals[i];
    if(el.hasAttribute('data-vpcl-label-aria'))el.setAttribute('aria-label',vals[i]);
  });
}
window.vpclApplyLabels=applyLabels;

/* Page translation only: kill Google's word popup/tooltip and highlight,
   so hovering or tapping a translated word shows nothing. */
var style=document.createElement('style');
style.textContent='#google_translate_element{display:none!important}'
  +'#goog-gt-tt,.goog-te-balloon-frame,.goog-tooltip,.goog-tooltip:hover{display:none!important}'
  +'.goog-text-highlight{background:none!important;box-shadow:none!important}'
  +'.skiptranslate iframe{display:none!important}body{top:0!important}';
document.head.appendChild(style);

/* Selector: reuse the header one on the home page; on pages without one
   (the SEO pages) add the same selector at the top, so every page of the
   site can be translated the same way. */
var sel=document.getElementById('vpcl-lang-select');
if(!sel){
  var nav=document.createElement('nav');
  nav.className='langsel notranslate';nav.setAttribute('translate','no');
  nav.setAttribute('aria-label','Language');
  nav.style.cssText='display:flex;justify-content:flex-end;margin:0 0 18px';
  sel=document.createElement('select');
  sel.id='vpcl-lang-select';sel.setAttribute('aria-label','Language / Idioma');
  sel.style.cssText='color:#fff;font:800 13px system-ui,sans-serif;background:#17171f;'
    +'border:1px solid #26263a;border-radius:999px;padding:6px 28px 6px 10px;cursor:pointer;max-width:190px';
  nav.appendChild(sel);
  var host=document.querySelector('main')||document.body;
  host.insertBefore(nav,host.firstChild);
}
if(!document.getElementById('google_translate_element')){
  var box=document.createElement('div');
  box.id='google_translate_element';box.setAttribute('aria-hidden','true');
  document.body.appendChild(box);
}
LANGS.forEach(function(x){var o=document.createElement('option');o.value=x[0];o.dataset.full=x[1]+' '+x[2];o.dataset.short=x[1]+' '+x[0].toUpperCase();o.textContent=o.dataset.full;sel.appendChild(o);});
function fitLangOptions(){var short=window.matchMedia&&window.matchMedia('(max-width:820px)').matches;Array.prototype.forEach.call(sel.options,function(o){o.textContent=short?o.dataset.short:o.dataset.full;});}fitLangOptions();window.addEventListener('resize',fitLangOptions);

function stored(){try{var l=localStorage.getItem('vpcl_lang');return CODES.indexOf(l)>=0?l:null;}catch(e){return null;}}
function mark(l){sel.value=l;document.documentElement.lang=l==='ch'?'de-CH':l;}
function cookie(l){var v='/'+BASE+'/'+gt(l);var hosts=['',location.hostname,'.'+location.hostname];
  /* Clear any stale googtrans cookie on host/parent domains first: a leftover
     cookie is what mixes languages (e.g. Catalan text under English). */
  hosts.forEach(function(h){document.cookie='googtrans=;path=/;max-age=0;SameSite=Lax'+(h?';domain='+h:'');});
  document.cookie='googtrans='+v+';path=/;max-age=31536000;SameSite=Lax';}
/* Team names are never translated: everything else on the page is.
   Club names appear in tables, brackets, calendars, search results,
   profiles and plain sentences, so protecting a few CSS classes is not
   enough. Harvest every club name from the site's own data (divisions,
   archive, tournaments, player bots) and wrap each occurrence in a
   notranslate span, wherever it appears. EA IDs stay untranslated too:
   they are identifiers, and translating one would break the profile. */
/* Division names are proper names and stay exactly as written in every
   language (Didac, 30 Dec 2026): VPCL Premier, VPCL Championship,
   VPCL One, VPCL Two and VPCL National League. The bare labels Premier,
   Championship and National League are protected everywhere too; bare
   One/Two are protected in division context (headings, cards, tables,
   selectors, search results and division lists) so ordinary uses of
   the words one/two elsewhere still translate. */
var DIVISION_NAMES=['VPCL Premier','VPCL Championship','VPCL One',
  'VPCL Two','VPCL National League'];
var DIVISION_LABELS=['Premier','Championship','One','Two','National League'];
var teamNames=null,teamRe=null,teamSig='';
function addName(set,n){n=String(n==null?'':n).trim();
  if(n.length>=3&&n!=='—'&&n!=='-'&&n!=='Default')set[n]=1;}
function harvest(){
  var sig=[(window.DIVISIONS||[]).length,(window.ARCHIVE||[]).length,
    (window.TOURNAMENTS||[]).length,(window.VPCL_PLAYER_BOTS||[]).length].join('/');
  if(teamRe&&sig===teamSig)return;
  var set={};
  DIVISION_NAMES.forEach(function(n){addName(set,n);});
  ['Premier','Championship','National League'].forEach(function(n){addName(set,n);});
  (window.DIVISIONS||[]).forEach(function(d){
    (d.table||[]).forEach(function(r){addName(set,r[0]);});
    addName(set,d.leader);});
  (window.ARCHIVE||[]).forEach(function(a){
    addName(set,a.champion);
    (a.teams||[]).forEach(function(t){addName(set,t);});
    (a.tables||[]).forEach(function(t){(t||[]).forEach(function(r){addName(set,r[1]);});});});
  (window.TOURNAMENTS||[]).forEach(function(t){
    addName(set,t.champion);
    (t.teams||[]).forEach(function(x){addName(set,typeof x==='string'?x:x&&x.name);});
    (t.table||[]).forEach(function(r){addName(set,Array.isArray(r)?r[0]:r&&r.club);});});
  (window.VPCL_PLAYER_BOTS||[]).forEach(function(b){addName(set,b.club);});
  document.querySelectorAll('.clubchip,a[href^="#club/"]').forEach(function(el){
    addName(set,el.textContent);});
  teamNames=Object.keys(set).sort(function(a,b){return b.length-a.length;});
  teamSig=sig;
  if(!teamNames.length){teamRe=null;return;}
  var esc=function(s){return s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');};
  /* Whole-name match only: not glued to other letters/digits, so a club
     name inside a longer word is left alone. */
  teamRe=new RegExp('(?<![\\p{L}\\p{N}])('+teamNames.map(esc).join('|')+')(?![\\p{L}\\p{N}])','gu');
}
function wrapNames(root){
  if(!teamRe||!root)return;
  var walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT,{acceptNode:function(node){
    var p=node.parentElement;
    if(!p||!node.nodeValue||!node.nodeValue.trim())return NodeFilter.FILTER_REJECT;
    if(p.closest('.notranslate,script,style,textarea,select,option,.langsel,#google_translate_element'))
      return NodeFilter.FILTER_REJECT;
    teamRe.lastIndex=0;
    return teamRe.test(node.nodeValue)?NodeFilter.FILTER_ACCEPT:NodeFilter.FILTER_REJECT;}});
  var nodes=[],n;while((n=walker.nextNode()))nodes.push(n);
  nodes.forEach(function(node){
    var text=node.nodeValue,frag=document.createDocumentFragment(),last=0,m;
    teamRe.lastIndex=0;
    while((m=teamRe.exec(text))){
      if(m.index>last)frag.appendChild(document.createTextNode(text.slice(last,m.index)));
      var span=document.createElement('span');
      span.className='notranslate vpcl-teamname';span.setAttribute('translate','no');
      span.textContent=m[1];frag.appendChild(span);
      last=m.index+m[1].length;
      if(teamRe.lastIndex===m.index)teamRe.lastIndex++;}
    if(last<text.length)frag.appendChild(document.createTextNode(text.slice(last)));
    node.parentNode.replaceChild(frag,node);});
  /* Club names inside <select> options cannot hold a span; mark the
     option itself so the translator leaves it alone. */
  document.querySelectorAll('option').forEach(function(o){
    var t=o.textContent.trim();
    if(teamNames.indexOf(t)>=0||DIVISION_LABELS.indexOf(t)>=0||
       DIVISION_NAMES.indexOf(t)>=0){
      o.classList.add('notranslate');o.setAttribute('translate','no');}});
}
/* Bare One/Two as division labels: wrap only where the surrounding
   element or text makes the division meaning clear. */
var bareDivisionRe=/(?<![\p{L}\p{N}])(One|Two)(?![\p{L}\p{N}])/gu;
function wrapDivisionLabels(root){
  if(!root)return;
  var walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT,{acceptNode:function(node){
    var p=node.parentElement;
    if(!p||!node.nodeValue||!node.nodeValue.trim())return NodeFilter.FILTER_REJECT;
    if(p.closest('.notranslate,script,style,textarea,select,option,.langsel,#google_translate_element'))
      return NodeFilter.FILTER_REJECT;
    bareDivisionRe.lastIndex=0;
    if(!bareDivisionRe.test(node.nodeValue))return NodeFilter.FILTER_REJECT;
    if(p.closest('h1,h2,h3,h4,.teamname,.divcard,.search-item,a.btn,button,td,th'))
      return NodeFilter.FILTER_ACCEPT;
    var host=p.closest('li,p,b,span,a,div');
    var ctx=host?host.textContent:'';
    if(ctx.length<=400&&/\b(Premier|Championship|National League|Division|Season|champions?|promotion|play-off)\b/i.test(ctx))
      return NodeFilter.FILTER_ACCEPT;
    return NodeFilter.FILTER_REJECT;}});
  var nodes=[],n;while((n=walker.nextNode()))nodes.push(n);
  nodes.forEach(function(node){
    var text=node.nodeValue,frag=document.createDocumentFragment(),last=0,m;
    bareDivisionRe.lastIndex=0;
    while((m=bareDivisionRe.exec(text))){
      if(m.index>last)frag.appendChild(document.createTextNode(text.slice(last,m.index)));
      var span=document.createElement('span');
      span.className='notranslate vpcl-division';span.setAttribute('translate','no');
      span.textContent=m[1];frag.appendChild(span);
      last=m.index+m[1].length;}
    if(last<text.length)frag.appendChild(document.createTextNode(text.slice(last)));
    node.parentNode.replaceChild(frag,node);});
}

/* Google Translate drops the spaces around notranslate spans when it
   rewrites the neighbouring text ("VPCL Two" + "champions" becomes
   "VPCL Twocampeones" in Spanish). Restore a space wherever a
   protected name (division, club, EA ID) touches a letter on either
   side, in every view, after each translation pass. */
var LETTER=/[\p{L}\p{N}]/u;
function edgeChar(node,fromEnd){
  if(!node)return '';
  var t=node.nodeType===3?node.nodeValue:(node.textContent||'');
  if(!t)return '';
  return fromEnd?t.charAt(t.length-1):t.charAt(0);}
function fixProtectedSpaces(root){
  (root||document).querySelectorAll('.vpcl-teamname,.vpcl-division,.ea-id,.clubchip').forEach(function(el){
    var prev=el.previousSibling,next=el.nextSibling;
    if(prev&&LETTER.test(edgeChar(prev,true))&&LETTER.test(edgeChar(el,false)))
      el.parentNode.insertBefore(document.createTextNode(' '),el);
    if(next&&LETTER.test(edgeChar(el,true))&&LETTER.test(edgeChar(next,false)))
      el.parentNode.insertBefore(document.createTextNode(' '),next);});
  /* Already-glued text inside one node, e.g. re-rendered cards. */
  var walker=document.createTreeWalker(root||document.body,NodeFilter.SHOW_TEXT,{acceptNode:function(node){
    var p=node.parentElement;
    if(!p||p.closest('script,style,textarea,select,option,.langsel'))return NodeFilter.FILTER_REJECT;
    return /(Premier|Championship|National League|VPCL (?:One|Two))(?=[a-záéíóúñ])|[a-záéíóúñ](?=(?:VPCL|Premier|Championship)\b)/.test(node.nodeValue)
      ?NodeFilter.FILTER_ACCEPT:NodeFilter.FILTER_REJECT;}});
  var nodes=[],n;while((n=walker.nextNode()))nodes.push(n);
  nodes.forEach(function(node){
    node.nodeValue=node.nodeValue
      .replace(/(Premier|Championship|National League|VPCL (?:One|Two))(?=[a-záéíóúñ])/g,'$1 ')
      .replace(/([a-záéíóúñ])(?=(?:VPCL|Premier|Championship)\b)/g,'$1 ');});}

var protecting=false;
function protect(){if(protecting)return;protecting=true;
  try{
    applyLabels();
    document.querySelectorAll(
      '.ea-id,.clubchip,.langsel,a[href^="#club/"],a[href^="#player/"]'
      ).forEach(function(el){el.classList.add('notranslate');el.setAttribute('translate','no');});
    /* .teamname is also reused for division labels; division names are
       protected by name below, and only a team cell (crest or club link
       inside) is protected whole, as a safety net for club names not
       yet in the harvested list. */
    document.querySelectorAll('.teamname').forEach(function(el){
      if(el.querySelector('img.crest,a[href^="#club/"]')){
        el.classList.add('notranslate');el.setAttribute('translate','no');}});
    harvest();wrapNames(document.body);wrapDivisionLabels(document.body);fixProtectedSpaces(document);
  }finally{protecting=false;}}
/* Views render after navigation (club/player/search/calendar/ELO):
   re-protect team names in new content before the translator touches it.
   Google Translate's own <font> mutations are ignored to avoid loops. */
var protectTimer=null,retransTimer=null,lastRetrans=0;
function scheduleRetranslate(){
  if(current===BASE||!loaded)return;
  clearTimeout(retransTimer);
  var wait=Math.max(800,4000-(Date.now()-lastRetrans));
  retransTimer=setTimeout(function(){
    lastRetrans=Date.now();protect();apply(current,10,true);translateAttrs();setTimeout(function(){fixProtectedSpaces(document);},700);setTimeout(function(){fixProtectedSpaces(document);},1800);
  },wait);
}
if(window.MutationObserver&&document.body){
  new MutationObserver(function(muts){
    if(protecting)return;
    var relevant=muts.some(function(mu){
      if(mu.type==='characterData'){
        var par=mu.target.parentElement;
        return par&&!par.closest('font,.notranslate,script,style,#reg-countdown,.langsel');
      }
      return Array.prototype.some.call(mu.addedNodes,function(node){
        return node.nodeType===1&&node.tagName!=='FONT'&&
          !(node.classList&&node.classList.contains('notranslate'))&&
          !(node.closest&&node.closest('.notranslate'));});});
    if(!relevant)return;
    clearTimeout(protectTimer);protectTimer=setTimeout(protect,120);
    /* Content that arrives late (Supabase, search, consent, profile):
       re-translate it too, not only on hashchange. */
    scheduleRetranslate();
  }).observe(document.body,{childList:true,subtree:true,characterData:true});
}
/* Attributes (placeholder/title/aria-label/alt) and the tab title are not
   translated by the page widget, so translate them through the same
   Google service, cached per language. Team names inside an attribute
   are masked before sending and restored afterwards, never translated. */
var ATTRS=['placeholder','title','aria-label','alt'],attrBusy=false,origTitle=null,lastTitle=null;
function attrKey(a){return 'vpclOrig'+a.replace(/-([a-z])/g,function(m,c){return c.toUpperCase();});}
function maskTeams(t){var found=[];
  (teamNames||[]).forEach(function(n){if(t.indexOf(n)>=0){found.push(n);t=t.split(n).join('\uE000'+(found.length-1)+'\uE001');}});
  /* Bare One/Two in an attribute/title only when the same text carries
     a division cue, mirroring wrapDivisionLabels. */
  if(/\b(Premier|Championship|National League|Division|Season|champions?|promotion|play-off)\b/i.test(t)){
    t=t.replace(/(?<![\p{L}\p{N}])(One|Two)(?![\p{L}\p{N}])/gu,function(m){
      found.push(m);return '\uE000'+(found.length-1)+'\uE001';});}
  return {text:t,found:found};}
function unmaskTeams(t,found){found.forEach(function(n,i){t=t.split('\uE000'+i+'\uE001').join(n);});return t;}
function translateAttrs(){
  var jobs=[],seen={};
  document.querySelectorAll('[placeholder],[title],[aria-label],[alt]').forEach(function(el){
    if(el.closest('.notranslate,.langsel,#google_translate_element'))return;
    ATTRS.forEach(function(a){
      if(!el.hasAttribute(a))return;
      var k=attrKey(a);
      if(el.dataset[k]==null)el.dataset[k]=el.getAttribute(a);
      var orig=el.dataset[k];
      if(current===BASE){if(el.getAttribute(a)!==orig)el.setAttribute(a,orig);return;}
      if(!/[A-Za-zÀ-ÿ]/.test(orig)||orig.indexOf('@')>=0||/^https?:/.test(orig))return;
      if(teamNames&&teamNames.indexOf(orig.trim())>=0)return;
      if(DIVISION_LABELS.indexOf(orig.trim())>=0||
         DIVISION_NAMES.indexOf(orig.trim())>=0)return;
      jobs.push({el:el,a:a,orig:orig});seen[orig]=1;
    });
  });
  if(origTitle==null||(document.title!==lastTitle&&document.title!==origTitle)){origTitle=document.title;}
  if(current===BASE){if(origTitle&&document.title!==origTitle)document.title=origTitle;lastTitle=document.title;return;}
  if(origTitle&&/[A-Za-zÀ-ÿ]/.test(origTitle)){jobs.push({title:true,orig:origTitle});seen[origTitle]=1;}
  if(!jobs.length||attrBusy)return;
  var cache={};try{cache=JSON.parse(localStorage.getItem('vpcl_attr_'+current)||'{}');}catch(e){}
  var missing=Object.keys(seen).filter(function(t){return !cache[t];});
  function paint(){
    jobs.forEach(function(j){
      var tr=cache[j.orig];if(!tr)return;
      if(j.title){document.title=tr;lastTitle=tr;}
      else if(j.el.getAttribute(j.a)!==tr)j.el.setAttribute(j.a,tr);
    });
  }
  paint();
  if(!missing.length)return;
  attrBusy=true;
  var masked=missing.map(maskTeams);
  var q=masked.map(function(m){return m.text;}).join('\n');
  fetch('https://translate.googleapis.com/translate_a/single?client=gtx&sl='+BASE+'&tl='+gt(current)+'&dt=t&q='+encodeURIComponent(q))
    .then(function(r){return r.json();})
    .then(function(data){
      var out=(data&&data[0]||[]).map(function(seg){return seg[0];}).join('');
      var lines=out.split('\n');
      if(lines.length===missing.length){
        missing.forEach(function(t,i){cache[t]=unmaskTeams(lines[i],masked[i].found);});
        try{localStorage.setItem('vpcl_attr_'+current,JSON.stringify(cache));}catch(e){}
        paint();
      }
    }).catch(function(){}).then(function(){attrBusy=false;});
}
function apply(l,tries,force){var combo=document.querySelector('.goog-te-combo');
  if(combo){var target=(l===BASE)?'':gt(l);if(force&&target&&combo.value===target){combo.value='';combo.dispatchEvent(new Event('change'));setTimeout(function(){combo.value=target;combo.dispatchEvent(new Event('change'));translateAttrs();},350);return;}combo.value=target;combo.dispatchEvent(new Event('change'));return;}
  if(tries>0)setTimeout(function(){apply(l,tries-1,force);},300);}
window.vpclTranslateInit=function(){
  new google.translate.TranslateElement({pageLanguage:BASE,
    includedLanguages:CODES.map(gt).filter(function(c,i,a){return a.indexOf(c)===i;}).join(','),
    autoDisplay:false},'google_translate_element');
  if(pending&&pending!==BASE)apply(pending,20);};
function load(l){protect();translateAttrs();pending=l;if(loaded){apply(l,20);return;}loaded=true;
  var sc=document.createElement('script');
  sc.src='https://translate.google.com/translate_a/element.js?cb=vpclTranslateInit';
  sc.async=true;sc.onerror=function(){loaded=false;pending=null;};document.head.appendChild(sc);}
function setLang(l,save){if(CODES.indexOf(l)<0)l=BASE;var prev=current;current=l;
  if(save){try{localStorage.setItem('vpcl_lang',l);}catch(e){}}
  cookie(l);mark(l);
  /* Manual change always reloads with the new cookie, so the whole page is
     translated cleanly in one language and no view keeps loose words from
     the previous one. */
  if(save&&prev!==l){window.location.reload();return;}
  if(l===BASE){translateAttrs();if(loaded)apply(BASE,5);return;}
  load(l);}
sel.addEventListener('change',function(){setLang(sel.value,true);});
function reapply(){protect();if(current===BASE||!loaded)return;clearTimeout(reTimer);
  /* A new view of the page (club/player/ELO/search) renders after the
     navigation; re-translate the whole view once it is on screen. */
  [450,1200,2500].forEach(function(ms){setTimeout(function(){protect();apply(current,10,true);translateAttrs();setTimeout(function(){fixProtectedSpaces(document);},600);},ms);});}
window.addEventListener('hashchange',reapply);
document.addEventListener('change',function(e){
  if(e.target&&e.target!==sel&&e.target.tagName==='SELECT')reapply();});

var TZ={'Europe/Madrid':'es','Europe/Rome':'it','Europe/Paris':'fr','Europe/Lisbon':'pt','Europe/Berlin':'de','Europe/Vienna':'de','Europe/Zurich':'ch','Europe/Amsterdam':'nl','Europe/Brussels':'nl','Europe/Luxembourg':'lb','Europe/Dublin':'ga','Europe/London':'en','Europe/Copenhagen':'da','Europe/Stockholm':'sv','Europe/Oslo':'no','Europe/Helsinki':'fi','Atlantic/Reykjavik':'is','Europe/Tallinn':'et','Europe/Riga':'lv','Europe/Vilnius':'lt','Europe/Warsaw':'pl','Europe/Prague':'cs','Europe/Bratislava':'sk','Europe/Ljubljana':'sl','Europe/Zagreb':'hr','Europe/Sarajevo':'bs','Europe/Belgrade':'sr','Europe/Tirane':'sq','Europe/Skopje':'mk','Europe/Sofia':'bg','Europe/Bucharest':'ro','Europe/Budapest':'hu','Europe/Athens':'el','Europe/Malta':'mt','Europe/Istanbul':'tr','Europe/Kyiv':'uk','Europe/Kiev':'uk','Europe/Moscow':'ru','Europe/Minsk':'be','Asia/Yerevan':'hy','Asia/Tbilisi':'ka','Asia/Baku':'az'};
var REGION={ES:'es',IT:'it',FR:'fr',PT:'pt',DE:'de',AT:'de',CH:'ch',NL:'nl',BE:'nl',LU:'lb',IE:'ga',GB:'en',DK:'da',SE:'sv',NO:'no',FI:'fi',IS:'is',EE:'et',LV:'lv',LT:'lt',PL:'pl',CZ:'cs',SK:'sk',SI:'sl',HR:'hr',BA:'bs',RS:'sr',AL:'sq',MK:'mk',BG:'bg',RO:'ro',HU:'hu',GR:'el',MT:'mt',TR:'tr',UA:'uk',RU:'ru',BY:'be',AM:'hy',GE:'ka',AZ:'az',AD:'ca',MC:'fr',SM:'it',VA:'it',LI:'de',ME:'sr',MD:'ro',CY:'el'};
function deviceLang(){var list=navigator.languages&&navigator.languages.length?navigator.languages:[navigator.language||'en'];
  for(var i=0;i<list.length;i++){var tag=String(list[i]).toLowerCase(),c=tag.split('-')[0];
    if(tag==='de-ch'||tag==='rm-ch')return 'ch';if(CODES.indexOf(c)>=0)return c;}return 'en';}
function mobileLocationLang(){
  /* Sub-national languages of the device win over the country default
     (a Catalan/Basque/Galician phone in Spain, Welsh in the UK, etc.). */
  var first=(navigator.languages&&navigator.languages[0]||navigator.language||'').toLowerCase().split('-')[0];
  if(['ca','eu','gl','cy','ga'].indexOf(first)>=0)return first;
  var firstTag=(navigator.languages&&navigator.languages[0]||navigator.language||'').toLowerCase();
  if(firstTag==='fr-ch')return 'fr';if(firstTag==='it-ch')return 'it';
  if(firstTag==='de-ch'||firstTag==='rm-ch')return 'ch';
  try{var tz=Intl.DateTimeFormat().resolvedOptions().timeZone;if(tz&&TZ[tz])return TZ[tz];}catch(e){}
  var list=navigator.languages&&navigator.languages.length?navigator.languages:[navigator.language||''];
  for(var i=0;i<list.length;i++){var parts=String(list[i]).split('-');
    if(parts.length>1){var r=parts[parts.length-1].toUpperCase();if(REGION[r])return REGION[r];}}
  return deviceLang();
}
var saved=stored(),initial;
if(saved){initial=saved;}
else if(window.matchMedia&&window.matchMedia('(max-width:820px)').matches){initial=mobileLocationLang();}
else{initial=deviceLang();}
setLang(initial,false);applyLabels();
})();
