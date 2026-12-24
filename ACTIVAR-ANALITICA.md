# Activar analítica propia VPCL

La web ya carga `analytics.js` (sin cookies, sin terceros, respeta Do Not
Track / Global Privacy Control). Falta crear la tabla en Supabase; hasta
entonces los envíos fallan en silencio y no se cuenta nada. No hay datos
históricos anteriores a la activación.

## Paso único (panel Supabase, proyecto `vpcl`)

1. Supabase → SQL Editor → pegar y ejecutar completo
   `supabase/analytics-2026-12-24.sql`.
2. Verificación:
   - `POST https://zlekvukjmjuxslxpacio.supabase.co/rest/v1/rpc/vpcl_traffic_report`
     con la publishable key pública y body `{"p_days":8}` debe devolver JSON
     con `last_24h`, `days`, `top_routes_7d`, `top_referrers_7d`,
     `devices_7d` (antes de activar devuelve 404).
   - Abrir https://virtualproclubsleague.github.io/ y repetir la llamada: debe
     contar al menos 1 pageview / 1 sesión.
   - La tabla `vpcl_pageviews` no es legible con la clave pública
     (solo inserción); solo se leen agregados por la función.

## Informe diario

Cron `vpcl-trafico-web-diario`, cada día 17:00 Europe/Madrid, owner
`goal:web-vpcl-en-github-pages`, entrega al chat WhatsApp de Didac.
Sesiones = sesiones de pestaña (aprox. visitas/personas), no personas
únicas exactas: sin cookies ni identificador persistente no se puede
saber si la misma persona vuelve otro día.
