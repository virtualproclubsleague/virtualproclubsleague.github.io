/* VPCL own analytics: no cookies, no third-party tracker, no persistent
   visitor identifier. A random session id lives only in sessionStorage
   (this tab session) so page views can be grouped into visits. Aggregates
   are stored in VPCL's own Supabase project; raw rows are not publicly
   readable (see supabase/analytics-2026-12-24.sql). */
(function () {
  'use strict';
  var HOSTS = ['virtualproclubsleague.github.io'];
  if (HOSTS.indexOf(location.hostname) < 0) return;
  try{var _c=JSON.parse(localStorage.getItem('vpcl_consent_v1')||'null');if(_c&&_c.cookies===false)return;}catch(e){}
  if (navigator.doNotTrack === '1' || window.doNotTrack === '1' || navigator.globalPrivacyControl) return;

  var cfg = window.VPCL_SUPABASE || {
    url: 'https://zlekvukjmjuxslxpacio.supabase.co',
    anonKey: 'sb_publishable_vjV4C0tUzILyRgeBv4Kc6Q_qMmapdkz'
  };
  if (!cfg.url || !cfg.anonKey) return;

  var sessionId = null, isNewSession = false;
  try {
    sessionId = sessionStorage.getItem('vpcl_analytics_session');
    if (!sessionId) {
      sessionId = (crypto.randomUUID ? crypto.randomUUID() :
        'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
          var r = Math.random() * 16 | 0, v = c === 'x' ? r : (r & 0x3 | 0x8);
          return v.toString(16);
        }));
      sessionStorage.setItem('vpcl_analytics_session', sessionId);
      isNewSession = true;
    }
  } catch (e) { return; }

  function clean(s, max) {
    return String(s || '').replace(/[^\w\-./# ]+/g, '').slice(0, max);
  }
  function route() {
    var hash = (location.hash || '').replace(/^#\/?/, '');
    var parts = hash.split('/').filter(Boolean);
    var r = location.pathname;
    if (parts.length) {
      r += '#' + parts[0];
      if (parts.length > 1 && ['club', 'player', 'division', 'torneo'].indexOf(parts[0]) >= 0) {
        r += '/' + parts[1];
      }
    }
    return clean(r, 120) || '/';
  }
  function device() {
    var w = Math.min(screen.width || innerWidth, innerWidth || screen.width);
    if (/Mobi|Android|iPhone/i.test(navigator.userAgent) || w < 768) return 'mobile';
    if (/iPad|Tablet/i.test(navigator.userAgent) || w < 1024) return 'tablet';
    return 'desktop';
  }
  var referrerHost = '';
  try { if (document.referrer) referrerHost = new URL(document.referrer).hostname; } catch (e) {}
  if (referrerHost === location.hostname) referrerHost = '';
  var utm = '';
  try { utm = new URLSearchParams(location.search).get('utm_source') || ''; } catch (e) {}

  var lastRoute = '', lastAt = 0, timer = null;
  function send() {
    var r = route(), now = Date.now();
    if (r === lastRoute && now - lastAt < 2000) return;
    lastRoute = r; lastAt = now;
    var body = {
      session_id: sessionId,
      is_new_session: isNewSession,
      path: clean(location.pathname, 200) || '/',
      route: r,
      referrer_host: clean(referrerHost, 120) || null,
      utm_source: clean(utm, 60) || null,
      language: clean((navigator.language || '').split('-')[0], 10) || null,
      device: device()
    };
    isNewSession = false;
    try {
      fetch(cfg.url + '/rest/v1/vpcl_pageviews', {
        method: 'POST',
        keepalive: true,
        headers: {
          'apikey': cfg.anonKey,
          'Authorization': 'Bearer ' + cfg.anonKey,
          'Content-Type': 'application/json',
          'Prefer': 'return=minimal'
        },
        body: JSON.stringify(body)
      }).catch(function () {});
    } catch (e) {}
  }
  function schedule() { clearTimeout(timer); timer = setTimeout(send, 700); }
  send();
  window.addEventListener('hashchange', schedule);
})();
