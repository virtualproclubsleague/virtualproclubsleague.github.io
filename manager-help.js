/* VPCL manager help chat (Didac, 2026-12-25).
   Free, in-site help for managers about how THIS website works:
   player profile, manager profile, registration, sending match
   contracts, and the fact that matches do not need reporting.
   Closed, verified knowledge base only: no external AI service, no
   new database, no conversation stored on the server (history lives
   in this tab session only). Visible only with a Manager or admin
   session, checked against the profile read from the server.
   It never invents rules, dates, divisions or results, never
   decides sanctions or claims, never asks for passwords and has
   no access to other clubs' private data or contracts.
   Every topic carries screenshots of the real website (test data,
   test EA IDs, no VPCL ID, no real contacts) with the exact button
   or field highlighted, so managers do not get lost. */
(function () {
  'use strict';
  var cfg = window.VPCL_SUPABASE || {};
  if (!cfg.url) return;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>\"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function norm(x) {
    return String(x || '').toLowerCase().normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  }
  function session() {
    try {
      var s = JSON.parse(localStorage.getItem('vpcl_session') || 'null');
      return (s && s.access_token) ? s : null;
    } catch (e) { return null; }
  }

  /* ---------------- closed knowledge base ----------------
     Every answer describes what the website does today. Keywords in
     Spanish, English and Italian, matched without accents. */
  var KB = [
    {
      id: 'register',
      q: 'How do I register?',
      keys: ['como me registro', 'registrarme', 'registrarse', 'registro jugador',
        'crear cuenta', 'alta jugador', 'how do i register', 'sign up',
        'create account', 'come mi registro', 'registrarmi', 'iscrizione'],
      a: 'Step by step:\n' +
        '1. Go to Register / Sign in and create the account with your own email and password, completing the anti-bot check.\n' +
        '2. Register as a player with your own exact EA ID (the player ID, never a club ID) and your 3 positions in order. The club is optional; while you are looking for a club, no club is assigned.\n' +
        '3. Your profile starts as Player, pending admin approval, and the EA link stays pending until Didac approves it.\n' +
        '4. In Season VII every EA ID registers independently: no new player bots are created. If your EA ID matches a historical Season II–VI bot, that bot is replaced by you as the real person, keeping the pre-created profile assigned to you.\n' +
        '5. After registering, join the registration WhatsApp group for your country from your profile.\n' +
        '6. Nobody becomes Manager by registering: only Didac, the admin, grants the Manager role and assigns the club.\n' +
        'Tell your squad exactly this: each player registers with their own EA ID, then waits for approval.',
      source: 'Register page on this website',
      link: ['#register', 'Open Register / Sign in']
    },
    {
      id: 'register-club',
      q: 'How do I register my club?',
      keys: ['registrar club', 'registro club', 'inscribir equipo', 'inscribir club',
        'register my club', 'register club', 'registrare club', 'iscrivere squadra'],
      a: 'On the Register page you can register as a club with your email and password, the club details and the manager/captain EA ID. That only requests it: the account still starts pending, and only Didac grants the Manager role linked to that club after checking it. Registering a club never makes anyone Manager automatically, and a manager cannot name another manager.',
      source: 'Register page on this website',
      link: ['#register', 'Open Register / Sign in']
    },
    {
      id: 'player-profile',
      q: 'What does a player see in their profile?',
      keys: ['perfil jugador', 'perfil del jugador', 'que ve jugador', 'player profile',
        'what does a player see', 'profilo giocatore', 'my competitions',
        'mis competiciones', 'estadisticas jugador'],
      a: 'In #profile a player sees their own card: EA ID in letters, club (or looking for a club, with no club assigned), positions in order, country and platform, VPCL statistics in plain words, role and EA link state (pending or approved), and their own email and private contacts. Their VPCL ID is private: it only appears on their own private profile card, never in contracts or player lists, where the EA ID is shown instead.\n' +
        'Below that: My competitions for their club, the registration WhatsApp group for their country, the contracts sent to them to accept or reject, and a link to request account deletion by email. Private contacts are only visible to the player themself and to Didac. A player cannot edit the profile fields from #profile and cannot see anyone else\u2019s private data.',
      source: 'Player profile (#profile)',
      link: ['#profile', 'Open my profile']
    },
    {
      id: 'manager-profile',
      q: 'What does the manager profile show?',
      keys: ['perfil manager', 'perfil del manager', 'manager profile', 'profilo manager',
        'plantilla', 'squad', 'rosa', 'alineacion', 'lineup', 'formazione'],
      a: 'A Manager sees everything a player sees, plus the Manager · My club block for their own club only:\n' +
        '• Squad split in two: Registered for Season VII first (real registered players, the only ones who can be called up), then Historical squad · Season II–VI (player bots, history only, never contractable in Season VII).\n' +
        '• Club socials editor: Twitch, YouTube, TikTok, Instagram and X.\n' +
        '• Starting lineup: pick a formation (4-3-3, 4-2-3-1, 3-5-2 or 4-4-2), one registered player per position, duplicates are blocked, then Save lineup.\n' +
        '• Match call-up: send contracts for each VPCL match.\n' +
        '• This help chat.\n' +
        'You always have 999 match contracts: a fixed balance that never goes down and never blocks sending. A normal player with a club does not see the squad or lineup block.',
      source: 'Manager profile (#profile)',
      link: ['#profile', 'Open my profile']
    },
    {
      id: 'send-contracts',
      q: 'How do I send contracts?',
      keys: ['como envio contratos', 'enviar contratos', 'mandar contratos', 'convocatoria',
        'convocar', 'send contracts', 'call up', 'callup', 'inviare contratti',
        'convocazione', 'contratos partido'],
      a: 'Step by step, in your profile, Manager · Match call-up:\n' +
        '1. Pick the VPCL match and the formation.\n' +
        '2. Choose 11 starters by position plus up to 5 substitutes. Only registered real players of your club appear; historical bots are never offered in Season VII.\n' +
        '3. Tap Send contracts to these players. Each player gets one contract and accepts or rejects it in their own profile.\n' +
        '4. Watch the state of each contract: waiting, accepted or rejected. If someone rejects or does not answer, change them before the lock: the outgoing contract is cancelled, the new player gets a fresh one, and players who stay keep their acceptance.\n' +
        '5. The call-up locks 30 minutes before kickoff. After that only Didac can correct it.\n' +
        'Your balance is always 999 match contracts and never goes down.',
      source: 'Match call-up in the manager profile',
      link: ['#profile', 'Open my profile']
    },
    {
      id: 'accept-contract',
      q: 'How does a player accept a contract?',
      keys: ['aceptar contrato', 'rechazar contrato', 'accept contract', 'reject contract',
        'accettare contratto', 'contrato jugador', 'me llego contrato'],
      a: 'The player signs in and opens #profile. Under Match contracts · Your call-ups they see each contract with the club, starter or substitute, position, formation, match, kickoff and call-up lock time, with Accept contract and Reject buttons. They only ever see their own contracts, identified by EA ID in letters; the VPCL ID is private and never shown there. If they reject, tell them to let you know straight away so you can call up someone else before the lock 30 minutes before kickoff.',
      source: 'Player contracts in #profile',
      link: ['#profile', 'Open my profile']
    },
    {
      id: 'report-match',
      q: 'Do I have to report matches?',
      keys: ['reportar partido', 'reportar partidos', 'reportar resultado', 'subir resultado',
        'meter resultado', 'captura resultado', 'report match', 'report result',
        'segnalare partita', 'risultato partita', 'empate resultado'],
      a: 'No. You do not report matches on this website, and you do not upload score screenshots here.\n' +
        'VPCL match results and player statistics are read automatically from EA after each VPCL match. Only VPCL matches count: there is no EA League or EA Playoffs reporting here, VPCL matches are played as EA club friendlies.\n' +
        'If a result is missing — including a draw that EA did not bring — only Didac can enter or correct it by hand as admin, and his manual result wins over EA. Your job is only to tell Didac through the official channel which match is missing; never invent or change a score yourself.',
      source: 'Automatic EA results on this website',
      link: ['#calendar', 'Open the calendar and results']
    },
    {
      id: 'socials',
      q: 'How do I change the club socials?',
      keys: ['redes del club', 'redes club', 'redes', 'redes sociales', 'cambiar redes', 'twitch', 'youtube',
        'tiktok', 'instagram', 'club socials', 'social del club', 'twitter'],
      a: 'In your profile, Manager · My club, open the Club socials block. Fill in Twitch, YouTube, TikTok, Instagram and X with the full URL or just the @username: the website converts it to the official link of each network and rejects strange links without saving anything. Leave a field empty to remove that network. Save and wait for the message confirming it was saved on the server. The saved networks then appear on the public club profile; if the club has none saved, nothing is shown. Only the approved manager of that exact club can change them; Didac can correct any club.',
      source: 'Club socials in the manager profile',
      link: ['#profile', 'Open my profile']
    },
    {
      id: '999',
      q: 'What are the 999 match contracts?',
      keys: ['999', 'saldo contratos', 'cuantos contratos', 'contract balance',
        'contratti 999', 'se gastan contratos'],
      a: 'Your manager balance is always 999 match contracts. It is fixed: it never goes down when you send contracts, not per match and not per player, and it never blocks sending. Send the call-up every match without worrying about the number.',
      source: 'Match call-up in the manager profile',
      link: ['#profile', 'Open my profile']
    },
    {
      id: 'bots',
      q: 'Can I call up historical bots?',
      keys: ['bots', 'bot historico', 'jugadores bots', 'player bots', 'convocar bot',
        'contratar bot', 'plantilla historica', 'historical squad'],
      a: 'No. Player bots are historical Season II–VI squad only. In Season VII nobody new is a bot: every EA ID registers independently as a real person, and only registered real players of your club can be called up and contracted. Bots are never offered in the call-up or lineup dropdowns and the server rejects a contract without a real registered profile. If a player registers with an EA ID that matches a historical bot, that bot is replaced by the real person, who can then receive contracts normally.',
      source: 'Squad in the manager profile',
      link: ['#profile', 'Open my profile']
    },
    {
      id: 'not-in-squad',
      q: 'A player does not appear as callable. Why?',
      keys: ['no aparece jugador', 'no sale jugador', 'no puedo convocar', 'no aparece plantilla',
        'not in squad', 'player does not appear', 'cannot call up', 'non appare giocatore', 'no aparece', 'no sale', 'convocable',
        'no esta registrado', 'pendiente aprobacion'],
      a: 'Check these in order:\n' +
        '1. Has the player registered on this website with their exact EA ID? In Season VII there are no new bots: without their own registration they cannot be called up.\n' +
        '2. Is their profile assigned to your club and approved? A pending registration or a player still looking for a club will not be in your registered squad.\n' +
        '3. Are they only in the Historical squad · Season II–VI list? Then they are a historical bot, not contractable, until the real person registers with that EA ID and replaces the bot.\n' +
        '4. Is the EA ID written exactly as in EA Clubs, letter by letter?\n' +
        'If all four are right and they still do not appear, tell Didac through the official channel with the player\u2019s EA ID. Do not share anyone\u2019s password or private contacts.',
      source: 'Squad in the manager profile',
      link: ['#profile', 'Open my profile']
    },
    {
      id: 'contract-not-arrive',
      q: 'The contract did not arrive. What now?',
      keys: ['no llega contrato', 'contrato no llega', 'no le llega', 'contract did not arrive',
        'non arriva contratto', 'no ve contrato'],
      a: 'Ask the player to sign in and open #profile, Match contracts · Your call-ups, and reload the page. Contracts only go to registered real players of your club, so check the player is registered, approved and assigned to your club, and that you sent the call-up for the right match. Check the contract state in your call-up block: waiting, accepted or rejected. If it still does not arrive, change the player before the lock 30 minutes before kickoff and tell Didac through the official channel with the EA ID and the match.',
      source: 'Match call-up in the manager profile',
      link: ['#profile', 'Open my profile']
    },
    {
      id: 'lock',
      q: 'Can I change the call-up after the lock?',
      keys: ['cambiar convocatoria', 'despues cierre', 'cierre convocatoria', '30 minutos',
        'change after lock', 'call up lock', 'cambio jugador tarde', 'tras el cierre', 'cierre'],
      a: 'You can change players freely until the call-up locks, 30 minutes before kickoff: the outgoing contract is cancelled and the new player receives a fresh contract to accept. After the lock you cannot change it yourself; only Didac can correct a call-up at any time. If it is urgent after the lock, contact Didac through the official channel before kickoff and explain the EA ID in and out. Never field a player without an accepted contract for that match.',
      source: 'Match call-up in the manager profile',
      link: ['#profile', 'Open my profile']
    },
    {
      id: 'improper',
      q: 'What is an improper lineup?',
      keys: ['alineacion indebida', 'jugador indebido', 'sin contrato jugar',
        'improper lineup', 'formazione irregolare', 'jugo sin contrato'],
      a: 'Only a player with an accepted contract for that exact match may play it for your club. When EA reports the match, the website flags to Didac anyone who played without a contract, with a contract for the other club, or after rejecting one, as a possible improper lineup for his review. The website never sanctions anyone on its own and never changes a result: Didac decides with the normativa and the evidence. To stay safe: send contracts early, check everyone accepted, and never field a player who is not on the accepted call-up.',
      source: 'Match call-up and normativa',
      link: ['#profile', 'Open my profile']
    },
    {
      id: 'awards',
      q: 'Where are TOTW and the awards?',
      keys: ['totw', 'potw', 'potm', 'tots', 'mvp', 'premios', 'awards', 'premi'],
      a: 'Automatic awards — TOTW, POTW, match MVP, POTM, TOTS, top scorer, top assistant, best goalkeeper and most MVP — are admin only, managed by Didac in the admin panel. Managers and players cannot see the awards section or its data on this website, so I cannot show you award results here. If Didac publishes an award, it will be as its own post with his approval. Your part is only to send contracts and make sure your players play with an accepted contract, because only registered players with an accepted contract in that match can count.',
      source: 'Awards are admin only on this website',
      link: null
    },
    {
      id: 'captcha',
      q: 'I cannot register / captcha fails',
      keys: ['no puedo registrarme', 'captcha', 'antibot', 'verifique humano',
        'cannot register', 'registration fails', 'error registro', 'no me deja entrar'],
      a: 'Try this order:\n' +
        '1. Reload the Register page and complete the anti-bot check (captcha) right before tapping Register or Sign in; the check expires if you wait.\n' +
        '2. Check the email is written correctly and the password is the one for this website. Never send your password to anyone, not even here.\n' +
        '3. Register with your own exact EA ID, not a club ID or another person\u2019s ID. One account per person.\n' +
        '4. If the email needs confirmation, open the confirmation email and finish from that link, then sign in.\n' +
        '5. Try another browser or turn off aggressive blockers for this page if the captcha box never loads.\n' +
        'If it still fails, tell Didac through the official channel what message the page shows. Registration attempts are visible to Didac so he can help, but your password is never visible to him.',
      source: 'Register page on this website',
      link: ['#register', 'Open Register / Sign in']
    },
    {
      id: 'password',
      q: 'I forgot my password',
      keys: ['olvide contrasena', 'contrasena olvidada', 'olvide', 'forgot password', 'forgot',
        'password dimenticata', 'recuperar cuenta', 'reset password'],
      a: 'Go to Register / Sign in, write your account email in the Sign in form first, then tap Forgot password. You will get an email to set a new password; finish from that link and sign in again. Never tell anyone your password, not even Didac or this chat: nobody at VPCL needs it or can see it.',
      source: 'Sign in on this website',
      link: ['#register', 'Open Register / Sign in']
    },
    {
      id: 'social-rejected',
      q: 'A club social link was rejected',
      keys: ['red rechazada', 'enlace rechazado', 'social rejected', 'link rechazado',
        'no guarda red', 'instagram rechazado', 'twitch rechazado', 'rechazada', 'rechazado'],
      a: 'The editor only accepts the official network or a clean @username. Paste the full official URL (for example the twitch.tv, youtube.com, tiktok.com, instagram.com or x.com address of the club) or just the @username with no spaces. Strange domains, extra paths and very long handles are rejected and nothing is saved, so your previous networks stay as they were. Leave a field empty only if you want to remove that network, then save and wait for the saved-on-server message.',
      source: 'Club socials in the manager profile',
      link: ['#profile', 'Open my profile']
    },
    {
      id: 'manager-role',
      q: 'Who makes someone Manager?',
      keys: ['quien pone manager', 'ser manager', 'rol manager', 'nombrar manager',
        'who grants manager', 'diventare manager', 'manager role', 'pone al manager', 'pone manager'],
      a: 'Only Didac, the admin, grants or removes the Manager role and assigns the club. Registering as a player or as a club never makes anyone Manager automatically, and a manager cannot name another manager. If your club needs a manager change, ask Didac through the official channel with the EA ID of the person, who must already be registered.',
      source: 'Roles on this website',
      link: ['#register', 'Open Register / Sign in']
    },
    {
      id: 'squad-size',
      q: 'How many players must my squad have?',
      keys: ['cuantos jugadores plantilla', 'minimo plantilla', 'maximo plantilla',
        '12 jugadores', '25 jugadores', 'limite plantilla', 'squad size',
        'how many players', 'quanti giocatori rosa', 'plantilla minimo', 'cuantos jugadores', 'inscritos', 'jugadores debe tener'],
      a: 'Your registered squad must have a minimum of 12 and a maximum of 25 registered players (normativa v2.1, point 2.2). As manager you are responsible for checking that your squad respects those limits and that every player meets the participation requirements before playing an official match. Count only real registered players of your club for Season VII: historical Season II–VI bots are history and do not count as your registered squad, and only registered players can receive contracts. Signings and departures only happen when Didac opens the closed market.',
      source: 'Normativa v2.1, point 2.2',
      link: ['#profile', 'Open my profile']
    },
    {
      id: 'transfers',
      q: 'How do signings and departures work?',
      keys: ['fichajes', 'fichar jugador', 'dar de baja', 'baja jugador', 'cambio club',
        'cambiar de club', 'mercado', 'signings', 'transfers', 'departure',
        'leave club', 'lasciare club', 'trasferimento', 'mercado cerrado',
        'mercado abierto', 'fichar', 'baja', 'cuando puedo fichar'],
      a: 'The market is closed by default in Season VII. You can only sign or release players when Didac, the admin, opens the market; outside an open market window, do not sign, release or field a new player for your club.\n' +
        'When the market is open, step by step:\n' +
        '1. The player must be registered on this website with their own exact EA ID and meet the eligibility requirements before playing an official match. Keep your registered squad between 12 and 25 players.\n' +
        '2. To leave one VPCL club and join another, the departure must be processed through the manager or official representative of the club being left, and VPCL España must authorise it first. Do not field the player for the new club before that authorisation.\n' +
        '3. Changing club without that authorisation means one full month without playing official VPCL matches.\n' +
        '4. Nobody may change club to dodge, reduce or avoid a pending sanction.\n' +
        '5. On this website, in your profile under Manager - Squad market, you will see whether the market is open or closed and your registered count out of 25. When it is open, search free registered players by EA ID and send a signing offer; the player accepts or rejects it in their own profile before joining. To release a player, use Request release next to them in your squad: it stays pending until Didac authorises it, and only then is the player free and their future match contracts cancelled.\n' +
        '6. Once the player is in your squad, send them contracts like any registered player; only an accepted contract for that match lets them play.\n' +
        'This closed market is Didac\u2019s current criterion for Season VII on this website; the normativa v2.1 PDF still says open market in point 2.3 and has not been rewritten yet, so follow the closed-market rule Didac announces and ask him through the official channel before any move.',
      source: 'Didac criterion for Season VII; normativa v2.1 points 2.2–2.3',
      link: ['#profile', 'Open my profile']
    },
    {
      id: 'whatsapp',
      q: 'Which WhatsApp group do players join?',
      keys: ['whatsapp', 'grupo whatsapp', 'grupo inscripciones', 'registration group'],
      a: 'After registering, each player joins the registration WhatsApp group for their country from the button in their own profile: VPCL España or VPCL Italia, chosen by the country saved in the profile. That group is for registration; it is not where results are reported, because VPCL results are read automatically from EA.',
      source: 'Player profile (#profile)',
      link: ['#profile', 'Open my profile']
    }
  ];

  /* Screenshots of the real website with test data only. `after` is
     the answer paragraph index the image follows. */
  var DIMS = {"register": [780, 1640], "register-ea": [780, 1692], "signin": [780, 1400], "player-profile": [780, 1688], "manager-squad": [1100, 874], "lineup": [1100, 912], "socials": [780, 1860], "market": [1100, 912], "callup-match": [780, 1800], "callup-send": [1100, 1126], "accept-contract": [780, 1620], "calendar": [780, 1215], "help-chat": [780, 1728]};
  function img(name, alt, caption, after) {
    var d = DIMS[name] || [780, 1000];
    return { src: 'help-images/' + name + '.svg', alt: alt, caption: caption, after: after || 0, w: d[0], h: d[1] };
  }
  var IMAGES = {
    'register': [
      img('register', 'Create account form with email and password fields', 'Step 1: create the account with your own email and password. Example with test data.', 1),
      img('register-ea', 'Player details form with the exact EA ID field highlighted', 'Step 2: write your exact player EA ID here, then your 3 positions.', 2),
      img('player-profile', 'Player profile card with role and EA link badges', 'After approval your profile shows your role and EA link state.', 5)
    ],
    'register-club': [img('register', 'Create account form, player or club choice', 'Register as a club here; Didac still grants the Manager role after checking.', 0)],
    'player-profile': [
      img('player-profile', 'Player profile card with EA ID, club, positions, statistics and competitions', 'The player card: EA ID in letters, club, positions, statistics and My competitions. Example with test data.', 0),
      img('accept-contract', 'Contract waiting for an answer with Accept contract button highlighted', 'Contracts to accept or reject appear under Your call-ups.', 1)
    ],
    'manager-profile': [
      img('manager-squad', 'Manager squad split into registered Season VII players and historical Season II to VI bots', 'Squad split: Registered for Season VII first, historical bots after.', 1),
      img('socials', 'Club socials editor with Twitch, YouTube, TikTok, Instagram, X and Save button highlighted', 'Club socials editor and its Save button.', 2),
      img('lineup', 'Starting lineup pitch with formation positions and Save lineup button highlighted', 'Starting lineup pitch; Save lineup is marked.', 3),
      img('callup-match', 'Match call-up screen with match selector highlighted and 999 contracts balance', 'Match call-up and the fixed 999 contracts balance.', 4)
    ],
    'send-contracts': [
      img('callup-match', 'Send contracts screen with the match selector highlighted', 'Step 1: pick the VPCL match here.', 1),
      img('callup-send', 'Call-up pitch with starters, substitutes and Send contracts button highlighted', 'Step 2: fill starters and substitutes, then tap Send contracts to these players.', 2),
      img('accept-contract', 'Player contract with Accept contract and Reject buttons', 'Each player accepts or rejects in their own profile.', 3)
    ],
    'accept-contract': [img('accept-contract', 'Contract card with EA ID in letters and Accept contract button highlighted', 'Tap Accept contract to confirm, or Reject if you cannot play. EA ID in letters, no VPCL ID.', 0)],
    'report-match': [img('calendar', 'Calendar showing Season VII automatic EA results highlighted', 'Automatic EA results: you do not report matches or upload screenshots.', 1)],
    'socials': [img('socials', 'Club socials fields for the five networks with Save club socials highlighted', 'Fill the five networks and tap Save club socials. Example handles are test data.', 0)],
    '999': [img('callup-match', 'Call-up screen showing 999 match contracts fixed balance', '999 match contracts: fixed, never goes down.', 0)],
    'bots': [img('manager-squad', 'Squad split with historical bots labelled not contractable in Season VII', 'Historical bots stay in their own section and cannot be contracted in Season VII.', 0)],
    'not-in-squad': [img('manager-squad', 'Registered Season VII squad section separated from historical bots', 'Only the Registered for Season VII section can be called up.', 0)],
    'contract-not-arrive': [img('accept-contract', 'Your call-ups contract waiting for an answer', 'The player looks here: Your call-ups in their profile.', 0)],
    'lock': [img('callup-match', 'Call-up screen showing match, close time 30 minutes before kickoff', 'The call-up locks 30 minutes before kickoff.', 0)],
    'improper': [img('accept-contract', 'Accepted contract needed before playing, Accept contract highlighted', 'Only an accepted contract for that match lets a player play it.', 0)],
    'captcha': [img('signin', 'Sign in form with Sign in button highlighted and Forgot password below', 'Complete the anti-bot check right before tapping Sign in.', 1)],
    'password': [img('signin', 'Sign in form with Forgot password link under the Sign in button', 'Forgot password is under the Sign in button.', 0)],
    'social-rejected': [img('socials', 'Club socials editor with official links in each field', 'Official link or clean @handle in each field, then save.', 0)],
    'manager-role': [img('register', 'Create account form; registering never grants Manager automatically', 'Registering never makes anyone Manager: only Didac grants it.', 0)],
    'squad-size': [img('market', 'Squad market screen showing market closed and registered squad count out of 25', 'Registered squad count out of 25, minimum 12. Example with test data.', 0)],
    'transfers': [
      img('market', 'Closed squad market screen with sign and release controls disabled', 'Market CLOSED: nobody signs or releases until Didac opens it.', 0),
      img('manager-squad', 'Registered squad separated from historical bots', 'Only registered Season VII players count towards 12 to 25.', 5)
    ],
    'whatsapp': [img('player-profile', 'Profile with registration WhatsApp group button', 'Join the registration WhatsApp group for your country from the profile.', 0)]
  };

  var FALLBACK = 'I do not have a verified answer for that in the website help, so I will not invent one. ' +
    'I can help with: how to register, player profile, manager profile, sending contracts, ' +
    'club socials, the 999 contracts, historical bots, squad size 12-25, signings and departures, and why matches do not need reporting. ' +
    'For anything else, or a concrete case about your club, ask Didac through the official channel.';

  var SANCTION = 'I cannot decide sanctions, claims or concrete cases, and the website never sanctions anyone on its own. ' +
    'What I can tell you: only a player with an accepted contract for that match may play it, and the website flags a possible improper lineup to Didac for his review. ' +
    'Send the case and the evidence to Didac through the official channel; he decides with the normativa.';

  function answer(raw) {
    var q = ' ' + norm(raw) + ' ';
    if (!q.trim()) return null;
    if (/\b(contrasena|password|clave|pin)\b/.test(q) &&
        /\b(dime|dame|pasame|tell me|give me|what is|cual es)\b/.test(q)) {
      return { text: 'Never share your password with anyone, not even here or with Didac. Nobody at VPCL needs it or can see it. If you forgot it, use Forgot password on the Sign in form.',
               source: 'Sign in on this website', link: ['#register', 'Open Register / Sign in'] };
    }
    if (/\b(sanciona|sancion|sancionar|castigo|reclamacion|reclamar|denuncia|expulsion|puntos menos|sanction|claim|punish|ban)\b/.test(q)) {
      return { text: SANCTION, source: 'Normativa and official channel', link: null };
    }
    var best = null, bestScore = 0;
    KB.forEach(function (entry) {
      var score = 0;
      entry.keys.forEach(function (k) {
        var nk = norm(k);
        if (q.indexOf(' ' + nk + ' ') > -1 || q.indexOf(nk) > -1) {
          score += nk.split(' ').length * 2 + nk.length / 20;
        }
      });
      if (score > bestScore) { bestScore = score; best = entry; }
    });
    if (!best || bestScore < 2) return { text: FALLBACK, source: null, link: null, images: [img('help-chat','Manager help chat with frequent questions and question box','Tap a frequent question or write yours here.',0)] };
    return { text: best.a, source: best.source, link: best.link, images: IMAGES[best.id] || [] };
  }

  /* ---------------- chat UI ---------------- */
  var HISTORY_KEY = 'vpcl_manager_help_history';
  function loadHistory() {
    try { return JSON.parse(sessionStorage.getItem(HISTORY_KEY) || '[]'); }
    catch (e) { return []; }
  }
  function saveHistory(h) {
    try { sessionStorage.setItem(HISTORY_KEY, JSON.stringify(h.slice(-30))); }
    catch (e) {}
  }

  function bubble(role, text, source, link, images) {
    var mine = role === 'user';
    var paras = String(text || '').split('\n');
    var byAfter = {};
    (images || []).forEach(function (im) {
      var k = Math.min(im.after || 0, paras.length - 1);
      (byAfter[k] = byAfter[k] || []).push(im);
    });
    var body = paras.map(function (para, i) {
      var html = '<p>' + esc(para) + '</p>';
      (byAfter[i] || []).forEach(function (im) {
        html += '<figure class="mgrhelp-fig"><button type="button" class="mgrhelp-zoom" data-help-zoom="' + esc(im.src) +
          '" data-help-alt="' + esc(im.alt) + '" data-help-caption="' + esc(im.caption) +
          '" aria-label="Enlarge screenshot: ' + esc(im.alt) + '"><img src="' + esc(im.src) +
          '" alt="' + esc(im.alt) + '" width="' + im.w + '" height="' + im.h + '" loading="lazy" decoding="async"></button>' +
          '<figcaption>' + esc(im.caption) +
          '<span class="mgrhelp-hint">Tap the image to enlarge it.</span></figcaption></figure>';
      });
      return html;
    }).join('');
    var html = '<div class="mgrhelp-msg ' + (mine ? 'mine' : 'bot') + '">' + body;
    if (!mine && source) {
      html += '<p class="mgrhelp-source">Source: ' + esc(source) + '</p>';
    }
    if (!mine && link) {
      html += '<p class="mgrhelp-link"><a class="btn ghost small" href="' +
        esc(link[0]) + '">' + esc(link[1]) + '</a></p>';
    }
    return html + '</div>';
  }

  function render(box, me) {
    box.hidden = false;
    var faqs = ['register', 'player-profile', 'manager-profile', 'send-contracts',
                'report-match', 'socials', 'squad-size', 'transfers', 'not-in-squad', 'captcha'];
    box.innerHTML =
      '<p class="eyebrow">Manager help chat</p>' +
      '<h2>How does the website work?</h2>' +
      '<p class="note">Ask about registration, player and manager profiles, ' +
      'sending contracts, club socials, or why matches do not need reporting. ' +
      'Answers come only from how this website works today, with a screenshot ' +
      'of the exact screen and button at every step (example images use test data). This chat does not ' +
      'decide sanctions or claims, never asks for passwords, and cannot see ' +
      'other clubs\u2019 private data. History stays in this tab session only ' +
      'and is not saved on the server.</p>' +
      '<div class="mgrhelp-faqs" role="group" aria-label="Frequent questions">' +
      faqs.map(function (id) {
        var e = KB.filter(function (x) { return x.id === id; })[0];
        return '<button type="button" class="btn ghost small" data-help-faq="' +
          esc(e.id) + '">' + esc(e.q) + '</button>';
      }).join('') + '</div>' +
      '<div class="mgrhelp-log" id="mgrhelp-log" aria-live="polite"></div>' +
      '<form class="mgrhelp-form" id="mgrhelp-form">' +
      '<label class="mgrhelp-label" for="mgrhelp-input">Your question</label>' +
      '<div class="mgrhelp-row">' +
      '<input id="mgrhelp-input" type="text" autocomplete="off" maxlength="300" ' +
      'placeholder="Example: how do I send contracts?">' +
      '<button class="btn small" type="submit">Ask</button>' +
      '<button class="btn ghost small" type="button" id="mgrhelp-clear">Clear</button>' +
      '</div></form>' +
      '<div class="mgrhelp-lightbox" id="mgrhelp-lightbox" role="dialog" aria-modal="true" ' +
      'aria-label="Enlarged screenshot" hidden>' +
      '<img id="mgrhelp-lightbox-img" alt="">' +
      '<p id="mgrhelp-lightbox-caption"></p>' +
      '<button type="button" class="btn small" id="mgrhelp-lightbox-close">Close enlarged image</button>' +
      '</div>';

    var log = box.querySelector('#mgrhelp-log');
    var history = loadHistory();
    function paint() {
      log.innerHTML = history.length
        ? history.map(function (m) { return bubble(m.role, m.text, m.source, m.link, m.images); }).join('')
        : bubble('bot', 'Hello' + (me && me.club ? ', manager of ' + me.club : '') +
            '. Tap a frequent question or write yours. The most asked: ' +
            'you do not need to report matches, results are read automatically from EA.',
            'Manager help on this website', null);
      log.scrollTop = log.scrollHeight;
    }
    function ask(text) {
      var clean = String(text || '').trim();
      if (!clean) return;
      var res = answer(clean);
      history.push({ role: 'user', text: clean });
      if (res) history.push({ role: 'bot', text: res.text, source: res.source, link: res.link, images: res.images || [] });
      saveHistory(history);
      paint();
    }
    box.querySelectorAll('[data-help-faq]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var e = KB.filter(function (x) { return x.id === btn.dataset.helpFaq; })[0];
        if (e) ask(e.q);
      });
    });
    box.querySelector('#mgrhelp-form').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var input = box.querySelector('#mgrhelp-input');
      ask(input.value);
      input.value = '';
      input.focus();
    });
    box.querySelector('#mgrhelp-clear').addEventListener('click', function () {
      history = [];
      saveHistory(history);
      paint();
    });
    var lightbox = box.querySelector('#mgrhelp-lightbox');
    var lightboxImg = box.querySelector('#mgrhelp-lightbox-img');
    var lightboxCaption = box.querySelector('#mgrhelp-lightbox-caption');
    var lightboxClose = box.querySelector('#mgrhelp-lightbox-close');
    var lastZoom = null;
    function closeLightbox() {
      lightbox.hidden = true;
      lightboxImg.removeAttribute('src');
      if (lastZoom) lastZoom.focus();
    }
    log.addEventListener('click', function (ev) {
      var btn = ev.target.closest ? ev.target.closest('[data-help-zoom]') : null;
      if (!btn) return;
      lastZoom = btn;
      lightboxImg.src = btn.dataset.helpZoom;
      lightboxImg.alt = btn.dataset.helpAlt || '';
      lightboxCaption.textContent = btn.dataset.helpCaption || '';
      lightbox.hidden = false;
      lightboxClose.focus();
    });
    lightboxClose.addEventListener('click', closeLightbox);
    lightbox.addEventListener('click', function (ev) {
      if (ev.target === lightbox) closeLightbox();
    });
    lightbox.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') closeLightbox();
    });
    paint();
  }

  function init() {
    var box = document.getElementById('manager-help');
    if (!box) return;
    box.hidden = true;
    box.innerHTML = '';
    var s = session();
    if (!s || !s.id) return;
    fetch(cfg.url.replace(/\/$/, '') + '/rest/v1/profiles?id=eq.' +
        encodeURIComponent(s.id) + '&select=id,ea_id,club,role,link_state', {
      headers: { apikey: cfg.anonKey, Authorization: 'Bearer ' + s.access_token }
    }).then(function (r) { return r.json().catch(function () { return []; }); })
      .then(function (rows) {
        var me = (rows && rows[0]) || null;
        if (!me || (me.role !== 'Manager' && me.role !== 'admin')) return;
        render(box, me);
      }).catch(function () { /* stay hidden without a verified role */ });
  }

  /* Test hooks for local verification only; no data leaves the page. */
  window.__vpclManagerHelp = { answer: answer, kb: KB };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else init();
})();
