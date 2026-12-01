"use client";

import { createContext, useContext, useState, type ReactNode } from "react";

interface ServingsState {
  target: number;
  setTarget: (n: number) => void;
  /** Used when the recipe has no servings count. */
  multiplier: number;
  setMultiplier: (n: number) => void;
}

const Ctx = createContext<ServingsState | null>(null);

/** Shares the chosen servings between the ingredient list and the copy/share actions. */
export function ServingsProvider({ original, children }: { original: number | null; children: ReactNode }) {
  const [target, setTarget] = useState(original ?? 1);
  const [multiplier, setMultiplier] = useState(1);
  return <Ctx.Provider value={{ target, setTarget, multiplier, setMultiplier }}>{children}</Ctx.Provider>;
}

export function useServings(): ServingsState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useServings must be used inside ServingsProvider");
  return v;
}
