"use server";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { isDemoMode, siteUrl } from "@/lib/env";
import { readDb, updateDb } from "@/lib/demo-store";
import { clearDemoSession, setDemoSession } from "@/lib/demo-session";
import { recordLogin } from "@/lib/activity";
import { deliverLoginCode } from "@/lib/email";
import { issueChallenge, setDemoCode } from "@/lib/two-factor";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types";
import { safeAuthNext } from "@/lib/auth-redirect";
import { beginRecovery, clearRecoveryState, hasRecoveryGrant } from "@/lib/recovery-session";

function emailOf(value: FormDataEntryValue | null): string {
  return String(value ?? "").trim().toLowerCase();
}

export async function loginAction(formData: FormData): Promise<void> {
  const email = emailOf(formData.get("email"));
  const password = String(formData.get("password") ?? "");
  const next = safeAuthNext(formData.get("next"));
  const demoQuick = formData.get("demo") === "1";

  if (!email || !password) {
    redirect(`/acceder?error=Completa%20correo%20y%20contrase%C3%B1a&next=${encodeURIComponent(next)}`);
  }

  if (isDemoMode()) {
    const db = await readDb();
    const user = db.users.find(
      (item) => item.email.toLowerCase() === email && item.password === password,
    );
    if (!user) {
      redirect(`/acceder?error=Correo%20o%20contrase%C3%B1a%20incorrectos&next=${encodeURIComponent(next)}`);
    }
    if (user.suspended) {
      redirect("/suspendido");
    }
    if (user.twoFactorEnabled) {
      const { code } = await issueChallenge({
        uid: user.id,
        email: user.email,
        name: user.fullName,
        next,
      });
      const delivery = await deliverLoginCode(user.email, user.fullName, code);
      await setDemoCode(delivery.delivered ? null : code);
      redirect("/acceder/codigo");
    }
    await recordLogin(user.id, demoQuick ? "demo" : "password");
    await setDemoSession(user.id);
    redirect(next);
  }

  await clearRecoveryState();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    redirect(`/acceder?error=No%20se%20pudo%20iniciar%20sesi%C3%B3n.%20Revisa%20tus%20datos%20o%20confirma%20tu%20correo.&next=${encodeURIComponent(next)}`);
  }
  redirect(next);
}

export async function registerAction(formData: FormData): Promise<void> {
  const fullName = String(formData.get("fullName") ?? "").trim();
  const email = emailOf(formData.get("email"));
  const password = String(formData.get("password") ?? "");
  const accepted = formData.get("accepted") === "on";

  if (fullName.length < 2) {
    redirect("/registro?error=Escribe%20tu%20nombre");
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    redirect("/registro?error=Correo%20no%20v%C3%A1lido");
  }
  if (password.length < 8) {
    redirect("/registro?error=La%20contrase%C3%B1a%20necesita%208%20caracteres%20como%20m%C3%ADnimo");
  }
  if (!accepted) {
    redirect("/registro?error=Acepta%20las%20condiciones%20para%20continuar");
  }

  if (isDemoMode()) {
    const id = randomUUID();
    await updateDb((db) => {
      if (db.users.some((user) => user.email.toLowerCase() === email)) {
        throw new Error("Ese correo ya tiene cuenta.");
      }
      const profile: Profile = {
        id,
        email,
        fullName,
        role: "player",
        avatarUrl: null,
        heightCm: null,
        level: "Principiante",
        goal: "Mejorar mi salto",
        proUntil: null,
        suspended: false,
        createdAt: new Date().toISOString(),
      };
      db.users.push({ ...profile, password });
    }).catch(() => {
      redirect("/registro?error=Ese%20correo%20ya%20tiene%20cuenta");
    });
    await recordLogin(id, "registro");
    await setDemoSession(id);
    redirect("/app?bienvenida=1");
  }

  await clearRecoveryState();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${siteUrl()}/auth/callback?next=/app`,
      data: { full_name: fullName },
    },
  });
  if (error) {
    redirect(`/registro?error=${encodeURIComponent(error.message)}`);
  }
  if (data.session) {
    redirect("/app?bienvenida=1");
  }
  redirect("/acceder?mensaje=revisa-correo");
}

export async function logoutAction(): Promise<void> {
  await clearRecoveryState();
  if (isDemoMode()) {
    await clearDemoSession();
    redirect("/");
  }
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signOut({ scope: "local" });
  if (error) redirect("/app/ajustes?error=No%20se%20pudo%20cerrar%20la%20sesi%C3%B3n.%20Vuelve%20a%20intentarlo.");
  revalidatePath("/", "layout");
  redirect("/");
}

export async function recoverPasswordAction(formData: FormData): Promise<void> {
  const email = emailOf(formData.get("email"));
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) redirect("/recuperar?error=Introduce%20un%20correo%20v%C3%A1lido");
  if (isDemoMode()) redirect("/recuperar?mensaje=En%20modo%20demo%20usa%20las%20cuentas%20de%20prueba");

  if (!await beginRecovery(email)) redirect("/recuperar?error=La%20recuperaci%C3%B3n%20no%20est%C3%A1%20disponible");
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${siteUrl()}/auth/callback?next=/restablecer`,
  });
  if (error) {
    await clearRecoveryState();
    if (error.status === 429) redirect("/recuperar?error=Demasiadas%20solicitudes.%20Espera%20antes%20de%20volver%20a%20intentarlo.");
    redirect("/recuperar?error=No%20se%20pudo%20procesar%20la%20solicitud.%20Int%C3%A9ntalo%20m%C3%A1s%20tarde.");
  }
  redirect("/recuperar?mensaje=Si%20existe%20una%20cuenta%2C%20recibir%C3%A1s%20un%20enlace.%20%C3%81brelo%20en%20este%20mismo%20navegador.");
}

export async function resetRecoveredPasswordAction(formData: FormData): Promise<void> {
  if (isDemoMode()) redirect("/recuperar");
  const password = String(formData.get("newPassword") ?? "");
  const confirmation = String(formData.get("confirmPassword") ?? "");
  const supabase = await createSupabaseServerClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  const { data: { session } } = await supabase.auth.getSession();
  if (userError || !user || !session || session.user.id !== user.id || !await hasRecoveryGrant(session)) {
    await clearRecoveryState();
    redirect("/recuperar?error=El%20enlace%20ha%20caducado.%20Solicita%20otro.");
  }
  if (password.length < 8 || password !== confirmation) redirect("/restablecer?error=Introduce%20dos%20contrase%C3%B1as%20iguales%20de%20al%20menos%208%20caracteres.");
  const { error } = await supabase.auth.updateUser({ password });
  if (error) redirect("/restablecer?error=No%20se%20pudo%20guardar.%20Revisa%20los%20requisitos%20de%20contrase%C3%B1a.");
  await clearRecoveryState();
  const { error: signOutError } = await supabase.auth.signOut({ scope: "global" });
  if (signOutError) await supabase.auth.signOut({ scope: "local" });
  revalidatePath("/", "layout");
  redirect("/acceder?mensaje=password-restablecida");
}
