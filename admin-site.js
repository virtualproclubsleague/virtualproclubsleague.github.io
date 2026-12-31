/* VPCL site editor (Didac, 31 Dec 2026).
   Everything is managed from the Admin panel tab inside the website:
   colours, texts, sections, announcement, links and custom CSS are saved
   to Supabase (vpcl_site_settings, public read / admin-only write) and
   applied for every visitor. No GitHub, no Supabase panel, nothing
   external is needed to personalise the site after activation. */
(function(){
'use strict';
var cfg=window.VPCL_SUPABASE||{};
var LS='vpcl_site_settings_cache', DRAFT='vpcl_site_settings_draft';
var DEFAULTS={
  accent:'#ff005f',accent2:'#ff4d8d',bg:'#08080d',panel:'#101018',panel2:'#161624',
  line:'#26263a',text:'#f4f4f8',muted:'#a7a7bd',radius:14,fontScale:100,width:1180,
  heroEyebrow:'',heroTitle:'',heroSub:'',heroButton:'',heroButtonLink:'',
  betaBadge:'Beta 0.9',announcementOn:false,announcement:'',announcementLink:'',
  homeBlockOn:false,homeBlockTitle:'',homeBlockBody:'',homeBlockButton:'',homeBlockLink:'',
  contactEmail:'',showTicker:true,showStats:true,showFinals:true,showSearch:true,
  showLanguage:true,showFooter:true,showBeta:true,maintenanceOn:false,maintenance:'',
  customCss:'',textOverrides:{},hiddenOverrides:[]
};
var settings=loadCache(), draft=null, editing=false, hiding=false, applying=false;
function clone(o){return JSON.parse(JSON.stringify(o));}
function merge(base,extra){var o=clone(base);if(extra&&typeof extra==='object')Object.keys(extra).forEach(function(k){if(k in o)o[k]=extra[k];});return o;}
function loadCache(){try{return merge(DEFAULTS,JSON.parse(localStorage.getItem(LS)||'null'));}catch(e){return clone(DEFAULTS);}}
function esc(x){return String(x==null?'':x).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
function color(v,d){return /^#[0-9a-f]{6}$/i.test(v||'')?v:d;}
function safeUrl(v){v=String(v||'').trim();return /^(#|https:\/\/|mailto:)/.test(v)?v:'';}
function cleanCss(css){return String(css||'').replace(/@import[^;]+;/gi,'').replace(/url\s*\([^)]*\)/gi,'').replace(/expression\s*\([^)]*\)/gi,'').replace(/javascript:/gi,'').replace(/<\/style/gi,'').slice(0,20000);}
function setText(sel,val){if(!val)return;var e=document.querySelector(sel);if(e)e.textContent=val;}
function apply(s){
  applying=true;
  var r=document.documentElement.style;
  r.setProperty('--pink',color(s.accent,DEFAULTS.accent));
  r.setProperty('--pink2',color(s.accent2,DEFAULTS.accent2));
  r.setProperty('--bg',color(s.bg,DEFAULTS.bg));
  r.setProperty('--panel',color(s.panel,DEFAULTS.panel));
  r.setProperty('--panel2',color(s.panel2,DEFAULTS.panel2));
  r.setProperty('--line',color(s.line,DEFAULTS.line));
  r.setProperty('--text',color(s.text,DEFAULTS.text));
  r.setProperty('--muted',color(s.muted,DEFAULTS.muted));
  document.body.style.fontSize=(Math.max(85,Math.min(125,+s.fontScale||100)))+'%';
  var st=document.getElementById('vpcl-site-editor-style');
  if(!st){st=document.createElement('style');st.id='vpcl-site-editor-style';document.head.appendChild(st);}
  var radius=Math.max(0,Math.min(32,+s.radius||0)),width=Math.max(900,Math.min(1600,+s.width||1180));
  st.textContent='.wrap{max-width:'+width+'px}.btn,.card,.country,.divcard,.stat,.qcard{border-radius:'+radius+'px}'+
    (s.showTicker?'':'#ticker{display:none!important}')+
    (s.showStats?'':'#view-home .stats,#view-home [data-live-stats-note]{display:none!important}')+
    (s.showFinals?'':'#home-latest-finals{display:none!important}')+
    (s.showSearch?'':'.site-search{display:none!important}')+
    (s.showLanguage?'':'.langsel{display:none!important}')+
    (s.showFooter?'':'footer{display:none!important}')+
    (s.showBeta?'':'.beta-badge{display:none!important}')+
    cleanCss(s.customCss);
  setText('#view-home .hero .eyebrow',s.heroEyebrow);
  if(s.heroTitle){var h=document.querySelector('#view-home .hero h1');if(h)h.innerHTML=esc(s.heroTitle)+'<em>.</em>';}
  setText('#view-home .hero p.sub:last-of-type',s.heroSub);
  if(s.heroButton)setText('#view-home .hero .cta .btn',s.heroButton);
  if(safeUrl(s.heroButtonLink)){var b=document.querySelector('#view-home .hero .cta .btn');if(b)b.href=safeUrl(s.heroButtonLink);}
  setText('.beta-badge',s.betaBadge);
  if(s.contactEmail&&/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s.contactEmail)){
    document.querySelectorAll('a[href^="mailto:"]').forEach(function(a){a.href='mailto:'+s.contactEmail;if(/@/.test(a.textContent))a.textContent=s.contactEmail;});
  }
  banner(s);homeBlock(s);maintenance(s);applyOverrides(s);
  applying=false;
}
function banner(s){
  var e=document.getElementById('vpcl-announcement');
  if(!s.announcementOn||!s.announcement){if(e)e.remove();return;}
  if(!e){e=document.createElement('div');e.id='vpcl-announcement';
    e.style.cssText='position:sticky;top:0;z-index:90;text-align:center;padding:10px 16px;font-weight:800;background:var(--pink);color:#16000a';
    document.body.insertBefore(e,document.body.firstChild);}
  e.innerHTML=safeUrl(s.announcementLink)?'<a style="color:inherit" href="'+esc(safeUrl(s.announcementLink))+'">'+esc(s.announcement)+'</a>':esc(s.announcement);
}
function homeBlock(s){
  var e=document.getElementById('vpcl-home-block');
  if(!s.homeBlockOn||!s.homeBlockTitle){if(e)e.remove();return;}
  var hero=document.querySelector('#view-home .hero');if(!hero)return;
  if(!e){e=document.createElement('section');e.id='vpcl-home-block';e.className='block card';hero.parentNode.insertBefore(e,hero.nextSibling);}
  e.innerHTML='<h2 class="title">'+esc(s.homeBlockTitle)+'</h2>'+(s.homeBlockBody?'<p class="intro">'+esc(s.homeBlockBody)+'</p>':'')+
    (s.homeBlockButton&&safeUrl(s.homeBlockLink)?'<a class="btn" href="'+esc(safeUrl(s.homeBlockLink))+'">'+esc(s.homeBlockButton)+'</a>':'');
}
function maintenance(s){
  var e=document.getElementById('vpcl-maintenance');
  if(!s.maintenanceOn||window.VPCL_IS_ADMIN===true||location.hash==='#admin-panel'||location.hash==='#register'){if(e)e.remove();return;}
  if(!e){e=document.createElement('div');e.id='vpcl-maintenance';
    e.style.cssText='position:fixed;inset:0;z-index:200;background:var(--bg);color:var(--text);display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:24px;gap:14px';
    document.body.appendChild(e);}
  e.innerHTML='<h1>VPCL</h1><p>'+esc(s.maintenance||'We are improving VPCL. Back very soon.')+'</p><a class="btn ghost" href="#admin-panel">Admin sign in</a>';
}
function applyOverrides(s){
  Object.keys(s.textOverrides||{}).forEach(function(sel){
    try{document.querySelectorAll(sel).forEach(function(e){if(!e.closest('#view-admin-panel')&&e.textContent!==s.textOverrides[sel])e.textContent=s.textOverrides[sel];});}catch(err){}
  });
  (s.hiddenOverrides||[]).forEach(function(sel){
    try{document.querySelectorAll(sel).forEach(function(e){if(!e.closest('#view-admin-panel'))e.style.display='none';});}catch(err){}
  });
}
function fetchSettings(){
  if(!cfg.url||!cfg.anonKey)return;
  fetch(cfg.url.replace(/\/$/,'')+'/rest/v1/vpcl_site_settings?id=eq.1&select=settings,updated_at',
    {headers:{apikey:cfg.anonKey,Authorization:'Bearer '+cfg.anonKey}})
  .then(function(r){return r.ok?r.json():[];})
  .then(function(rows){if(rows&&rows[0]&&rows[0].settings){settings=merge(DEFAULTS,rows[0].settings);
    try{localStorage.setItem(LS,JSON.stringify(settings));}catch(e){}
    if(!draft)apply(settings);renderEditor();}})
  .catch(function(){});
}
function session(){try{return JSON.parse(localStorage.getItem('vpcl_session')||'null');}catch(e){return null;}}
function publish(s,status){
  var sess=session();
  if(!sess||!sess.access_token){status('Sign in with your admin account first.');return Promise.reject(new Error('no session'));}
  status('Publishing to the whole website…');
  return fetch(cfg.url.replace(/\/$/,'')+'/rest/v1/vpcl_site_settings?on_conflict=id',{
    method:'POST',headers:{apikey:cfg.anonKey,Authorization:'Bearer '+sess.access_token,
      'Content-Type':'application/json',Prefer:'resolution=merge-duplicates,return=minimal'},
    body:JSON.stringify({id:1,settings:s,updated_at:new Date().toISOString()})})
  .then(function(r){if(!r.ok)return r.json().catch(function(){return{};}).then(function(j){throw new Error(j.message||('HTTP '+r.status));});
    settings=clone(s);try{localStorage.setItem(LS,JSON.stringify(settings));localStorage.removeItem(DRAFT);}catch(e){}
    draft=null;apply(settings);status('Published. Every visitor now sees this version.');renderEditor();});
}
/* ---------- Editor UI (admin panel tab only) ---------- */
function field(label,key,type,extra){
  var v=(draft||settings)[key];
  if(type==='checkbox')return '<label class="adm-site-check"><input type="checkbox" data-site-key="'+key+'"'+(v?' checked':'')+'> '+label+'</label>';
  if(type==='textarea')return '<label>'+label+'<textarea data-site-key="'+key+'" rows="'+(extra||3)+'" style="width:100%">'+esc(v)+'</textarea></label>';
  return '<label>'+label+'<input type="'+type+'" data-site-key="'+key+'" value="'+esc(v)+'" '+(extra||'')+' style="width:100%"></label>';
}
function renderEditor(){
  var box=document.getElementById('adm-site-editor');if(!box)return;
  if(window.VPCL_IS_ADMIN!==true){box.innerHTML='';return;}
  var s=draft||settings;
  box.innerHTML=
  '<div class="adm-site-head"><div><h3>Website editor · personalise 100% of VPCL from here</h3>'+
  '<p class="note">Change anything, see it live on this page, then press <b>Publish to everyone</b>. '+
  'Nothing outside this tab is needed: no GitHub, no panels, no code.</p></div>'+
  '<div class="cta"><button type="button" class="btn" id="adm-site-publish">Publish to everyone</button>'+
  '<button type="button" class="btn ghost" id="adm-site-discard">Discard changes</button></div></div>'+
  '<p class="note" id="adm-site-status" role="status">'+(draft?'Draft preview active: only you see these changes until you publish.':'Showing the published version.')+'</p>'+
  '<div class="adm-site-grid">'+
  '<fieldset><legend>1 · Colours &amp; style</legend><div class="adm-site-presets">'+
  [['VPCL pink','#ff005f','#ff4d8d','#08080d'],['Italia green','#22c55e','#4ade80','#07120b'],['Royal blue','#38bdf8','#7dd3fc','#070b16'],['Gold','#f59e0b','#fbbf24','#120d05'],['Purple','#a855f7','#c084fc','#100818']]
  .map(function(p){return '<button type="button" class="btn ghost small" data-site-preset="'+p[1]+'|'+p[2]+'|'+p[3]+'">'+p[0]+'</button>';}).join('')+'</div>'+
  field('Main colour','accent','color')+field('Second colour','accent2','color')+
  field('Background','bg','color')+field('Cards','panel','color')+field('Cards 2','panel2','color')+
  field('Text','text','color')+field('Secondary text','muted','color')+field('Borders','line','color')+
  field('Rounded corners (0–32)','radius','range','min="0" max="32"')+
  field('Text size % (85–125)','fontScale','range','min="85" max="125"')+
  field('Page width (900–1600)','width','range','min="900" max="1600" step="20"')+'</fieldset>'+
  '<fieldset><legend>2 · Home texts</legend>'+
  field('Small line above title','heroEyebrow','text')+field('Main title','heroTitle','text')+
  field('Main paragraph','heroSub','textarea')+field('Main button text','heroButton','text')+
  field('Main button link (#register or https://…)','heroButtonLink','text')+
  field('Badge text','betaBadge','text')+field('Contact email shown on site','contactEmail','email')+'</fieldset>'+
  '<fieldset><legend>3 · Announcement &amp; home block</legend>'+
  field('Show announcement bar','announcementOn','checkbox')+field('Announcement text','announcement','text')+
  field('Announcement link','announcementLink','text')+
  field('Show extra home block','homeBlockOn','checkbox')+field('Block title','homeBlockTitle','text')+
  field('Block text','homeBlockBody','textarea')+field('Block button','homeBlockButton','text')+
  field('Block button link','homeBlockLink','text')+'</fieldset>'+
  '<fieldset><legend>4 · Show / hide sections</legend>'+
  field('Latest Results bar','showTicker','checkbox')+field('Live numbers','showStats','checkbox')+
  field('Latest Finals','showFinals','checkbox')+field('Search box','showSearch','checkbox')+
  field('Language selector','showLanguage','checkbox')+field('Footer','showFooter','checkbox')+
  field('Beta badge','showBeta','checkbox')+
  '<hr>'+field('Maintenance mode (visitors only)','maintenanceOn','checkbox')+
  field('Maintenance message','maintenance','textarea')+'</fieldset>'+
  '<fieldset><legend>5 · Edit any text / hide anything</legend>'+
  '<p class="note">Turn on a mode, go to any tab and tap the text or block. It is saved in your draft; publish to make it permanent for everyone.</p>'+
  '<div class="cta"><button type="button" class="btn ghost" id="adm-site-edit-text">'+(editing?'Stop editing texts':'Edit texts by tapping')+'</button>'+
  '<button type="button" class="btn ghost" id="adm-site-hide">'+(hiding?'Stop hiding':'Hide blocks by tapping')+'</button></div>'+
  '<p class="note">'+Object.keys(s.textOverrides||{}).length+' edited texts · '+(s.hiddenOverrides||[]).length+' hidden blocks</p>'+
  '<button type="button" class="btn ghost small" id="adm-site-clear-overrides">Undo all tapped edits</button></fieldset>'+
  '<fieldset><legend>6 · Advanced</legend>'+
  field('Custom CSS (design only, no external loads)','customCss','textarea',6)+
  '<div class="cta"><button type="button" class="btn ghost small" id="adm-site-export">Export settings</button>'+
  '<label class="btn ghost small" style="cursor:pointer">Import settings<input type="file" id="adm-site-import" accept="application/json" hidden></label>'+
  '<button type="button" class="btn ghost small" id="adm-site-reset">Reset to original VPCL</button></div></fieldset>'+
  '</div>';
  bindEditor(box);
}
function ensureDraft(){if(!draft){draft=clone(settings);}return draft;}
function status(t){var e=document.getElementById('adm-site-status');if(e)e.textContent=t;}
function bindEditor(box){
  box.querySelectorAll('[data-site-key]').forEach(function(input){
    input.addEventListener('input',function(){
      var d=ensureDraft(),k=input.dataset.siteKey;
      d[k]=input.type==='checkbox'?input.checked:(input.type==='range'?+input.value:input.value);
      try{localStorage.setItem(DRAFT,JSON.stringify(d));}catch(e){}
      apply(d);status('Draft preview active: only you see these changes until you publish.');
    });
  });
  box.querySelectorAll('[data-site-preset]').forEach(function(b){b.addEventListener('click',function(){
    var p=b.dataset.sitePreset.split('|'),d=ensureDraft();d.accent=p[0];d.accent2=p[1];d.bg=p[2];apply(d);renderEditor();
  });});
  var pub=document.getElementById('adm-site-publish');
  if(pub)pub.addEventListener('click',function(){publish(clone(draft||settings),status).catch(function(e){
    status('Could not publish yet: '+e.message+' — your draft is saved on this device.');});});
  var dis=document.getElementById('adm-site-discard');
  if(dis)dis.addEventListener('click',function(){draft=null;try{localStorage.removeItem(DRAFT);}catch(e){}apply(settings);renderEditor();});
  var et=document.getElementById('adm-site-edit-text');
  if(et)et.addEventListener('click',function(){editing=!editing;hiding=false;document.body.classList.toggle('vpcl-editing-text',editing);renderEditor();
    if(editing)status('Tap any text on any tab to rewrite it. Come back here to publish.');});
  var hb=document.getElementById('adm-site-hide');
  if(hb)hb.addEventListener('click',function(){hiding=!hiding;editing=false;document.body.classList.toggle('vpcl-editing-text',hiding);renderEditor();
    if(hiding)status('Tap any block on any tab to hide it. Come back here to publish.');});
  var co=document.getElementById('adm-site-clear-overrides');
  if(co)co.addEventListener('click',function(){var d=ensureDraft();d.textOverrides={};d.hiddenOverrides=[];location.reload();});
  var rs=document.getElementById('adm-site-reset');
  if(rs)rs.addEventListener('click',function(){if(confirm('Reset the whole website design and texts to the original VPCL version?')){draft=clone(DEFAULTS);apply(draft);renderEditor();}});
  var ex=document.getElementById('adm-site-export');
  if(ex)ex.addEventListener('click',function(){
    var a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(draft||settings,null,2)],{type:'application/json'}));
    a.download='vpcl-website-settings.json';a.click();URL.revokeObjectURL(a.href);});
  var im=document.getElementById('adm-site-import');
  if(im)im.addEventListener('change',function(){var f=im.files&&im.files[0];if(!f)return;
    f.text().then(function(t){draft=merge(DEFAULTS,JSON.parse(t));apply(draft);renderEditor();status('Imported as draft. Publish to make it live.');})
    .catch(function(){status('That file is not a valid VPCL settings file.');});});
}
function selectorFor(e){
  if(e.id)return '#'+CSS.escape(e.id);
  var parts=[],node=e;
  while(node&&node!==document.body&&parts.length<5){
    var part=node.tagName.toLowerCase();
    if(node.className&&typeof node.className==='string'){
      var cls=node.className.trim().split(/\s+/).filter(function(c){return !/^(on|active|notranslate)$/.test(c);}).slice(0,2);
      if(cls.length)part+='.'+cls.map(function(c){return CSS.escape(c);}).join('.');
    }
    var parent=node.parentElement;
    if(parent){var same=Array.prototype.filter.call(parent.children,function(x){return x.tagName===node.tagName;});
      if(same.length>1)part+=':nth-of-type('+(same.indexOf(node)+1)+')';}
    parts.unshift(part);node=parent;
    if(node&&node.id){parts.unshift('#'+CSS.escape(node.id));break;}
  }
  return parts.join(' > ');
}
document.addEventListener('click',function(ev){
  if(!editing&&!hiding)return;
  var e=ev.target.closest('h1,h2,h3,h4,p,li,a,button,span,b,small,article,section,div');
  if(!e||e.closest('#view-admin-panel')||e.closest('header'))return;
  ev.preventDefault();ev.stopPropagation();
  var d=ensureDraft(),sel=selectorFor(e);
  if(hiding){if(confirm('Hide this block for everyone when you publish?')){d.hiddenOverrides.push(sel);apply(d);}return;}
  var current=(e.textContent||'').trim();if(!current||current.length>400)return;
  var next=prompt('New text (leave empty to keep):',current);
  if(next&&next!==current){d.textOverrides[sel]=next;apply(d);}
},true);
var moTimer=null;
new MutationObserver(function(){
  if(applying)return;clearTimeout(moTimer);
  moTimer=setTimeout(function(){applyOverrides(draft||settings);},250);
}).observe(document.documentElement,{childList:true,subtree:true});
try{var savedDraft=JSON.parse(localStorage.getItem(DRAFT)||'null');
  if(savedDraft&&window.VPCL_IS_ADMIN===true)draft=merge(DEFAULTS,savedDraft);}catch(e){}
apply(draft||settings);
fetchSettings();
window.addEventListener('hashchange',function(){apply(draft||settings);renderEditor();showAdminTab(admTab);});

/* Admin sub-tabs inside the panel (Didac, 31 Dec 2026): one section at
   a time, Website editor first, the rest grouped under their headings. */
var admTab='adm-sec-website';
function groupAdmin(){
  var panel=document.getElementById('adm-panel');if(!panel)return;
  var current=null;
  Array.prototype.slice.call(panel.children).forEach(function(el){
    if(el.classList.contains('seasonbar')){delete el.dataset.admGroup;return;}
    if(el.classList.contains('step-head')){el.dataset.admGroup='adm-sec-registrations';return;}
    if(el.classList.contains('adm-custom')){el.dataset.admGroup='adm-sec-website';return;}
    if(el.id==='adm-status'||el.id==='adm-list'){el.dataset.admGroup='adm-sec-registrations';return;}
    if(el.id&&/^adm-sec-/.test(el.id))current=el.id;
    if(current)el.dataset.admGroup=current;
  });
}
function showAdminTab(id){
  admTab=id||admTab;groupAdmin();
  var site=document.getElementById('adm-sec-website');
  if(site)site.hidden=admTab!=='adm-sec-website';
  document.querySelectorAll('#adm-panel [data-adm-group]').forEach(function(el){
    el.hidden=el.dataset.admGroup!==admTab;
  });
  document.querySelectorAll('[data-adm-jump]').forEach(function(a){
    var on=a.dataset.admJump===admTab;
    a.classList.toggle('on',on);a.setAttribute('aria-current',on?'page':'false');
    a.style.background=on?'var(--pink)':'';a.style.color=on?'#16000a':'';
  });
}
document.addEventListener('click',function(ev){
  var a=ev.target.closest&&ev.target.closest('[data-adm-jump]');if(!a)return;
  ev.preventDefault();ev.stopPropagation();showAdminTab(a.dataset.admJump);
  var nav=a.closest('.seasonbar');
  if(nav){var left=a.offsetLeft-(nav.clientWidth-a.offsetWidth)/2;
    nav.scrollTo({left:Math.max(0,left),behavior:'smooth'});
    nav.scrollIntoView({behavior:'smooth',block:'start'});}
},true);
window.VPCL_ADMIN_TAB=showAdminTab;

showAdminTab(admTab);
setInterval(function(){renderEditor();showAdminTab(admTab);},3000);
window.VPCL_SITE_EDITOR={apply:apply,render:renderEditor,get:function(){return clone(draft||settings);}};
})();
