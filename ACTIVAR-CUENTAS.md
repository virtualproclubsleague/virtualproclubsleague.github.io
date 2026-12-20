# Activar cuentas VPCL (cuenta de Didac, con GitHub)

GitHub Pages es estático: no puede guardar cuentas ni contraseñas entre
dispositivos. El backend preparado es Supabase (gratis), a nombre de Didac.
Muse no registra cuentas a su nombre ni usa credenciales inventadas: el
proyecto tiene que crearlo Didac con su propia cuenta. Sin esto, la web guarda
la cuenta solo en el dispositivo del jugador y el panel admin queda oculto.

## El clic que tiene que hacer Didac

1. Entra en https://supabase.com y pulsa **Start your project** /
   **Continue with GitHub**, iniciando sesión con la cuenta de GitHub
   **vpcl-official** (la misma del repo de la web). Supabase permite crear la
   cuenta con GitHub; no hace falta inventar otro usuario ni contraseña.
2. Crea la organización si la pide y pulsa **New project**: nombre `vpcl`,
   contraseña de base de datos generada por Supabase (guárdala tú, no la
   pases por chat), región europea y plan gratuito.
3. Cuando el proyecto esté listo, pasa a Muse solo estos dos datos públicos:
   **Project URL** y **anon / publishable key** (Project Settings → API).
   Nunca pases la `service_role` key ni la contraseña de la base de datos.

## Lo que hace Muse después, sin más clics tuyos

4. Rellena `window.VPCL_SUPABASE` en `index.html` con esa URL + anon key y
   publica. La anon key es pública; la seguridad la ponen las políticas RLS
   de `supabase/schema.sql`.
5. Tú te registras en la web con tu email de admin y Muse te indica la línea
   de `supabase/schema.sql` para darte rol `admin` en el SQL Editor (o la
   ejecutas tú en 10 segundos). Desde entonces el panel admin solo se abre
   con tu sesión verificada en el servidor.
6. Authentication → Providers → Email: decide si pides confirmar email.
   La web ya crea el perfil con su VPCL ID al primer inicio de sesión tras
   confirmar, así que no se pierde la solicitud.

EA: no hay API oficial de EA para verificar propiedad de una EA ID. La web
consulta los datos públicos de EA Clubs (club y plantilla/estadísticas si EA
deja leerlos desde el navegador); si EA bloquea, queda "pending verification"
y la aprobación final es manual del admin. No se inventan estadísticas.
