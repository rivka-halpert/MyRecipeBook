import { NextResponse, type NextRequest } from "next/server";
import { errorResponse, requireApiViewer } from "@/lib/api";
import { RecipeService } from "@/lib/services/recipes";
import { getBackend } from "@/lib/data";
import { exportBackup } from "@/lib/data/backup";

/** Downloads a complete JSON backup (images embedded). */
export async function GET(request: NextRequest) {
  const viewer = await requireApiViewer(request);
  if (viewer instanceof NextResponse) return viewer;
  try {
    const { repo, images } = getBackend();
    const backup = await exportBackup(new RecipeService(repo, viewer), images);
    const date = new Date().toISOString().slice(0, 10);
    return new Response(JSON.stringify(backup, null, 2), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="recipe-book-backup-${date}.json"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    return errorResponse(e, "יצירת הגיבוי נכשלה");
  }
}
