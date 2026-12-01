"use client";

import { Check } from "lucide-react";
import { CategoryIcon } from "@/components/category-icon";
import { groupLabel, sortGroups, type Category } from "@/lib/domain/types";

/**
 * Multi-select category checkboxes, grouped by שבת / יום חול / custom groups.
 * Any combination is allowed, including none.
 */
export function CategoryPicker({
  categories,
  value,
  onChange,
}: {
  categories: Category[];
  value: string[];
  onChange: (ids: string[]) => void;
}) {
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);
  const groups = sortGroups(categories.map((c) => c.groupName));

  if (categories.length === 0) {
    return <p className="hint">אין עדיין קטגוריות. אפשר ליצור קטגוריות בעמוד &quot;קטגוריות&quot;.</p>;
  }

  return (
    <div className="space-y-5">
      {groups.map((group) => (
        <fieldset key={group}>
          <legend className="mb-2.5 font-semibold text-ink">{groupLabel(group)}</legend>
          <div className="flex flex-wrap gap-2.5">
            {categories
              .filter((c) => c.groupName === group)
              .map((c) => {
                const checked = value.includes(c.id);
                return (
                  <label
                    key={c.id}
                    className={`relative inline-flex min-h-11 cursor-pointer select-none items-center gap-2 rounded-full border px-4 py-2 transition-all has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-sage-dark ${
                      checked
                        ? "border-sage-dark bg-sage-dark font-semibold text-white shadow-soft"
                        : "border-beige-dark bg-paper text-ink-soft hover:border-sage"
                    }`}
                  >
                    <input
                      type="checkbox"
                      className="sr-only"
                      checked={checked}
                      onChange={() => toggle(c.id)}
                    />
                    <span
                      className={`grid h-5 w-5 place-items-center rounded-full transition-colors ${
                        checked ? "bg-white text-sage-dark" : "border border-beige-dark"
                      }`}
                      aria-hidden
                    >
                      {checked && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                    </span>
                    <CategoryIcon icon={c.icon} className="h-4 w-4" />
                    {c.name}
                  </label>
                );
              })}
          </div>
        </fieldset>
      ))}
      <p className="hint" aria-live="polite">
        {value.length === 0
          ? "לא נבחרה קטגוריה – אפשר לבחור גם מאוחר יותר."
          : `המתכון יופיע ב־${value.length === 1 ? "קטגוריה אחת" : `${value.length} קטגוריות`}.`}
      </p>
    </div>
  );
}
