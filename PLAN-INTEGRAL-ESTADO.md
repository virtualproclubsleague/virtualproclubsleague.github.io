# Plan integral — estado 2026-12-27
Hecho en código: CSP parcial (object/base/form), monitor EA Sync admin,
exportación CSV resultados, SQL hardening (audit log, sync_state,
retención 180/90d, índice cierre convocatorias), workflow backup diario.
Ya existía: cierre convocatorias 30m en BD (triggers), Turnstile, RLS,
resultado manual gana a EA, analítica sin cookies con rechazo.
Pendiente Didac/externo: ejecutar SQL hardening en Supabase, secret
SUPABASE_DB_URL para backup, 2FA GitHub/Supabase/Cloudflare/correo/redes,
entorno pruebas Supabase aparte, og:image PNG (binario, subir por GitHub),
normativa v2.2 (Didac), dominio propio (aparcado por Didac).
