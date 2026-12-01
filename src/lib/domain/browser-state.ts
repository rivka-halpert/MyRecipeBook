import type { Scope, SortKey } from "./search";

/** Search / filter state of the recipe browser, mirrored in the URL query string. */
export interface BrowserState {
  q: string;
  scope: Scope;
  group: string | null;
  category: string | null;
  favorites: boolean;
  recent: boolean;
  sort: SortKey;
}

/** Shared by server pages (initial state) and the client browser. */
export function parseBrowserState(sp: Record<string, string | string[] | undefined>): BrowserState {
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : null);
  const sort = one("sort");
  const scope = one("scope");
  return {
    q: one("q") ?? "",
    scope: scope === "mine" || scope === "general" ? scope : "all",
    group: one("group"),
    category: one("category"),
    favorites: one("favorites") === "1",
    recent: one("recent") === "1",
    sort: sort === "alpha" || sort === "time" ? sort : "recent",
  };
}
