import { NextResponse, type NextRequest } from "next/server";
import { errorResponse, requireApiViewer } from "@/lib/api";
import { getBackend } from "@/lib/data";
import { optimizeImage, MAX_UPLOAD_BYTES } from "@/lib/data/images";

/** Uploads a recipe photo: optimizes it (resize, rotate, strip metadata, WebP) and stores it. */
export async function POST(request: NextRequest) {
  const viewer = await requireApiViewer(request);
  if (viewer instanceof NextResponse) return viewer;
  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json({ error: "לא נבחרה תמונה" }, { status: 400 });
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json({ error: "התמונה גדולה מדי (עד 15MB)" }, { status: 413 });
    }
    const optimized = await optimizeImage(Buffer.from(await file.arrayBuffer()));
    const url = await getBackend().images.save(optimized, "image/webp");
    return NextResponse.json({ url });
  } catch (e) {
    return errorResponse(e, "העלאת התמונה נכשלה. נסו שוב");
  }
}
