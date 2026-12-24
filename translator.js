/* VPCL translator: page translation only.
   - One selector, shared by every page of the site (home + SEO pages).
   - It translates the whole page into the chosen language, nothing else:
     no word-by-word popup/tooltip, no loose-word translation, and proper
     names (clubs, EA IDs) are never translated.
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
LANGS.forEach(function(x){var o=document.createElement('option');o.value=x[0];o.textContent=x[1]+' '+x[2];sel.appendChild(o);});

function stored(){try{var l=localStorage.getItem('vpcl_lang');return CODES.indexOf(l)>=0?l:null;}catch(e){return null;}}
function mark(l){sel.value=l;document.documentElement.lang=l==='ch'?'de-CH':l;}
function cookie(l){var v='/'+BASE+'/'+gt(l);var hosts=['',location.hostname,'.'+location.hostname];
  /* Clear any stale googtrans cookie on host/parent domains first: a leftover
     cookie is what mixes languages (e.g. Catalan text under English). */
  hosts.forEach(function(h){document.cookie='googtrans=;path=/;max-age=0;SameSite=Lax'+(h?';domain='+h:'');});
  document.cookie='googtrans='+v+';path=/;max-age=31536000;SameSite=Lax';}
/* Proper names are not loose words to translate: club names and EA IDs
   stay exactly as they are in every language. */
function protect(){document.querySelectorAll(
  '.teamname,.ea-id,.clubchip,.langsel,a[href^="#club/"],a[href^="#player/"]'
  ).forEach(function(el){el.classList.add('notranslate');el.setAttribute('translate','no');});}
function apply(l,tries){var combo=document.querySelector('.goog-te-combo');
  if(combo){combo.value=(l===BASE)?'':gt(l);combo.dispatchEvent(new Event('change'));return;}
  if(tries>0)setTimeout(function(){apply(l,tries-1);},300);}
window.vpclTranslateInit=function(){
  new google.translate.TranslateElement({pageLanguage:BASE,
    includedLanguages:CODES.map(gt).filter(function(c,i,a){return a.indexOf(c)===i;}).join(','),
    autoDisplay:false},'google_translate_element');
  if(pending&&pending!==BASE)apply(pending,20);};
function load(l){protect();pending=l;if(loaded){apply(l,20);return;}loaded=true;
  var sc=document.createElement('script');
  sc.src='https://translate.google.com/translate_a/element.js?cb=vpclTranslateInit';
  sc.async=true;document.head.appendChild(sc);}
function setLang(l,save){if(CODES.indexOf(l)<0)l=BASE;var prev=current;current=l;
  if(save){try{localStorage.setItem('vpcl_lang',l);}catch(e){}}
  cookie(l);mark(l);
  /* Manual change always reloads with the new cookie, so the whole page is
     translated cleanly in one language and no view keeps loose words from
     the previous one. */
  if(save&&prev!==l){window.location.reload();return;}
  if(l===BASE){if(loaded)apply(BASE,5);return;}
  load(l);}
sel.addEventListener('change',function(){setLang(sel.value,true);});
function reapply(){protect();if(current===BASE||!loaded)return;clearTimeout(reTimer);
  /* A new view of the page (club/player/ELO/search) renders after the
     navigation; re-translate the whole view once it is on screen. */
  [450,1200,2500].forEach(function(ms){setTimeout(function(){protect();apply(current,10);},ms);});}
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
setLang(initial,false);
})();
