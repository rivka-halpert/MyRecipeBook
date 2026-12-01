import { NextResponse, type NextRequest } from "next/server";

// Must match SESSION_COOKIE in lib/auth/session.ts (not imported: the proxy stays free of server modules).
const SESSION_COOKIE = "rb_session";

/**
 * Sends visitors without a session cookie to the login page. This is only a fast first check:
 * every page, action and API route validates the session against the database itself.
 */
export function proxy(request: NextRequest) {
  if (request.cookies.has(SESSION_COOKIE)) return NextResponse.next();
  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  const next = request.nextUrl.pathname + request.nextUrl.search;
  if (next !== "/") url.searchParams.set("next", next);
  return NextResponse.redirect(url);
}

export const config = {
  // API routes check the session themselves (so large uploads are not buffered by the proxy).
  matcher: ["/((?!api/|login|register|_next/static|_next/image|favicon.ico|icon|apple-icon|manifest).*)"],
};
