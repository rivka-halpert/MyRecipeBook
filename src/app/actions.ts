"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getBackend } from "@/lib/data";
import { UserFacingError } from "@/lib/data/repository";
import { importRecipeFromUrl, type UrlImportResult } from "@/lib/data/url-import";
import { categoryInputSchema, loginSchema, recipeInputSchema, registerSchema } from "@/lib/domain/schemas";
import { accounts, endCurrentSession, getService, requireViewer, setSessionCookie } from "@/lib/auth/session";

export type ActionResult<T = void> = { ok: true; data: T } | { ok: false; error: string };

async function run<T>(fn: () => Promise<T>, fallback: string): Promise<ActionResult<T>> {
  try {
    const data = await fn();
    revalidatePath("/", "layout");
    return { ok: true, data };
  } catch (e) {
    if (e instanceof UserFacingError) return { ok: false, error: e.message };
    // redirect() / notFound() throw special errors that Next.js must handle itself.
    if (e && typeof e === "object" && "digest" in e) throw e;
    console.error(e);
    return { ok: false, error: fallback };
  }
}

function firstIssue(issues: { message: string }[]): string {
  return issues[0]?.message ?? "חלק מהשדות אינם תקינים";
}

/** Only allow redirects inside this app. */
function safeNext(next: FormDataEntryValue | null): string {
  const n = String(next ?? "/");
  return n.startsWith("/") && !n.startsWith("//") ? n : "/";
}

// ---------- recipes ----------

/** Reads a recipe page and returns data to pre-fill the form. Does not create a recipe. */
export async function importRecipeFromUrlAction(url: string): Promise<ActionResult<UrlImportResult>> {
  await requireViewer();
  if (typeof url !== "string" || !url.trim()) return { ok: false, error: "נא להדביק קישור למתכון" };
  try {
    return { ok: true, data: await importRecipeFromUrl(url, getBackend().images) };
  } catch (e) {
    if (e instanceof UserFacingError) return { ok: false, error: e.message };
    console.error(e);
    return { ok: false, error: "לא הצלחנו לקרוא את הדף. אפשר לנסות שוב או להעתיק ידנית" };
  }
}

export async function saveRecipeAction(id: string | null, values: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = recipeInputSchema.safeParse(values);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error.issues) };
  const input = parsed.data;
  const svc = await getService();
  const { images } = getBackend();
  return run(async () => {
    if (!id) return { id: (await svc.createRecipe(input)).id };
    const { previousImageUrl } = await svc.updateRecipe(id, input);
    // The photo was replaced or removed: clean up the old file.
    if (previousImageUrl && previousImageUrl !== input.imageUrl) await images.remove(previousImageUrl).catch(() => {});
    return { id };
  }, "שמירת המתכון נכשלה. הנתונים שהזנת עדיין בטופס, אפשר לנסות שוב");
}

export async function deleteRecipeAction(id: string): Promise<ActionResult> {
  const svc = await getService();
  const { images } = getBackend();
  return run(async () => {
    const { imageUrl } = await svc.deleteRecipe(id);
    if (imageUrl) await images.remove(imageUrl).catch(() => {});
    return undefined;
  }, "מחיקת המתכון נכשלה");
}

export async function toggleFavoriteAction(id: string, isFavorite: boolean): Promise<ActionResult> {
  const svc = await getService();
  return run(() => svc.setFavorite(id, isFavorite), "עדכון המועדפים נכשל");
}

/** Copies a recipe into "המתכונים שלי": duplicates one's own, or takes an editable copy of a general one. */
export async function copyToMineAction(id: string): Promise<ActionResult<{ id: string }>> {
  const svc = await getService();
  const { images } = getBackend();
  // Each recipe owns its photo file, so the copy gets its own (deleting one never breaks the other).
  return run(async () => ({ id: (await svc.copyToMine(id, (url) => images.copy(url))).id }), "ההעתקה נכשלה");
}

// ---------- categories ----------

export async function saveCategoryAction(
  id: string | null,
  values: unknown,
  shared = false,
): Promise<ActionResult<{ id: string }>> {
  const parsed = categoryInputSchema.safeParse(values);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error.issues) };
  const svc = await getService();
  return run(async () => {
    const c = id ? await svc.updateCategory(id, parsed.data) : await svc.createCategory(parsed.data, shared);
    return { id: c.id };
  }, "שמירת הקטגוריה נכשלה");
}

export async function deleteCategoryAction(id: string): Promise<ActionResult> {
  const svc = await getService();
  return run(() => svc.deleteCategory(id), "מחיקת הקטגוריה נכשלה");
}

export async function moveCategoryAction(id: string, direction: "up" | "down"): Promise<ActionResult> {
  const svc = await getService();
  return run(() => svc.moveCategory(id, direction), "שינוי הסדר נכשל");
}

// ---------- admin ----------

export async function activateAdminAction(code: string): Promise<ActionResult> {
  const viewer = await requireViewer();
  return run(() => accounts().activateAdmin(viewer.userId, String(code ?? "")), "הפעלת הרשאות המנהל נכשלה");
}

/** Form action (no result needed): drops this account's admin rights. */
export async function deactivateAdminAction(): Promise<void> {
  const viewer = await requireViewer();
  await accounts().deactivateAdmin(viewer.userId);
  revalidatePath("/", "layout");
}

// ---------- accounts ----------

export async function loginAction(_prev: string | null, formData: FormData): Promise<string | null> {
  const parsed = loginSchema.safeParse({ email: formData.get("email"), password: formData.get("password") });
  if (!parsed.success) return firstIssue(parsed.error.issues);
  try {
    const user = await accounts().login(parsed.data.email, parsed.data.password);
    await setSessionCookie(await accounts().startSession(user.id));
  } catch (e) {
    if (e instanceof UserFacingError) return e.message;
    console.error(e);
    return "הכניסה נכשלה. נסו שוב";
  }
  redirect(safeNext(formData.get("next")));
}

export async function registerAction(_prev: string | null, formData: FormData): Promise<string | null> {
  const parsed = registerSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
    signupCode: formData.get("signupCode") ?? undefined,
  });
  if (!parsed.success) return firstIssue(parsed.error.issues);
  try {
    const user = await accounts().register(parsed.data);
    await setSessionCookie(await accounts().startSession(user.id));
  } catch (e) {
    if (e instanceof UserFacingError) return e.message;
    console.error(e);
    return "פתיחת החשבון נכשלה. נסו שוב";
  }
  redirect("/");
}

export async function logoutAction(): Promise<void> {
  await endCurrentSession();
  redirect("/login");
}
