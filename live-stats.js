/* Live VPCL numbers (Didac, 31 Dec 2026; corrected 1 Jan 2027):
   - Players: verified base +1,557 unique EA IDs who played VPCL Season VI on EAFC Stats, checked 1 Jan 2027, excluding Los Payitos FC, CD Real Toledo, Prime Kronos and Palton City (left midway; squads/IDs not loaded), plus claimed/registered profiles
     whose club is not already a registered club. If a club is already
     registered and its manager registers, that does not add to the
     live numbers.
   - Clubs: 70 clubs (69 in Spain Season VI plus Dogny eSports). A club already registered
     (including one created by the admin) plus its manager registering
     never adds +1.
   - Matches: verified +2,848 played, plus new played results.
   The badge only ever says LIVE, never live +N. */
(function(){
  'use strict';
  var BASE={players:1557,clubs:70,matches:2848};
  var current={players:BASE.players,clubs:BASE.clubs,matches:BASE.matches};
  function fmt(n){return n.toLocaleString('en-GB');}
  function norm(s){return String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]/g,'');}
  function render(key,value,animate){
    document.querySelectorAll('[data-live-stat="'+key+'"]').forEach(function(el){
      var prefix=el.dataset.livePrefix||'';
      if(!animate){el.textContent=prefix+fmt(value);return;}
      var from=parseInt((el.textContent||'').replace(/[^0-9]/g,''),10);
      if(isNaN(from)||from===value){el.textContent=prefix+fmt(value);return;}
      var start=null;
      function step(ts){
        if(!start)start=ts;
        var p=Math.min(1,(ts-start)/700);
        el.textContent=prefix+fmt(Math.round(from+(value-from)*p));
        if(p<1)requestAnimationFrame(step);
        else{el.classList.remove('live-pulse');void el.offsetWidth;el.classList.add('live-pulse');}
      }
      requestAnimationFrame(step);
    });
  }
  function rows(cfg,path){
    return fetch(cfg.url.replace(/\/$/,'')+'/rest/v1/'+path,{headers:{apikey:cfg.anonKey}})
      .then(function(r){return r.ok?r.json():[];}).catch(function(){return[];});
  }
  function count(cfg,path){
    return fetch(cfg.url.replace(/\/$/,'')+'/rest/v1/'+path,{
      method:'HEAD',headers:{apikey:cfg.anonKey,Prefer:'count=exact',Range:'0-0'}
    }).then(function(r){
      var total=parseInt((r.headers.get('content-range')||'').split('/')[1],10);
      return isNaN(total)?0:total;
    }).catch(function(){return 0;});
  }
  function refresh(){
    var cfg=window.VPCL_SUPABASE||{};
    if(!cfg.url)return;
    Promise.all([
      rows(cfg,'player_placeholders?select=club&claimed_at=not.is.null&limit=2000'),
      rows(cfg,'club_placeholders?select=club&bot_id=like.VPCL-CLUB-*&limit=1000'),
      count(cfg,'vpcl_results?select=season&home_score=not.is.null&away_score=not.is.null')
    ]).then(function(all){
      var registeredClubs={};
      (all[1]||[]).forEach(function(c){registeredClubs[norm(c.club)]=1;});
      var playerInc=(all[0]||[]).filter(function(p){return !registeredClubs[norm(p.club)];}).length;
      var next={players:BASE.players+playerInc,clubs:BASE.clubs,matches:BASE.matches+all[2]};
      Object.keys(next).forEach(function(key){
        if(next[key]!==current[key]){render(key,next[key],true);current[key]=next[key];}
      });
      document.querySelectorAll('[data-live-inc]').forEach(function(el){el.textContent='live';});
      var note=document.querySelector('[data-live-stats-note]');
      if(note)note.textContent='One merged number each: verified base (1,557 players · 70 clubs · 2,848 matches) plus live registrations/results on this website. A manager registering for an already registered club does not add to these numbers. Updated '+
        new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})+'.';
    });
  }
  document.addEventListener('DOMContentLoaded',function(){
    Object.keys(current).forEach(function(key){render(key,current[key],false);});
    refresh();
    setInterval(refresh,60000);
    document.addEventListener('visibilitychange',function(){if(!document.hidden)refresh();});
  });
})();
