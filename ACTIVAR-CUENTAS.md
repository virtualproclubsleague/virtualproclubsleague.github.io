# Activar cuentas VPCL (1 vez, ~3 minutos, cuenta de Didac)

GitHub Pages es estático: no puede guardar cuentas ni contraseñas. Por eso el
backend es Supabase (gratis), a nombre de Didac. Sin esto, la web guarda la
cuenta solo en el dispositivo del jugador y el panel admin queda oculto.

1. Entra en https://supabase.com con tu cuenta y crea un proyecto (gratis).
2. SQL Editor → pega `supabase/schema.sql` → Run.
3. Project Settings → API: copia **Project URL** y **anon public key**
   (la anon key es pública; la seguridad la ponen las políticas RLS).
   Nunca copies la `service_role` key en la web.
4. En `index.html`, rellena al final:
   `window.VPCL_SUPABASE={url:"https://TU-PROYECTO.supabase.co",anonKey:"TU-ANON-KEY"};`
5. Regístrate en la web con tu email de admin y ejecuta en SQL Editor la
   línea comentada al final de `schema.sql` (te pone rol `admin`).
   Desde entonces el panel admin solo se abre con tu sesión.
6. Authentication → Providers → Email: decide si pides confirmar email.

EA: no hay API oficial de EA para verificar propiedad de una EA ID. La web
consulta los datos públicos de EA Clubs (club y plantilla/estadísticas si EA
deja leerlos desde el navegador); si EA bloquea, queda "pending verification"
y la aprobación final es manual del admin. No se inventan estadísticas.
