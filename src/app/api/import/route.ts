import { NextResponse, type NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { errorResponse, requireApiViewer } from "@/lib/api";
import { RecipeService } from "@/lib/services/recipes";
import { getBackend } from "@/lib/data";
import { importBackup } from "@/lib/data/backup";
import { backupSchema } from "@/lib/domain/schemas";

/** Restores recipes from a JSON backup. Existing recipes (same id) are skipped, never overwritten. */
export async function POST(request: NextRequest) {
  const viewer = await requireApiViewer(request);
  if (viewer instanceof NextResponse) return viewer;
  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "הקובץ אינו קובץ JSON תקין" }, { status: 400 });
  }
  const parsed = backupSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "הקובץ אינו גיבוי תקין של ספר המתכונים" }, { status: 400 });
  }
  try {
    const { repo, images } = getBackend();
    const result = await importBackup(new RecipeService(repo, viewer), images, parsed.data);
    revalidatePath("/", "layout");
    return NextResponse.json(result);
  } catch (e) {
    return errorResponse(e, "הייבוא נכשל");
  }
}
