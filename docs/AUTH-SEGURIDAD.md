# Autenticación de Aquiles
Aquiles mantiene su proyecto Supabase y las cuentas actuales. No se migran usuarios ni datos de DAYKRON.

## Configuración
- Mantener `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` y `SUPABASE_SERVICE_ROLE_KEY` del proyecto Aquiles en Vercel. La última es solo de servidor. Vercel en producción no permite el modo demo, aunque falten variables.
- `NEXT_PUBLIC_SITE_URL`: https://aquiles-eight.vercel.app. En Supabase, configurar Site URL y permitir `https://aquiles-eight.vercel.app/auth/callback` como Redirect URL. Comprobar que se conserva la query `next` en los enlaces de confirmación y recuperación.
- Opcional: `AQUILES_RECOVERY_SECRET` (secreto aleatorio de servidor de al menos 32 bytes). Si no existe se deriva la firma mediante la clave de servidor existente. Nunca ponerlo en variables NEXT_PUBLIC.
- Mantener confirmación de correo habilitada y mínimo 8 caracteres. La protección de contraseñas filtradas depende del plan de Supabase. No activar requisitos adicionales sin probar recuperación y OAuth.
- La recuperación utiliza PKCE: solicitar y abrir el correo en el mismo navegador. El formulario independiente requiere el intercambio de código y una autorización temporal firmada vinculada a la sesión. No requiere cambiar la plantilla de correo. Si el enlace caduca o se abre en otro navegador, solicitar uno nuevo.

## Pruebas antes de publicar
1. Registro y correo de confirmación; iniciar sesión con un usuario de Aquiles.
2. En Ajustes, cambiar contraseña: rechazar actual incorrecta y confirmación distinta; aceptar actual válida y dos nuevas iguales. Verificar inicio de sesión.
3. Desde Recuperar, recibir el correo, abrirlo en el mismo navegador, comprobar que aparece solo el formulario de restablecimiento. Guardar; debe volver a Acceso. Recargar y reabrir el enlace gastado: no debe permitir otro cambio. El acceso directo a /restablecer sin autorización no muestra el formulario.
4. Dos pestañas: cierre de sesión en una, luego comprobar que la otra no revela la cuenta anterior. Iniciar sesión con otra cuenta, probar cambio de pestaña y botón Atrás.
5. Confirmar que perfil propio y administración (con un admin legítimo) siguen funcionando. No probar con credenciales personales compartidas en el chat.
6. Comprobar cabeceras sin bloquear vídeo ni login de Google. CSP parcial restringe marcos, objetos y base URI; no aplica una CSP estricta de scripts todavía.

## Base de datos
La migración 20261215204348 se aplicó al proyecto Aquiles. El SQL exacto está archivado en docs/sql, porque presupone las tablas, el trigger y las columnas adicionales que ya existen en el proyecto activo; no se ejecuta automáticamente en una base nueva. Verificar el esquema y los privilegios antes de reutilizarlo. Conserva RLS y limita updates directos de perfiles a datos editables. La administración sigue usando su clave de servidor. Revisar los avisos restantes de Supabase: funciones is_admin y consume_ai_quota son llamadas intencionadas y requieren auditoría separada; la contraseña filtrada requiere plan compatible.
