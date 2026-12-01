"use client";

import { useState } from "react";
import { Check, Minus, Plus, RotateCcw } from "lucide-react";
import type { Ingredient } from "@/lib/domain/types";
import { scaleQuantity, servingsFactor } from "@/lib/domain/scaling";
import { useServings } from "./servings-context";

/**
 * Ingredient list with a servings changer. Quantities are recalculated on screen only –
 * the stored recipe keeps its original amounts.
 */
export function IngredientsPanel({ ingredients, originalServings }: { ingredients: Ingredient[]; originalServings: number | null }) {
  const { target, setTarget, multiplier, setMultiplier } = useServings();
  const [checked, setChecked] = useState<Set<number>>(new Set());

  const factor = originalServings ? servingsFactor(originalServings, target) : multiplier;
  const changed = factor !== 1;

  const toggle = (i: number) =>
    setChecked((s) => {
      const n = new Set(s);
      if (n.has(i)) n.delete(i);
      else n.add(i);
      return n;
    });

  return (
    <div>
      <div className="no-print mb-5 rounded-2xl bg-cream p-4">
        {originalServings ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span id="servings-label" className="font-semibold">
              מספר מנות
            </span>
            <div className="flex items-center gap-2" role="group" aria-labelledby="servings-label">
              <button
                type="button"
                className="grid h-10 w-10 place-items-center rounded-full bg-paper shadow-soft transition hover:bg-beige disabled:opacity-40"
                onClick={() => setTarget(Math.max(1, target - 1))}
                disabled={target <= 1}
                aria-label="פחות מנות"
              >
                <Minus className="h-4 w-4" />
              </button>
              <output className="min-w-10 text-center font-display text-2xl font-bold" aria-live="polite">
                {target}
              </output>
              <button
                type="button"
                className="grid h-10 w-10 place-items-center rounded-full bg-paper shadow-soft transition hover:bg-beige"
                onClick={() => setTarget(Math.min(500, target + 1))}
                aria-label="יותר מנות"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span id="mult-label" className="font-semibold">
              כמות
            </span>
            <div className="flex gap-1.5" role="group" aria-labelledby="mult-label">
              {[0.5, 1, 2, 3].map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={multiplier === m}
                  onClick={() => setMultiplier(m)}
                  className="h-9 min-w-12 rounded-full bg-paper px-3 text-sm font-semibold shadow-soft transition aria-pressed:bg-sage-dark aria-pressed:text-white"
                >
                  {m === 0.5 ? "½" : m}×
                </button>
              ))}
            </div>
          </div>
        )}
        {changed && (
          <p className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-sage-dark">
            <span>
              הכמויות חושבו מחדש{originalServings ? ` (המתכון המקורי: ${originalServings} מנות)` : ""}.
            </span>
            <button
              type="button"
              onClick={() => (originalServings ? setTarget(originalServings) : setMultiplier(1))}
              className="inline-flex items-center gap-1 font-semibold hover:underline"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden />
              חזרה למקור
            </button>
          </p>
        )}
      </div>

      {ingredients.length === 0 ? (
        <p className="text-ink-soft">לא נוספו מצרכים.</p>
      ) : (
        <ul className="space-y-1">
          {ingredients.map((ing, i) => {
            const qty = scaleQuantity(ing.quantity, factor);
            const isChecked = checked.has(i);
            return (
              <li key={ing.id ?? i} className="print-break-avoid">
                <button
                  type="button"
                  onClick={() => toggle(i)}
                  aria-pressed={isChecked}
                  className="flex w-full items-start gap-3 rounded-xl px-2 py-2 text-start transition-colors hover:bg-cream"
                >
                  <span
                    className={`no-print mt-1 grid h-5 w-5 shrink-0 place-items-center rounded-full border transition-colors ${
                      isChecked ? "border-sage-dark bg-sage-dark text-white" : "border-beige-dark"
                    }`}
                    aria-hidden
                  >
                    {isChecked && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                  </span>
                  <span className={isChecked ? "text-ink-soft line-through decoration-sage-dark/60" : ""}>
                    {(qty || ing.unit) && (
                      <strong className={`font-semibold ${changed && qty !== ing.quantity ? "text-sage-dark" : ""}`}>
                        {[qty, ing.unit].filter(Boolean).join(" ")}{" "}
                      </strong>
                    )}
                    {ing.name}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
