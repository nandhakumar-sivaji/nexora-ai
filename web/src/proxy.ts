import { NextResponse, type NextRequest } from "next/server";
import { readRefreshToken } from "@/lib/session";

/**
 * Sends logged-out visitors to the login page and remembers where they were going.
 * This is a convenience only: the API checks the session and permissions on every request.
 *
 * It only reads the session cookie. The auth() wrapper of Auth.js also writes it again on
 * every response, so a request that overlaps with signing out could bring the cookie back.
 */
export async function proxy(request: NextRequest) {
  if (await readRefreshToken(request.headers)) return NextResponse.next();
  const login = new URL("/login", request.nextUrl.origin);
  login.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: [
    "/overview/:path*",
    "/customers/:path*",
    "/projects/:path*",
    "/commitments/:path*",
    "/documents/:path*",
    "/notifications/:path*",
    "/team/:path*",
    "/settings/:path*",
    "/onboarding/:path*",
  ],
};
