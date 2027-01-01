/* VPCL accounts. Supabase is connected (window.VPCL_SUPABASE in index.html;
   publishable key is public, RLS protects data). Local fallback only if the
   config is removed. Panel requires a server-verified admin profile. Didac is the only admin and only person with access to private email/contact data. */
(function(){
  var cfg=window.VPCL_SUPABASE||{};
  var server=!!(cfg.url&&cfg.anonKey);
  /* Cloudflare Turnstile: set window.VPCL_TURNSTILE_SITEKEY in index.html and
     enable captcha (secret key) in Supabase Auth to activate. Empty = off. */
  /* Separate single-use tokens: one widget beside Sign in / Forgot password,
     one at the end of Register. Supabase rejects auth calls without
     gotrue_meta_security.captcha_token while captcha protection is on, so a
     missing/expired token must stop the call here with a clear message
     instead of sending a request that is guaranteed to fail. */
  var captcha={login:{token:'',widget:null},register:{token:'',widget:null}};
  var captchaReady=false;
  function renderCaptcha(){
    var key=window.VPCL_TURNSTILE_SITEKEY||'';
    if(!key||!window.turnstile||captchaReady)return;
    captchaReady=true;
    [['login','turnstile-login-box'],['register','turnstile-box']].forEach(function(pair){
      var slot=captcha[pair[0]],box=document.getElementById(pair[1]);
      if(!box||slot.widget!==null)return;
      slot.widget=window.turnstile.render(box,{sitekey:key,action:pair[0],
        callback:function(t){slot.token=t;},
        'expired-callback':function(){slot.token='';},
        'timeout-callback':function(){slot.token='';},
        'error-callback':function(){slot.token='';}});
    });
  }
  (function(){
    if(!window.VPCL_TURNSTILE_SITEKEY)return;
    var sc=document.createElement('script');
    sc.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    sc.async=true;sc.defer=true;sc.onload=renderCaptcha;
    document.head.appendChild(sc);
    /* The register view starts hidden in this SPA; render again when it is
       opened in case the script finished before the boxes were visible. */
    window.addEventListener('hashchange',function(){setTimeout(renderCaptcha,50);});
  })();
  var $=function(id){return document.getElementById(id);};
  function captchaToken(which){
    var slot=captcha[which];
    /* Fall back to the widget's own response field if the callback was
       missed (e.g. the challenge completed while the view was hidden). */
    if(!slot.token&&window.turnstile&&slot.widget!==null){
      try{slot.token=window.turnstile.getResponse(slot.widget)||'';}catch(e){}
    }
    return slot.token;
  }
  function captchaBody(o,which){
    var t=captchaToken(which);
    if(t)o.gotrue_meta_security={captcha_token:t};
    return o;
  }
  function resetCaptcha(which){
    var slot=captcha[which];slot.token='';
    try{if(window.turnstile&&slot.widget!==null)window.turnstile.reset(slot.widget);}catch(e){}
  }
  /* Returns true when a fresh token is ready to send. Otherwise nudges the
     widget and tells the user to finish the check first. */
  function requireCaptcha(which){
    if(!window.VPCL_TURNSTILE_SITEKEY)return true;
    if(captchaToken(which))return true;
    renderCaptcha();
    var slot=captcha[which];
    try{if(window.turnstile&&slot.widget!==null)window.turnstile.execute(slot.widget);}catch(e){}
    var box=$(which==='login'?'turnstile-login-box':'turnstile-box');
    if(box)box.scrollIntoView({behavior:'smooth',block:'center'});
    var msg='Complete the security check (captcha) '+(which==='login'?'above Sign in':'above Register')+', then try again.';
    status(msg);
    var rs=$('reg-status'); if(rs&&which==='register')rs.textContent=msg;
    return false;
  }
  function status(t){['auth-status','adm-status','adm-role-status'].forEach(function(id){var e=$(id);if(e)e.textContent=t;});}
  /* Email links (confirm / password reset) must land back on the page the
     player registered from, whatever the current domain is. Supabase only
     honours redirect_to values on its Auth allow-list, so the current
     domain also has to be added there (Site URL + Redirect URLs). */
  function authRedirect(){
    try{return location.origin+location.pathname;}catch(e){return '';}
  }
  function authPath(path){
    var r=authRedirect();
    return r?path+'?redirect_to='+encodeURIComponent(r):path;
  }
  function esc(x){return String(x==null?'':x).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  /* Registration WhatsApp groups, by country (Didac, 24 Dec 2026):
     Spain gets the España inscription group, Italy the Italia one. */
  var WA_ES='https://chat.whatsapp.com/L9NPZeDPBz0EmfilCF0f10?s=cl&p=a&iam=2';
  var WA_IT='https://chat.whatsapp.com/HHNQOAPTKaGGm2nj3ENDiQ?s=cl&p=a&iam=2';
  function whatsappHTML(country){
    var it=/ital/i.test(country||''),es=/spain|espa/i.test(country||'');
    return '<section class="mycomps"><h3>Registration WhatsApp group</h3>'+
      '<p class="note">Join the registration WhatsApp group for your country to complete your inscription.</p>'+
      '<div class="cta" style="margin-top:10px">'+
      (it?'':'<a class="btn small" href="'+WA_ES+'" target="_blank" rel="noopener">Join the VPCL España WhatsApp group</a>')+
      (es?'':'<a class="btn small" href="'+WA_IT+'" target="_blank" rel="noopener">Join the VPCL Italia WhatsApp group</a>')+
      '</div></section>';
  }
  function mode(){
    var e=$('auth-mode'); if(!e)return;
    e.textContent=server?'Accounts server connected: your account, VPCL ID and EA link request are saved on the server.'
      :'Accounts server not connected yet: your account is saved on this device only, so you can sign in here.';
  }
  function updateAuthNav(hasProfile){
    document.documentElement.classList.toggle('auth-has-profile',!!hasProfile);
    document.querySelectorAll('[data-auth-nav="register"]').forEach(function(e){e.hidden=!!hasProfile;});
    document.querySelectorAll('[data-auth-nav="profile"]').forEach(function(e){e.hidden=!hasProfile;});
  }
  function gateAdmin(role){
    updateAuthNav(!!session());
    var isAdmin=role==='admin';
    /* Season VII private while in testing: only a server-verified admin
       session reveals its tab (index/player-stats/ea-live check this). */
    var wasAdmin=window.VPCL_IS_ADMIN===true;
    window.VPCL_IS_ADMIN=isAdmin;
    document.documentElement.classList.toggle('vpcl-admin',isAdmin);
    if(wasAdmin!==isAdmin){
      if(window.VPCL_PLAYER_STATS&&window.VPCL_PLAYER_STATS.refreshAdminGate)window.VPCL_PLAYER_STATS.refreshAdminGate();
      if(window.vpclRoute)window.vpclRoute();
      if(window.VPCL_EA_LIVE_REFRESH)window.VPCL_EA_LIVE_REFRESH();
    }
    var panel=$('adm-panel'); if(panel){panel.hidden=!isAdmin;panel.dataset.role=isAdmin?role:'';}
    /* Admin panel is its own tab (#admin-panel), separate from the public
       Administrators tab (#admins): only Didac's server-verified admin
       account sees the panel tab link or its content. */
    var wrap=$('adm-panel-wrap'); if(wrap)wrap.hidden=!isAdmin;
    var locked=$('adm-panel-locked'); if(locked)locked.hidden=isAdmin;
    document.querySelectorAll('[data-admin-only]').forEach(function(e){e.hidden=!isAdmin;});
    document.querySelectorAll('.auth-logout-btn').forEach(function(out){out.hidden=!session();});
    if(!isAdmin&&liveTimer){clearInterval(liveTimer);liveTimer=null;}
  }
  /* Per-device session: each phone/computer keeps its OWN Supabase session
     (access + rotating refresh token) in this browser's localStorage, so
     thousands of players can be signed in at once on their own devices and
     signing out here never signs out anyone else. No email/contacts stored. */
  var memorySession=null,refreshTimer=null,refreshing=null;
  function session(){if(memorySession)return memorySession;try{var s=JSON.parse(localStorage.getItem('vpcl_session')||sessionStorage.getItem('vpcl_session')||'null');if(s&&s.access_token){memorySession={id:s.id||null,access_token:s.access_token,refresh_token:s.refresh_token||null,expires_at:s.expires_at||0};return memorySession;}}catch(e){}return null;}
  function setSession(s){
    var prev=session();
    if(s&&s.access_token&&prev&&prev.id&&s.id&&prev.id===s.id&&!s.refresh_token){s.refresh_token=prev.refresh_token;s.expires_at=s.expires_at||prev.expires_at;}
    memorySession=s&&s.access_token?{id:s.id||null,access_token:s.access_token,refresh_token:s.refresh_token||null,expires_at:s.expires_at||0}:null;
    try{localStorage.removeItem('vpcl_accounts');sessionStorage.removeItem('vpcl_session');sessionStorage.removeItem('vpcl_pending_profile');
      if(memorySession)localStorage.setItem('vpcl_session',JSON.stringify(memorySession));else localStorage.removeItem('vpcl_session');}catch(e){}
    scheduleRefresh();gateAdmin(memorySession&&s&&s.verified===true?s.role:'');
  }
  function scheduleRefresh(){
    if(refreshTimer)clearTimeout(refreshTimer);refreshTimer=null;
    var s=session();if(!server||!s||!s.refresh_token)return;
    var ms=s.expires_at?Math.max(5000,s.expires_at*1000-Date.now()-120000):50*60*1000;
    refreshTimer=setTimeout(function(){refreshSession().catch(function(){});},Math.min(ms,2147483647));
  }
  function refreshSession(){
    var s=session();if(!server||!s||!s.refresh_token)return Promise.reject(new Error('No refresh token'));
    if(refreshing)return refreshing;
    refreshing=fetch(cfg.url.replace(/\/$/,'')+'/auth/v1/token?grant_type=refresh_token',{method:'POST',
      headers:{'apikey':cfg.anonKey,'Content-Type':'application/json'},
      body:JSON.stringify({refresh_token:s.refresh_token})})
      .then(function(r){return r.json().catch(function(){return {};}).then(function(j){
        if(!r.ok||!j.access_token)throw new Error(j.msg||j.message||('HTTP '+r.status));
        setSession({id:(j.user&&j.user.id)||s.id,access_token:j.access_token,refresh_token:j.refresh_token||s.refresh_token,
          expires_at:j.expires_at||(Math.floor(Date.now()/1000)+(j.expires_in||3600))});
        return session();});})
      .then(function(x){refreshing=null;return x;},function(e){refreshing=null;throw e;});
    return refreshing;
  }
  /* Opening the profile tab without a session goes straight to sign-in:
     no intro text, no intermediate box or buttons. */
  window.addEventListener('hashchange',function(){
    if((location.hash==='#profile'||location.hash==='#perfil'||location.hash==='#player')&&!session())location.hash='#register';
    /* Join VPCL / Register always opens the register page, even signed in:
       never bounce #register to #profile (Didac, 2026-12-31). */
  });
  /* Other tabs on this device follow sign-in/sign-out instantly. */
  window.addEventListener('storage',function(e){
    if(e.key!=='vpcl_session')return;
    memorySession=null;
    if(!e.newValue){showProfile(null);status('Signed out.');}
    else location.reload();
  });
  function clubKey(x){
    return String(x||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
      .replace(/[^a-z0-9]+/g,' ').trim()
      .replace(/\b(los|las|el|la|fc|cf|cd|rcd|esports|esport|gaming|club|city)\b/g,' ')
      .replace(/\s+/g,' ').trim().replace(/^notinghan prisa$/,'nothingan prisa').replace(/^nothingam prisas$/,'nothingan prisa').replace(/^aurum gold$/,'ave fenix').replace(/^golden lions$/,'golden lions fc');
  }
  function editDistance(a,b){
    var m=a.length,n=b.length,d=[],i,j;
    for(i=0;i<=m;i++){d[i]=[i];}
    for(j=0;j<=n;j++)d[0][j]=j;
    for(i=1;i<=m;i++)for(j=1;j<=n;j++)
      d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]===b[j-1]?0:1));
    return d[m][n];
  }
  function profileClub(s){
    if(s.club)return s.club;
    var hasClub=s.role==='Manager'||s.claimClub||s.situation==='I already have a club';
    if(!hasClub)return '';
    if(s.botClub)return s.botClub;
    var bots=window.VPCL_PLAYER_BOTS||[];
    var bot=bots.filter(function(b){
      return (s.playerBotId&&b.botId===s.playerBotId)||(s.vpclId&&b.vpclId===s.vpclId)||
        (s.eaId&&String(b.eaId||'').toLowerCase()===String(s.eaId).toLowerCase());
    })[0];
    return bot?bot.club||'':'';
  }
  function resolveDivisionClub(club){
    var divisions=window.DIVISIONS||[],key=clubKey(club),best=null;
    divisions.forEach(function(d){(d.table||[]).forEach(function(row,pos){
      var k=clubKey(row[0]),score=null;
      if(k===key)score=0;
      else if(k.indexOf(key)===0||key.indexOf(k)===0)score=1;
      else if(k.indexOf(key)>-1||key.indexOf(k)>-1)score=2;
      else{var dist=editDistance(key,k);if(dist<=2)score=3+dist;}
      if(score!==null&&(!best||score<best.score))best={score:score,division:d,row:row,position:pos+1,name:row[0]};
      else if(score!==null&&best&&score===best.score&&best.name!==row[0])best.ambiguous=true;
    });});
    return best&&!best.ambiguous?best:null;
  }
  function myCompetitionsHTML(s){
    var club=profileClub(s),cards=[];
    var crest=function(name){return window.crestImg?window.crestImg(name):'';};
    if(club){
      var hit=resolveDivisionClub(club);
      if(hit){
        var d=hit.division,r=hit.row;
        /* Season VI is history now. It is labelled as such and Season VII
           is only claimed once a VII fixture for this club exists in the
           database (loadSeasonVIICompetitions below replaces these cards);
           no VII division is invented before that. */
        cards.push('<a class="mycomp" href="#spain"><small>VPCL Spain · Season VII</small>'+
          crest(hit.name)+'<b>Competition assignment pending</b>'+
          esc(club)+' · starts 18 January 2027 · your division will appear here '+
          'when the admin creates your Season VII fixtures</a>');
        cards.push('<a class="mycomp" href="#division/'+esc(d.id)+'/vi"><small>VPCL Spain · Season VI · history</small>'+
          crest(hit.name)+'<b>'+esc(d.name)+' · '+esc(d.tier)+'</b>'+
          esc(hit.name)+' · '+hit.position+' · '+r[7]+' pts · '+r[1]+' played</a>');
        (window.TOURNAMENTS||[]).forEach(function(t){
          var season=(t.seasons||[]).filter(function(x){return x.current&&!x.cancelled;})[0];
          if(season&&(season.teams||[]).some(function(name){return clubKey(name)===clubKey(hit.name);}))
            cards.push('<a class="mycomp" href="#torneo/'+esc(t.id)+'/vi"><small>VPCL Spain · Season VI · history</small>'+
              crest(hit.name)+'<b>'+esc(t.name)+'</b>'+esc(hit.name)+'</a>');
        });
      }else if(/ital/i.test(s.country||'')){
        cards.push('<a class="mycomp" href="#italy"><small>VPCL Italy · Season 1</small>'+crest(club)+
          '<b>Premier</b>'+esc(club)+' · 25 January 2027 · eProClubs</a>');
        cards.push('<a class="mycomp" href="#italy"><small>VPCL Italy · Season 1</small>'+crest(club)+
          '<b>Coppa VPCL Italia</b>'+esc(club)+'</a>');
      }else{
        cards.push('<a class="mycomp" href="#spain"><small>VPCL Spain · Season VII</small>'+crest(club)+
          '<b>Competition assignment pending</b>'+esc(club)+' · starts 18 January 2027</a>');
      }
    }
    if(!cards.length)
      return '<section class="mycomps" id="my-comps"><h3>My competitions</h3><p class="note">No club assigned yet, so no competition is linked to your ID. When your club is assigned, your division and tournaments will appear here.</p>'+
        '<a class="btn ghost small" href="#competitions">View competitions</a></section>';
    return '<section class="mycomps" id="my-comps" data-club="'+esc(club)+'"><h3>My competitions</h3><div class="mycompgrid">'+cards.join('')+'</div></section>';
  }
  /* If the admin has already created Season VII fixtures for this club,
     those competitions are the current ones and replace the pending card. */
  function loadSeasonVIICompetitions(s){
    var club=profileClub(s);
    if(!club||/ital/i.test(s.country||''))return;
    sb('/rest/v1/vpcl_results?season=eq.VII&order=scheduled_at.asc&limit=500'+
       '&select=season,competition,matchday,scheduled_at,home_club,away_club')
      .then(function(rows){
        var mine=(rows||[]).filter(function(r){
          return clubKey(r.home_club)===clubKey(club)||clubKey(r.away_club)===clubKey(club);
        });
        if(!mine.length)return;
        var box=$('my-comps');
        if(!box||box.dataset.club!==club)return;
        var crest=function(name){return window.crestImg?window.crestImg(name):'';};
        var comps=[],byComp={};
        mine.forEach(function(r){
          var key=r.competition||'VPCL Spain';
          if(!byComp[key]){byComp[key]=r;comps.push(key);}
        });
        box.innerHTML='<h3>My competitions</h3><div class="mycompgrid">'+comps.map(function(comp){
          var first=byComp[comp];
          var when='';
          try{when=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Madrid',
            day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'})
            .format(new Date(first.scheduled_at));}catch(e){}
          return '<a class="mycomp" href="#calendar"><small>VPCL Spain · Season VII</small>'+
            crest(club)+'<b>'+esc(comp)+'</b>'+esc(club)+
            (first.matchday?' · '+esc(first.matchday):'')+
            (when?' · first fixture '+esc(when)+' (Madrid)':'')+'</a>';
        }).join('')+'</div>';
      }).catch(function(){});
  }
  /* Interactive personalised profile (Didac, 31 Dec 2026): tabs for
     Overview / Statistics / Journey / My competitions / Personalise / Account. Personalisation
     (accent colour, density, default tab, show contacts) is
     saved on this device per VPCL ID; no server data is changed. */
  function profilePrefs(s){
    var key='vpcl_profile_prefs_'+(s.vpclId||s.id||'me');try{if(s.email)localStorage.removeItem('vpcl_profile_prefs_'+s.email);}catch(e){}var p={};
    try{p=JSON.parse(localStorage.getItem(key)||'{}');}catch(e){}
    return {key:key,accent:p.accent||'#ff005f',density:p.density||'comfortable',
      tab:p.tab||'overview',contacts:p.contacts!==false};
  }

  /* Profile photo with verification (Didac, 31 Dec 2026): upload goes to
     a private pending bucket and is NOT visible anywhere public until
     Didac approves it in #admin-panel. Approval copies it to the public
     approved bucket; rejection deletes the pending image. */
  function photoPublicUrl(path){
    return path?cfg.url.replace(/\/$/,'')+'/storage/v1/object/public/player-photos-approved/'+path.split('/').map(encodeURIComponent).join('/'):'';
  }
  function storageFetch(path,opts){
    opts=opts||{};opts.headers=Object.assign({'apikey':cfg.anonKey},opts.headers||{});
    var t=session()&&session().access_token;
    if(t&&!opts.headers.Authorization)opts.headers.Authorization='Bearer '+t;
    return fetch(cfg.url.replace(/\/$/,'')+path,opts).then(function(r){
      if(r.ok)return r;
      return r.json().catch(function(){return {};}).then(function(j){
        throw new Error(j.message||j.error||('HTTP '+r.status));});
    });
  }
  function signedPhotoUrl(bucket,path){
    return storageFetch('/storage/v1/object/sign/'+bucket+'/'+path.split('/').map(encodeURIComponent).join('/'),
      {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({expiresIn:3600})})
      .then(function(r){return r.json();})
      .then(function(j){return cfg.url.replace(/\/$/,'')+'/storage/v1'+j.signedURL;});
  }
  function loadOwnPhoto(s,page){
    var box=page.querySelector('[data-photo-box]');if(!box||!server||!s.id)return;
    sb('/rest/v1/player_profile_photos?profile_id=eq.'+s.id+
       '&select=approved_path,pending_path,status,submitted_at')
    .then(function(rows){
      var row=(rows&&rows[0])||null;
      var img=page.querySelector('[data-photo-avatar]');
      if(row&&row.approved_path&&img){
        img.src=photoPublicUrl(row.approved_path);img.hidden=false;
        var ini=page.querySelector('[data-photo-initials]');if(ini)ini.hidden=true;
      }
      var st=box.querySelector('[data-photo-status]');
      if(st)st.textContent=!row||row.status==='none'?'No profile photo yet.'
        :row.status==='pending'?'Photo sent. It is private and will only be visible after VPCL verifies it.'
        :row.status==='approved'?'Your verified profile photo is visible.'
        :'Your last photo was not verified. You can upload another one.';
      var rmP=box.querySelector('[data-photo-remove-pending]');
      var rmA=box.querySelector('[data-photo-remove-approved]');
      if(rmP)rmP.hidden=!(row&&row.pending_path);
      if(rmA)rmA.hidden=!(row&&row.approved_path);
      if(row&&row.pending_path){
        signedPhotoUrl('player-photos-pending',row.pending_path).then(function(url){
          var prev=box.querySelector('[data-photo-preview]');
          if(prev){prev.src=url;prev.hidden=false;}
        }).catch(function(){});
      }
    }).catch(function(){
      var st=box.querySelector('[data-photo-status]');
      if(st)st.textContent='Profile photo upload is not active yet. Try again later.';
    });
  }
  function resizePhoto(file){
    return new Promise(function(resolve,reject){
      if(!/^image\/(jpeg|png|webp)$/.test(file.type))return reject(new Error('Use a JPG, PNG or WebP image.'));
      if(file.size>5*1024*1024)return reject(new Error('The image is over 5 MB.'));
      var url=URL.createObjectURL(file),img=new Image();
      img.onload=function(){
        try{
          var side=Math.min(img.naturalWidth,img.naturalHeight);
          var c=document.createElement('canvas');c.width=512;c.height=512;
          c.getContext('2d').drawImage(img,(img.naturalWidth-side)/2,(img.naturalHeight-side)/2,side,side,0,0,512,512);
          URL.revokeObjectURL(url);
          c.toBlob(function(b){b?resolve(b):reject(new Error('Could not process the image.'));},'image/jpeg',0.88);
        }catch(e){URL.revokeObjectURL(url);reject(e);}
      };
      img.onerror=function(){URL.revokeObjectURL(url);reject(new Error('That file is not a readable image.'));};
      img.src=url;
    });
  }
  function bindProfilePhoto(s,page){
    var box=page.querySelector('[data-photo-box]');if(!box)return;
    var input=box.querySelector('[data-photo-input]');
    var st=box.querySelector('[data-photo-status]');
    if(input)input.addEventListener('change',function(){
      var file=input.files&&input.files[0];if(!file)return;
      st.textContent='Uploading privately for verification…';
      resizePhoto(file).then(function(blob){
        var path=s.id+'/pending-'+Date.now()+'.jpg';
        return storageFetch('/storage/v1/object/player-photos-pending/'+path,
          {method:'POST',headers:{'Content-Type':'image/jpeg','x-upsert':'true'},body:blob})
        .then(function(){return sb('/rest/v1/rpc/submit_profile_photo',
          {method:'POST',body:JSON.stringify({p_pending_path:path})});});
      }).then(function(){
        input.value='';loadOwnPhoto(s,page);
      }).catch(function(e){st.textContent='Upload failed: '+e.message;});
    });
    [['[data-photo-remove-pending]','pending'],['[data-photo-remove-approved]','approved']]
    .forEach(function(pair){
      var btn=box.querySelector(pair[0]);if(!btn)return;
      btn.addEventListener('click',function(){
        sb('/rest/v1/player_profile_photos?profile_id=eq.'+s.id+'&select=approved_path,pending_path')
        .then(function(rows){
          var row=(rows&&rows[0])||{};
          var path=pair[1]==='pending'?row.pending_path:row.approved_path;
          var bucket=pair[1]==='pending'?'player-photos-pending':'player-photos-approved';
          var del=path?storageFetch('/storage/v1/object/'+bucket+'/'+path,{method:'DELETE'})
            .catch(function(){}):Promise.resolve();
          return del.then(function(){return sb('/rest/v1/rpc/remove_profile_photo',
            {method:'POST',body:JSON.stringify({p_kind:pair[1]})});});
        }).then(function(){location.reload();})
        .catch(function(e){st.textContent='Could not remove the photo: '+e.message;});
      });
    });
    loadOwnPhoto(s,page);
  }
  function renderAdminPhotoReviews(){
    var box=$('adm-photo-reviews');if(!box||!queueMe||queueMe.role!=='admin')return;
    box.innerHTML='<p class="note">Loading profile photos waiting for verification…</p>';
    sb('/rest/v1/player_profile_photos?status=eq.pending&order=submitted_at.asc'+
       '&select=profile_id,ea_id_norm,vpcl_id,pending_path,submitted_at')
    .then(function(rows){
      rows=rows||[];
      if(!rows.length){box.innerHTML='<p class="note">No profile photos waiting for verification.</p>';return;}
      box.innerHTML=rows.map(function(r){
        return '<article class="qcard" data-photo-review="'+esc(r.profile_id)+'">'+
          '<p><b>'+esc(r.ea_id_norm||'Player')+'</b> · '+esc(r.vpcl_id||'')+
          ' · sent '+esc(fmtWhen(r.submitted_at))+'</p>'+
          '<img data-photo-review-img alt="Profile photo waiting for verification" '+
          'style="width:160px;height:160px;object-fit:cover;border-radius:50%;display:block;margin:10px 0">'+
          '<div class="qactions"><button type="button" data-photo-approve>Verify and publish</button>'+
          '<button type="button" class="reject" data-photo-reject>Reject and delete</button></div></article>';
      }).join('');
      rows.forEach(function(r){
        var card=box.querySelector('[data-photo-review="'+r.profile_id+'"]');
        signedPhotoUrl('player-photos-pending',r.pending_path).then(function(url){
          var img=card.querySelector('[data-photo-review-img]');if(img)img.src=url;
        }).catch(function(){});
        card.querySelector('[data-photo-approve]').addEventListener('click',function(){
          var approvedPath=r.profile_id+'/approved-'+Date.now()+'.jpg';
          storageFetch('/storage/v1/object/player-photos-pending/'+r.pending_path)
          .then(function(resp){return resp.blob();})
          .then(function(blob){return storageFetch(
            '/storage/v1/object/player-photos-approved/'+approvedPath,
            {method:'POST',headers:{'Content-Type':blob.type||'image/jpeg','x-upsert':'true'},body:blob});})
          .then(function(){return sb('/rest/v1/rpc/review_profile_photo',{method:'POST',
            body:JSON.stringify({p_profile_id:r.profile_id,p_approve:true,p_approved_path:approvedPath})});})
          .then(function(){return storageFetch(
            '/storage/v1/object/player-photos-pending/'+r.pending_path,{method:'DELETE'}).catch(function(){});})
          .then(function(){status('Profile photo verified and published.');renderAdminPhotoReviews();})
          .catch(function(e){status('Photo verification failed: '+e.message);});
        });
        card.querySelector('[data-photo-reject]').addEventListener('click',function(){
          sb('/rest/v1/rpc/review_profile_photo',{method:'POST',
            body:JSON.stringify({p_profile_id:r.profile_id,p_approve:false})})
          .then(function(){return storageFetch(
            '/storage/v1/object/player-photos-pending/'+r.pending_path,{method:'DELETE'}).catch(function(){});})
          .then(function(){status('Profile photo rejected and deleted.');renderAdminPhotoReviews();})
          .catch(function(e){status('Photo rejection failed: '+e.message);});
        });
      });
    }).catch(function(e){
      box.innerHTML='<p class="note">Profile photo verification is not active yet in Supabase: run supabase/profile-photo-verification-2026-12-31.sql in the SQL Editor. ('+esc(e.message)+')</p>';
    });
  }
  function renderPlayerPage(s){
    var page=$('player-profile'); if(!page)return;
    if(!s){page.innerHTML='';if(location.hash==='#profile'||location.hash==='#perfil'||location.hash==='#player')location.hash='#register';return;}
    var prefs=profilePrefs(s);
    var name=s.eaId||s.platformId||s.email||'Player';
    var initials=String(name).replace(/[^A-Za-z0-9 ]/g,' ').trim().split(/\s+/).slice(0,2)
      .map(function(x){return x.charAt(0).toUpperCase();}).join('')||'VP';
    var contacts=[s.discord?'Discord: <b>'+esc(s.discord)+'</b>':'',s.twitter?'Twitter/X: <b>'+esc(s.twitter)+'</b>':'',
      s.instagram?'Instagram: <b>'+esc(s.instagram)+'</b>':'',s.phone?'Phone: <b>'+esc(s.phone)+'</b>':''].filter(Boolean);
    var tile=function(label,value){return '<div class="profile-tile"><small>'+label+'</small><b>'+value+'</b></div>';};
    var accents=[['#ff005f','VPCL pink'],['#22c55e','Green'],['#38bdf8','Blue'],['#f59e0b','Gold'],['#a855f7','Purple'],['#ef4444','Red']];
    page.className='profilecard density-'+prefs.density;
    page.style.setProperty('--profile-accent',prefs.accent);
    page.innerHTML=
      '<div class="profile-hero"><div class="profile-avatar"><span data-photo-initials aria-hidden="true">'+esc(initials)+'</span><img data-photo-avatar alt="" hidden></div><div>'+
      '<span class="pid">'+esc(s.vpclId||'')+'</span><h2>'+esc(name)+'</h2>'+
      '<span class="rolebadge '+(s.role==='Manager'?'manager':'player')+'">'+esc(s.role||'Player')+'</span> '+
      '<span class="statebadge '+(s.linkState==='Approved'?'ok':s.linkState==='Rejected'?'no':'')+'">'+esc(s.linkState||'Pending approval')+'</span>'+
      (s.club?' <a class="btn ghost small" href="#club/'+esc(String(s.club).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,''))+'">My club profile</a>':'')+
      '</div></div>'+
      '<div class="profile-tabs" role="tablist" aria-label="My profile">'+
      [['overview','Overview'],['statistics','Statistics'],['journey','Journey'],['competitions','My competitions'],['personalise','Personalise'],['account','Account']]
        .map(function(t){return '<button type="button" role="tab" data-profile-tab="'+t[0]+'" aria-selected="'+(prefs.tab===t[0])+'" class="'+(prefs.tab===t[0]?'on':'')+'">'+t[1]+'</button>';}).join('')+
      '</div>'+
      '<section class="profile-panel" data-profile-panel="overview"'+(prefs.tab==='overview'?'':' hidden')+'><div class="profile-grid">'+
      tile('VPCL ID',esc(s.vpclId||'—'))+
      tile(s.identityType==='platform'?esc(s.platform||'Platform')+' ID':'EA ID (player)',
        esc(s.identityType==='platform'?(s.platformId||'—')+' · '+(s.platformState||'Pending verification'):(s.eaId||'—')))+
      tile('Club',s.club?esc(s.club):esc(s.situation||'Looking for a club')+' · no club assigned')+
      tile('Positions',esc((s.positions&&s.positions.length)?s.positions.map(function(x,i){return (i+1)+'. '+x;}).join(' · '):'—'))+
      (s.country?tile('Country',esc(s.country)+(s.platform?' · '+esc(s.platform):'')):'')+
      (s.playerBotId?tile('Pre-created profile',esc(s.playerBotId)+(s.botClub?' · EA club '+esc(s.botClub):'')):'')+
      ((s.botId&&(s.role==='Manager'||s.claimClub))?tile('Club account',esc(s.botId)):'')+
      '</div>'+
      (prefs.contacts?'<p style="line-height:1.9"><span class="prow">Email: <b>'+esc(s.email)+'</b></span>'+
        (contacts.length?contacts.map(function(c){return '<span class="prow">'+c+'</span>';}).join(''):'<span class="prow note">No optional contacts added.</span>')+'</p>':'')+
      '</section>'+
      '<section class="profile-panel" data-profile-panel="statistics"'+(prefs.tab==='statistics'?'':' hidden')+'><div data-career-stats></div></section>'+
      '<section class="profile-panel" data-profile-panel="journey"'+(prefs.tab==='journey'?'':' hidden')+'><div data-career-journey></div></section>'+
      '<section class="profile-panel" data-profile-panel="competitions"'+(prefs.tab==='competitions'?'':' hidden')+'>'+
      myCompetitionsHTML(s)+whatsappHTML(s.country)+'</section>'+
      '<section class="profile-panel" data-profile-panel="personalise"'+(prefs.tab==='personalise'?'':' hidden')+'>'+
      '<h3>Personalise your profile</h3><p class="note">Saved on this device only. It changes how your profile looks here, never your VPCL data.</p>'+
      '<div data-photo-box><h4>Profile photo</h4>'+
      '<p class="note">Upload a photo and VPCL will verify it before anyone can see it. While it is waiting, it stays private; only a verified photo appears on your player profile.</p>'+
      '<img data-photo-preview alt="Your photo waiting for verification" hidden style="width:96px;height:96px;object-fit:cover;border-radius:50%;display:block;margin:10px 0">'+
      '<p><label class="btn ghost small">Upload profile photo<input data-photo-input type="file" accept="image/jpeg,image/png,image/webp" hidden></label> '+
      '<button type="button" class="btn ghost small" data-photo-remove-pending hidden>Cancel pending photo</button> '+
      '<button type="button" class="btn ghost small" data-photo-remove-approved hidden>Remove verified photo</button></p>'+
      '<p class="note" data-photo-status role="status">Loading photo status…</p></div>'+
      '<div class="personalise-row"><div><b>Accent colour</b><br><span class="note">Hero, tabs and highlights</span></div><div class="accent-row">'+
      accents.map(function(c){return '<button type="button" class="accent-dot'+(prefs.accent===c[0]?' on':'')+'" data-accent="'+c[0]+'" style="background:'+c[0]+'" aria-label="'+c[1]+'" title="'+c[1]+'"></button>';}).join('')+
      '</div></div>'+
      '<div class="personalise-row"><div><b>Density</b><br><span class="note">Comfortable or compact cards</span></div>'+
      '<select data-pref="density" aria-label="Profile density"><option value="comfortable"'+(prefs.density==='comfortable'?' selected':'')+'>Comfortable</option><option value="compact"'+(prefs.density==='compact'?' selected':'')+'>Compact</option></select></div>'+
      '<div class="personalise-row"><div><b>Open my profile on</b><br><span class="note">First tab you see</span></div>'+
      '<select data-pref="tab" aria-label="Default profile tab">'+
      [['overview','Overview'],['statistics','Statistics'],['journey','Journey'],['competitions','My competitions'],['personalise','Personalise'],['account','Account']]
        .map(function(t){return '<option value="'+t[0]+'"'+(prefs.tab===t[0]?' selected':'')+'>'+t[1]+'</option>';}).join('')+'</select></div>'+
      '<div class="personalise-row"><div><b>Show my contacts</b><br><span class="note">Email and optional contacts in Overview</span></div>'+
      '<button type="button" class="switch" role="switch" aria-checked="'+prefs.contacts+'" data-pref-toggle="contacts" aria-label="Show my contacts"></button></div>'+
      '<p><button type="button" class="btn ghost small" data-pref-reset>Reset personalisation</button></p>'+
      '</section>'+
      '<section class="profile-panel" data-profile-panel="account"'+(prefs.tab==='account'?'':' hidden')+'>'+
      '<div class="profile-grid">'+tile('Email',esc(s.email))+tile('Role',esc(s.role||'Player'))+
      tile('EA link',esc(s.linkState||'Pending approval'))+'</div>'+
      '<p><button type="button" class="btn ghost auth-logout-btn">Log out on this device</button></p>'+
      '<p><span class="pdelete"><a href="mailto:virtualproclubsleague.official@gmail.com?subject='+encodeURIComponent('Delete my VPCL account')+'&body='+encodeURIComponent('Please delete my VPCL account and profile. Account email: '+s.email+(s.vpclId?' - VPCL ID: '+s.vpclId:''))+'" style="color:var(--pink2);font-weight:700">Request account deletion</a> <span class="note">(we confirm by email once deleted)</span></span></p>'+
      '</section>';
    function savePrefs(){try{localStorage.setItem(prefs.key,JSON.stringify(prefs));}catch(e){}}
    page.querySelectorAll('[data-profile-tab]').forEach(function(btn){
      btn.addEventListener('click',function(){
        page.querySelectorAll('[data-profile-tab]').forEach(function(b){
          var on=b===btn;b.classList.toggle('on',on);b.setAttribute('aria-selected',on?'true':'false');});
        page.querySelectorAll('[data-profile-panel]').forEach(function(panel){
          panel.hidden=panel.dataset.profilePanel!==btn.dataset.profileTab;});
      });
    });
    page.querySelectorAll('[data-accent]').forEach(function(btn){
      btn.addEventListener('click',function(){
        prefs.accent=btn.dataset.accent;savePrefs();
        page.style.setProperty('--profile-accent',prefs.accent);
        page.querySelectorAll('[data-accent]').forEach(function(b){b.classList.toggle('on',b===btn);});
      });
    });
    page.querySelectorAll('[data-pref]').forEach(function(sel){
      sel.addEventListener('change',function(){
        prefs[sel.dataset.pref]=sel.value;savePrefs();
        if(sel.dataset.pref==='density')page.className='profilecard density-'+prefs.density;
      });
    });
    page.querySelectorAll('[data-pref-toggle]').forEach(function(btn){
      btn.addEventListener('click',function(){
        var k=btn.dataset.prefToggle;prefs[k]=!prefs[k];savePrefs();renderPlayerPage(s);
        var tab=page.querySelector('[data-profile-tab="personalise"]');if(tab)tab.click();
      });
    });
    var reset=page.querySelector('[data-pref-reset]');
    if(reset)reset.addEventListener('click',function(){
      try{localStorage.removeItem(prefs.key);}catch(e){}renderPlayerPage(s);
      var tab=page.querySelector('[data-profile-tab="personalise"]');if(tab)tab.click();
    });
    /* Rich Statistics + Journey by player/ID (Didac, 31 Dec 2026). */
    if(window.VPCL_CAREER)window.VPCL_CAREER.mount(page,
      {eaId:s.eaId,vpclId:s.vpclId,botId:s.playerBotId,playerBotId:s.playerBotId},
      {currentClub:profileClub(s)});
    bindProfilePhoto(s,page);
    /* Season VII fixtures/standings stay hidden until divisions are
       closed (Didac, 31 Dec 2026): no VII load from the profile. */
  }
  var FORMATIONS={'4-3-3':[['POR'],['LI','DFC','DFC','LD'],['MC','MCD','MC'],['EI','DC','ED']],
    '4-2-3-1':[['POR'],['LI','DFC','DFC','LD'],['MCD','MCD'],['MI','MCO','MD'],['DC']],
    '3-5-2':[['POR'],['DFC','DFC','DFC'],['MI','MC','MCD','MC','MD'],['DC','DC']],
    '4-4-2':[['POR'],['LI','DFC','DFC','LD'],['MI','MC','MC','MD'],['DC','DC']]};

  /* ---------- Club socials: Twitch, YouTube, TikTok, Instagram, X ----------
     The club manager edits their own club in #profile; the admin can
     correct any club in #admin-panel. Public read on the club profile.
     Server RLS (supabase/club-socials-2026-12-25.sql) is the real gate:
     write = admin or approved Manager of that exact club. */
  var CLUB_SOCIALS=[
    {key:'twitch',label:'Twitch',hosts:['twitch.tv','www.twitch.tv','m.twitch.tv'],
     handle:/^[A-Za-z0-9_]{4,25}$/,url:function(h){return 'https://www.twitch.tv/'+h;},
     hint:'@yourchannel or twitch.tv/yourchannel'},
    {key:'youtube',label:'YouTube',hosts:['youtube.com','www.youtube.com','m.youtube.com'],
     handle:/^[A-Za-z0-9._-]{3,30}$/,url:function(h){return 'https://www.youtube.com/@'+h;},
     hint:'@yourchannel or youtube.com/@yourchannel'},
    {key:'tiktok',label:'TikTok',hosts:['tiktok.com','www.tiktok.com'],
     handle:/^[A-Za-z0-9._]{2,24}$/,url:function(h){return 'https://www.tiktok.com/@'+h;},
     hint:'@yourclub or tiktok.com/@yourclub'},
    {key:'instagram',label:'Instagram',hosts:['instagram.com','www.instagram.com'],
     handle:/^[A-Za-z0-9._]{1,30}$/,url:function(h){return 'https://www.instagram.com/'+h;},
     hint:'@yourclub or instagram.com/yourclub'},
    {key:'x',label:'X',hosts:['x.com','www.x.com','twitter.com','www.twitter.com'],
     handle:/^[A-Za-z0-9_]{1,15}$/,url:function(h){return 'https://x.com/'+h;},
     hint:'@yourclub or x.com/yourclub'}
  ];
  /* Accept a full official URL or an @handle; return the official URL,
     '' for an empty field (removes the network) or null when invalid. */
  function normalizeSocial(net,value){
    var v=String(value||'').trim();
    if(!v)return '';
    if(/\s/.test(v))return null;
    var handle=v.replace(/^@+/,'');
    if(v.charAt(0)!=='@'&&/^(https?:\/\/)?[^\/]+\.[a-z]{2,}(\/|$)/i.test(v)){
      var raw=/^https?:\/\//i.test(v)?v:'https://'+v,url;
      try{url=new URL(raw);}catch(e){return null;}
      if(net.hosts.indexOf(url.hostname.toLowerCase())<0)return null;
      var parts=url.pathname.split('/').filter(Boolean).map(function(x){
        try{return decodeURIComponent(x);}catch(e){return x;}
      });
      if(!parts.length)return null;
      if(net.key==='youtube'&&parts[0]==='channel'&&parts[1]&&
         /^[A-Za-z0-9_-]{10,40}$/.test(parts[1]))
        return 'https://www.youtube.com/channel/'+parts[1];
      if(net.key==='youtube'&&(parts[0]==='c'||parts[0]==='user')&&parts[1]&&
         net.handle.test(parts[1].replace(/^@+/,'')))
        return 'https://www.youtube.com/'+parts[0]+'/'+parts[1].replace(/^@+/,'');
      handle=parts[0].replace(/^@+/,'');
      if(parts.length>1&&net.key!=='youtube')return null;
    }
    handle=handle.replace(/\/+$/,'');
    if(net.key==='youtube'&&/^UC[A-Za-z0-9_-]{10,}$/.test(handle))
      return 'https://www.youtube.com/channel/'+handle;
    if(!net.handle.test(handle))return null;
    if(/^\.|\.$|\.\./.test(handle))return null;
    return net.url(handle);
  }
  function socialsEditorHTML(prefix,club){
    return '<div class="club-socials-editor" id="'+prefix+'-socials">'+
      '<h3>Club socials</h3>'+
      '<p class="note">Twitch, YouTube, TikTok, Instagram and X for '+
      '<b class="notranslate">'+esc(club)+'</b>. Paste the full official link or just '+
      'the @handle; it is saved as the official link and shown on the public club '+
      'profile. Leave a field empty to remove that network.</p>'+
      '<div class="club-socials-grid">'+CLUB_SOCIALS.map(function(net){
        return '<div><label for="'+prefix+'-social-'+net.key+'">'+net.label+'</label>'+
          '<input id="'+prefix+'-social-'+net.key+'" autocomplete="off" '+
          'placeholder="'+esc(net.hint)+'"></div>';
      }).join('')+'</div>'+
      '<button class="btn small" type="button" id="'+prefix+'-socials-save">Save club socials</button>'+
      '<p class="note" id="'+prefix+'-socials-status" role="status" style="margin:10px 0 0">Loading current socials…</p></div>';
  }
  function fillSocials(prefix,row){
    CLUB_SOCIALS.forEach(function(net){
      var el=$(prefix+'-social-'+net.key);
      if(el)el.value=(row&&row[net.key])||'';
    });
  }
  function loadClubSocials(prefix,club){
    var status=$(prefix+'-socials-status');
    return sb('/rest/v1/club_socials?club=eq.'+encodeURIComponent(club)+
       '&select=club,twitch,youtube,tiktok,instagram,x,updated_at')
      .then(function(rows){
        fillSocials(prefix,rows&&rows[0]);
        if(status)status.textContent=(rows&&rows[0])
          ?'Current socials loaded. Change any field and save; empty removes that network.'
          :'No socials saved for this club yet. Add any of the five and save.';
        return rows&&rows[0];
      }).catch(function(e){
        if(status)status.textContent='Club socials are being activated in the database '+
          '(run supabase/club-socials-2026-12-25.sql). Nothing was loaded: '+e.message;
        return null;
      });
  }
  function saveClubSocials(prefix,club){
    var status=$(prefix+'-socials-status'),payload={club:club},bad=[];
    CLUB_SOCIALS.forEach(function(net){
      var el=$(prefix+'-social-'+net.key);
      var normalized=normalizeSocial(net,el?el.value:'');
      if(normalized===null)bad.push(net.label);
      else payload[net.key]=normalized||null;
    });
    if(bad.length){
      if(status)status.textContent='Not saved: check '+bad.join(', ')+
        '. Use the full official link or the @handle only, with no spaces or other websites.';
      return Promise.resolve(false);
    }
    if(status)status.textContent='Saving…';
    return sb('/rest/v1/club_socials?on_conflict=club',{method:'POST',
      headers:{Prefer:'resolution=merge-duplicates,return=representation'},
      body:JSON.stringify(payload)})
      .then(function(rows){
        var row=rows&&rows[0];
        if(!row||row.club!==club)throw new Error('the server did not return the saved row');
        fillSocials(prefix,row);
        var saved=CLUB_SOCIALS.filter(function(net){return !!row[net.key];})
          .map(function(net){return net.label;});
        if(status)status.textContent='Saved on the server for '+club+': '+
          (saved.length?saved.join(', ')+' now show on the public club profile.'
                       :'no socials, so the public club profile shows none.');
        return true;
      }).catch(function(e){
        if(status)status.textContent='Not saved: '+e.message+
          (/club_socials|schema cache|Could not find/i.test(e.message)
            ?' Club socials are being activated in the database (run supabase/club-socials-2026-12-25.sql).'
            :' Only the admin or the approved manager of this exact club can save its socials.');
        return false;
      });
  }
  function bindSocialsEditor(prefix,getClub){
    var btn=$(prefix+'-socials-save');
    if(btn)btn.addEventListener('click',function(){
      var club=getClub();
      if(!club){var st=$(prefix+'-socials-status');
        if(st)st.textContent='Write the club name first, then load or save its socials.';return;}
      saveClubSocials(prefix,club);
    });
  }
  /* Admin: load/correct/delete any club's socials, inside #adm-panel. */
  var adminSocialsBound=false;
  function renderAdminClubSocials(){
    var host=$('adm-club-socials'); if(!host)return;
    if(!adminSocialsBound){
      adminSocialsBound=true;
      host.innerHTML='<div class="reg" style="display:grid;grid-template-columns:1fr auto auto;gap:10px;align-items:end">'+
        '<div><label for="adm-social-club">Club</label>'+
        '<input id="adm-social-club" list="vpcl-clubs" autocomplete="off" placeholder="Start typing the club name"></div>'+
        '<button class="btn ghost" type="button" id="adm-social-load">Load socials</button>'+
        '<button class="btn ghost" type="button" id="adm-social-delete">Delete all socials</button></div>'+
        '<div id="adm-social-editor"></div>';
      $('adm-social-load').addEventListener('click',function(){
        var club=$('adm-social-club').value.trim();
        var editor=$('adm-social-editor');
        if(!club){editor.innerHTML='<p class="note">Write the club name first.</p>';return;}
        editor.innerHTML=socialsEditorHTML('adm',club);
        bindSocialsEditor('adm',function(){return $('adm-social-club').value.trim();});
        loadClubSocials('adm',club);
      });
      $('adm-social-delete').addEventListener('click',function(){
        var club=$('adm-social-club').value.trim();
        var editor=$('adm-social-editor');
        if(!club){editor.innerHTML='<p class="note">Write the club name first.</p>';return;}
        if(!window.confirm('Delete every saved social for '+club+'?'))return;
        sb('/rest/v1/club_socials?club=eq.'+encodeURIComponent(club),{method:'DELETE'})
          .then(function(){editor.innerHTML='<p class="note">All socials deleted for '+
            esc(club)+'. The public club profile now shows none.</p>';})
          .catch(function(e){editor.innerHTML='<p class="note">Delete failed: '+esc(e.message)+'</p>';});
      });
    }
  }

  function renderManagerClub(s){
    var box=$('manager-club'); if(!box)return;
    /* Squad/lineup block is the manager's only. A Player with a club
       must not see or edit it (club_lineups RLS already blocked saving
       on the server; the block itself is now hidden too). */
    if(!s||!s.club||s.role!=='Manager'){box.hidden=true;box.innerHTML='';return;}
    box.hidden=false;
    box.innerHTML='<p class="eyebrow">Manager · My club</p><h2>'+esc(s.club)+'</h2><p class="note">Your squad and starting lineup. Assign one player to each position; duplicates are blocked. Season VII: only registered real players can be called up and contracted. Player bots below are historical Season II–VI squad only, never contractable in Season VII. You always have <b>999 match contracts</b>; that fixed balance never goes down. The Manager role is granted only by the admin.</p>'+socialsEditorHTML('mgr',s.club)+'<div id="mgr-squad"><p class="note">Loading squad…</p></div>';
    bindSocialsEditor('mgr',function(){return s.club;});
    loadClubSocials('mgr',s.club);
    var clubQ=encodeURIComponent(s.club);
    var reqs=[sb('/rest/v1/player_placeholders?club=eq.'+clubQ+'&select=ea_id,positions,claimed_at&order=ea_id.asc').catch(function(){return[];}),
      sb('/rest/v1/profiles?club=eq.'+clubQ+'&select=ea_id,positions,role,link_state&order=ea_id.asc').catch(function(){return[];})];
    Promise.all(reqs).then(function(res){
      var seen={},players=[];
      (res[1]||[]).concat(res[0]||[]).forEach(function(x){if(!x.ea_id||seen[normId(x.ea_id)])return;seen[normId(x.ea_id)]=1;players.push(x);});
      players.sort(function(a,b){return a.ea_id.localeCompare(b.ea_id);});
      /* Season VII registered players first (the only contractable ones);
         historical Season II-VI bots afterwards, in their own section. */
      var registered=players.filter(function(x){return !!(x.role||x.link_state||x.claimed_at);});
      var historical=players.filter(function(x){return !(x.role||x.link_state||x.claimed_at);});
      function squadCard(x,isHistorical){
        var meta=esc((x.positions||[]).join(' · ')||'Position not set')+
          (x.role?' · '+esc(x.role):'')+
          (x.link_state?' · '+esc(x.link_state)
            :x.claimed_at?' · registered (replaced historical bot)':'');
        return '<div class="squadplayer"><b class="notranslate">'+esc(x.ea_id)+'</b>'+
          '<span class="squadmeta">'+meta+'</span>'+
          (isHistorical?'<span class="squadtag">Historical bot · Season II–VI only · not contractable in Season VII</span>'
                       :'<span class="squadtag">Registered · can be called up in Season VII</span>')+
          '</div>';
      }
      function squadSection(title,note,list,isHistorical){
        return '<section class="squadsection"><h3>'+title+' ('+list.length+')</h3>'+
          '<p class="squadnote">'+note+'</p>'+
          (list.length?'<div class="squadgrid">'+list.map(function(x){
            return squadCard(x,isHistorical);}).join('')+'</div>'
            :'<p class="note">None yet.</p>')+'</section>';
      }
      var key='vpcl_lineup_'+normId(s.club),saved={formation:'4-3-3',slots:{}};
      try{saved=Object.assign(saved,JSON.parse(localStorage.getItem(key)||'{}'));}catch(e){}
      var host=$('mgr-squad'); if(!host)return;
      host.innerHTML=(players.length
        ? squadSection('Registered for Season VII',
            'Real registered players of this club. Only these can be called up and contracted in Season VII.',
            registered,false)+
          squadSection('Historical squad · Season II–VI',
            'Player bots from the historical squads. They stay as history and cannot be contracted in Season VII; if a player registers with that EA ID, the bot is replaced by the real person.',
            historical,true)
        : '<p class="note">No players are linked to this club yet. They will appear here when their profile or pre-created profile is assigned to '+esc(s.club)+'.</p>')+
      '<h3>Starting lineup</h3><label>Formation <select id="mgr-formation">'+Object.keys(FORMATIONS).map(function(f){return '<option'+(f===saved.formation?' selected':'')+'>'+f+'</option>';}).join('')+'</select></label><div class="pitch" id="mgr-pitch" style="margin-top:14px"></div><p class="note" id="mgr-status" role="status"></p><button class="btn small" type="button" id="mgr-save">Save lineup</button>';
      function draw(){
        var f=$('mgr-formation').value,idx=0;
        $('mgr-pitch').innerHTML=FORMATIONS[f].map(function(row){return '<div class="pitchrow">'+row.map(function(pos){var i=idx++;return '<div class="slot"><label>'+pos+'</label><select data-slot="'+i+'" data-pos="'+pos+'"><option value="">— Empty —</option>'+registered.map(function(x){return '<option value="'+esc(x.ea_id)+'"'+(saved.slots[i]===x.ea_id?' selected':'')+'>'+esc(x.ea_id)+'</option>';}).join('')+'</select></div>';}).join('')+'</div>';}).join('');
        box.querySelectorAll('[data-slot]').forEach(function(sel){sel.addEventListener('change',function(){
          if(sel.value)box.querySelectorAll('[data-slot]').forEach(function(o){if(o!==sel&&o.value===sel.value)o.value='';});
        });});
      }
      draw();
      $('mgr-formation').addEventListener('change',function(){saved={formation:this.value,slots:{}};draw();});
      $('mgr-save').addEventListener('click',function(){
        var slots={},lineup=[];
        box.querySelectorAll('[data-slot]').forEach(function(sel){slots[sel.dataset.slot]=sel.value;lineup.push({position:sel.dataset.pos,ea_id:sel.value||null});});
        saved={formation:$('mgr-formation').value,slots:slots};
        try{localStorage.setItem(key,JSON.stringify(saved));}catch(e){}
        $('mgr-status').textContent='Saving…';
        sb('/rest/v1/club_lineups?on_conflict=club',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify({club:s.club,formation:saved.formation,lineup:lineup,updated_by:s.id,updated_at:new Date().toISOString()})})
        .then(function(){$('mgr-status').textContent='Lineup saved on the server.';})
        .catch(function(){$('mgr-status').textContent='Lineup saved on this device. Server saving activates when the club_lineups table is enabled in Supabase.';});
      });
      /* Prefer the server lineup when the table is enabled. */
      sb('/rest/v1/club_lineups?club=eq.'+clubQ+'&select=formation,lineup').then(function(rows){
        if(rows&&rows[0]&&FORMATIONS[rows[0].formation]){saved={formation:rows[0].formation,slots:{}};(rows[0].lineup||[]).forEach(function(x,i){saved.slots[i]=x.ea_id||'';});$('mgr-formation').value=saved.formation;draw();}
      }).catch(function(){});
    });
  }
  function showProfile(s){
    updateAuthNav(!!s||!!session());
    /* No redirect away from #register: Join VPCL must land on Register. */
    var box=$('auth-profile'); renderPlayerPage(s); renderManagerClub(s); if(!box)return;
    if(!s){box.hidden=true;gateAdmin('');return;}
    box.hidden=false;
    box.innerHTML='<b>'+esc(s.email)+'</b>'+(s.vpclId?'<br>Your VPCL ID: <span class="pid">'+esc(s.vpclId)+'</span>':'')+
      (s.identityType==='platform'?' · '+esc(s.platform||'Platform')+' ID <b>'+esc(s.platformId||'')+'</b> · '+esc(s.platformState||'Pending verification'):(s.eaId?' · Your EA ID (player) <b>'+esc(s.eaId)+'</b>':''))+(s.playerBotId?'<br>Player pre-created profile assigned: '+esc(s.playerBotId):'')+(s.club?'<br>Club: '+esc(s.club):'<br>'+esc(s.situation||'Looking for a club')+' · no club assigned')+
      ((s.discord||s.twitter||s.instagram||s.phone)?'<br>Contact: '+[s.discord?'Discord '+esc(s.discord):'',s.twitter?'X '+esc(s.twitter):'',s.instagram?'Instagram '+esc(s.instagram):'',s.phone?'Phone '+esc(s.phone):''].filter(Boolean).join(' · '):'')+'<br>Role: '+esc(s.role||'Player')+' · EA link: '+esc(s.linkState||'Pending approval')+
      ((s.botId&&(s.role==='Manager'||s.claimClub))?'<br>Club account (separate from your player ID): '+esc(s.botId):'')+'<br><a href="#profile" style="color:var(--pink2);font-weight:700">View my player profile</a>';
    /* Admin panel only with a profile freshly read from the server in this
       page load. A cached/local session can never open it. */
    gateAdmin(server&&s.verified===true?s.role:'');
    if(server&&s.verified===true&&s.role==='admin')renderServerQueue(s);
  }
  function sb(path,opts){
    opts=opts||{};opts.headers=Object.assign({'apikey':cfg.anonKey,'Content-Type':'application/json'},opts.headers||{});
    var token=opts.accessToken||(!opts.noAuth&&session()&&session().access_token);if(token&&!opts.headers.Authorization)opts.headers.Authorization='Bearer '+token;delete opts.accessToken;delete opts.noAuth;
    return fetch(cfg.url.replace(/\/$/,'')+path,opts).then(function(r){
      return r.json().catch(function(){return {};}).then(function(j){
        if(r.status===401&&!opts.__retried&&!opts.noAuth&&session()&&session().refresh_token){
          return refreshSession().then(function(){
            var o2=Object.assign({},opts,{__retried:true,headers:Object.assign({},opts.headers)});
            delete o2.headers.Authorization;return sb(path,o2);});
        }
        if(!r.ok)throw new Error(j.msg||j.message||('HTTP '+r.status));return j;});
    });
  }
  function pendingProfile(email,userId){
    try{var x=JSON.parse(sessionStorage.getItem('vpcl_pending_profile')||'null');
      if(!x)return null;
      if(x.ownerId)return userId&&x.ownerId===userId?x:null;
      return (x.email&&x.email.toLowerCase()===String(email).toLowerCase())?x:null;}catch(e){return null;}
  }
  function storePendingProfile(ownerId,extra){
    var safe=Object.assign({},extra);delete safe.email;delete safe.discord;delete safe.twitter;delete safe.instagram;delete safe.phone;
    safe.ownerId=ownerId||null;
    try{sessionStorage.setItem('vpcl_pending_profile',JSON.stringify(safe));}catch(e){}
  }
  function playerId(){
    if(window.__vpclPlayerId)return window.__vpclPlayerId();
    var r=(window.crypto&&crypto.getRandomValues)?crypto.getRandomValues(new Uint32Array(1))[0]:Math.floor(Math.random()*4294967296);
    return 'VPCL-'+r.toString(36).toUpperCase().padStart(6,'0').slice(0,6);
  }
  function cleanVpclId(id){return (id&&!/^VPCL-BOT-/.test(id))?id:playerId();}
  function insertProfile(row,represent){
    return sb('/rest/v1/profiles?select='+PROFILE_COLS,{method:'POST',headers:{Prefer:represent?'return=representation':'resolution=merge-duplicates'},
      body:JSON.stringify(row)}).catch(function(e){
      /* Contact columns may not exist yet in Supabase: never lose the
         registration over optional contacts; retry without them. */
      if(/discord|twitter|instagram|phone|situation|platform|player_bot|identity|column|schema cache/i.test(e.message)){
        var r2=Object.assign({},row);delete r2.discord;delete r2.twitter;delete r2.instagram;delete r2.phone;delete r2.situation;
        delete r2.positions;delete r2.country;delete r2.identity_type;delete r2.platform;delete r2.platform_id;delete r2.platform_state;delete r2.player_bot_id;
        return sb('/rest/v1/profiles?select='+PROFILE_COLS,{method:'POST',headers:{Prefer:represent?'return=representation':'resolution=merge-duplicates'},
          body:JSON.stringify(r2)});
      }
      throw e;
    });
  }
  function normId(x){return String(x||'').trim().toLowerCase();}
  var PROFILE_COLS='id,vpcl_id,ea_id,club,bot_id,ea_stats,role,link_state,created_at,situation,identity_type,platform,platform_id,platform_state,player_bot_id,positions,country,email_approved,email_approved_at';
  /* Private contacts are AES-256 encrypted in the database (key in Supabase
     Vault). The browser only talks to RPCs that decrypt for the owner or
     Didac/admin; direct table reads of contact columns are revoked. The
     table fallback only exists until the encryption SQL is activated. */
  function savePrivateContacts(userId,extra){var row={id:userId,discord:extra.discord||null,twitter:extra.twitter||null,instagram:extra.instagram||null,phone:extra.phone||null,updated_at:new Date().toISOString()};if(!row.discord&&!row.twitter&&!row.instagram&&!row.phone)return Promise.resolve(null);return sb('/rest/v1/rpc/save_private_contacts',{method:'POST',body:JSON.stringify({p_id:userId,p_discord:row.discord,p_twitter:row.twitter,p_instagram:row.instagram,p_phone:row.phone})}).catch(function(){return sb('/rest/v1/private_contacts?on_conflict=id',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify(row)});}).catch(function(){return null;});}
  function loadPrivateContacts(userId){return sb('/rest/v1/rpc/my_private_contacts',{method:'POST',body:'{}'}).then(function(rows){return (rows&&rows[0])||{};}).catch(function(){return sb('/rest/v1/private_contacts?id=eq.'+userId+'&select=discord,twitter,instagram,phone').then(function(rows){return (rows&&rows[0])||{};});}).catch(function(){return {};});}
  /* Player pre-created profile (placeholder) waiting for this EA ID, if any.
     Public read in Supabase; claiming itself is the RPC below, which only
     succeeds for the signed-in owner of a profile with that exact EA ID. */
  function lookupPlayerBot(eaId){
    if(!server||!eaId)return Promise.resolve(null);
    return sb('/rest/v1/player_placeholders?ea_id_norm=eq.'+encodeURIComponent(normId(eaId))+
      '&select=bot_id,vpcl_id,ea_id,club,ea_club_id,positions,ea_stats,claimed_at').then(function(rows){var x=(rows&&rows[0])||null;if(x)x.claimed_by=x.claimed_at?'claimed':null;return x;})
      .catch(function(){return null;});
  }
  function claimPlayerBot(botId){
    if(!server||!botId)return Promise.resolve(null);
    return sb('/rest/v1/rpc/claim_player_placeholder',{method:'POST',
      body:JSON.stringify({p_bot_id:botId})});
  }
  function applyBot(extra,bot){
    if(!bot)return extra;
    if(bot.claimed_by){extra.botAlreadyClaimed=true;extra.playerBotId='';return extra;}
    extra.playerBotId=bot.bot_id;
    if(bot.vpcl_id)extra.vpclId=bot.vpcl_id;
    extra.botClub=bot.club||'';
    if(!extra.club&&bot.club&&(extra.situation==='I already have a club'||extra.claimClub))extra.club=bot.club;
    if(!extra.eaStats&&bot.ea_stats)extra.eaStats=bot.ea_stats;
    return extra;
  }
  function profileRow(userId,email,extra){
    var platform=extra.identityType==='platform';
    return {id:userId,email:email,vpcl_id:cleanVpclId(extra.vpclId),
      ea_id:platform?null:(extra.eaId||null),
      identity_type:platform?'platform':'ea',
      platform:platform?(extra.platform||null):null,
      platform_id:platform?(extra.platformId||null):null,
      platform_state:platform?'Pending verification':'Not applicable',
      player_bot_id:extra.playerBotId||null,
      club:extra.situation&&extra.situation!=='I already have a club'&&!extra.claimClub?null:(extra.club||null),
      situation:extra.situation||(extra.club?'I already have a club':'Looking for a club'),
      bot_id:extra.claimClub?(extra.botId||null):null,ea_stats:extra.eaStats||null,
      positions:extra.positions||null,country:extra.country||null,
      role:'Player',link_state:'Pending approval'};
  }
  function sessionFromRow(user,pr,extra){
    extra=extra||{};
    return {id:user.id,email:user.email,access_token:user.access_token,verified:true,
      vpclId:pr.vpcl_id,eaId:pr.ea_id,
      identityType:pr.identity_type||extra.identityType||'ea',
      platform:pr.platform||extra.platform||'',platformId:pr.platform_id||extra.platformId||'',
      platformState:pr.platform_state||extra.platformState||'',
      playerBotId:pr.player_bot_id||extra.playerBotId||'',botClub:extra.botClub||'',positions:pr.positions||extra.positions||[],eaStats:pr.ea_stats||extra.eaStats||null,country:pr.country||extra.country||'',
      club:pr.situation&&pr.situation!=='I already have a club'&&pr.role!=='Manager'?null:pr.club,
      situation:pr.situation||(pr.club?'I already have a club':'Looking for a club'),
      discord:pr.discord||'',twitter:pr.twitter||'',instagram:pr.instagram||'',phone:pr.phone||'',
      role:pr.role||'Player',linkState:pr.link_state||'Pending approval',
      botId:pr.role==='Manager'?pr.bot_id:null,claimClub:pr.role==='Manager'};
  }
  function serverProfile(user){
    setSession({id:user.id,access_token:user.access_token});
    return sb('/rest/v1/profiles?id=eq.'+user.id+'&select='+PROFILE_COLS,{accessToken:user.access_token}).then(function(rows){
      var pr=rows&&rows[0];
      if(pr){
        var pend0=pendingProfile(user.email,user.id);
        if(pend0&&!pr.ea_id&&!pr.platform_id){
          setSession({id:user.id,email:user.email,access_token:user.access_token});
          return lookupPlayerBot(pend0.identityType==='platform'?null:pend0.eaId).then(function(bot){
            applyBot(pend0,bot);
            var row=profileRow(user.id,user.email,pend0);
            delete row.id;delete row.email;delete row.vpcl_id;delete row.role;delete row.link_state;delete row.bot_id;delete row.player_bot_id;
            return sb('/rest/v1/profiles?id=eq.'+user.id+'&select='+PROFILE_COLS,{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify(row)})
              .then(function(up){try{sessionStorage.removeItem('vpcl_pending_profile');}catch(e){}
                var merged=(up&&up[0])||Object.assign({},pr,row);
                return savePrivateContacts(user.id,pend0).then(function(){return claimPlayerBot(pend0.playerBotId);}).then(function(){return sessionFromRow(user,Object.assign({},merged,pend0),pend0);})
                  .catch(function(){return sessionFromRow(user,Object.assign({},merged,pend0),pend0);});});
          });
        }
        return loadPrivateContacts(user.id).then(function(pc){return sessionFromRow(user,Object.assign({},pr,pc));});
      }
      /* Email-confirmation flow: signup had no session, so the profile row
         was never created. Create it now from the pending registration. */
      var pend=pendingProfile(user.email,user.id)||{};
      setSession({email:user.email,access_token:user.access_token});
      return lookupPlayerBot(pend.identityType==='platform'?null:pend.eaId).then(function(bot){
        applyBot(pend,bot);
        return insertProfile(profileRow(user.id,user.email,pend),true).then(function(created){
          try{sessionStorage.removeItem('vpcl_pending_profile');}catch(e){}
          var c=(created&&created[0])||{};
          return savePrivateContacts(user.id,pend).then(function(){return claimPlayerBot(pend.playerBotId);}).then(function(){
            return sessionFromRow(user,Object.assign({},c,{vpcl_id:c.vpcl_id||pend.vpclId}),pend);
          }).catch(function(e){
            if(/already claimed/i.test(e.message))status('This player pre-created profile has already been claimed by another account and cannot be claimed again.');
            pend.playerBotId='';
            return sessionFromRow(user,Object.assign({},c,{vpcl_id:c.vpcl_id||pend.vpclId}),pend);
          });
        });
      });
    });
  }
  var queueCache=[],queueMe=null,queueBound=false,attemptsCache=[],attemptsError='',liveTimer=null,lastPendingCount=null;
  function attemptKey(){
    try{if(window.crypto&&crypto.randomUUID)return crypto.randomUUID();}catch(e){}
    return 'att-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,12);
  }
  /* Log every registration step so Didac sees people TRYING to register,
     even when captcha/signup/email confirmation stops them before a profile
     exists. Fire-and-forget: never block or break registration, never send
     the password. Rows are admin-only readable (RLS). */
  function logRegistrationAttempt(key,extra,email,status,error){
    if(!server||!key)return;
    var row={attempt_key:key,status:status,email:email||null,ea_id:extra.eaId||null,
      club:extra.club||null,situation:extra.situation||null,country:extra.country||null,
      positions:extra.positions||[],identity_type:extra.identityType||null,
      platform:extra.platform||null,platform_id:extra.platformId||null,
      platform_state:extra.platformState||null,claim_club:!!extra.claimClub,
      player_bot_id:extra.playerBotId||null,bot_id:extra.botId||null,
      discord:extra.discord||null,twitter:extra.twitter||null,
      instagram:extra.instagram||null,phone:extra.phone||null,
      error:error?String(error).slice(0,500):null,
      source_url:String(location.href||'').slice(0,500)};
    sb('/rest/v1/registration_attempts',{method:'POST',noAuth:true,
      headers:{Prefer:'return=minimal'},body:JSON.stringify(row)}).catch(function(){});
  }
  function fmtWhen(x){
    if(!x)return '—';
    try{return new Date(x).toLocaleString('es-ES',{timeZone:'Europe/Madrid',hourCycle:'h23',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});}
    catch(e){return String(x).slice(0,16).replace('T',' ');}
  }
  function renderLiveSummary(){
    var box=$('adm-live-summary'); if(!box)return;
    var dayAgo=Date.now()-864e5;
    var recent=attemptsCache.filter(function(a){return new Date(a.created_at).getTime()>=dayAgo;});
    var byStatus=function(st){return attemptsCache.filter(function(a){return a.status===st;}).length;};
    var pending=queueCache.filter(function(p){return p.link_state==='Pending approval';}).length;
    var unapproved=queueCache.filter(function(p){return !p.email_approved;}).length;
    box.innerHTML='<b>Live registrations</b> · updated '+esc(fmtWhen(new Date().toISOString()))+
      '<br>Attempts (24 h): <b>'+recent.length+'</b> · Trying now: <b>'+byStatus('Trying')+'</b>'+
      ' · Captcha pending: <b>'+byStatus('Captcha pending')+'</b> · Failed: <b>'+byStatus('Failed')+'</b>'+
      ' · Email confirmation pending: <b>'+byStatus('Email confirmation pending')+'</b>'+
      '<br>Profiles pending approval: <b>'+pending+'</b> · Registration not approved: <b>'+unapproved+'</b>'+
      ' · Total profiles: <b>'+queueCache.length+'</b>'+
      (attemptsError?'<br><span style="color:#ffb3c8">Registration attempts are not active yet in Supabase: run supabase/registration-attempts-2026-12-24.sql in the SQL Editor. Profiles below still work.</span>':'');
  }
  function renderAttempts(){
    var box=$('adm-attempts'); if(!box||!queueMe||queueMe.role!=='admin')return Promise.resolve();
    return sb('/rest/v1/rpc/admin_registration_attempts',{method:'POST',body:JSON.stringify({p_limit:300})}).catch(function(){return sb('/rest/v1/registration_attempts?select=*&order=created_at.desc&limit=300');})
    .then(function(rows){
      attemptsError='';attemptsCache=rows||[];
      /* One card per attempt: latest step wins, full step history shown. */
      var groups={},order=[];
      attemptsCache.forEach(function(a){
        if(!groups[a.attempt_key]){groups[a.attempt_key]={latest:a,steps:[]};order.push(a.attempt_key);}
        groups[a.attempt_key].steps.push(a);
      });
      if(!order.length){box.innerHTML='<p class="note" style="margin:0">No registration attempts yet. When someone starts registering, they will appear here live — even if captcha, signup or email confirmation stops them.</p>';renderLiveSummary();return;}
      box.innerHTML=order.slice(0,100).map(function(key){
        var g=groups[key],a=g.latest;
        var steps=g.steps.slice().reverse().map(function(s){return esc(fmtWhen(s.created_at))+' · '+esc(s.status)+(s.error?' · '+esc(s.error):'');}).join('<br>');
        return '<article class="qitem" data-attempt="'+esc(a.id)+'"><div class="qitem-head"><b>'+esc(a.ea_id||a.platform_id||a.email||'Registration attempt')+'</b>'+
        '<span class="statebadge '+(a.status==='Account created'||a.status==='Approved'?'ok':a.status==='Failed'||a.status==='Rejected'?'no':'')+'">'+esc(a.status)+'</span>'+
        '<span class="note">'+esc(fmtWhen(a.created_at))+'</span></div>'+
        '<p>'+(a.email?'Email: '+esc(a.email)+' · ':'')+(a.club?'Club: <b style="color:#fff">'+esc(a.club)+'</b>':esc(a.situation||'Looking for a club'))+
        ((a.positions&&a.positions.length)?'<br>Positions: '+esc(a.positions.join(' · ')):'')+
        (a.error?'<br><span style="color:#ffb3c8">'+esc(a.error)+'</span>':'')+
        '<br><span class="note">'+steps+'</span></p>'+
        '<div class="reg" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin-bottom:12px">'+
        field('Status','status',a.status,{options:['Trying','Captcha pending','Submitted','Email confirmation pending','Account created','Failed','Approved','Rejected','Ignored']})+
        field('Email','email',a.email)+field('EA ID','ea_id',a.ea_id)+field('Club','club',a.club)+
        field('Situation','situation',a.situation||'Looking for a club',{options:['Looking for a club','I already have a club','Just registering']})+
        field('Positions (comma separated)','positions',(a.positions||[]).join(', '))+
        field('Country','country',a.country)+field('Discord','discord',a.discord)+
        field('Twitter/X','twitter',a.twitter)+field('Instagram','instagram',a.instagram)+
        field('Phone','phone',a.phone)+
        field('Identity type','identity_type',a.identity_type||'ea',{options:['ea','platform']})+
        field('Platform','platform',a.platform||'',{options:['','PSN','Xbox','Steam','Origin','Epic','Nintendo']})+
        field('Platform ID','platform_id',a.platform_id)+
        field('Platform state','platform_state',a.platform_state||'Not applicable',{options:['Not applicable','Pending verification','Verified','Rejected']})+
        field('Claim club','claim_club',a.claim_club?'true':'false',{options:['false','true']})+
        field('Player pre-created profile','player_bot_id',a.player_bot_id)+
        field('Club account','bot_id',a.bot_id)+
        field('Error','error',a.error)+field('Source URL','source_url',a.source_url)+
        field('Admin notes','admin_notes',a.admin_notes,{textarea:true})+
        '</div>'+
      '<details class="hist-ids" data-hist-ids><summary style="cursor:pointer;font-weight:800;color:var(--pink2)">Historical IDs linked to this EA ID</summary>'+
      '<div data-hist-box><p class="note">Open to load every historical bot / VPCL ID linked to '+
      esc(pr.ea_id||pr.platform_id||'this player')+'.</p></div></details>'+
      '<div class="qactions">'+
        '<button type="button" data-aact="save">Save all fields</button>'+
        '<button type="button" class="accept" data-aact="approve">Mark approved</button>'+
        '<button type="button" class="reject" data-aact="reject">Mark rejected</button>'+
        '<button type="button" data-aact="ignore">Ignore</button>'+
        '<button type="button" class="reject" data-aact="delete">Delete attempt</button>'+
        '</div></article>';
      }).join('');
      box.querySelectorAll('[data-attempt]').forEach(function(card){
        var id=card.dataset.attempt;
        card.querySelectorAll('[data-aact]').forEach(function(b){
          b.addEventListener('click',function(){
            var act=b.dataset.aact;
            if(act==='delete'){
              if(!window.confirm('Delete this registration attempt?'))return;
              sb('/rest/v1/registration_attempts?id=eq.'+id,{method:'DELETE',headers:{Prefer:'return=minimal'}})
                .then(function(){status('Registration attempt deleted.');return renderAttempts();})
                .catch(function(e){status('Delete failed: '+e.message);});return;
            }
            var patch={updated_at:new Date().toISOString()};
            if(act==='approve')patch.status='Approved';
            else if(act==='reject')patch.status='Rejected';
            else if(act==='ignore')patch.status='Ignored';
            else card.querySelectorAll('[data-f]').forEach(function(inp){
              var k=inp.dataset.f,v=inp.value.trim();
              if(k==='positions')patch[k]=v?v.split(',').map(function(x){return x.trim();}).filter(Boolean):[];
              else if(k==='claim_club')patch[k]=(v==='true');
              else patch[k]=v||null;
            });
            sb('/rest/v1/registration_attempts?id=eq.'+id,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify(patch)})
              .then(function(){status('Registration attempt saved.');return renderAttempts();})
              .catch(function(e){status('Save failed: '+e.message);});
          });
        });
      });
      renderLiveSummary();
    }).catch(function(e){
      attemptsError=e.message||'not active';attemptsCache=[];
      box.innerHTML='<p class="note" style="margin:0">Registration attempts table is not active yet in Supabase. Run <b>supabase/registration-attempts-2026-12-24.sql</b> in the SQL Editor; then people trying to register will appear here live. Profiles below already work.</p>';
      renderLiveSummary();
    });
  }
  function startLiveAdmin(){
    if(liveTimer)clearInterval(liveTimer);
    liveTimer=setInterval(function(){
      if(!queueMe||queueMe.role!=='admin'||document.hidden)return;
      var panel=$('adm-panel'); if(!panel||panel.hidden)return;
      /* Never overwrite fields Didac is editing. */
      if(panel.contains(document.activeElement)&&/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName))return;
      renderAttempts();
      sb('/rest/v1/profiles?select=id,link_state,email_approved&order=created_at.desc&limit=1000')
      .then(function(rows){
        var pending=(rows||[]).filter(function(p){return p.link_state==='Pending approval';}).length;
        if(lastPendingCount!==null&&pending!==lastPendingCount)renderServerQueue(queueMe);
        lastPendingCount=pending;
      }).catch(function(){});
    },15000);
  }
  /* Club autocomplete for every admin card (profiles, registration
     attempts and placeholders): as Didac types letters in the Club field,
     the VPCL clubs containing those letters load underneath and tapping
     one fills the exact club name. Current Season VI clubs come first,
     then historical clubs; matching ignores accents and case, so "fenix"
     finds Ave Fénix and "aguilas" finds Águilas Doradas. Free text is
     still allowed: nothing forces picking from the list. */
  var clubSuggestCache=null,clubSuggestSig='',clubSuggestPicking=false;
  function clubSuggestNorm(x){
    return String(x||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
      .replace(/[^a-z0-9]+/g,' ').trim();
  }
  function clubSuggestNames(){
    var sig=[(window.DIVISIONS||[]).length,(window.ARCHIVE||[]).length,
      (window.TOURNAMENTS||[]).length,
      (document.getElementById('vpcl-clubs')||{options:[]}).options.length].join('/');
    if(clubSuggestCache&&sig===clubSuggestSig)return clubSuggestCache;
    var seen={},out=[];
    function add(name,current){
      name=String(name==null?'':name).trim();
      var key=clubSuggestNorm(name);
      if(!name||name==='—'||name==='-'||key==='default'||key==='vpcl default'||key==='vpcl defualt')return;
      /* Old spellings Didac merged away never come back as suggestions:
         typing the old name finds the canonical club instead. */
      var canonical={'aurum gold':'Ave Fénix','notinghan prisa':'Nothingan Prisa',
        'nothingam prisas':'Nothingan Prisa','golden lions':'Golden Lions FC','golden lions fc fc':'Golden Lions FC',
        'black hawks':'Black Hawks FC','black owls':'Black Owls FC',
        'blacks owls fc':'Black Owls FC','singuerlin':'Singuerlin CP',
        'singuerlin cf':'Singuerlin CP','troit1':'TroiT1A LGF',
        'troit1 fc':'TroiT1A LGF','troit1a':'TroiT1A LGF',
        'moon wolf':'Moon Wolf eSports','canateam':'Canateam Esports',
        'canateam esports esports':'Canateam Esports',
        'axia esports':'Axia Esports','drakotitans':'Helltitans CF','helltitans':'Helltitans CF','helltitans cf':'Helltitans CF',
        'malakito':'Malakito FC','venus':'Venus Esports',
        'vozka juniors':'Vozka Juniors CF','vozka junior cf':'Vozka Juniors CF',
        'chile':'Chile EU'}[key];
      var alias=key;
      if(canonical)name=canonical;
      key=clubSuggestNorm(name);
      if(seen[key]){
        if(current)seen[key].current=true;
        if(seen[key].keys.indexOf(alias)<0)seen[key].keys.push(alias);
        return;
      }
      var row={name:name,current:!!current,key:key,keys:[key]};
      if(alias!==key)row.keys.push(alias);
      seen[key]=row;out.push(row);
    }
    (window.DIVISIONS||[]).forEach(function(d){
      (d.table||[]).forEach(function(r){add(r&&r[0],true);});
    });
    var dl=document.getElementById('vpcl-clubs');
    if(dl)Array.prototype.forEach.call(dl.options||[],function(o){add(o.value,true);});
    (window.ARCHIVE||[]).forEach(function(a){
      (a.teams||[]).forEach(function(t){add(t,false);});
      (a.tables||[]).forEach(function(t){(t||[]).forEach(function(r){add(r&&r[1],false);});});
      add(a.champion,false);
    });
    (window.TOURNAMENTS||[]).forEach(function(t){
      (t.seasons||[]).forEach(function(se){
        (se.teams||[]).forEach(function(x){add(typeof x==='string'?x:x&&x.name,!!se.current);});
        (se.tables||[]).forEach(function(tb){(tb||[]).forEach(function(r){
          add(Array.isArray(r)?r[1]:(r&&(r.club||r.name)),!!se.current);});});
        add(se.champion,!!se.current);
      });
    });
    /* Seed old-name aliases even when the source data already carries
       only the canonical name (Aurum Gold -> Ave Fénix, etc.). */
    [['aurum gold','Ave Fénix'],['notinghan prisa','Nothingan Prisa'],
     ['nothingam prisas','Nothingan Prisa'],['golden lions','Golden Lions FC'],
     ['black hawks','Black Hawks FC'],['singuerlin','Singuerlin CP'],
     ['troit1','TroiT1A LGF'],['moon wolf','Moon Wolf eSports'],
     ['canateam','Canateam Esports'],['chile','Chile EU']].forEach(function(pair){
      var row=seen[clubSuggestNorm(pair[1])];
      if(row&&row.keys.indexOf(pair[0])<0)row.keys.push(pair[0]);
    });
    clubSuggestCache=out;clubSuggestSig=sig;
    return out;
  }
  function clubSuggestMatches(query){
    var q=clubSuggestNorm(query);
    if(!q)return [];
    return clubSuggestNames().map(function(c){
      var best=null;
      (c.keys||[c.key]).forEach(function(k){
        var at=k.indexOf(q);
        if(at<0)return;
        var rank=at===0?0:(k.charAt(at-1)===' '?1:2);
        if(!best||rank<best.rank||(rank===best.rank&&at<best.at))best={rank:rank,at:at};
      });
      if(!best)return null;
      return {name:c.name,current:c.current,rank:best.rank,at:best.at};
    }).filter(Boolean).sort(function(a,b){
      return a.rank-b.rank||(b.current-a.current)||a.at-b.at||
        a.name.localeCompare(b.name,'es');
    });
  }
  function closeClubSuggest(input){
    var box=input&&input.parentNode&&input.parentNode.querySelector('.club-suggest');
    if(box)box.remove();
    if(input)input.setAttribute('aria-expanded','false');
  }
  function showClubSuggest(input){
    if(!input||input.disabled)return;
    var label=input.closest('label');if(!label)return;
    closeClubSuggest(input);
    var q=input.value.trim();
    if(!q)return;
    var matches=clubSuggestMatches(q);
    var box=document.createElement('div');
    box.className='club-suggest notranslate';box.setAttribute('translate','no');
    box.setAttribute('role','listbox');
    box.style.cssText='position:absolute;left:0;right:0;top:100%;z-index:60;'+
      'margin-top:4px;max-height:264px;overflow:auto;border:1px solid #ff005f;'+
      'border-radius:12px;background:#14141d;box-shadow:0 14px 34px rgba(0,0,0,.55);padding:6px';
    if(!matches.length){
      box.innerHTML='<div style="padding:9px 10px;color:#c9c9d4;font-size:14px">'+
        'No VPCL club with “'+esc(q)+'” — you can still save it as written.</div>';
    }else{
      box.innerHTML=matches.slice(0,12).map(function(m,i){
        return '<button type="button" role="option" aria-selected="'+(i===0?'true':'false')+'" '+
          'data-club-suggest="'+esc(m.name)+'" style="display:flex;justify-content:space-between;'+
          'gap:10px;width:100%;text-align:left;padding:10px;border:0;border-radius:9px;'+
          'background:'+(i===0?'rgba(255,0,95,.16)':'transparent')+';color:#fff;font:inherit;cursor:pointer">'+
          '<span>'+esc(m.name)+'</span>'+
          (m.current?'<small style="color:#ff7aa8;white-space:nowrap">Season VI</small>':'')+
          '</button>';
      }).join('')+(matches.length>12?
        '<div style="padding:7px 10px;color:#9a9aad;font-size:13px">'+matches.length+
        ' clubs match — keep typing to narrow it down.</div>':'');
    }
    label.appendChild(box);
    input.setAttribute('aria-expanded','true');
    box.querySelectorAll('[data-club-suggest]').forEach(function(btn){
      var pick=function(ev){
        ev.preventDefault();ev.stopPropagation();
        input.value=btn.dataset.clubSuggest;
        closeClubSuggest(input);
        clubSuggestPicking=true;
        input.dispatchEvent(new Event('input',{bubbles:true}));
        input.dispatchEvent(new Event('change',{bubbles:true}));
        clubSuggestPicking=false;
        input.focus();
      };
      btn.addEventListener('pointerdown',pick);
      btn.addEventListener('click',pick);
    });
  }
  document.addEventListener('input',function(e){
    var input=e.target;
    if(!clubSuggestPicking&&input&&input.matches&&input.matches('input[data-f="club"]'))showClubSuggest(input);
  });
  document.addEventListener('focusin',function(e){
    var input=e.target;
    if(input&&input.matches&&input.matches('input[data-f="club"]')&&input.value.trim())
      showClubSuggest(input);
  });
  document.addEventListener('keydown',function(e){
    var input=e.target;
    if(!input||!input.matches||!input.matches('input[data-f="club"]'))return;
    var label=input.closest('label');
    var btns=label?Array.prototype.slice.call(label.querySelectorAll('[data-club-suggest]')):[];
    if(e.key==='Escape'){closeClubSuggest(input);return;}
    if(!btns.length)return;
    var active=btns.filter(function(b){return b.getAttribute('aria-selected')==='true';})[0]||btns[0];
    var idx=btns.indexOf(active);
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      e.preventDefault();
      idx=(idx+(e.key==='ArrowDown'?1:-1)+btns.length)%btns.length;
      btns.forEach(function(b,i){
        b.setAttribute('aria-selected',i===idx?'true':'false');
        b.style.background=i===idx?'rgba(255,0,95,.16)':'transparent';
      });
      btns[idx].scrollIntoView({block:'nearest'});
    }else if(e.key==='Enter'){
      e.preventDefault();
      input.value=active.dataset.clubSuggest;
      closeClubSuggest(input);
      clubSuggestPicking=true;
      input.dispatchEvent(new Event('input',{bubbles:true}));
      input.dispatchEvent(new Event('change',{bubbles:true}));
      clubSuggestPicking=false;
    }
  });
  document.addEventListener('pointerdown',function(e){
    document.querySelectorAll('.club-suggest').forEach(function(box){
      var label=box.closest('label');
      if(label&&!label.contains(e.target)){
        var input=label.querySelector('input[data-f="club"]');
        closeClubSuggest(input);
      }
    });
  },true);
  function field(label,name,value,opts){
    opts=opts||{};
    var dis=opts.disabled?' disabled':'';
    if(opts.options)return '<label>'+esc(label)+'<select data-f="'+name+'"'+dis+'>'+opts.options.map(function(o){
      return '<option value="'+esc(o)+'"'+(String(value||'')===o?' selected':'')+'>'+esc(o||'—')+'</option>';}).join('')+'</select></label>';
    if(opts.textarea)return '<label style="grid-column:1/-1">'+esc(label)+'<textarea data-f="'+name+'" rows="3"'+dis+'>'+esc(value||'')+'</textarea></label>';
    if(name==='club')return '<label style="position:relative;display:block">'+esc(label)+
      '<input data-f="club" class="notranslate" translate="no" value="'+esc(value||'')+'"'+dis+
      ' autocomplete="off" autocapitalize="words" spellcheck="false" role="combobox"'+
      ' aria-autocomplete="list" aria-expanded="false"'+
      ' placeholder="Start typing: VPCL clubs appear"></label>';
    return '<label>'+esc(label)+'<input data-f="'+name+'" value="'+esc(value||'')+'"'+dis+'></label>';
  }
  function patchProfile(id,patch,msg){
    return sb('/rest/v1/profiles?id=eq.'+id,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify(patch)})
      .then(function(){status(msg||'Saved.');return renderServerQueue(queueMe);})
      .catch(function(e){status('Save failed: '+e.message);});
  }
  /* "Change role and copy" / "Use current registration" tools for the admin
     form below the queue. The old inline buttons only copied a text and
     wrote their feedback to a status line far below the fold, so they
     looked dead and never changed the role on the server. These do the
     real PATCH and report back where Didac is looking. */
  function normKey(x){return String(x||'').trim().toLowerCase();}
  function findQueueProfile(user){
    var k=normKey(user);if(!k)return null;
    return queueCache.filter(function(pr){
      return [pr.ea_id,pr.email,pr.vpcl_id,pr.platform_id].some(function(v){return normKey(v)===k;});
    })[0]||null;
  }
  window.__vpclAdminChangeRole=function(user,club,role){
    if(!queueMe||queueMe.role!=='admin')return Promise.reject(new Error('Sign in as admin first, then try again.'));
    if(['Player','Manager','Mod'].indexOf(role)<0)return Promise.reject(new Error('Choose Player, Manager or Mod.'));
    var load=queueCache.length?Promise.resolve():renderServerQueue(queueMe);
    return load.then(function(){
      var pr=findQueueProfile(user);
      if(!pr)throw new Error('No registered profile found for "'+user+'". Check the EA ID/email exactly as registered, or approve their registration above first.');
      if(pr.role==='admin'||pr.id===queueMe.id)throw new Error('Didac is the only admin: that profile cannot be changed here.');
      var patch={role:role};
      if(club){patch.club=club;patch.situation='I already have a club';}
      if(role==='Manager'&&club&&window.__vpclBotId)patch.bot_id=window.__vpclBotId(club);
      if(role==='Player')patch.bot_id=null;
      var previous=pr.role||'Player';
      return sb('/rest/v1/profiles?id=eq.'+pr.id,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify(patch)})
        .then(function(){return renderServerQueue(queueMe);})
        .then(function(){return {profile:pr,previousRole:previous,role:role,club:club||pr.club||''};});
    });
  };
  window.__vpclCurrentRegistration=function(){
    function val(id){var e=$(id);return e?e.value.trim():'';}
    var user=val('reg-nick')||val('reg-manager-eaid')||val('reg-email');
    var club=val('reg-ea-club')||val('reg-club-ea')||val('reg-club');
    if(user||club)return {user:user,club:club,source:'registration form'};
    var a=attemptsCache[0];
    if(a&&(a.ea_id||a.platform_id||a.email))return {user:a.ea_id||a.platform_id||a.email,club:a.club||'',source:'latest registration attempt'};
    var myId=queueMe?queueMe.id:null;
    var pending=queueCache.filter(function(p){return p.link_state==='Pending approval'&&p.id!==myId;})[0]
      ||queueCache.filter(function(p){return p.id!==myId;})[0];
    if(pending)return {user:pending.ea_id||pending.platform_id||pending.email||'',club:pending.club||'',source:'latest profile'};
    return null;
  };
  function renderQueueRows(){
    var q=$('adm-queue'); if(!q||!queueMe)return;
    var isAdmin=queueMe.role==='admin';
    var term=(($('adm-search')||{}).value||'').toLowerCase();
    var filter=($('adm-filter')||{}).value||'all';
    var rows=queueCache.filter(function(pr){
      if(filter==='pending'&&pr.link_state!=='Pending approval')return false;
      if(filter==='approved'&&pr.link_state!=='Approved')return false;
      if(filter==='rejected'&&pr.link_state!=='Rejected')return false;
      if(filter==='unapproved'&&pr.email_approved)return false;
      if(filter==='platform'&&pr.platform_state!=='Pending verification')return false;
      if(filter==='mods'&&pr.role!=='Mod')return false;
      if(filter==='managers'&&pr.role!=='Manager')return false;
      return !term||JSON.stringify(pr).toLowerCase().indexOf(term)>-1;
    });
    if(!rows.length){q.innerHTML='<p class="note" style="margin:0">No profiles match.</p>';return;}
    rows=rows.slice().sort(function(a,b){
      var rank=function(p){return p.link_state==='Pending approval'?0:p.link_state==='Rejected'?2:1;};
      return rank(a)-rank(b)||String(b.created_at||'').localeCompare(String(a.created_at||''));
    });
    var shown=rows.slice(0,200);
    q.innerHTML=(rows.length>shown.length?'<p class="note">Showing first '+shown.length+' of '+rows.length+' profiles. Use search/filter to narrow down.</p>':'')+shown.map(function(pr){
      var self=pr.id===queueMe.id, targetAdmin=pr.role==='admin';
      var locked=!isAdmin&&targetAdmin;
      return '<article class="qitem" data-profile="'+esc(pr.id)+'"><div class="qitem-head"><span class="pid">'+esc(pr.vpcl_id||'—')+'</span><b>'+esc(pr.ea_id||pr.platform_id||pr.email)+'</b>'+
      '<span class="statebadge '+(pr.link_state==='Approved'?'ok':pr.link_state==='Rejected'?'no':'')+'">'+esc(pr.link_state)+'</span>'+
      '<span class="statebadge '+(pr.email_approved?'ok':'')+'">'+(pr.email_approved?'Registration approved':'Registration not approved')+'</span>'+
      '<span class="rolebadge '+(pr.role==='Manager'||pr.role==='Mod'||targetAdmin?'manager':'player')+'">'+esc(targetAdmin?'Admin (only Didac)':pr.role)+'</span></div>'+
      '<p>'+(isAdmin&&pr.email?'Email: '+esc(pr.email)+' · ':'')+(pr.created_at?' · Registered: '+esc(fmtWhen(pr.created_at)):'')+
      (pr.club?'<br>Club: <b style="color:#fff">'+esc(pr.club)+'</b>':'<br>'+esc(pr.situation||'Looking for a club'))+
      ((pr.positions&&pr.positions.length)?'<br>Positions: '+esc(pr.positions.join(' · ')):'')+'</p>'+
      '<div class="reg" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin-bottom:12px">'+
      (isAdmin?field('Email (profile)','email',pr.email,{disabled:locked}):'')+
      field('Auth user ID','id',pr.id,{disabled:true})+
      field('Registration approved','email_approved',pr.email_approved?'true':'false',{options:['false','true'],disabled:locked})+
      field('Approved at (ISO)','email_approved_at',pr.email_approved_at,{disabled:locked})+
      field('VPCL ID','vpcl_id',pr.vpcl_id,{disabled:!isAdmin||locked})+
      field('EA ID','ea_id',pr.ea_id,{disabled:locked})+
      field('Club','club',pr.club,{disabled:locked})+
      field('Situation','situation',pr.situation||'Looking for a club',{options:['Looking for a club','I already have a club','Just registering'],disabled:locked})+
      field('Positions (comma separated)','positions',(pr.positions||[]).join(', '),{disabled:locked})+
      field('Country','country',pr.country,{disabled:locked})+
      (isAdmin?field('Discord','discord',pr.discord,{disabled:locked}):'')+
      (isAdmin?field('Twitter/X','twitter',pr.twitter,{disabled:locked}):'')+
      (isAdmin?field('Instagram','instagram',pr.instagram,{disabled:locked}):'')+
      (isAdmin?field('Phone','phone',pr.phone,{disabled:locked}):'')+
      field('Identity type','identity_type',pr.identity_type||'ea',{options:['ea','platform'],disabled:!isAdmin||locked})+
      field('Platform','platform',pr.platform||'',{options:['','PSN','Xbox','Steam','Origin','Epic','Nintendo'],disabled:locked})+
      field('Platform ID','platform_id',pr.platform_id,{disabled:locked})+
      field('Platform state','platform_state',pr.platform_state||'Not applicable',{options:['Not applicable','Pending verification','Verified','Rejected'],disabled:locked})+
      field('Link / registration state','link_state',pr.link_state,{options:['Pending approval','Approved','Rejected'],disabled:locked})+
      (isAdmin?field('Role (admin cannot be granted)','role',targetAdmin?'admin':pr.role,{options:targetAdmin?['admin']:['Player','Manager','Mod'],disabled:self||targetAdmin}):'')+
      field('Player pre-created profile','player_bot_id',pr.player_bot_id,{disabled:!isAdmin||locked})+
      field('Club account','bot_id',pr.bot_id,{disabled:!isAdmin||locked})+
      field('VPCL/EA statistics (JSON)','ea_stats',pr.ea_stats?JSON.stringify(pr.ea_stats):'',{textarea:true,disabled:locked})+
      '</div><div class="qactions">'+
      (!locked?'<button type="button" class="accept" data-act="approve">Approve email/profile</button>':'')+
      (!locked&&pr.link_state!=='Rejected'?'<button type="button" class="reject" data-act="reject">Reject</button>':'')+
      (!locked?'<button type="button" data-act="save">Save all fields</button>':'<span class="note">Mods cannot edit the only admin.</span>')+
      (isAdmin&&!self&&!targetAdmin?'<button type="button" class="reject" data-act="delete">Delete profile</button>':'')+
      (isAdmin&&!targetAdmin?'<span style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><input data-assign-bot placeholder="Bot EA ID or VPCL-BOT-…" value="'+esc(pr.ea_id||'')+'" style="min-width:220px"><button type="button" data-act="assign-bot">Assign / replace bot account</button></span>':'')+
      '</div></article>';
    }).join('');
    q.querySelectorAll('[data-profile]').forEach(function(card){
      var id=card.dataset.profile;
      card.querySelectorAll('[data-act]').forEach(function(b){
        b.addEventListener('click',function(){
          if(b.dataset.act==='assign-bot'){
            var q=(card.querySelector('[data-assign-bot]')||{}).value.trim();
            var bots=window.VPCL_PLAYER_BOTS||[];
            var bot=bots.filter(function(x){return x.botId.toLowerCase()===q.toLowerCase()||x.eaId.toLowerCase()===q.toLowerCase();})[0];
            if(!bot){status('Bot account not found for that EA ID. Check the exact EA ID.');return;}
            if(!window.confirm('Assign '+bot.botId+' ('+bot.eaId+', '+bot.club+') to this player? It replaces their current bot, VPCL ID, club and statistics.'))return;
            sb('/rest/v1/rpc/admin_assign_player_bot',{method:'POST',body:JSON.stringify({p_profile_id:id,p_bot_id:bot.botId})})
            .then(function(){status('Bot account assigned: '+bot.eaId+' now replaces the player profile data.');return renderServerQueue(queueMe);})
            .catch(function(e){status('Assign failed: '+e.message+' (run supabase/admin-assign-bot-2026-12-21.sql and player bot seed in Supabase)');});return;}
          if(b.dataset.act==='approve'){patchProfile(id,{link_state:'Approved',email_approved:true},'Email/profile approved.');return;}
          if(b.dataset.act==='reject'){patchProfile(id,{link_state:'Rejected',email_approved:false},'Profile rejected.');return;}
          if(b.dataset.act==='delete'){
            if(!window.confirm('Delete this profile? The auth email remains and can register again.'))return;
            sb('/rest/v1/profiles?id=eq.'+id,{method:'DELETE',headers:{Prefer:'return=minimal'}})
              .then(function(){status('Profile deleted.');return renderServerQueue(queueMe);})
              .catch(function(e){status('Delete failed: '+e.message);});return;
          }
          var patch={};
          card.querySelectorAll('[data-f]').forEach(function(inp){
            if(inp.disabled)return;
            var k=inp.dataset.f,v=inp.value.trim();
            if(k==='positions')patch[k]=v?v.split(',').map(function(x){return x.trim();}).filter(Boolean):[];
            else if(k==='ea_stats'){try{patch[k]=v?JSON.parse(v):null;}catch(e){patch.__badStats=true;}}
            else if(k==='email_approved')patch[k]=(v==='true');
            else patch[k]=v||null;
          });
          if(patch.__badStats){status('Statistics must be valid JSON.');return;}
          if(patch.role==='admin'){status('There is only one admin: Didac.');return;}
          if(patch.link_state==='Approved')patch.email_approved=true;
          if(patch.link_state==='Rejected')patch.email_approved=false;
          var priv={};['discord','twitter','instagram','phone'].forEach(function(k){if(k in patch){priv[k]=patch[k];delete patch[k];}});var done=function(){patchProfile(id,patch,'Profile saved.');};if(isAdmin&&Object.keys(priv).length)sb('/rest/v1/rpc/save_private_contacts',{method:'POST',body:JSON.stringify({p_id:id,p_discord:priv.discord||null,p_twitter:priv.twitter||null,p_instagram:priv.instagram||null,p_phone:priv.phone||null})}).catch(function(){return sb('/rest/v1/private_contacts?on_conflict=id',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify(Object.assign({id:id,updated_at:new Date().toISOString()},priv))});}).then(done).catch(function(e){status('Private contacts save failed: '+e.message);});else done();
        });
      });
      var hist=card.querySelector('[data-hist-ids]');
      if(hist)hist.addEventListener('toggle',function(){
        if(!hist.open||hist.dataset.loaded)return;hist.dataset.loaded='1';
        var box=hist.querySelector('[data-hist-box]');
        var pr=queueCache.filter(function(x){return x.id===id;})[0]||{};
        var bots=(window.VPCL_PLAYER_BOTS||[]).filter(function(b){
          return (pr.ea_id&&String(b.eaId||'').toLowerCase()===String(pr.ea_id).toLowerCase())||
            (pr.player_bot_id&&b.botId===pr.player_bot_id)||(pr.vpcl_id&&b.vpclId===pr.vpcl_id);
        });
        box.innerHTML='<p class="note">Loading historical IDs…</p>';
        var queries=[];
        if(pr.ea_id)queries.push(sb('/rest/v1/player_placeholders?ea_id=eq.'+encodeURIComponent(pr.ea_id)+'&select=bot_id,vpcl_id,ea_id,club,ea_club_id,positions,claimed_at,created_at').catch(function(){return [];}));
        if(pr.player_bot_id)queries.push(sb('/rest/v1/player_placeholders?bot_id=eq.'+encodeURIComponent(pr.player_bot_id)+'&select=bot_id,vpcl_id,ea_id,club,ea_club_id,positions,claimed_at,created_at').catch(function(){return [];}));
        Promise.all(queries).then(function(all){
          var seen={},rows=[];
          all.forEach(function(list){(list||[]).forEach(function(r){if(!seen[r.bot_id]){seen[r.bot_id]=1;rows.push(r);}});});
          bots.forEach(function(b){if(!seen[b.botId]){seen[b.botId]=1;rows.push({bot_id:b.botId,vpcl_id:b.vpclId,ea_id:b.eaId,club:b.club,ea_club_id:b.eaClubId,positions:b.positions,claimed_at:null,local:true});}});
          if(!rows.length){box.innerHTML='<p class="note">No historical ID is linked to this EA ID yet. Assign a bot account below to link one.</p>';return;}
          box.innerHTML='<div class="tablewrap"><table class="standings"><thead><tr><th class="l">Historical bot ID</th><th class="l">VPCL ID</th><th class="l">EA ID</th><th class="l">Club</th><th class="l">EA club ID</th><th class="l">Positions</th><th>State</th>'+(isAdmin?'<th>Link</th>':'')+'</tr></thead><tbody>'+
            rows.map(function(r){
              var linked=pr.player_bot_id===r.bot_id;
              return '<tr><td class="l">'+esc(r.bot_id)+'</td><td class="l">'+esc(r.vpcl_id||'—')+'</td><td class="l">'+esc(r.ea_id||'—')+'</td><td class="l">'+esc(r.club||'—')+'</td><td class="l">'+esc(r.ea_club_id||'—')+'</td><td class="l">'+esc((r.positions||[]).join(' · ')||'—')+'</td><td>'+(linked?'Linked now':r.claimed_at?'Claimed':'Unclaimed')+'</td>'+
              (isAdmin?'<td>'+(linked?'—':'<button type="button" data-link-hist="'+esc(r.bot_id)+'">Link to player</button>')+'</td>':'')+'</tr>';
            }).join('')+'</tbody></table></div>'+
            '<p class="note">Historical IDs II–VI stay linked to the EA ID; linking replaces the player bot, VPCL ID, club and statistics after confirmation.</p>';
          box.querySelectorAll('[data-link-hist]').forEach(function(btn){
            btn.addEventListener('click',function(){
              if(!window.confirm('Link historical ID '+btn.dataset.linkHist+' to this player?'))return;
              sb('/rest/v1/rpc/admin_assign_player_bot',{method:'POST',body:JSON.stringify({p_profile_id:id,p_bot_id:btn.dataset.linkHist})})
              .then(function(){status('Historical ID linked to the EA ID.');return renderServerQueue(queueMe);})
              .catch(function(e){status('Link failed: '+e.message);});
            });
          });
        });
      });
    });
  }

  /* Admin: create a club; its public profile is generated automatically
     at #club/<slug> from club_placeholders (clubs.js). Admin-only write
     is enforced by Supabase RLS; the form lives in the admin panel. */
  var createClubBound=false;
  function bindCreateClub(){
    var form=$('adm-create-club');if(!form||createClubBound)return;createClubBound=true;
    form.addEventListener('submit',function(e){
      e.preventDefault();
      var name=($('adm-new-club').value||'').trim();
      var country=($('adm-new-club-country')||{}).value||'Spain';
      var out=$('adm-create-club-status');
      if(!name){if(out)out.textContent='Write the exact club name first.';return;}
      var slug=name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
        .replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
      var botId='VPCL-CLUB-'+Math.random().toString(36).slice(2,8).toUpperCase();
      if(out)out.textContent='Creating '+name+'…';
      sb('/rest/v1/club_placeholders',{method:'POST',
        headers:{Prefer:'return=representation'},
        body:JSON.stringify({bot_id:botId,club:name})})
      .then(function(rows){
        var row=(rows&&rows[0])||{bot_id:botId,club:name};
        if(out)out.innerHTML='Club created: <b>'+esc(row.club)+'</b> ('+esc(country)+
          ') · pre-created club '+esc(row.bot_id)+
          ' · automatic profile: <a href="#club/'+esc(slug)+'"><b>#club/'+esc(slug)+'</b></a>'+
          ' — open it to check Players, Honours and Progress.';
        form.reset();renderPlaceholders(true);
      }).catch(function(err){
        if(out)out.textContent=/duplicate|unique/i.test(err.message||'')
          ?'That club already exists. Its profile is at #club/'+slug
          :'Create club failed: '+err.message;
      });
    });
  }
  var phCache=null, phPage=1, phPageSize=25;
  function renderPlaceholders(force){
    var box=$('adm-placeholders'); if(!box||!queueMe)return;
    var isAdmin=queueMe.role==='admin';
    function draw(){
      var term=(($('adm-ph-search')||{}).value||'').toLowerCase();
      var players=(phCache[0]||[]).filter(function(x){return !term||JSON.stringify(x).toLowerCase().indexOf(term)>-1;});
      var clubs=(phCache[1]||[]).filter(function(x){return !term||JSON.stringify(x).toLowerCase().indexOf(term)>-1;});
      var total=players.length+clubs.length;
      var pages=Math.max(1,Math.ceil(total/phPageSize));
      if(phPage>pages)phPage=pages; if(phPage<1)phPage=1;
      var from=(phPage-1)*phPageSize, to=from+phPageSize;
      var pagePlayers=players.slice(from,Math.min(to,players.length));
      var pageClubs=to>players.length?clubs.slice(Math.max(0,from-players.length),to-players.length):[];
      function pager(){
        return '<div class="qactions" style="align-items:center;flex-wrap:wrap;margin:10px 0">'+
        '<button type="button" data-phpage="prev"'+(phPage<=1?' disabled':'')+'>← Previous</button>'+
        '<b>Page '+phPage+' of '+pages+'</b><span class="note" style="margin:0">Showing '+(total?(from+1):0)+'–'+Math.min(to,total)+' of '+total+' bot accounts</span>'+
        '<button type="button" data-phpage="next"'+(phPage>=pages?' disabled':'')+'>Next →</button>'+
        '<label class="note" style="margin:0">Per page <select data-phsize>'+[10,25,50,100].map(function(n){return '<option value="'+n+'"'+(n===phPageSize?' selected':'')+'>'+n+'</option>';}).join('')+'</select></label></div>';
      }
      box.innerHTML='<p class="note">'+players.length+' player bot accounts · '+clubs.length+' club placeholders. '+
        (isAdmin?'As the only admin you can edit/delete them.':'Mods can view them, not edit or delete them.')+'</p>'+pager()+
        pagePlayers.map(function(ph){
          return '<article class="qitem" data-ph="'+esc(ph.bot_id)+'"><div class="qitem-head"><span class="pid">'+esc(ph.bot_id)+'</span><b>'+esc(ph.ea_id)+'</b>'+
          '<span class="statebadge '+(ph.claimed_at?'ok':'')+'">'+(ph.claimed_at?'Claimed':'Unclaimed')+'</span></div>'+
          '<div class="reg" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin-bottom:10px">'+
          field('EA ID','ea_id',ph.ea_id,{disabled:!isAdmin})+field('VPCL ID','vpcl_id',ph.vpcl_id,{disabled:!isAdmin})+
          field('Club','club',ph.club,{disabled:!isAdmin})+field('EA club ID','ea_club_id',ph.ea_club_id,{disabled:!isAdmin})+
          field('Positions','positions',(ph.positions||[]).join(', '),{disabled:!isAdmin})+
          field('Statistics (JSON)','ea_stats',ph.ea_stats?JSON.stringify(ph.ea_stats):'',{textarea:true,disabled:!isAdmin})+'</div>'+
          (isAdmin?'<div class="qactions"><button type="button" data-phact="save">Save placeholder</button><button type="button" class="reject" data-phact="delete">Delete placeholder</button></div>':'')+'</article>';
        }).join('')+
        pageClubs.map(function(ph){
          return '<article class="qitem" data-clubph="'+esc(ph.bot_id)+'"><div class="qitem-head"><span class="pid">'+esc(ph.bot_id)+'</span><b>'+esc(ph.club)+'</b>'+
          '<span class="statebadge '+(ph.claimed_by?'ok':'')+'">'+(ph.claimed_by?'Claimed':'Unclaimed')+'</span></div>'+
          '<div class="reg" style="display:grid;grid-template-columns:1fr;gap:10px;margin-bottom:10px">'+
          field('Club','club',ph.club,{disabled:!isAdmin})+'</div>'+
          (isAdmin?'<div class="qactions"><button type="button" data-clubact="save">Save club placeholder</button><button type="button" class="reject" data-clubact="delete">Delete club placeholder</button></div>':'')+'</article>';
        }).join('')+pager();
      box.querySelectorAll('[data-phpage]').forEach(function(b){b.addEventListener('click',function(){
        phPage+=b.dataset.phpage==='next'?1:-1;draw();
        var h=document.getElementById('adm-sec-bots');if(h)h.scrollIntoView({behavior:'smooth',block:'start'});
      });});
      box.querySelectorAll('[data-phsize]').forEach(function(sel){sel.addEventListener('change',function(){
        phPageSize=parseInt(sel.value,10)||25;phPage=1;draw();
      });});
      box.querySelectorAll('[data-ph]').forEach(function(card){
        card.querySelectorAll('[data-phact]').forEach(function(b){b.addEventListener('click',function(){
          var id=encodeURIComponent(card.dataset.ph);
          if(b.dataset.phact==='delete'){if(!window.confirm('Delete this player placeholder?'))return;
            sb('/rest/v1/player_placeholders?bot_id=eq.'+id,{method:'DELETE'}).then(function(){renderPlaceholders(true);}).catch(function(e){status('Delete failed: '+e.message);});return;}
          var patch={};card.querySelectorAll('[data-f]').forEach(function(inp){var v=inp.value.trim();
            if(inp.dataset.f==='positions')patch.positions=v?v.split(',').map(function(x){return x.trim();}).filter(Boolean):[];
            else if(inp.dataset.f==='ea_stats'){try{patch.ea_stats=v?JSON.parse(v):null;}catch(e){patch.__bad=true;}}
            else patch[inp.dataset.f]=v||null;});
          if(patch.__bad){status('Statistics must be valid JSON.');return;}
          patch.updated_at=new Date().toISOString();
          sb('/rest/v1/player_placeholders?bot_id=eq.'+id,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify(patch)})
            .then(function(){status('Placeholder saved.');renderPlaceholders(true);}).catch(function(e){status('Save failed: '+e.message);});
        });});
      });
      box.querySelectorAll('[data-clubph]').forEach(function(card){
        card.querySelectorAll('[data-clubact]').forEach(function(b){b.addEventListener('click',function(){
          var id=encodeURIComponent(card.dataset.clubph);
          if(b.dataset.clubact==='delete'){if(!window.confirm('Delete this club placeholder?'))return;
            sb('/rest/v1/club_placeholders?bot_id=eq.'+id,{method:'DELETE'}).then(function(){renderPlaceholders(true);}).catch(function(e){status('Delete failed: '+e.message);});return;}
          var club=card.querySelector('[data-f="club"]').value.trim();
          sb('/rest/v1/club_placeholders?bot_id=eq.'+id,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({club:club})})
            .then(function(){status('Club account saved.');renderPlaceholders(true);}).catch(function(e){status('Save failed: '+e.message);});
        });});
      });
    }
    if(phCache&&!force){draw();return;}
    Promise.all([
      sb('/rest/v1/player_placeholders?select=bot_id,vpcl_id,ea_id,club,ea_club_id,positions,ea_stats,claimed_at&order=club.asc&limit=2000').catch(function(){return [];}),
      sb('/rest/v1/club_placeholders?select=bot_id,club,claimed_by,created_at&order=club.asc&limit=1000').catch(function(){return [];})
    ]).then(function(all){phCache=all;draw();});
  }
  function renderServerQueue(me){
    if(me)queueMe=me;
    var q=$('adm-queue'); if(!q||!queueMe)return Promise.resolve();
    var title=$('adm-panel-title'); if(title)title.textContent=queueMe.role==='admin'?'Admin panel · Didac (only admin)':'Mod panel · limited';
    if(queueMe.role==='admin'){renderAdminClubSocials();bindCreateClub();renderAdminPhotoReviews();}
    var note=$('adm-role-note'); if(note)note.textContent=queueMe.role==='admin'
      ?'You can approve/reject registrations and edit or delete every profile and placeholder. Roles available: Player, Manager and Mod. Admin cannot be granted to anyone else.'
      :'You can approve/reject registrations and edit ordinary profile data. You cannot change roles, VPCL IDs, emails, placeholders, delete profiles, or edit Didac.';
    if(!queueBound){queueBound=true;
      ['adm-search','adm-filter'].forEach(function(id){var e=$(id);if(e)e.addEventListener('input',renderQueueRows);if(e)e.addEventListener('change',renderQueueRows);});
      var r=$('adm-refresh');if(r)r.addEventListener('click',function(){renderServerQueue(queueMe);});
      var phs=$('adm-ph-search');if(phs)phs.addEventListener('input',function(){phPage=1;renderPlaceholders();});
    }
    return (function fetchAll(off,acc){
      return sb('/rest/v1/profiles?select='+PROFILE_COLS+'&order=created_at.desc&limit=1000&offset='+off)
        .then(function(rows){acc=acc.concat(rows||[]);
          return (rows&&rows.length===1000&&acc.length<10000)?fetchAll(off+1000,acc):acc;});
    })(0,[]).then(function(rows){queueCache=rows||[];lastPendingCount=queueCache.filter(function(p){return p.link_state==='Pending approval';}).length;if(queueMe.role!=='admin'){renderQueueRows();renderPlaceholders();return;}renderAttempts();startLiveAdmin();return sb('/rest/v1/rpc/admin_private_data',{method:'POST',body:'{}'}).then(function(priv){var byId={};(priv||[]).forEach(function(x){byId[x.id]=x;});queueCache.forEach(function(pr){Object.assign(pr,byId[pr.id]||{});});}).catch(function(){}).then(function(){renderQueueRows();renderPlaceholders();renderLiveSummary();});}).catch(function(e){status('Could not load profiles: '+e.message);});
  }
  function login(){
    var email=($('auth-email').value||'').trim(),pw=$('auth-pass').value||'';
    if(!email||!pw){status('Enter your email and password.');return;}
    if(server){
      if(!requireCaptcha('login'))return;
      var body=JSON.stringify(captchaBody({email:email,password:pw},'login'));$('auth-pass').value='';
      resetCaptcha('login'); /* token is single-use once sent */
      sb('/auth/v1/token?grant_type=password',{method:'POST',body:body,noAuth:true})
      .then(function(j){setSession({id:j.user.id,access_token:j.access_token,refresh_token:j.refresh_token,expires_at:j.expires_at||(Math.floor(Date.now()/1000)+(j.expires_in||3600))});return serverProfile({id:j.user.id,email:email,access_token:j.access_token});})
      .then(function(s){setSession(s);showProfile(s);status('Signed in.');})
      .catch(function(e){status('Sign-in failed: '+e.message);});
      return;
    }
    status('Accounts server required. Private account data is never stored on this device.');
  }
  var lb=$('auth-login'); if(lb)lb.addEventListener('click',login);
  var cb=$('auth-create');function openRegister(){var ab=$('auth-box');if(ab)ab.hidden=true;var f=$('reg-form');if(f){f.hidden=false;}setTimeout(function(){renderCaptcha();resetCaptcha('register');},450);} if(cb)cb.addEventListener('click',function(ev){ev.preventDefault();openRegister();var f=$('reg-form');if(f){f.scrollIntoView({behavior:'smooth',block:'start'});}setTimeout(function(){var e=$('reg-email');if(e)e.focus();},450);});
  function maybeOpenRegister(){if(location.hash==='#register'&&!session())openRegister();}window.addEventListener('hashchange',maybeOpenRegister);setTimeout(maybeOpenRegister,600);
  function logout(){
    var done=function(){setSession(null);showProfile(null);status('Signed out on this device.');if(location.hash==='#profile'||(location.hash==='#admin-panel'||location.hash==='#admin'))location.hash='#home';};
    /* scope=local: only this device's session ends; the same account on
       other devices and every other player stay signed in. */
    if(server&&session())sb('/auth/v1/logout?scope=local',{method:'POST',body:'{}'}).then(done).catch(done);else done();
  }
  document.querySelectorAll('.auth-logout-btn').forEach(function(ob){ob.addEventListener('click',logout);});
  var fb=$('auth-forgot'); if(fb)fb.addEventListener('click',function(ev){ev.preventDefault();
    var email=($('auth-email').value||'').trim();
    if(!email){status('Enter your account email above first, then tap Forgot password.');return;}
    if(!server){status('Password reset by email needs the accounts server. Contact the admin.');return;}
    if(!requireCaptcha('login'))return;
    var rbody=JSON.stringify(captchaBody({email:email},'login'));
    resetCaptcha('login');
    sb(authPath('/auth/v1/recover'),{method:'POST',body:rbody,noAuth:true})
      .then(function(){status('If that email has a VPCL account, a password reset link is on its way. Open it and set a new password here.');})
      .catch(function(e){status('Reset failed: '+e.message);});
  });
  /* Recovery link lands here with #access_token=...&type=recovery in the URL. */
  var recoveryToken=null;
  (function(){
    var h=window.location.hash||'';
    if(h.indexOf('access_token=')>-1&&h.indexOf('type=recovery')<0){
      var cm=/access_token=([^&]+)/.exec(h);
      if(cm){var ct=decodeURIComponent(cm[1]);var rm=/refresh_token=([^&]+)/.exec(h);var em=/expires_at=([^&]+)/.exec(h);setSession({access_token:ct,refresh_token:rm?decodeURIComponent(rm[1]):null,expires_at:em?parseInt(em[1],10):0});
        if(window.history&&history.replaceState)history.replaceState(null,'','#profile');
        sb('/auth/v1/user').then(function(u){return serverProfile({id:u.id,email:u.email,access_token:ct});})
        .then(function(fresh){setSession(fresh);showProfile(fresh);status('Email confirmed. Welcome to VPCL.');})
        .catch(function(e){status('Email confirmation failed: '+e.message);});
        return;
      }
    }
    if(h.indexOf('type=recovery')>-1){
      var m=/access_token=([^&]+)/.exec(h);
      if(m){recoveryToken=decodeURIComponent(m[1]);
        var box=$('auth-reset'); if(box)box.hidden=false;
        status('Set your new password below.');
        if(window.history&&history.replaceState)history.replaceState(null,'','#register');
      }
    }
  })();
  var rb=$('auth-reset-btn'); if(rb)rb.addEventListener('click',function(){
    var pw=($('auth-newpass').value||'');
    if(!recoveryToken){status('Open the reset link from your email first.');return;}
    if(pw.length<12){status('Use at least 12 characters.');return;}
    $('auth-newpass').value='';sb('/auth/v1/user',{method:'PUT',headers:{Authorization:'Bearer '+recoveryToken},body:JSON.stringify({password:pw})})
      .then(function(){recoveryToken=null;$('auth-reset').hidden=true;$('auth-newpass').value='';
        status('Password updated. Sign in above with your new password.');})
      .catch(function(e){status('Could not update password: '+e.message+'. Request a new reset link.');});
  });

  /* After the existing register form validates and copies the card, persist the account. */
  var form=$('reg-form');
  if(form)document.addEventListener('vpcl:registration-validated',function(){
    (function(){
      var ok=$('reg-success'); if(!ok)return;
      var email=($('reg-email').value||'').trim(),pw=$('reg-pass').value||'';
      var claimClub=!!(document.querySelector('[data-regtype="club"]')||{classList:{contains:function(){return false;}}}).classList.contains('on');
      var situation=claimClub?'I already have a club':((($('reg-busca')||{}).value)||'Looking for a club');
      var eaId=(claimClub?(($('reg-manager-eaid')||{}).value||''):(($('reg-nick')||{}).value||'')).trim();
      var club=claimClub?(($('reg-club-ea')||{}).value||($('reg-club')||{}).value||'').trim()
        :(situation==='I already have a club'?(($('reg-ea-club')||{}).value||'').trim():'');
      var profiles=(window.__vpclProfiles?window.__vpclProfiles():[]);
      var pr=profiles.filter(function(x){return eaId&&x.eaId.toLowerCase()===eaId.toLowerCase();})[0]||{};
      var ident=window.__vpclIdentity?window.__vpclIdentity():{identityType:'ea'};
      if(!claimClub&&ident.displayId)eaId=ident.displayId;
      var extra={vpclId:cleanVpclId(pr.id),eaId:eaId,club:club||null,situation:situation,claimClub:claimClub,
        positions:pr.positions||[],country:(($('reg-pais')||{}).value||'').trim(),identityType:claimClub?'ea':(ident.identityType||'ea'),platform:ident.platform||'',platformId:ident.platformId||'',
        platformState:ident.platformState||'',playerBotId:pr.playerBotId||'',botClub:pr.botClub||'',
        botId:claimClub?(pr.botId||(window.__vpclBotId?window.__vpclBotId(club):null)):null,
        discord:pr.discord||(($('reg-discord')||{}).value||'').trim(),twitter:pr.twitter||(($('reg-twitter')||{}).value||'').trim(),instagram:pr.instagram||(($('reg-instagram')||{}).value||'').trim(),phone:pr.phone||(($('reg-phone')||{}).value||'').trim(),eaStats:club?(pr.eaStats||null):null};
      if(server){
        var attKey=attemptKey();
        logRegistrationAttempt(attKey,extra,email,'Trying','');
        if(!requireCaptcha('register')){logRegistrationAttempt(attKey,extra,email,'Captcha pending','Captcha not completed');return;}
        logRegistrationAttempt(attKey,extra,email,'Submitted','');
        var sbody=JSON.stringify(Object.assign({email:email,password:pw},
          captchaBody({},'register')));
        resetCaptcha('register');$('reg-pass').value='';$('reg-pass2').value='';
        sb(authPath('/auth/v1/signup'),{method:'POST',body:sbody,noAuth:true})
        .then(function(j){
          var user=j.user||j,token=j.access_token;
          if(!token){
            storePendingProfile(user&&user.id,extra);
            logRegistrationAttempt(attKey,extra,email,'Email confirmation pending','');
            status('Account created. Confirm your email, then sign in above: your VPCL ID and EA link request will be saved then. For security, private contacts are not kept on this device while you confirm; add them after signing in.');
            return null;
          }
          setSession({id:user.id,email:email,access_token:token,refresh_token:j.refresh_token,expires_at:j.expires_at||(Math.floor(Date.now()/1000)+(j.expires_in||3600))});
          storePendingProfile(user&&user.id,extra);
          return savePrivateContacts(user.id,extra).then(function(){return serverProfile({id:user.id,email:email,access_token:token});});
        }).then(function(s){if(s){logRegistrationAttempt(attKey,extra,email,'Account created','');setSession(s);showProfile(s);status('Account saved on the server.'+(extra.botAlreadyClaimed?' This player pre-created profile has already been claimed by another account and cannot be claimed again.':'')+(s.playerBotId?' Your player pre-created profile '+s.playerBotId+' is assigned to you.':'')+(s.identityType==='platform'?' Your '+s.platform+' ID is pending admin verification.':' EA link pending admin approval.'));}})
        .catch(function(e){logRegistrationAttempt(attKey,extra,email,'Failed',e.message);status('Server account failed: '+e.message+'. Check your details and try again.');});
      }else{status('Accounts server required. Private account data is never stored on this device.');}
    })();
  });
  mode();
  (function(){
    var s=session();
    if(server&&s&&s.access_token){
      showProfile(Object.assign({},s,{verified:false}));
      sb('/auth/v1/user').then(function(u){
        return serverProfile({id:u.id,email:u.email,access_token:s.access_token});
      }).then(function(fresh){setSession(fresh);showProfile(fresh);})
      .catch(function(){
        return refreshSession().then(function(ns){
          return sb('/auth/v1/user').then(function(u){return serverProfile({id:u.id,email:u.email,access_token:ns.access_token});});
        }).then(function(fresh){setSession(fresh);showProfile(fresh);})
        .catch(function(){setSession(null);showProfile(null);status('Session expired. Sign in again.');});
      });
    }else{
      showProfile(s);
    }
  })();
})();
