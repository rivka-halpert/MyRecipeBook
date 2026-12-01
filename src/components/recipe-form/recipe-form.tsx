"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Clock, Flame, Heart, Users } from "lucide-react";
import { recipeFormSchema, type RecipeFormOutput, type RecipeFormValues } from "@/lib/domain/schemas";
import type { Category, Recipe, Visibility } from "@/lib/domain/types";
import { VisibilityPicker } from "./visibility-picker";
import { saveRecipeAction } from "@/app/actions";
import { btn } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { CategoryPicker } from "./category-picker";
import { ImagePicker, shrinkImage, type ImageState } from "./image-picker";
import { IngredientsEditor, StepsEditor } from "./list-editors";
import { UrlImporter } from "./url-importer";
import type { UrlImportResult } from "@/lib/data/url-import";

function Section({ title, hint, children, id }: { title: string; hint?: string; children: ReactNode; id?: string }) {
  return (
    <section className="card p-5 sm:p-7" aria-labelledby={id}>
      <h2 id={id} className="text-xl font-bold sm:text-2xl">
        {title}
      </h2>
      {hint && <p className="hint mt-1">{hint}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}

function ErrorText({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p className="mt-1.5 text-sm font-semibold text-danger" role="alert">
      {message}
    </p>
  );
}

async function uploadImage(file: File): Promise<string> {
  const body = new FormData();
  body.append("file", await shrinkImage(file), file.name || "photo.jpg");
  const res = await fetch("/api/images", { method: "POST", body });
  const json = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
  if (!res.ok || !json.url) throw new Error(json.error ?? "העלאת התמונה נכשלה");
  return json.url;
}

export function RecipeForm({
  categories,
  recipe,
  initialCategoryIds = [],
  isAdmin,
  viewerId,
  initialVisibility = "private",
}: {
  categories: Category[];
  recipe?: Recipe;
  initialCategoryIds?: string[];
  isAdmin: boolean;
  viewerId: string;
  initialVisibility?: Visibility;
}) {
  const router = useRouter();
  const toast = useToast();
  const [image, setImage] = useState<ImageState>({ url: recipe?.imageUrl ?? null, file: null });
  const [saving, setSaving] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [saved, setSaved] = useState(false);

  const [pendingImport, setPendingImport] = useState<UrlImportResult | null>(null);

  const {
    register,
    control,
    handleSubmit,
    reset,
    getValues,
    formState: { errors, isDirty },
  } = useForm<RecipeFormValues, unknown, RecipeFormOutput>({
    resolver: zodResolver(recipeFormSchema),
    defaultValues: {
      title: recipe?.title ?? "",
      description: recipe?.description ?? "",
      imageUrl: recipe?.imageUrl ?? null,
      preparationTime: recipe?.preparationTime ?? null,
      cookingTime: recipe?.cookingTime ?? null,
      servings: recipe?.servings ?? null,
      notes: recipe?.notes ?? "",
      sourceUrl: recipe?.sourceUrl ?? "",
      visibility: recipe?.visibility ?? initialVisibility,
      isFavorite: recipe?.isFavorite ?? false,
      categoryIds: recipe?.categoryIds ?? initialCategoryIds,
      ingredients: recipe?.ingredients.length
        ? recipe.ingredients.map(({ name, quantity, unit }) => ({ name, quantity, unit }))
        : [{ name: "", quantity: "", unit: "" }],
      steps: recipe?.steps.length
        ? recipe.steps.map(({ description }) => ({ description }))
        : [{ description: "" }],
    },
  });

  const imageChanged = image.file !== null || image.url !== (recipe?.imageUrl ?? null);
  const hasUnsaved = !saved && (isDirty || imageChanged);

  // Warn before closing the tab / reloading with unsaved changes.
  useEffect(() => {
    if (!hasUnsaved) return;
    const handler = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [hasUnsaved]);

  const cancelHref = recipe ? `/recipes/${recipe.id}` : "/";
  const cancel = () => (hasUnsaved ? setConfirmLeave(true) : router.push(cancelHref));

  const onSubmit = handleSubmit(
    async (values) => {
      if (values.visibility === "general" && !adminNow) {
        toast("כדי לשמור במתכונים הכלליים צריך קודם להזין קוד מנהל", "error");
        document.getElementById("sec-visibility")?.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
      setSaving(true);
      try {
        let imageUrl = image.url;
        if (image.file) {
          imageUrl = await uploadImage(image.file);
          // Keep the uploaded URL so a retry after a failed save does not upload again.
          setImage({ url: imageUrl, file: null });
        }
        const res = await saveRecipeAction(recipe?.id ?? null, { ...values, imageUrl });
        if (!res.ok) {
          toast(res.error, "error");
          return;
        }
        setSaved(true);
        toast(recipe ? "השינויים נשמרו ✨" : "המתכון נשמר בספר ✨");
        router.push(`/recipes/${res.data.id}`);
        router.refresh();
      } catch (e) {
        toast(e instanceof Error ? e.message : "משהו השתבש. הנתונים עדיין בטופס, אפשר לנסות שוב", "error");
      } finally {
        setSaving(false);
      }
    },
    () => toast("יש לתקן את השדות המסומנים", "error"),
  );

  /** Fills the form from an imported page. Categories, favorite and personal notes are kept. */
  const applyImport = (data: UrlImportResult) => {
    const current = getValues();
    reset(
      {
        ...current,
        title: data.title,
        description: data.description,
        preparationTime: data.preparationTime,
        cookingTime: data.cookingTime,
        servings: data.servings,
        sourceUrl: data.sourceUrl,
        ingredients: data.ingredients.length ? data.ingredients : [{ name: "", quantity: "", unit: "" }],
        steps: data.steps.length ? data.steps.map((description) => ({ description })) : [{ description: "" }],
      },
      // Keep the original defaults so the form counts as changed (unsaved-changes warning stays on).
      { keepDefaultValues: true },
    );
    if (data.imageUrl) {
      if (image.preview) URL.revokeObjectURL(image.preview);
      setImage({ url: data.imageUrl, file: null });
    }
    setPendingImport(null);
    if (!data.structured) {
      toast("נמצאו רק שם, תיאור ותמונה – את המצרכים והשלבים צריך להוסיף ידנית", "error");
    } else {
      toast(
        `יובאו ${data.ingredients.length} מצרכים ו־${data.steps.length} שלבים${data.imageFailed ? " (בלי תמונה)" : ""}. כדאי לעבור ולבדוק ✨`,
      );
    }
    document.getElementById("title")?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  const onImported = (data: UrlImportResult) => (isDirty ? setPendingImport(data) : applyImport(data));

  const title = useWatch({ control, name: "title" });
  const visibility = useWatch({ control, name: "visibility" });
  // The admin code may be entered inside this form; the page data updates after the refresh.
  const [adminNow, setAdminNow] = useState(isAdmin);
  // A general recipe someone else created can stay general only (copying it is the way to own one).
  const lockedGeneral = !!recipe && recipe.visibility === "general" && recipe.ownerId !== viewerId;
  const visibleCategories = visibility === "general" ? categories.filter((c) => c.ownerId === null) : categories;

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-6">
      {!recipe && <UrlImporter onImported={onImported} />}
      <Section title="איפה לשמור?" id="sec-visibility">
        <Controller
          control={control}
          name="visibility"
          render={({ field }) => (
            <VisibilityPicker
              value={field.value}
              onChange={field.onChange}
              isAdmin={adminNow}
              onAdminActivated={() => setAdminNow(true)}
              lockedGeneral={lockedGeneral}
            />
          )}
        />
      </Section>
      <Section title="פרטי המתכון" id="sec-basic">
        <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
          <div className="space-y-5">
            <div>
              <label htmlFor="title" className="label">
                שם המתכון <span className="text-danger">*</span>
              </label>
              <input
                id="title"
                {...register("title")}
                defaultValue={recipe?.title}
                className="field text-lg"
                placeholder="למשל: עוף בתנור עם תפוחי אדמה"
                aria-invalid={!!errors.title}
                aria-describedby={errors.title ? "title-error" : undefined}
                autoFocus={!recipe}
              />
              <div id="title-error">
                <ErrorText message={errors.title?.message} />
              </div>
            </div>
            <div>
              <label htmlFor="description" className="label">
                תיאור קצר
              </label>
              <textarea
                id="description"
                {...register("description")}
                defaultValue={recipe?.description}
                className="field min-h-28 resize-y"
                placeholder="כמה מילים על המתכון – ממי קיבלת אותו, למה הוא מיוחד…"
                rows={4}
              />
              <ErrorText message={errors.description?.message} />
            </div>
            <Controller
              control={control}
              name="isFavorite"
              render={({ field }) => (
                <label className="flex w-fit cursor-pointer items-center gap-3 rounded-full py-1">
                  <input
                    type="checkbox"
                    role="switch"
                    className="peer sr-only"
                    checked={field.value}
                    onChange={(e) => field.onChange(e.target.checked)}
                  />
                  <span
                    className="relative h-7 w-12 rounded-full bg-beige-dark transition-colors peer-checked:bg-rose-dark peer-focus-visible:ring-2 peer-focus-visible:ring-sage-dark after:absolute after:top-1 after:start-1 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:after:-translate-x-5"
                    aria-hidden
                  />
                  <Heart className={`h-5 w-5 ${field.value ? "fill-rose-dark text-rose-dark" : "text-ink-soft"}`} aria-hidden />
                  <span className="font-semibold">מתכון מועדף</span>
                </label>
              )}
            />
          </div>
          <div>
            <span className="label">תמונה ראשית</span>
            <ImagePicker value={image} onChange={setImage} title={title} />
          </div>
        </div>
      </Section>

      <Section
        title="קטגוריות"
        id="sec-categories"
        hint={
          visibility === "general"
            ? "מתכון כללי משתמש רק בקטגוריות המשותפות לכולם. אפשר לבחור כמה – גם משבת וגם מיום חול."
            : "אפשר לבחור כמה קטגוריות – גם משבת וגם מיום חול. המתכון יופיע בכל אחת מהן."
        }
      >
        <Controller
          control={control}
          name="categoryIds"
          render={({ field }) => (
            <CategoryPicker
              categories={visibleCategories}
              // Hide (and on save drop) personal categories that a general recipe cannot use.
              value={field.value.filter((id) => visibleCategories.some((c) => c.id === id))}
              onChange={field.onChange}
            />
          )}
        />
      </Section>

      <Section title="זמנים ומנות" id="sec-times">
        <div className="grid gap-5 sm:grid-cols-3">
          {(
            [
              ["preparationTime", "זמן הכנה (דקות)", Clock, "15"],
              ["cookingTime", "זמן בישול / אפייה (דקות)", Flame, "45"],
              ["servings", "מספר מנות", Users, "4"],
            ] as const
          ).map(([name, label, Icon, placeholder]) => (
            <div key={name}>
              <label htmlFor={name} className="label flex items-center gap-2">
                <Icon className="h-4 w-4 text-sage-dark" aria-hidden />
                {label}
              </label>
              <input
                id={name}
                type="number"
                inputMode="numeric"
                min={name === "servings" ? 1 : 0}
                {...register(name, { setValueAs: (v) => (v === "" || v == null ? null : Number(v)) })}
                defaultValue={recipe?.[name] ?? undefined}
                className="field"
                placeholder={placeholder}
                aria-invalid={!!errors[name]}
              />
              <ErrorText message={errors[name]?.message} />
            </div>
          ))}
        </div>
      </Section>

      <Section title="מצרכים" id="sec-ingredients">
        <IngredientsEditor control={control} register={register} errors={errors} />
      </Section>

      <Section title="אופן ההכנה" id="sec-steps">
        <StepsEditor control={control} register={register} errors={errors} />
      </Section>

      <Section title="הערות וטיפים אישיים" id="sec-notes">
        <label htmlFor="notes" className="sr-only">
          הערות וטיפים
        </label>
        <textarea
          id="notes"
          {...register("notes")}
          defaultValue={recipe?.notes}
          className="field min-h-28 resize-y"
          placeholder="למשל: אפשר להחליף חמאה בשמן קוקוס, לסבתא זה יוצא עם יותר שום…"
          rows={4}
        />
        <div className="mt-5">
          <label htmlFor="sourceUrl" className="label">
            קישור למקור <span className="font-normal text-ink-soft">(לא חובה)</span>
          </label>
          <input
            id="sourceUrl"
            type="url"
            inputMode="url"
            dir="ltr"
            {...register("sourceUrl")}
            defaultValue={recipe?.sourceUrl ?? ""}
            className="field text-start"
            placeholder="https://…"
            aria-invalid={!!errors.sourceUrl}
          />
          <ErrorText message={errors.sourceUrl?.message} />
        </div>
      </Section>

      {/* Sticky action bar */}
      <div className="no-print sticky bottom-20 z-30 md:bottom-4">
        <div className="card flex flex-wrap items-center justify-between gap-3 px-4 py-3 shadow-lift sm:px-6">
          <p className="hint hidden sm:block">{hasUnsaved ? "יש שינויים שלא נשמרו" : "הכול שמור"}</p>
          <div className="flex flex-1 justify-end gap-3 sm:flex-none">
            <button type="button" onClick={cancel} className={btn("secondary")} disabled={saving}>
              ביטול
            </button>
            <button type="submit" className={btn("primary", "md", "min-w-36")} disabled={saving}>
              {saving ? "שומר…" : recipe ? "שמירת השינויים" : "שמירת המתכון"}
            </button>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={!!pendingImport}
        title="להחליף את מה שכבר כתוב בטופס?"
        confirmLabel="כן, למלא מהקישור"
        cancelLabel="ביטול"
        onCancel={() => setPendingImport(null)}
        onConfirm={() => pendingImport && applyImport(pendingImport)}
      >
        השם, התיאור, הזמנים, המצרכים והשלבים יוחלפו במה שנמצא בדף. הקטגוריות וההערות שלך יישארו.
      </ConfirmDialog>

      <ConfirmDialog
        open={confirmLeave}
        title="לצאת בלי לשמור?"
        confirmLabel="יציאה בלי לשמור"
        cancelLabel="המשך עריכה"
        danger
        onCancel={() => setConfirmLeave(false)}
        onConfirm={() => {
          setSaved(true);
          setConfirmLeave(false);
          router.push(cancelHref);
        }}
      >
        השינויים שעשית במתכון יאבדו.
      </ConfirmDialog>
    </form>
  );
}
