"use client";

import { useState, useSyncExternalStore, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Copy, CopyPlus, Pencil, Printer, Share2, Trash2 } from "lucide-react";
import type { Recipe } from "@/lib/domain/types";
import { recipeToText } from "@/lib/domain/recipe-text";
import { servingsFactor } from "@/lib/domain/scaling";
import { copyToMineAction, deleteRecipeAction } from "@/app/actions";
import { btn } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { useServings } from "./servings-context";

const noopSubscribe = () => () => {};

/** canEdit: the viewer may edit/delete (own recipe, or a general recipe while admin). */
export function RecipeActions({ recipe, canEdit }: { recipe: Recipe; canEdit: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const { target, multiplier } = useServings();
  const [confirm, setConfirm] = useState<"delete" | "duplicate" | null>(null);
  const [pending, startTransition] = useTransition();
  // navigator.share exists only in some browsers; false on the server to avoid a hydration mismatch.
  const canShare = useSyncExternalStore(
    noopSubscribe,
    () => typeof navigator.share === "function",
    () => false,
  );

  const factor = recipe.servings ? servingsFactor(recipe.servings, target) : multiplier;
  const text = () => recipeToText(recipe, factor);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text());
      toast("המתכון הועתק – אפשר להדביק אותו בכל מקום 📋");
    } catch {
      toast("ההעתקה לא הצליחה בדפדפן הזה", "error");
    }
  };

  const share = async () => {
    try {
      await navigator.share({ title: recipe.title, text: text() });
    } catch (e) {
      if ((e as Error)?.name !== "AbortError") toast("השיתוף לא הצליח", "error");
    }
  };

  const doDelete = () =>
    startTransition(async () => {
      const res = await deleteRecipeAction(recipe.id);
      if (!res.ok) {
        toast(res.error, "error");
        setConfirm(null);
        return;
      }
      toast("המתכון נמחק");
      router.push("/");
    });

  const doDuplicate = () =>
    startTransition(async () => {
      const res = await copyToMineAction(recipe.id);
      setConfirm(null);
      if (!res.ok) return toast(res.error, "error");
      toast(recipe.isMine ? "נוצר עותק של המתכון – אפשר לערוך אותו עכשיו" : "המתכון הועתק למתכונים שלי ✨");
      router.push(`/recipes/${res.data.id}/edit`);
    });

  const iconBtn = btn("secondary", "md", "px-4");

  return (
    <div className="no-print flex flex-wrap gap-2">
      {canEdit && (
        <Link href={`/recipes/${recipe.id}/edit`} className={btn("primary")}>
          <Pencil className="h-4 w-4" aria-hidden />
          עריכה
        </Link>
      )}
      <button type="button" className={iconBtn} onClick={() => window.print()}>
        <Printer className="h-4 w-4" aria-hidden />
        הדפסה
      </button>
      <button type="button" className={iconBtn} onClick={copy}>
        <Copy className="h-4 w-4" aria-hidden />
        העתקה
      </button>
      {canShare && (
        <button type="button" className={iconBtn} onClick={share}>
          <Share2 className="h-4 w-4" aria-hidden />
          שיתוף
        </button>
      )}
      <button
        type="button"
        className={recipe.isMine ? iconBtn : btn(canEdit ? "secondary" : "primary", "md", "px-4")}
        onClick={() => setConfirm("duplicate")}
      >
        <CopyPlus className="h-4 w-4" aria-hidden />
        {recipe.isMine ? "שכפול" : "העתקה למתכונים שלי"}
      </button>
      {canEdit && (
        <button
          type="button"
          className={btn("ghost", "md", "text-danger hover:!bg-rose-light hover:!text-danger")}
          onClick={() => setConfirm("delete")}
        >
          <Trash2 className="h-4 w-4" aria-hidden />
          מחיקה
        </button>
      )}

      <ConfirmDialog
        open={confirm === "delete"}
        title="למחוק את המתכון?"
        confirmLabel="כן, למחוק"
        danger
        busy={pending}
        onCancel={() => setConfirm(null)}
        onConfirm={doDelete}
      >
        המתכון &quot;{recipe.title}&quot; יימחק מכל הקטגוריות, יחד עם התמונה שלו.{" "}
        {recipe.visibility === "general" && "זה מתכון כללי – הוא ייעלם אצל כל המשתמשים. "}
        אי אפשר לבטל את הפעולה.
      </ConfirmDialog>
      <ConfirmDialog
        open={confirm === "duplicate"}
        title={recipe.isMine ? "ליצור עותק של המתכון?" : "להעתיק למתכונים שלי?"}
        confirmLabel={recipe.isMine ? "יצירת עותק" : "העתקה"}
        busy={pending}
        onCancel={() => setConfirm(null)}
        onConfirm={doDuplicate}
      >
        {recipe.isMine
          ? <>ייווצר מתכון חדש בשם &quot;{recipe.title} (עותק)&quot; עם אותם מצרכים, שלבים וקטגוריות – שימושי ליצירת גרסה שונה.</>
          : "ייווצר עותק פרטי של המתכון במתכונים שלי. אפשר יהיה לערוך אותו כרצונך, והמתכון הכללי לא ישתנה."}
      </ConfirmDialog>
    </div>
  );
}
