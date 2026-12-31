/* Live VPCL numbers (Didac, 31 Dec 2026): the home counters react to
   real registrations on the website.
   - Players: verified base +1,544, plus every historical profile
     claimed/registered on the web (player_placeholders.claimed_at).
   - Clubs: 69 clubs in Spain Season VI, plus every club created/
     registered on the web (club_placeholders, admin panel).
   - Matches: verified +2,848 played, plus every new played result
     recorded on the web (vpcl_results with a score).
   Counts only ever go up from the verified bases; nothing is invented.
   Refreshed every 60 seconds and animated when they change. */
(function(){
  'use strict';
  var BASE={players:1544,clubs:69,matches:2848};
  var current={players:BASE.players,clubs:BASE.clubs,matches:BASE.matches};
  function fmt(n){return n.toLocaleString('en-GB');}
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
  function count(cfg,path){
    return fetch(cfg.url.replace(/\/$/,'')+'/rest/v1/'+path,{
      method:'HEAD',headers:{apikey:cfg.anonKey,Prefer:'count=exact',Range:'0-0'}
    }).then(function(r){
      var range=r.headers.get('content-range')||'';
      var total=parseInt(range.split('/')[1],10);
      return isNaN(total)?0:total;
    }).catch(function(){return 0;});
  }
  function refresh(){
    var cfg=window.VPCL_SUPABASE||{};
    if(!cfg.url)return;
    Promise.all([
      count(cfg,'player_placeholders?select=bot_id&claimed_at=not.is.null'),
      count(cfg,'club_placeholders?select=bot_id&bot_id=like.VPCL-CLUB-*'),
      count(cfg,'vpcl_results?select=season&home_score=not.is.null&away_score=not.is.null')
    ]).then(function(all){
      var next={players:BASE.players+all[0],clubs:BASE.clubs+all[1],matches:BASE.matches+all[2]};
      Object.keys(next).forEach(function(key){
        if(next[key]!==current[key]){render(key,next[key],true);current[key]=next[key];}
      });
      /* Fixed verified base + live increment, merged in one number:
         the badge only shows how much of the total arrived live. */
      [['players',all[0]],['clubs',all[1]],['matches',all[2]]].forEach(function(pair){
        document.querySelectorAll('[data-live-inc="'+pair[0]+'"]').forEach(function(el){
          el.textContent=pair[1]>0?'live +'+pair[1]:'live';
        });
      });
      var note=document.querySelector('[data-live-stats-note]');
      if(note)note.textContent='One merged number each: verified base (1,544 players · 69 clubs · 2,848 matches) plus live registrations/results on this website, shown as live +N. Updated '+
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
