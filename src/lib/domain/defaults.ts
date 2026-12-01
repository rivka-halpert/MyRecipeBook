import type { CategoryInput } from "./types";

/** Categories created on first run. They can be renamed or deleted later like any other category. */
export const DEFAULT_CATEGORIES: CategoryInput[] = [
  { name: "סלטים", groupName: "shabbat", icon: "salad" },
  { name: "מנות עיקריות", groupName: "shabbat", icon: "drumstick" },
  { name: "תוספות", groupName: "shabbat", icon: "wheat" },
  { name: "מנה אחרונה", groupName: "shabbat", icon: "cake" },
  { name: "ארוחת בוקר", groupName: "weekday", icon: "coffee" },
  { name: "ארוחת צהריים", groupName: "weekday", icon: "soup" },
  { name: "ארוחת ערב", groupName: "weekday", icon: "moon" },
];

export const UNIT_SUGGESTIONS = [
  "כוס",
  "כוסות",
  "כף",
  "כפות",
  "כפית",
  "כפיות",
  "גרם",
  'ק"ג',
  'מ"ל',
  "ליטר",
  "יחידה",
  "יחידות",
  "חבילה",
  "קורט",
  "שן",
  "שיניים",
  "צרור",
  "פרוסה",
  "פרוסות",
];
