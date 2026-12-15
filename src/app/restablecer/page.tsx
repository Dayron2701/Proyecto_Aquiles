import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth-shell";
import { resetRecoveredPasswordAction } from "@/app/actions/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { hasRecoveryGrant } from "@/lib/recovery-session";
import { isDemoMode } from "@/lib/env";

export const dynamic = "force-dynamic";
export const metadata = { title: "Restablecer contraseña" };

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (isDemoMode()) redirect("/recuperar");
  const supabase = await createSupabaseServerClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  const { data: { session } } = await supabase.auth.getSession();
  if (error || !user || !session || session.user.id !== user.id || !await hasRecoveryGrant(session)) {
    redirect("/recuperar?error=El%20enlace%20ha%20caducado.%20Solicita%20otro.");
  }
  const params = await searchParams;
  return (
    <AuthShell title="Elige tu nueva contraseña." subtitle="Recuperación segura">
      <p className="small muted">El enlace de recuperación es válido. Elige una contraseña nueva y confírmala. Después vuelve a iniciar sesión.</p>
      {params.error && <div className="form-error" role="alert">{params.error}</div>}
      <form action={resetRecoveredPasswordAction} className="form-grid">
        <label className="field"><span>Nueva contraseña</span><input type="password" name="newPassword" autoComplete="new-password" minLength={8} required /></label>
        <label className="field"><span>Repite la nueva contraseña</span><input type="password" name="confirmPassword" autoComplete="new-password" minLength={8} required /></label>
        <button type="submit" className="btn btn-primary btn-lg btn-block">Guardar nueva contraseña</button>
      </form>
      <p className="auth-switch"><Link href="/recuperar">Solicitar otro enlace</Link></p>
    </AuthShell>
  );
}
