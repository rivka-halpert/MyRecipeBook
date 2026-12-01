"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import type { PreparationStep } from "@/lib/domain/types";

/** Numbered steps; tapping a step marks it done (handy while cooking). */
export function StepsList({ steps }: { steps: PreparationStep[] }) {
  const [done, setDone] = useState<Set<number>>(new Set());
  if (steps.length === 0) return <p className="text-ink-soft">לא נוספו שלבי הכנה.</p>;

  return (
    <ol className="space-y-4">
      {steps.map((s, i) => {
        const isDone = done.has(i);
        return (
          <li key={s.id ?? i} className="print-break-avoid">
            <button
              type="button"
              aria-pressed={isDone}
              onClick={() =>
                setDone((d) => {
                  const n = new Set(d);
                  if (n.has(i)) n.delete(i);
                  else n.add(i);
                  return n;
                })
              }
              className="flex w-full gap-4 rounded-2xl p-2 text-start transition-colors hover:bg-cream"
            >
              <span
                className={`grid h-9 w-9 shrink-0 place-items-center rounded-full font-display text-lg font-bold transition-colors ${
                  isDone ? "bg-sage-dark text-white" : "bg-sage-light text-sage-dark"
                }`}
                aria-hidden
              >
                {isDone ? <Check className="h-4 w-4" strokeWidth={3} /> : i + 1}
              </span>
              <span className="sr-only">שלב {i + 1}: </span>
              <p className={`whitespace-pre-line pt-1 ${isDone ? "text-ink-soft line-through decoration-sage-dark/50" : ""}`}>
                {s.description}
              </p>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
