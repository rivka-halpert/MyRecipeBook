"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown, ChevronUp, Pencil, Plus, Trash2 } from "lucide-react";
import type { CategoryWithCount } from "@/lib/domain/types";
import { BUILT_IN_GROUPS, groupLabel, sortGroups } from "@/lib/domain/types";
import { recipeCountLabel } from "@/lib/format";
import { deleteCategoryAction, moveCategoryAction, saveCategoryAction } from "@/app/actions";
import { CATEGORY_ICONS, CategoryIcon } from "./category-icon";
import { btn } from "./ui/button";
import { ConfirmDialog } from "./ui/confirm-dialog";
import { useToast } from "./ui/toast";

const NEW_GROUP = "__new__";

interface Draft {
  id: string | null;
  name: string;
  group: string;
  newGroup: string;
  icon: string;
  /** New categories only: shared with everyone (admins) or personal. */
  shared: boolean;
}

/** Mounted only while open (keyed by the parent), so its form state always starts from `draft`. */
function CategoryDialog({
  draft,
  groups,
  onClose,
  isAdmin,
}: {
  draft: Draft;
  groups: string[];
  onClose: () => void;
  isAdmin: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [form, setForm] = useState<Draft>(draft);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const toast = useToast();
  const router = useRouter();

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    return () => d?.close();
  }, []);

  const groupOptions = sortGroups([...Object.keys(BUILT_IN_GROUPS), ...groups]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const groupName = form.group === NEW_GROUP ? form.newGroup.trim() : form.group;
    startTransition(async () => {
      const res = await saveCategoryAction(form.id, { name: form.name, groupName, icon: form.icon }, form.shared);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      toast(form.id ? "הקטגוריה עודכנה" : "הקטגוריה נוספה ✨");
      onClose();
      router.refresh();
    });
  };

  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-3xl bg-paper p-0 text-ink shadow-lift backdrop:bg-ink/40 open:animate-fade-up"
      aria-labelledby="cat-dialog-title"
    >
      <form onSubmit={submit} className="space-y-5 p-6 sm:p-7" noValidate>
        <h2 id="cat-dialog-title" className="text-xl font-bold">
          {form.id ? "עריכת קטגוריה" : "קטגוריה חדשה"}
        </h2>
        <div>
          <label htmlFor="cat-name" className="label">
            שם הקטגוריה
          </label>
          <input
            id="cat-name"
            className="field"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="למשל: מרקים"
            autoFocus
            required
          />
        </div>
        <div>
          <label htmlFor="cat-group" className="label">
            קבוצה
          </label>
          <select
            id="cat-group"
            className="field"
            value={form.group}
            onChange={(e) => setForm({ ...form, group: e.target.value })}
          >
            {groupOptions.map((g) => (
              <option key={g} value={g}>
                {groupLabel(g)}
              </option>
            ))}
            <option value={NEW_GROUP}>קבוצה חדשה…</option>
          </select>
          {form.group === NEW_GROUP && (
            <input
              className="field mt-2"
              value={form.newGroup}
              onChange={(e) => setForm({ ...form, newGroup: e.target.value })}
              placeholder="שם הקבוצה, למשל: חגים"
              aria-label="שם הקבוצה החדשה"
            />
          )}
        </div>
        <fieldset>
          <legend className="label">אייקון</legend>
          <div className="grid max-h-48 grid-cols-6 gap-2 overflow-y-auto p-1 sm:grid-cols-8">
            {Object.entries(CATEGORY_ICONS).map(([key, { Icon, label }]) => (
              <label
                key={key}
                title={label}
                className="grid aspect-square cursor-pointer place-items-center rounded-xl border border-transparent text-ink-soft transition-colors hover:bg-beige has-[:checked]:border-sage-dark has-[:checked]:bg-sage-light has-[:checked]:text-sage-dark has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-sage-dark"
              >
                <input
                  type="radio"
                  name="icon"
                  value={key}
                  checked={form.icon === key}
                  onChange={() => setForm({ ...form, icon: key })}
                  className="sr-only"
                  aria-label={label}
                />
                <Icon className="h-5 w-5" strokeWidth={1.6} aria-hidden />
              </label>
            ))}
          </div>
        </fieldset>
        {isAdmin && !form.id && (
          <label className="flex cursor-pointer items-start gap-3 rounded-2xl bg-cream p-3">
            <input
              type="checkbox"
              checked={form.shared}
              onChange={(e) => setForm({ ...form, shared: e.target.checked })}
              className="mt-1 h-4 w-4 accent-[var(--color-sage-dark)]"
            />
            <span>
              <span className="block font-semibold">קטגוריה משותפת לכולם</span>
              <span className="hint">כל המשתמשים יראו אותה, ומתכונים כלליים יוכלו להשתמש בה</span>
            </span>
          </label>
        )}
        {error && (
          <p className="rounded-xl bg-rose-light px-4 py-2 text-sm font-semibold text-danger" role="alert">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-3">
          <button type="button" className={btn("secondary")} onClick={onClose} disabled={pending}>
            ביטול
          </button>
          <button type="submit" className={btn("primary")} disabled={pending}>
            {pending ? "שומר…" : "שמירה"}
          </button>
        </div>
      </form>
    </dialog>
  );
}

export function CategoryManager({
  categories,
  isAdmin,
  viewerId,
}: {
  categories: CategoryWithCount[];
  isAdmin: boolean;
  viewerId: string;
}) {
  const canEdit = (c: CategoryWithCount) => (c.ownerId === null ? isAdmin : c.ownerId === viewerId);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [toDelete, setToDelete] = useState<CategoryWithCount | null>(null);
  const [pending, startTransition] = useTransition();
  const toast = useToast();
  const router = useRouter();
  const groups = sortGroups([...Object.keys(BUILT_IN_GROUPS), ...categories.map((c) => c.groupName)]);
  const customGroups = groups.filter((g) => !(g in BUILT_IN_GROUPS));

  const openNew = (group = "shabbat") => setDraft({ id: null, name: "", group, newGroup: "", icon: "utensils", shared: false });
  const openEdit = (c: CategoryWithCount) =>
    setDraft({ id: c.id, name: c.name, group: c.groupName, newGroup: "", icon: c.icon, shared: c.ownerId === null });

  const move = (id: string, dir: "up" | "down") =>
    startTransition(async () => {
      const res = await moveCategoryAction(id, dir);
      if (!res.ok) toast(res.error, "error");
      router.refresh();
    });

  const doDelete = () =>
    startTransition(async () => {
      if (!toDelete) return;
      const res = await deleteCategoryAction(toDelete.id);
      if (!res.ok) toast(res.error, "error");
      else toast(`הקטגוריה "${toDelete.name}" נמחקה. המתכונים נשארו בספר`);
      setToDelete(null);
      router.refresh();
    });

  return (
    <div className="space-y-8">
      <button type="button" className={btn("primary")} onClick={() => openNew()}>
        <Plus className="h-4 w-4" aria-hidden />
        קטגוריה חדשה
      </button>

      {groups.map((group) => {
        const cats = categories.filter((c) => c.groupName === group);
        return (
          <section key={group} className="card p-5 sm:p-6" aria-labelledby={`mg-${group}`}>
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 id={`mg-${group}`} className="text-xl font-bold">
                {groupLabel(group)}
              </h2>
              <button type="button" className={btn("ghost", "sm")} onClick={() => openNew(group)}>
                <Plus className="h-4 w-4" aria-hidden />
                הוספה ל{groupLabel(group)}
              </button>
            </div>
            {cats.length === 0 ? (
              <p className="text-ink-soft">אין קטגוריות בקבוצה הזו.</p>
            ) : (
              <ul className="divide-y divide-beige">
                {cats.map((c, i) => (
                  <li key={c.id} className="flex flex-wrap items-center gap-3 py-3">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-sage-light text-sage-dark">
                      <CategoryIcon icon={c.icon} className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <Link href={`/categories/${c.id}`} className="font-semibold hover:underline">
                        {c.name}
                      </Link>
                      <p className="text-sm text-ink-soft">
                        {recipeCountLabel(c.recipeCount)}
                        {c.ownerId === null ? " · משותפת לכולם" : " · אישית"}
                      </p>
                    </div>
                    {canEdit(c) ? (
                    <div className="flex items-center">
                      <button
                        type="button"
                        className={btn("ghost", "icon")}
                        onClick={() => move(c.id, "up")}
                        disabled={i === 0 || pending}
                        aria-label={`הזזת ${c.name} למעלה`}
                      >
                        <ChevronUp className="h-5 w-5" />
                      </button>
                      <button
                        type="button"
                        className={btn("ghost", "icon")}
                        onClick={() => move(c.id, "down")}
                        disabled={i === cats.length - 1 || pending}
                        aria-label={`הזזת ${c.name} למטה`}
                      >
                        <ChevronDown className="h-5 w-5" />
                      </button>
                      <button type="button" className={btn("ghost", "icon")} onClick={() => openEdit(c)} aria-label={`עריכת ${c.name}`}>
                        <Pencil className="h-[1.1rem] w-[1.1rem]" />
                      </button>
                      <button
                        type="button"
                        className={btn("ghost", "icon", "hover:!bg-rose-light hover:!text-danger")}
                        onClick={() => setToDelete(c)}
                        aria-label={`מחיקת ${c.name}`}
                      >
                        <Trash2 className="h-[1.1rem] w-[1.1rem]" />
                      </button>
                    </div>
                    ) : (
                      <span className="text-xs text-ink-soft" title="רק מנהל יכול לשנות קטגוריה משותפת">
                        רק מנהל יכול לשנות
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}

      {draft && (
        <CategoryDialog
          key={draft.id ?? "new"}
          draft={draft}
          groups={customGroups}
          onClose={() => setDraft(null)}
          isAdmin={isAdmin}
        />
      )}

      <ConfirmDialog
        open={!!toDelete}
        title={`למחוק את הקטגוריה "${toDelete?.name ?? ""}"?`}
        confirmLabel="מחיקת הקטגוריה"
        danger
        busy={pending}
        onCancel={() => setToDelete(null)}
        onConfirm={doDelete}
      >
        {toDelete && toDelete.recipeCount > 0 ? (
          <>
            הקטגוריה משויכת ל{recipeCountLabel(toDelete.recipeCount)}.{" "}
            <strong className="text-ink">המתכונים עצמם לא יימחקו</strong> – הם יישארו בספר ובשאר הקטגוריות שלהם.
          </>
        ) : (
          "אין מתכונים בקטגוריה הזו."
        )}
      </ConfirmDialog>
    </div>
  );
}
