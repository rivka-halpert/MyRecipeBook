/** Hebrew-friendly formatting helpers. */

export function formatMinutes(total: number): string {
  if (total < 60) return `${total} דק׳`;
  const h = Math.floor(total / 60);
  const m = total % 60;
  const hours = h === 1 ? "שעה" : h === 2 ? "שעתיים" : `${h} שעות`;
  return m ? `${hours} ו־${m} דק׳` : hours;
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("he-IL", { day: "numeric", month: "long", year: "numeric" });
}

export function recipeCountLabel(n: number): string {
  if (n === 0) return "אין מתכונים";
  if (n === 1) return "מתכון אחד";
  return `${n} מתכונים`;
}
