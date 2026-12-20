/* Player bot accounts (placeholders) seeded from EA Clubs Ratings, verified
   club by club against EAFC Stats. One entry per EA player:
   {botId:'VPCL-BOT-XXXXX', vpclId:'VPCL-XXXXXX', eaId:'exact gamertag',
    club:'EA club name', eaClubId:'41941', eaStats:{...} }
   Registering with that exact EA ID assigns this bot account to the player.
   The Supabase table player_placeholders is the server source of truth;
   this file is the local/offline seed. Do not invent entries. */
window.VPCL_PLAYER_BOTS=[];
