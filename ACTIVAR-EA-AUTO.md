# Activar partidos automáticos EA (directo, sin otra web)

Fuente única: EA `https://proclubs.ea.com/api/fc/clubs/matches`
(`platform=common-gen5`, `clubIds=<EA club ID>`, `matchType=friendlyMatch`,
`maxResultCount=10`). Devuelve matchId, timestamp, ambos clubes, marcador y
stats completas por jugador. EA solo guarda los últimos 10 por tipo: hay que
sincronizar durante/después de la ventana 22:00–23:00 y guardar cada partido.

## Pasos en Supabase (proyecto vpcl, una sola vez)

1. SQL Editor: ejecutar `supabase/ea-auto-matches-2026-12-24.sql`.
   Crea fixtures/resultados/stats/runs con RLS (lectura pública, escritura
   solo admin) y el fixture de ejemplo Doom Reapers vs Golden Lions FC
   18/01/2027 22:20 (IDs EA 41941 / 30833). No crea ningún resultado.
2. Edge Functions: crear `ea-sync` con `supabase/functions/ea-sync/index.ts`
   y `_shared/ea-core.js`. Secrets automáticos de Supabase:
   `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.
   No pegar la service key en la web ni en GitHub.
3. Cron cada 5 minutos (la función no hace nada fuera de 21:55–23:35
   Europe/Madrid). Con pg_cron + pg_net, guardando la service key en Vault:

```sql
select cron.schedule('vpcl-ea-sync', '*/5 * * * *', $$
  select net.http_post(
    url := 'https://zlekvukjmjuxslxpacio.supabase.co/functions/v1/ea-sync',
    headers := jsonb_build_object(
      'Content-Type','application/json',
      'Authorization','Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name='service_role_key')),
    body := '{}'::jsonb);
$$);
```

## Cómo funciona cada noche

- Admin crea fixtures (club local/visitante, EA club IDs, hora Madrid,
  división, jornada). El panel autorrellena el EA club ID desde las
  plantillas ya verificadas cuando el nombre coincide.
- 21:55–23:35: sync cada 5 min. Solo consulta clubes con fixture en
  ventana, secuencial con pausa. Si EA responde 403/429, para la pasada,
  lo registra en `vpcl_ea_sync_runs` y reintenta en el siguiente tick.
- Empareja solo si los dos EA club IDs son exactamente los del fixture y el
  timestamp EA cae entre 20 min antes y 100 min después del inicio.
- Guarda resultado + todas las stats por jugador + JSON crudo de EA.
- Corrección admin: marcador/estado/nota en el panel. Gana siempre a EA;
  la sincronización nunca sobrescribe `override_*` ni `manual_locked`.

## Límites honestos

- API EA no documentada: puede cambiar o bloquear servidores (403 visto
  desde esta máquina el 24/12/2026; la misma URL sí devolvió JSON con
  matchId/rivales/stats al leerla como página). Por eso hay log de runs y
  botón "Sync EA now" en admin: si EA bloquea el servidor, se ve el error,
  no se inventa el resultado.
- Partidos VPCL = amistosos de club (`friendlyMatch`) por defecto; si una
  competición se juega en otro modo, cambiar el tipo en el fixture.
- Club IDs cambian cada juego anual: reverificar al cambiar de EA FC.

## Prueba en Temporada VII (decisión Didac, 2026-12-26)

La prueba de partido real del reporte automático EA se hará durante la Temporada VII, junto a EAFC Stats, comparando ambos. No preparar amistoso previo. Pendiente de temporada, no fallo.

Si la Temporada VII va bien, la Temporada VIII se usará ya solo con la web de VPCL (decisión Didac, 2026-12-26).
