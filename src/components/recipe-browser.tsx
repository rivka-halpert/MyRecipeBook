"use client";

import { useDeferredValue, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { BookHeart, Globe, Heart, LayoutGrid, Plus, Search, Sparkles, X } from "lucide-react";
import type { CategoryWithCount, RecipeSummary } from "@/lib/domain/types";
import { groupLabel, sortGroups } from "@/lib/domain/types";
import { searchRecipes, type Scope, type SortKey } from "@/lib/domain/search";
import type { BrowserState } from "@/lib/domain/browser-state";
import { RecipeCard, RecipeGrid } from "./recipe-card";
import { EmptyState } from "./ui/empty-state";
import { btn } from "./ui/button";

const RECENT_DAYS = 30;

function toQuery(s: BrowserState, locked: { category?: boolean; favorites?: boolean }) {
  const p = new URLSearchParams();
  if (s.scope !== "all") p.set("scope", s.scope);
  if (s.q) p.set("q", s.q);
  if (s.group) p.set("group", s.group);
  if (s.category && !locked.category) p.set("category", s.category);
  if (s.favorites && !locked.favorites) p.set("favorites", "1");
  if (s.recent) p.set("recent", "1");
  if (s.sort !== "recent") p.set("sort", s.sort);
  const str = p.toString();
  return str ? `?${str}` : "";
}

const SCOPES: { value: Scope; label: string; Icon: typeof Globe }[] = [
  { value: "all", label: "הכול", Icon: LayoutGrid },
  { value: "mine", label: "המתכונים שלי", Icon: BookHeart },
  { value: "general", label: "מתכונים כלליים", Icon: Globe },
];

/** Segmented tabs: הכול / המתכונים שלי / מתכונים כלליים. */
function ScopeTabs({ value, onChange, counts }: { value: Scope; onChange: (s: Scope) => void; counts: Record<Scope, number> }) {
  return (
    <div role="tablist" aria-label="אילו מתכונים להציג" className="inline-flex max-w-full gap-1 overflow-x-auto rounded-full bg-beige/70 p-1">
      {SCOPES.map(({ value: v, label, Icon }) => (
        <button
          key={v}
          type="button"
          role="tab"
          aria-selected={value === v}
          onClick={() => onChange(v)}
          className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-4 text-[0.95rem] text-ink-soft transition-all hover:text-ink aria-selected:bg-paper aria-selected:font-semibold aria-selected:text-ink aria-selected:shadow-soft"
        >
          <Icon className="h-4 w-4" aria-hidden />
          {label}
          <span className="text-xs text-ink-soft">({counts[v]})</span>
        </button>
      ))}
    </div>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className="inline-flex h-10 items-center gap-1.5 rounded-full border border-beige-dark bg-paper px-4 text-[0.95rem] text-ink-soft transition-colors hover:border-sage aria-pressed:border-sage-dark aria-pressed:bg-sage-light aria-pressed:font-semibold aria-pressed:text-ink"
    >
      {children}
    </button>
  );
}

/**
 * Instant client-side search + filters over all recipe summaries. The URL is kept in sync
 * (without a reload) so filters survive refresh and can be bookmarked.
 */
export function RecipeBrowser({
  recipes,
  categories,
  initial,
  lockCategory = false,
  lockFavorites = false,
  emptyState,
}: {
  recipes: RecipeSummary[];
  categories: CategoryWithCount[];
  initial: BrowserState;
  lockCategory?: boolean;
  lockFavorites?: boolean;
  emptyState: React.ReactNode;
}) {
  const [state, setState] = useState<BrowserState>(initial);
  const deferredQuery = useDeferredValue(state.q);
  const set = (patch: Partial<BrowserState>) => setState((s) => ({ ...s, ...patch }));

  useEffect(() => {
    const url = window.location.pathname + toQuery(state, { category: lockCategory, favorites: lockFavorites });
    window.history.replaceState(null, "", url);
  }, [state, lockCategory, lockFavorites]);

  const results = useMemo(
    () =>
      searchRecipes(recipes, categories, {
        query: deferredQuery,
        scope: state.scope,
        group: state.group,
        categoryId: state.category,
        favoritesOnly: state.favorites,
        recentDays: state.recent ? RECENT_DAYS : null,
        sort: state.sort,
      }),
    [recipes, categories, deferredQuery, state.scope, state.group, state.category, state.favorites, state.recent, state.sort],
  );

  const scopeCounts = {
    all: recipes.length,
    mine: recipes.filter((r) => r.isMine).length,
    general: recipes.filter((r) => r.visibility === "general").length,
  };
  const groups = sortGroups(categories.map((c) => c.groupName));
  const visibleCategories = categories.filter((c) => !state.group || c.groupName === state.group);
  const hasFilters =
    !!state.q || !!state.group || (!lockCategory && !!state.category) || (!lockFavorites && state.favorites) || state.recent;

  if (recipes.length === 0) return <>{emptyState}</>;

  return (
    <div>
      <div className="no-print mb-7 space-y-4">
        <ScopeTabs value={state.scope} onChange={(scope) => set({ scope })} counts={scopeCounts} />
        <div className="relative max-w-2xl">
          <Search className="pointer-events-none absolute start-4 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-soft" aria-hidden />
          <label htmlFor="browser-search" className="sr-only">
            חיפוש
          </label>
          <input
            id="browser-search"
            type="search"
            value={state.q}
            onChange={(e) => set({ q: e.target.value })}
            placeholder="חיפוש לפי שם, מצרך, תיאור או קטגוריה…"
            className="field h-13 rounded-full ps-12 text-base shadow-soft"
            autoComplete="off"
            enterKeyHint="search"
          />
          {state.q && (
            <button
              type="button"
              onClick={() => set({ q: "" })}
              className="absolute end-3 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-ink-soft hover:bg-beige"
              aria-label="ניקוי החיפוש"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!lockCategory && (
            <>
              <Chip active={!state.group} onClick={() => set({ group: null })}>
                הכול
              </Chip>
              {groups.map((g) => (
                <Chip
                  key={g}
                  active={state.group === g}
                  onClick={() =>
                    set({
                      group: state.group === g ? null : g,
                      category: categories.find((c) => c.id === state.category)?.groupName === g ? state.category : null,
                    })
                  }
                >
                  {groupLabel(g)}
                </Chip>
              ))}
              <span className="mx-1 hidden h-6 w-px bg-beige-dark sm:block" aria-hidden />
            </>
          )}
          {!lockFavorites && (
            <Chip active={state.favorites} onClick={() => set({ favorites: !state.favorites })}>
              <Heart className={`h-4 w-4 ${state.favorites ? "fill-rose-dark text-rose-dark" : ""}`} aria-hidden />
              מועדפים
            </Chip>
          )}
          <Chip active={state.recent} onClick={() => set({ recent: !state.recent })}>
            <Sparkles className="h-4 w-4" aria-hidden />
            נוספו לאחרונה
          </Chip>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {!lockCategory && (
            <div className="flex items-center gap-2">
              <label htmlFor="browser-category" className="text-sm text-ink-soft">
                קטגוריה
              </label>
              <select
                id="browser-category"
                value={state.category ?? ""}
                onChange={(e) => set({ category: e.target.value || null })}
                className="field h-10 w-auto rounded-full py-0 pe-9 text-[0.95rem]"
              >
                <option value="">כל הקטגוריות</option>
                {visibleCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {state.group ? c.name : `${groupLabel(c.groupName)} · ${c.name}`}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="flex items-center gap-2">
            <label htmlFor="browser-sort" className="text-sm text-ink-soft">
              מיון
            </label>
            <select
              id="browser-sort"
              value={state.sort}
              onChange={(e) => set({ sort: e.target.value as SortKey })}
              className="field h-10 w-auto rounded-full py-0 pe-9 text-[0.95rem]"
            >
              <option value="recent">החדשים ביותר</option>
              <option value="alpha">לפי א״ב</option>
              <option value="time">זמן הכנה (מהקצר לארוך)</option>
            </select>
          </div>
          {hasFilters && (
            <button
              type="button"
              onClick={() =>
                setState({
                  scope: state.scope,
                  q: "",
                  group: null,
                  category: lockCategory ? state.category : null,
                  favorites: lockFavorites ? state.favorites : false,
                  recent: false,
                  sort: state.sort,
                })
              }
              className="text-sm font-semibold text-brown hover:underline"
            >
              ניקוי הסינון
            </button>
          )}
        </div>
        <p className="text-sm text-ink-soft" aria-live="polite">
          {results.length === 1 ? "נמצא מתכון אחד" : `נמצאו ${results.length} מתכונים`}
        </p>
      </div>

      {results.length === 0 ? (
        <EmptyState
          title={
            state.scope === "mine" && scopeCounts.mine === 0
              ? "עדיין אין לך מתכונים משלך"
              : state.scope === "general" && scopeCounts.general === 0
                ? "עדיין אין מתכונים כלליים"
                : "לא מצאנו מתכונים מתאימים"
          }
          action={
            <Link href="/recipes/new" className={btn("secondary")}>
              <Plus className="h-4 w-4" aria-hidden />
              הוספת מתכון חדש
            </Link>
          }
        >
          {state.scope === "mine" && scopeCounts.mine === 0
            ? "זה הזמן להוסיף את המתכון הראשון שלך! ❤️"
            : state.scope === "general" && scopeCounts.general === 0
              ? "מתכונים כלליים מוסיף מי שיש לו קוד מנהל."
              : "אפשר לנסות מילה אחרת, או לנקות חלק מהסינונים."}
        </EmptyState>
      ) : (
        <RecipeGrid>
          {results.map((r, i) => (
            <RecipeCard key={r.id} recipe={r} categories={categories} index={i} />
          ))}
        </RecipeGrid>
      )}
    </div>
  );
}
