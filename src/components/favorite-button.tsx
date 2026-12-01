"use client";

import { useOptimistic, useTransition } from "react";
import { Heart } from "lucide-react";
import { toggleFavoriteAction } from "@/app/actions";
import { useToast } from "./ui/toast";

/** Optimistic favorite toggle: the heart fills immediately and reverts if saving fails. */
export function FavoriteButton({
  recipeId,
  isFavorite,
  variant = "overlay",
}: {
  recipeId: string;
  isFavorite: boolean;
  variant?: "overlay" | "pill";
}) {
  const [optimistic, setOptimistic] = useOptimistic(isFavorite);
  const [, startTransition] = useTransition();
  const toast = useToast();

  const toggle = () => {
    const next = !optimistic;
    startTransition(async () => {
      setOptimistic(next);
      const res = await toggleFavoriteAction(recipeId, next);
      if (!res.ok) toast(res.error, "error");
      else toast(next ? "נוסף למועדפים ❤️" : "הוסר מהמועדפים");
    });
  };

  const label = optimistic ? "הסרה מהמועדפים" : "הוספה למועדפים";
  const heart = (
    <Heart
      key={String(optimistic)}
      className={`h-5 w-5 transition-colors ${optimistic ? "animate-pop fill-rose-dark text-rose-dark" : ""}`}
      aria-hidden
    />
  );

  if (variant === "pill") {
    return (
      <button
        type="button"
        onClick={toggle}
        aria-pressed={optimistic}
        className="inline-flex h-11 items-center gap-2 rounded-full border border-beige-dark bg-paper px-5 font-semibold text-ink transition-colors hover:border-rose-dark/50 aria-pressed:border-rose aria-pressed:bg-rose-light"
      >
        {heart}
        {optimistic ? "במועדפים" : "למועדפים"}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={optimistic}
      aria-label={label}
      title={label}
      className="grid h-10 w-10 place-items-center rounded-full bg-paper/90 text-ink-soft shadow-soft backdrop-blur transition-transform hover:scale-110 hover:text-rose-dark"
    >
      {heart}
    </button>
  );
}
