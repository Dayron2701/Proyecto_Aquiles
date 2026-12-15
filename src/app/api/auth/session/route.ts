import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export async function GET() {
  const headers = { "Cache-Control": "private, no-store, max-age=0", "Vary": "Cookie" };
  try {
    const user = await getCurrentUser();
    return NextResponse.json({ id: user && !user.suspended ? user.id : null }, { headers });
  } catch {
    return NextResponse.json({ unavailable: true }, { status: 503, headers });
  }
}
