# Plan integral — estado 2026-12-27
Hecho: CSP, monitor EA Sync, CSV, OG PNG vivo, pestañas OK, JS OK.
EA Sync: partido incompleto se reintenta (sync_state incomplete→complete,
tolerante si SQL aún no ejecutado). Copia local web 2026-12-27 en
~/workspace/vpcl-backups/ (código, no BD).
Pendiente Didac/externo: ejecutar hardening SQL en Supabase (sin sesión
desde aquí), secret SUPABASE_DB_URL + workflow backup (GitHub rechazó
workflows), redesplegar Edge Function ea-sync tras SQL, 2FA, entorno
pruebas Supabase aparte, prueba móvil login/captcha/traductor,
normativa v2.2 (Didac), dominio propio aparcado.
