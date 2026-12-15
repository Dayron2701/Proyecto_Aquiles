import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { safeAuthNext } from "@/lib/auth-redirect";
import { clearRecoveryState, completeRecoveryExchange } from "@/lib/recovery-session";
import { siteUrl } from "@/lib/env";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const origin = siteUrl();
  const code = searchParams.get("code");
  const requested = searchParams.get("next");
  const recovery = requested === "/restablecer";
  const fail = recovery ? "/recuperar?error=Enlace%20inv%C3%A1lido%20o%20caducado.%20Pide%20uno%20nuevo." : "/acceder?error=Enlace%20no%20v%C3%A1lido";
  const go = (path: string) => {
    const response = NextResponse.redirect(new URL(path, origin));
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  };
  if (!code) return go(fail);

  const supabase = await createSupabaseServerClient();
  const flowId = searchParams.get("sb_flow_id");
  const { data, error } = await supabase.auth.exchangeCodeForSession(code, flowId ? { flowId } : undefined);
  if (error || !data.session) return go(fail);
  if (recovery) {
    // The PKCE exchange must succeed and match the signed, browser-bound recovery request.
    const redirectType = (data as { redirectType?: string | null }).redirectType;
    if ((redirectType && redirectType.toLowerCase() !== "recovery" && redirectType !== "PASSWORD_RECOVERY") ||
        !await completeRecoveryExchange(data.session)) {
      await clearRecoveryState();
      await supabase.auth.signOut({ scope: "local" });
      return go(fail);
    }
    return go("/restablecer");
  }
  await clearRecoveryState();
  return go(safeAuthNext(requested));
}
