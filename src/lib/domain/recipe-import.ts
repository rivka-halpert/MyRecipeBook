/**
 * Extracts a recipe from a web page's HTML. Pure (no network), so it is fully unit-testable.
 *
 * 1. schema.org "Recipe" JSON-LD – used by most recipe sites (it is what Google reads).
 * 2. Fallback: Open Graph / <title> / meta description – name, photo and description only.
 */

export interface ImportedIngredient {
  name: string;
  quantity: string;
  unit: string;
}

export interface ImportedRecipe {
  title: string;
  description: string;
  imageUrl: string | null;
  preparationTime: number | null;
  cookingTime: number | null;
  servings: number | null;
  ingredients: ImportedIngredient[];
  steps: string[];
  /** true when ingredients/steps came from structured data, false for the OG fallback. */
  structured: boolean;
}

type Json = unknown;
type Obj = Record<string, Json>;

const isObj = (v: Json): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const asArray = <T>(v: T | T[] | undefined | null): T[] => (v == null ? [] : Array.isArray(v) ? v : [v]);

// ---------- text helpers ----------

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  hellip: "…",
  frac12: "½",
  frac14: "¼",
  frac34: "¾",
  deg: "°",
  rsquo: "’",
  lsquo: "‘",
  rdquo: "”",
  ldquo: "“",
};

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+\d*);/gi, (m, code: string) => {
    if (code[0] === "#") {
      const n = code[1] === "x" || code[1] === "X" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
    }
    return NAMED_ENTITIES[code.toLowerCase()] ?? m;
  });
}

/** Strips tags, decodes entities and collapses whitespace. */
export function cleanText(v: Json): string {
  if (typeof v !== "string" && typeof v !== "number") return "";
  return decodeEntities(
    String(v)
      // <br>, <br/> and the invalid-but-common </br>
      .replace(/<\/?br\s*\/?>/gi, "\n")
      .replace(/<\/(p|li|div)>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  )
    // Icon-font glyphs (Font Awesome etc. live in the Private Use Area) are not text.
    .replace(/[-]/g, "")
    // Some sites URL-encode punctuation inside their data ("צ%60ילי"): decode just these safe characters.
    .replace(/%(60|27|22|B4)/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))
    // A backtick/acute/curly quote used as a Hebrew geresh ("צ`ילי") → apostrophe ("צ'ילי").
    .replace(/(?<=[א-ת])[`´‘’](?=[א-ת\s)\].,;:!?"]|$)/g, "'")
    .replace(/[ \t ]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim();
}

// ---------- durations / yield ----------

/** ISO-8601 duration ("PT1H30M", "P0DT0H45M") → minutes. Also accepts plain numbers. */
export function parseDuration(v: Json): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return Math.round(v);
  if (typeof v !== "string") return null;
  const m = v.trim().match(/^P(?:(\d+(?:\.\d+)?)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)?$/i);
  if (m) {
    const [, d, h, min, s] = m;
    const total = Number(d ?? 0) * 1440 + Number(h ?? 0) * 60 + Number(min ?? 0) + Number(s ?? 0) / 60;
    return total > 0 ? Math.round(total) : null;
  }
  const n = v.match(/^\s*(\d+)\s*$/);
  return n ? Number(n[1]) : null;
}

/** recipeYield can be 4, "4", "4 מנות", ["4", "4 servings"], "6-8"… → first number. */
export function parseYield(v: Json): number | null {
  for (const item of asArray(v as Json | Json[])) {
    if (typeof item === "number" && item > 0) return Math.round(item);
    if (typeof item === "string") {
      const m = item.match(/\d+/);
      if (m && Number(m[0]) > 0 && Number(m[0]) <= 500) return Number(m[0]);
    }
  }
  return null;
}

// ---------- ingredient lines ----------

const UNITS = [
  // Hebrew (longer forms first so "כפות" wins over "כף")
  "כוסות", "כוס", "כפות", "כף", "כפיות", "כפית", "גרם", "גר׳", "גר'", "גר", 'ק"ג', "ק״ג", "קילו", "קילוגרם",
  'מ"ל', "מ״ל", "מיליליטר", "ליטרים", "ליטר", "יחידות", "יחידה", "חבילות", "חבילה", "שקיות", "שקית",
  "קופסאות", "קופסה", "פחיות", "פחית", "שיני", "שן", "שיניים", "צרורות", "צרור", "פרוסות", "פרוסה",
  "קורט", "קמצוץ", "חופן", "ענפים", "ענף", "עלים", "מקלות", "מקל", "בקבוק",
  // English
  "cups", "cup", "tablespoons", "tablespoon", "tbsp", "teaspoons", "teaspoon", "tsp", "grams", "gram", "g",
  "kilograms", "kg", "ml", "milliliters", "liters", "liter", "l", "ounces", "ounce", "oz", "pounds", "pound", "lb",
  "lbs", "cloves", "clove", "pinch", "cans", "can", "slices", "slice", "packages", "package", "bunch",
];

const WORD_AMOUNTS: Record<string, string> = { חצי: "1/2", רבע: "1/4", שליש: "1/3", "שלושת רבעי": "3/4" };

const AMOUNT =
  String.raw`(?:\d+\s*\+\s*\d+\s*\/\s*\d+|\d+\s+\d+\s*\/\s*\d+|\d+\s*\/\s*\d+|\d+(?:[.,]\d+)?\s*[¼½¾⅓⅔⅛]?|[¼½¾⅓⅔⅛])`;
const QTY_RE = new RegExp(String.raw`^(${AMOUNT}(?:\s*[-–]\s*${AMOUNT})?)\s*`);

/** "2 כוסות קמח" → {quantity: "2", unit: "כוסות", name: "קמח"}. Lines without a leading amount stay whole. */
export function parseIngredientLine(raw: string): ImportedIngredient {
  let line = cleanText(raw).replace(/\s+/g, " ").replace(/^[-•*·]\s*/, "");
  for (const [word, frac] of Object.entries(WORD_AMOUNTS)) {
    if (line.startsWith(word + " ")) line = frac + line.slice(word.length);
  }
  const q = line.match(QTY_RE);
  if (!q) return { name: line, quantity: "", unit: "" };
  const quantity = normalizeQuantity(q[1]);
  let rest = line.slice(q[0].length);

  // "1.5 (כוס וחצי) כוסות אורז": a note right after the amount; move it to the end of the name.
  let note = "";
  const paren = rest.match(/^\(([^)]*)\)\s*/);
  if (paren) {
    note = ` (${paren[1]})`;
    rest = rest.slice(paren[0].length);
  }

  const u = matchUnit(rest);
  const unit = u?.unit ?? "";
  if (u) rest = u.rest;
  const name = (rest.replace(/^\s*(?:של\s+|of\s+)?/i, "").replace(/^[,\-–:]\s*/, "").trim() + note).trim();
  return { name: name || line, quantity, unit };
}

function normalizeQuantity(q: string): string {
  return q
    .replace(/\s*\+\s*/, " ") // "2 +1/3" → "2 1/3"
    .replace(/\s*\/\s*/g, "/")
    .replace(/\s*[-–]\s*/, "-")
    .trim();
}

/** Matches a known unit at the start of `text`. Hebrew has no \b, so a space/punctuation/end must follow. */
function matchUnit(text: string): { unit: string; rest: string } | null {
  for (const u of UNITS) {
    const escaped = u.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const m = text.match(new RegExp(`^(${escaped})(?=$|[\\s,.)\\-–])`, "i"));
    if (m) return { unit: m[1], rest: text.slice(m[0].length) };
  }
  return null;
}

/** Words that belong with the unit: "כפית שטוחה", "יחידות בינוניות". */
const UNIT_ADJECTIVES = new Set([
  "שטוחה", "שטוחות", "גדושה", "גדושות", "מלאה", "מלאות", "גדולה", "גדולות", "גדול", "גדולים",
  "בינונית", "בינוניות", "בינוני", "בינוניים", "קטנה", "קטנות", "קטן", "קטנים",
]);

/**
 * Parses the amount side of a "name - amount" list item, e.g. "2 כפות - סה"כ (20 גרם)", "כפית שטוחה",
 * "יחידה גדולה (322 גרם)". Returns null when the text does not start with an amount or a unit.
 */
export function parseAmountPhrase(text: string): { quantity: string; unit: string; notes: string[] } | null {
  const notes: string[] = [];
  let s = text
    .replace(/\s*[-–]\s*סה["״]כ/g, "")
    .replace(/\(([^)]*)\)/g, (_, inner: string) => {
      if (inner.trim()) notes.push(inner.trim());
      return " ";
    })
    .replace(/\s+/g, " ")
    .trim();

  let quantity = "";
  const q = s.match(QTY_RE);
  if (q) {
    quantity = normalizeQuantity(q[1]);
    s = s.slice(q[0].length);
  }
  let unit = "";
  const u = matchUnit(s);
  if (u) {
    unit = u.unit;
    s = u.rest;
    const adj = s.match(/^\s+([^\s\-–,]+)/);
    if (adj && UNIT_ADJECTIVES.has(adj[1])) {
      unit += ` ${adj[1]}`;
      s = s.slice(adj[0].length);
    }
  }
  if (!quantity && !unit) return null;
  const leftover = s
    .replace(/^[\s\-–,]+|[\s\-–,]+$/g, "")
    .replace(/\s*[-–]\s*/g, ", ")
    .trim();
  if (leftover) notes.unshift(leftover);
  return { quantity: quantity || "1", unit, notes };
}

/**
 * Some sites put only ingredient names in their structured data and show the amounts only in the
 * visible list ("סילאן - 2 כפות"). This reads such "name - amount" <li> items from the page.
 */
export function ingredientsFromHtmlList(html: string): ImportedIngredient[] {
  const result: ImportedIngredient[] = [];
  for (const m of html.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)) {
    // Block elements inside the item (remarks like "קצוץ דק") become separate lines.
    const [first, ...remarks] = cleanText(m[1].replace(/<(div|p)\b/gi, "\n<$1")).split("\n");
    const parts = first.match(/^(.{1,60}?)\s+[-–]\s+(.+)$/);
    if (!parts) continue;
    const amount = parseAmountPhrase(parts[2]);
    if (!amount) continue;
    const notes = [...amount.notes, ...remarks.map((r) => r.trim()).filter(Boolean)];
    const name = parts[1].trim();
    result.push({
      name: notes.length ? `${name} (${notes.join(", ")})` : name,
      quantity: amount.quantity,
      unit: amount.unit,
    });
  }
  return result;
}

// ---------- instructions ----------

/**
 * "1. מטגנים בצל. 2. מוסיפים עוף. 3. מגישים." on one line → three steps. Splits only on markers that
 * count up 1, 2, 3… in order, so numbers inside a step ("180 מעלות", "5-10 דקות") are left alone.
 */
export function splitInlineNumberedSteps(text: string): string[] {
  const first = text.match(/^\s*1[.)]\s+/);
  if (!first) return [text];
  const parts: string[] = [];
  let rest = text.slice(first[0].length);
  for (let n = 2; ; n++) {
    const marker = new RegExp(`(?:^|\\s)${n}[.)]\\s+`);
    const m = rest.match(marker);
    if (!m || m.index === undefined) break;
    parts.push(rest.slice(0, m.index));
    rest = rest.slice(m.index + m[0].length);
  }
  parts.push(rest);
  return parts.length > 1 ? parts.map((p) => p.trim()) : [text];
}

function collectSteps(v: Json, out: string[]) {
  for (const item of asArray(v as Json | Json[])) {
    if (typeof item === "string") {
      // A single string may hold all the steps, separated by newlines or <li>/<p>.
      cleanText(item)
        .split(/\n+/)
        .flatMap(splitInlineNumberedSteps)
        .map((s) => s.replace(/^\d+[.)]\s*/, "").trim())
        .filter(Boolean)
        .forEach((s) => out.push(s));
    } else if (isObj(item)) {
      const types = asArray(item["@type"] as Json).map(String);
      if (types.includes("HowToSection") || item.itemListElement) {
        const name = cleanText(item.name);
        if (name && types.includes("HowToSection")) out.push(`${name}:`);
        collectSteps(item.itemListElement, out);
      } else {
        const text = cleanText(item.text ?? item.name ?? item.description);
        if (text) out.push(text);
      }
    }
  }
}

// ---------- JSON-LD ----------

function findRecipeNode(node: Json): Obj | null {
  for (const item of asArray(node as Json | Json[])) {
    if (!isObj(item)) continue;
    const types = asArray(item["@type"] as Json).map((t) => String(t).toLowerCase());
    if (types.includes("recipe")) return item;
    for (const key of ["@graph", "mainEntity", "mainEntityOfPage", "itemListElement", "item"]) {
      if (item[key]) {
        const found = findRecipeNode(item[key]);
        if (found) return found;
      }
    }
  }
  return null;
}

function imageFrom(v: Json, base: string): string | null {
  for (const item of asArray(v as Json | Json[])) {
    const url = typeof item === "string" ? item : isObj(item) ? (item.url ?? item.contentUrl) : null;
    if (typeof url === "string" && url.trim()) {
      try {
        return new URL(decodeEntities(url.trim()), base).toString();
      } catch {
        /* ignore malformed */
      }
    }
  }
  return null;
}

function jsonLdBlocks(html: string): Json[] {
  const blocks: Json[] = [];
  const re = /<script[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi;
  for (const m of html.matchAll(re)) {
    const raw = m[1].trim().replace(/^<!--|-->$/g, "");
    try {
      blocks.push(JSON.parse(raw));
    } catch {
      // Some sites put raw control characters inside strings; try once more without them.
      try {
        blocks.push(JSON.parse(raw.replace(/[\u0000-\u001f]+/g, " ")));
      } catch {
        /* skip invalid block */
      }
    }
  }
  return blocks;
}

function metaContent(html: string, key: string): string | null {
  const re = new RegExp(
    `<meta[^>]+(?:property|name)\\s*=\\s*["']${key}["'][^>]*>|<meta[^>]+content\\s*=\\s*["'][^"']*["'][^>]+(?:property|name)\\s*=\\s*["']${key}["'][^>]*>`,
    "i",
  );
  const tag = html.match(re)?.[0];
  const content = tag?.match(/content\s*=\s*("([^"]*)"|'([^']*)')/i);
  const value = content?.[2] ?? content?.[3];
  return value ? cleanText(value) : null;
}

/** If most structured ingredients have no amount, prefer the page's visible "name - amount" list. */
function withVisibleAmounts(fromData: ImportedIngredient[], html: string): ImportedIngredient[] {
  const withAmount = fromData.filter((i) => i.quantity).length;
  if (fromData.length > 0 && withAmount >= fromData.length / 2) return fromData;
  const listed = ingredientsFromHtmlList(html);
  return listed.length >= 3 && listed.length >= fromData.length * 0.6 ? listed : fromData;
}

export function extractRecipeFromHtml(html: string, pageUrl: string): ImportedRecipe | null {
  let recipe: Obj | null = null;
  for (const block of jsonLdBlocks(html)) {
    recipe = findRecipeNode(block);
    if (recipe) break;
  }

  if (recipe) {
    const steps: string[] = [];
    collectSteps(recipe.recipeInstructions, steps);
    const title = cleanText(recipe.name) || metaContent(html, "og:title") || "";
    if (title) {
      return {
        title,
        description: cleanText(recipe.description),
        imageUrl: imageFrom(recipe.image, pageUrl) ?? imageFrom(metaContent(html, "og:image"), pageUrl),
        preparationTime: parseDuration(recipe.prepTime),
        // Some sites give only totalTime; then treat the remainder as cooking time.
        cookingTime:
          parseDuration(recipe.cookTime) ??
          (() => {
            const total = parseDuration(recipe.totalTime);
            const prep = parseDuration(recipe.prepTime) ?? 0;
            return total && total > prep ? total - prep : null;
          })(),
        servings: parseYield(recipe.recipeYield),
        ingredients: withVisibleAmounts(
          asArray((recipe.recipeIngredient ?? recipe.ingredients) as Json | Json[])
            .filter((x): x is string => typeof x === "string")
            .map(parseIngredientLine)
            .filter((i) => i.name),
          html,
        ),
        steps,
        structured: true,
      };
    }
  }

  // Fallback: page metadata only.
  const titleTag = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
  const title = metaContent(html, "og:title") ?? (titleTag ? cleanText(titleTag) : null);
  if (!title) return null;
  return {
    title,
    description: metaContent(html, "og:description") ?? metaContent(html, "description") ?? "",
    imageUrl: imageFrom(metaContent(html, "og:image"), pageUrl),
    preparationTime: null,
    cookingTime: null,
    servings: null,
    ingredients: [],
    steps: [],
    structured: false,
  };
}
