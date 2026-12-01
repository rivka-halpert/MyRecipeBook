"use client";

import { useFieldArray, type Control, type UseFormRegister, type FieldErrors } from "react-hook-form";
import { Plus } from "lucide-react";
import { btn } from "@/components/ui/button";
import { UNIT_SUGGESTIONS } from "@/lib/domain/defaults";
import type { RecipeFormValues } from "@/lib/domain/schemas";
import { RowControls } from "./row-controls";

interface EditorProps {
  control: Control<RecipeFormValues>;
  register: UseFormRegister<RecipeFormValues>;
  errors: FieldErrors<RecipeFormValues>;
}

function focusField(name: string) {
  document.querySelector<HTMLElement>(`[name="${name}"]`)?.focus();
}

export function IngredientsEditor({ control, register, errors }: EditorProps) {
  const { fields, append, remove, move } = useFieldArray({ control, name: "ingredients" });

  // react-hook-form focuses the new row's first field (the ingredient name) after it renders.
  const add = () => append({ name: "", quantity: "", unit: "" }, { shouldFocus: true });

  return (
    <div>
      <datalist id="unit-suggestions">
        {UNIT_SUGGESTIONS.map((u) => (
          <option key={u} value={u} />
        ))}
      </datalist>
      {fields.length > 0 && (
        <div className="mb-2 hidden gap-2 px-1 text-sm font-semibold text-ink-soft sm:grid sm:grid-cols-[1fr_6rem_8rem_7.5rem]">
          <span>מצרך</span>
          <span>כמות</span>
          <span>יחידה</span>
          <span className="sr-only">פעולות</span>
        </div>
      )}
      <ol className="space-y-3 sm:space-y-2">
        {fields.map((field, i) => (
          <li
            key={field.id}
            className="grid animate-fade-up grid-cols-[1fr_1fr] gap-2 rounded-2xl bg-cream p-3 sm:grid-cols-[1fr_6rem_8rem_7.5rem] sm:items-center sm:bg-transparent sm:p-0"
          >
            <div className="col-span-2 sm:col-span-1">
              <label className="sr-only" htmlFor={`ing-name-${i}`}>
                שם המצרך {i + 1}
              </label>
              <input
                id={`ing-name-${i}`}
                {...register(`ingredients.${i}.name`)}
                defaultValue={field.name}
                className="field"
                placeholder="למשל: קמח"
                aria-invalid={!!errors.ingredients?.[i]?.name}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    if (i === fields.length - 1) add();
                    else focusField(`ingredients.${i + 1}.name`);
                  }
                }}
              />
            </div>
            <div>
              <label className="sr-only" htmlFor={`ing-qty-${i}`}>
                כמות למצרך {i + 1}
              </label>
              <input
                id={`ing-qty-${i}`}
                {...register(`ingredients.${i}.quantity`)}
                defaultValue={field.quantity}
                className="field text-center"
                placeholder="כמות"
                inputMode="decimal"
                onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
              />
            </div>
            <div>
              <label className="sr-only" htmlFor={`ing-unit-${i}`}>
                יחידת מידה למצרך {i + 1}
              </label>
              <input
                id={`ing-unit-${i}`}
                {...register(`ingredients.${i}.unit`)}
                defaultValue={field.unit}
                className="field"
                placeholder="יחידה"
                list="unit-suggestions"
                onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
              />
            </div>
            <div className="col-span-2 flex justify-end sm:col-span-1">
              <RowControls index={i} count={fields.length} itemLabel="מצרך" onMove={move} onRemove={remove} />
            </div>
          </li>
        ))}
      </ol>
      <button type="button" className={btn("soft", "md", "mt-4")} onClick={() => add()}>
        <Plus className="h-4 w-4" aria-hidden />
        הוספת מצרך
      </button>
      <p className="hint mt-2">טיפ: Enter בשדה המצרך מוסיף שורה חדשה. כמויות כמו ½, 1/2 או 2-3 מחושבות אוטומטית כשמשנים את מספר המנות.</p>
    </div>
  );
}

export function StepsEditor({ control, register }: EditorProps) {
  const { fields, append, remove, move } = useFieldArray({ control, name: "steps" });

  return (
    <div>
      <ol className="space-y-3">
        {fields.map((field, i) => (
          <li key={field.id} className="flex animate-fade-up items-start gap-3">
            <span
              className="mt-2 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-sage-light font-display font-bold text-sage-dark"
              aria-hidden
            >
              {i + 1}
            </span>
            <div className="flex-1">
              <label className="sr-only" htmlFor={`step-${i}`}>
                שלב {i + 1}
              </label>
              <textarea
                id={`step-${i}`}
                {...register(`steps.${i}.description`)}
                defaultValue={field.description}
                className="field min-h-24 resize-y"
                placeholder={i === 0 ? "למשל: מחממים תנור ל־180 מעלות…" : "מה עושים בשלב הזה?"}
                rows={3}
              />
            </div>
            <div className="mt-1">
              <RowControls index={i} count={fields.length} itemLabel="שלב" onMove={move} onRemove={remove} />
            </div>
          </li>
        ))}
      </ol>
      <button
        type="button"
        className={btn("soft", "md", "mt-4")}
        onClick={() => {
          append({ description: "" }, { shouldFocus: true });
        }}
      >
        <Plus className="h-4 w-4" aria-hidden />
        הוספת שלב
      </button>
    </div>
  );
}
