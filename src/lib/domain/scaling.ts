/**
 * Servings scaling. Quantities are stored as free text ("2", "1/2", "1½", "2-3", "לפי הטעם")
 * exactly as the user typed them; scaling only changes what is displayed.
 */

const UNICODE_FRACTIONS: Record<string, number> = {
  "¼": 1 / 4,
  "½": 1 / 2,
  "¾": 3 / 4,
  "⅓": 1 / 3,
  "⅔": 2 / 3,
  "⅛": 1 / 8,
  "⅜": 3 / 8,
  "⅝": 5 / 8,
  "⅞": 7 / 8,
};

const DISPLAY_FRACTIONS: [number, string][] = [
  [1 / 8, "⅛"],
  [1 / 4, "¼"],
  [1 / 3, "⅓"],
  [3 / 8, "⅜"],
  [1 / 2, "½"],
  [5 / 8, "⅝"],
  [2 / 3, "⅔"],
  [3 / 4, "¾"],
  [7 / 8, "⅞"],
];

/** Parses a single amount: "2", "1.5", "1,5", "1/2", "1 1/2", "½", "1½". Returns null if not numeric. */
export function parseAmount(raw: string): number | null {
  const s = raw.trim();
  if (!s) return null;

  let m = s.match(/^(\d+)?\s*([¼½¾⅓⅔⅛⅜⅝⅞])$/);
  if (m) return (m[1] ? Number(m[1]) : 0) + UNICODE_FRACTIONS[m[2]];

  m = s.match(/^(\d+)\s+(\d+)\s*\/\s*(\d+)$/);
  if (m && Number(m[3]) !== 0) return Number(m[1]) + Number(m[2]) / Number(m[3]);

  m = s.match(/^(\d+)\s*\/\s*(\d+)$/);
  if (m && Number(m[2]) !== 0) return Number(m[1]) / Number(m[2]);

  m = s.match(/^\d+(?:[.,]\d+)?$/);
  if (m) return Number(s.replace(",", "."));

  return null;
}

/** Formats a number for a cook: 0.5 → "½", 1.25 → "1¼", 2.4 → "2.4". */
export function formatAmount(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "0";
  const whole = Math.floor(value);
  const frac = value - whole;
  if (frac < 0.02) return String(whole);
  if (frac > 0.98) return String(whole + 1);
  // Only use a fraction glyph for small amounts, where cooks think in fractions.
  if (value < 20) {
    for (const [f, glyph] of DISPLAY_FRACTIONS) {
      if (Math.abs(frac - f) < 0.02) return whole ? `${whole}${glyph}` : glyph;
    }
  }
  const rounded = value < 10 ? Math.round(value * 100) / 100 : Math.round(value * 10) / 10;
  return String(rounded);
}

/**
 * Scales a free-text quantity by a factor. Ranges ("2-3") scale on both ends.
 * Text that is not a number ("לפי הטעם", "קורט") is returned unchanged.
 */
export function scaleQuantity(quantity: string, factor: number): string {
  const q = quantity.trim();
  if (!q || factor === 1 || !Number.isFinite(factor) || factor <= 0) return quantity;

  const range = q.match(/^(.+?)\s*[-–—]\s*(.+)$/);
  if (range) {
    const a = parseAmount(range[1]);
    const b = parseAmount(range[2]);
    if (a != null && b != null) return `${formatAmount(a * factor)}–${formatAmount(b * factor)}`;
  }

  const n = parseAmount(q);
  return n == null ? quantity : formatAmount(n * factor);
}

export function servingsFactor(original: number | null, target: number): number {
  if (!original || original <= 0 || !target || target <= 0) return 1;
  return target / original;
}
