import { NextResponse, type NextRequest } from "next/server";
import { requireApiViewer } from "@/lib/api";
import { getBackend } from "@/lib/data";

/** Serves images stored on the local disk (local mode only; Supabase serves its own URLs). */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/images/[name]">) {
  const viewer = await requireApiViewer(request);
  if (viewer instanceof NextResponse) return viewer;
  const { name } = await ctx.params;
  const { images } = getBackend();
  // No instanceof: dev bundles can hold different copies of the class.
  const data = images.read ? await images.read(name) : null;
  if (!data) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": "image/webp",
      // File names are random UUIDs and never reused, so they can be cached forever.
      "Cache-Control": "private, max-age=31536000, immutable",
    },
  });
}
