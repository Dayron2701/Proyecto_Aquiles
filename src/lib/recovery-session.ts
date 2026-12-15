import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import type { Session } from "@supabase/supabase-js";

const PENDING = "aq_recovery_pending";
const GRANT = "aq_recovery_grant";
type Proof = { kind: "pending" | "grant"; subject: string; expires: number };

function secret(): string | undefined {
  // A server-only secret; never use a public/publishable key or a hard-coded default.
  return process.env.AQUILES_RECOVERY_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
}
function hash(value: string): string {
  return createHash("sha256").update(value).digest("base64url");
}
function signature(payload: string, key: string): Buffer {
  return createHmac("sha256", key).update("aquiles-recovery-v1:" + payload).digest();
}
async function writeProof(name: string, kind: Proof["kind"], subject: string, seconds: number): Promise<boolean> {
  const key = secret();
  if (!key) return false;
  const payload = Buffer.from(JSON.stringify({ kind, subject, expires: Date.now() + seconds * 1000 })).toString("base64url");
  (await cookies()).set(name, payload + "." + signature(payload, key).toString("base64url"), {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: seconds,
  });
  return true;
}
async function validProof(name: string, kind: Proof["kind"], subject: string): Promise<boolean> {
  const key = secret();
  const raw = (await cookies()).get(name)?.value;
  if (!key || !raw || raw.length > 1024) return false;
  try {
    const [payload, sig, extra] = raw.split(".");
    if (!payload || !sig || extra) return false;
    const candidate = Buffer.from(sig, "base64url");
    const expected = signature(payload, key);
    if (candidate.length !== expected.length || !timingSafeEqual(candidate, expected)) return false;
    const p = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Proof;
    return p.kind === kind && p.subject === subject && Number.isFinite(p.expires) && p.expires > Date.now();
  } catch { return false; }
}
function sessionSubject(session: Session): string | null {
  try {
    // The session is obtained after a verified Supabase auth operation; its session_id
    // stays the same when the access token refreshes and changes on a subsequent login.
    const claims = JSON.parse(Buffer.from(session.access_token.split(".")[1], "base64url").toString("utf8"));
    return typeof claims.session_id === "string" && claims.session_id && claims.sub === session.user.id
      ? hash(session.user.id + ":" + claims.session_id) : null;
  } catch { return null; }
}
export async function beginRecovery(email: string): Promise<boolean> {
  await clearRecoveryState();
  return writeProof(PENDING, "pending", hash(email.trim().toLowerCase()), 3600);
}
export async function completeRecoveryExchange(session: Session): Promise<boolean> {
  const email = session.user.email;
  const subject = sessionSubject(session);
  if (!email || !subject || !session.user.email_confirmed_at ||
      !await validProof(PENDING, "pending", hash(email.trim().toLowerCase()))) return false;
  (await cookies()).delete(PENDING);
  return writeProof(GRANT, "grant", subject, 900);
}
export async function hasRecoveryGrant(session: Session): Promise<boolean> {
  const subject = sessionSubject(session);
  return subject !== null && await validProof(GRANT, "grant", subject);
}
export async function clearRecoveryState(): Promise<void> {
  const store = await cookies();
  store.delete(PENDING);
  store.delete(GRANT);
}
