/* VPCL accounts.
   Server mode: fill window.VPCL_SUPABASE in index.html (URL + anon key from
   Didac's own Supabase project; anon key is public, RLS protects data).
   Until then: accounts persist ONLY on this device (localStorage, salted
   SHA-256 hash, never plaintext) and the admin panel stays hidden, because
   a static page cannot prove who the admin is. No fake server persistence. */
(function(){
  var cfg=window.VPCL_SUPABASE||{};
  var server=!!(cfg.url&&cfg.anonKey);
  var $=function(id){return document.getElementById(id);};
  function status(t){var e=$('auth-status');if(e)e.textContent=t;}
  function mode(){
    var e=$('auth-mode'); if(!e)return;
    e.textContent=server?'Accounts server connected: your account, VPCL ID and EA link request are saved on the server.'
      :'Accounts server not connected yet: your account is saved on this device only, so you can sign in here. It will move to the server once Didac connects it (see ACTIVAR-CUENTAS.md).';
  }
  function gateAdmin(isAdmin){
    var panel=$('adm-panel'); if(panel)panel.hidden=!isAdmin;
    var out=$('auth-logout'); if(out)out.hidden=!session();
  }
  function session(){try{return JSON.parse(localStorage.getItem('vpcl_session')||'null');}catch(e){return null;}}
  function setSession(s){try{s?localStorage.setItem('vpcl_session',JSON.stringify(s)):localStorage.removeItem('vpcl_session');}catch(e){}}
  function showProfile(s){
    var box=$('auth-profile'); if(!box)return;
    if(!s){box.hidden=true;gateAdmin(false);return;}
    box.hidden=false;
    box.innerHTML='<b>'+s.email+'</b>'+(s.vpclId?' · <span class="pid">'+s.vpclId+'</span>':'')+
      (s.eaId?' · EA ID <b>'+s.eaId+'</b>':'')+(s.club?' → '+s.club:'')+
      '<br>Role: '+(s.role||'Player')+' · EA link: '+(s.linkState||'Pending approval')+
      (s.botId?'<br>Club placeholder account: '+s.botId+' (claimable by the club manager)':'');
    gateAdmin(s.role==='admin');
  }
  function hash(pw,salt){
    var data=new TextEncoder().encode(salt+':'+pw);
    return crypto.subtle.digest('SHA-256',data).then(function(buf){
      return Array.from(new Uint8Array(buf)).map(function(b){return b.toString(16).padStart(2,'0');}).join('');
    });
  }
  function localAccounts(){try{return JSON.parse(localStorage.getItem('vpcl_accounts')||'{}');}catch(e){return {};}}
  function saveLocal(email,pw,extra){
    var acc=localAccounts(),salt=Math.random().toString(36).slice(2)+Date.now().toString(36);
    return hash(pw,salt).then(function(h){
      acc[email.toLowerCase()]=Object.assign({email:email,salt:salt,hash:h,role:'Player',linkState:'Pending approval'},extra||{});
      localStorage.setItem('vpcl_accounts',JSON.stringify(acc));
      return acc[email.toLowerCase()];
    });
  }
  function sb(path,opts){
    opts=opts||{};opts.headers=Object.assign({'apikey':cfg.anonKey,'Content-Type':'application/json'},opts.headers||{});
    var s=session(); if(s&&s.access_token)opts.headers.Authorization='Bearer '+s.access_token;
    return fetch(cfg.url.replace(/\/$/,'')+path,opts).then(function(r){
      return r.json().catch(function(){return {};}).then(function(j){if(!r.ok)throw new Error(j.msg||j.message||('HTTP '+r.status));return j;});
    });
  }
  function serverProfile(user){
    return sb('/rest/v1/profiles?id=eq.'+user.id+'&select=*').then(function(rows){
      var pr=rows&&rows[0]||{};
      return {email:user.email,access_token:user.access_token,vpclId:pr.vpcl_id,eaId:pr.ea_id,club:pr.club,
        role:pr.role||'Player',linkState:pr.link_state||'Pending approval',botId:pr.bot_id};
    });
  }
  function login(){
    var email=($('auth-email').value||'').trim(),pw=$('auth-pass').value||'';
    if(!email||!pw){status('Enter your email and password.');return;}
    if(server){
      sb('/auth/v1/token?grant_type=password',{method:'POST',body:JSON.stringify({email:email,password:pw})})
      .then(function(j){return serverProfile({id:j.user.id,email:email,access_token:j.access_token});})
      .then(function(s){setSession(s);showProfile(s);status('Signed in.');})
      .catch(function(e){status('Sign-in failed: '+e.message);});
      return;
    }
    var acc=localAccounts()[email.toLowerCase()];
    if(!acc){status('No account with that email on this device. Register below first.');return;}
    hash(pw,acc.salt).then(function(h){
      if(h!==acc.hash){status('Wrong password.');return;}
      var s={email:acc.email,vpclId:acc.vpclId,eaId:acc.eaId,club:acc.club,role:acc.role,linkState:acc.linkState,botId:acc.botId};
      setSession(s);showProfile(s);status('Signed in on this device.');
    });
  }
  var lb=$('auth-login'); if(lb)lb.addEventListener('click',login);
  var ob=$('auth-logout'); if(ob)ob.addEventListener('click',function(){setSession(null);showProfile(null);status('Signed out.');});

  /* After the existing register form validates and copies the card, persist the account. */
  var form=$('reg-form');
  if(form)form.addEventListener('submit',function(){
    setTimeout(function(){
      var ok=$('reg-success'); if(!ok||ok.hidden)return;
      var email=($('reg-email').value||'').trim(),pw=$('reg-pass').value||'';
      var eaId=(($('reg-nick')||{}).value||($('reg-manager-eaid')||{}).value||'').trim();
      var club=(($('reg-ea-club')||{}).value||($('reg-club-ea')||{}).value||($('reg-club')||{}).value||'').trim();
      var profiles=(window.__vpclProfiles?window.__vpclProfiles():[]);
      var pr=profiles.filter(function(x){return eaId&&x.eaId.toLowerCase()===eaId.toLowerCase();})[0]||{};
      var extra={vpclId:pr.id,eaId:eaId,club:club,botId:pr.botId||(window.__vpclBotId?window.__vpclBotId(club):null),
        eaStats:pr.eaStats||null};
      if(server){
        sb('/auth/v1/signup',{method:'POST',body:JSON.stringify({email:email,password:pw})})
        .then(function(j){
          var user=j.user||j,token=j.access_token;
          if(!token){status('Account created. Confirm your email, then sign in above.');return null;}
          setSession({email:email,access_token:token});
          return sb('/rest/v1/profiles',{method:'POST',headers:{Prefer:'resolution=merge-duplicates'},
            body:JSON.stringify({id:user.id,email:email,vpcl_id:extra.vpclId,ea_id:eaId,club:club,bot_id:extra.botId,
              ea_stats:extra.eaStats,role:'Player',link_state:'Pending approval'})})
            .then(function(){return serverProfile({id:user.id,email:email,access_token:token});});
        }).then(function(s){if(s){setSession(s);showProfile(s);status('Account saved on the server. EA link pending admin approval.');}})
        .catch(function(e){status('Server account failed: '+e.message+'. Your card was still copied.');});
      }else{
        saveLocal(email,pw,extra).then(function(acc){
          var s={email:acc.email,vpclId:acc.vpclId,eaId:acc.eaId,club:acc.club,role:acc.role,linkState:acc.linkState,botId:acc.botId};
          setSession(s);showProfile(s);
          status('Account saved on this device with VPCL ID '+(acc.vpclId||'')+'. EA link pending admin approval; send your copied card so Didac can approve it.');
        });
      }
    },50);
  });
  mode(); showProfile(session());
})();
