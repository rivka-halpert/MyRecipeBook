import { NextResponse, type NextRequest } from "next/server";
import type { Viewer } from "@/lib/domain/types";
import { viewerFromRequest } from "@/lib/auth/session";
import { UserFacingError } from "@/lib/data/repository";

/** The signed-in user, or a 401 response to return as-is. */
export async function requireApiViewer(request: NextRequest): Promise<Viewer | NextResponse> {
  const viewer = await viewerFromRequest(request);
  return viewer ?? NextResponse.json({ error: "נדרשת התחברות" }, { status: 401 });
}

export function errorResponse(e: unknown, fallback: string): NextResponse {
  if (e instanceof UserFacingError) return NextResponse.json({ error: e.message }, { status: 400 });
  console.error(e);
  return NextResponse.json({ error: fallback }, { status: 500 });
}
