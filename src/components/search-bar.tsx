import { Search } from "lucide-react";

/** Prominent search box on the dashboard. A plain GET form: works without JavaScript too. */
export function SearchBar() {
  return (
    <form action="/recipes" role="search" className="relative w-full max-w-xl">
      <label htmlFor="home-search" className="sr-only">
        חיפוש מתכון
      </label>
      <Search className="pointer-events-none absolute start-5 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-soft" aria-hidden />
      <input
        id="home-search"
        name="q"
        type="search"
        placeholder="חיפוש לפי שם, מצרך או קטגוריה…"
        className="h-14 w-full rounded-full border border-beige-dark bg-paper ps-13 pe-28 text-base shadow-soft transition-shadow placeholder:text-[#a99d91] focus:border-sage-dark focus:shadow-lift focus:outline-none"
        enterKeyHint="search"
        autoComplete="off"
      />
      <button
        type="submit"
        className="absolute end-2 top-1/2 h-10 -translate-y-1/2 rounded-full bg-sage-dark px-5 font-semibold text-white transition-colors hover:bg-brown"
      >
        חיפוש
      </button>
    </form>
  );
}
