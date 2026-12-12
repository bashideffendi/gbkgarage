import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

// Cek cepat berbasis cookie saja. Pemeriksaan sesungguhnya (sesi valid, peran, akun aktif)
// tetap dilakukan di server: layout admin, server action, dan route handler.
export function proxy(request: NextRequest) {
  if (getSessionCookie(request)) return NextResponse.next();
  const url = new URL("/masuk", request.url);
  url.searchParams.set("next", request.nextUrl.pathname);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/admin/:path*"],
};
