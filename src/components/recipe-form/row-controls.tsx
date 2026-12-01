"use client";

import { ChevronDown, ChevronUp, Trash2 } from "lucide-react";

/** Move up / move down / remove buttons for a reorderable list row. */
export function RowControls({
  index,
  count,
  itemLabel,
  onMove,
  onRemove,
}: {
  index: number;
  count: number;
  itemLabel: string;
  onMove: (from: number, to: number) => void;
  onRemove: (index: number) => void;
}) {
  const cls =
    "grid h-10 w-10 place-items-center rounded-full text-ink-soft transition-colors hover:bg-beige hover:text-ink disabled:opacity-30 disabled:hover:bg-transparent";
  return (
    <div className="flex shrink-0 items-center">
      <button
        type="button"
        className={cls}
        disabled={index === 0}
        onClick={() => onMove(index, index - 1)}
        aria-label={`הזזת ${itemLabel} ${index + 1} למעלה`}
        title="למעלה"
      >
        <ChevronUp className="h-5 w-5" />
      </button>
      <button
        type="button"
        className={cls}
        disabled={index === count - 1}
        onClick={() => onMove(index, index + 1)}
        aria-label={`הזזת ${itemLabel} ${index + 1} למטה`}
        title="למטה"
      >
        <ChevronDown className="h-5 w-5" />
      </button>
      <button
        type="button"
        className={`${cls} hover:!bg-rose-light hover:!text-danger`}
        onClick={() => onRemove(index)}
        aria-label={`מחיקת ${itemLabel} ${index + 1}`}
        title="מחיקה"
      >
        <Trash2 className="h-[1.1rem] w-[1.1rem]" />
      </button>
    </div>
  );
}
