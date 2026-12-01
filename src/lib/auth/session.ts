import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection, type NextRequest } from "next/server";
import type { Viewer } from "@/lib/domain/types";
import { getBackend } from "@/lib/data";
import { AccountService, SESSION_DAYS } from "@/lib/services/accounts";
import { RecipeService } from "@/lib/services/recipes";

/** Name of the httpOnly cookie holding the session token. The proxy only checks that it exists. */
export const SESSION_COOKIE = "rb_session";

export function accounts(): AccountService {
  return new AccountService(getBackend().repo);
}

/** The signed-in user for this request (memoized per request), or null. */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  await connection(); // always request-time: never prerender anything user-specific
  return accounts().viewerForToken((await cookies()).get(SESSION_COOKIE)?.value);
});

/** For pages and actions: the signed-in user, or a redirect to the login page. */
export async function requireViewer(): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer) redirect("/login");
  return viewer;
}

/** The recipe service acting as the signed-in user. */
export async function getService(): Promise<RecipeService> {
  return new RecipeService(getBackend().repo, await requireViewer());
}

/** For route handlers, which read cookies from the request. */
export async function viewerFromRequest(request: NextRequest): Promise<Viewer | null> {
  return accounts().viewerForToken(request.cookies.get(SESSION_COOKIE)?.value);
}

export async function setSessionCookie(token: string) {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

export async function endCurrentSession() {
  const jar = await cookies();
  await accounts().endSession(jar.get(SESSION_COOKIE)?.value);
  jar.delete(SESSION_COOKIE);
}
