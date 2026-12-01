import { z } from "zod";

/** Centralized validation, shared by the form (client) and the server actions (server). */

const optionalMinutes = z
  .union([z.number(), z.nan(), z.null()])
  .transform((v) => (v == null || Number.isNaN(v) ? null : v))
  .refine((v) => v == null || (Number.isInteger(v) && v >= 0 && v <= 10000), {
    message: "יש להזין מספר דקות שלם וחיובי",
  });

const optionalServings = z
  .union([z.number(), z.nan(), z.null()])
  .transform((v) => (v == null || Number.isNaN(v) ? null : v))
  .refine((v) => v == null || (Number.isInteger(v) && v >= 1 && v <= 500), {
    message: "מספר המנות צריך להיות מספר שלם בין 1 ל־500",
  });

export const ingredientSchema = z.object({
  name: z.string().trim().max(200, "שם המצרך ארוך מדי"),
  quantity: z.string().trim().max(50, "הכמות ארוכה מדי"),
  unit: z.string().trim().max(50, "יחידת המידה ארוכה מדי"),
});

export const stepSchema = z.object({
  description: z.string().trim().max(5000, "שלב ההכנה ארוך מדי"),
});

export const recipeFormSchema = z.object({
  title: z.string().trim().min(1, "חובה לתת למתכון שם").max(200, "שם המתכון ארוך מדי"),
  description: z.string().trim().max(2000, "התיאור ארוך מדי"),
  imageUrl: z.string().max(2000).nullable(),
  preparationTime: optionalMinutes,
  cookingTime: optionalMinutes,
  servings: optionalServings,
  notes: z.string().trim().max(10000, "ההערות ארוכות מדי"),
  sourceUrl: z
    .string()
    .trim()
    .max(2000, "הקישור ארוך מדי")
    .refine((v) => v === "" || /^https?:\/\/\S+$/i.test(v), {
      message: "יש להזין קישור מלא לאתר (מועתק משורת הכתובת)",
    })
    .nullable()
    .transform((v) => (v ? v : null)),
  isFavorite: z.boolean(),
  visibility: z.enum(["private", "general"]),
  categoryIds: z.array(z.string().min(1)).max(100),
  ingredients: z.array(ingredientSchema).max(200),
  steps: z.array(stepSchema).max(200),
});

export type RecipeFormValues = z.input<typeof recipeFormSchema>;
export type RecipeFormOutput = z.output<typeof recipeFormSchema>;

/** Validates and normalizes recipe input: drops empty ingredient rows / steps and duplicate category ids. */
export const recipeInputSchema = recipeFormSchema.transform((r) => ({
  ...r,
  categoryIds: [...new Set(r.categoryIds)],
  ingredients: r.ingredients.filter((i) => i.name.length > 0),
  steps: r.steps.filter((s) => s.description.length > 0),
}));

const emailField = z.string().trim().toLowerCase().email("כתובת האימייל אינה תקינה").max(200, "האימייל ארוך מדי");

export const loginSchema = z.object({
  email: emailField,
  password: z.string().min(1, "נא להזין סיסמה").max(200),
});

export const registerSchema = z.object({
  name: z.string().trim().min(1, "נא להזין שם").max(60, "השם ארוך מדי"),
  email: emailField,
  password: z.string().min(8, "הסיסמה צריכה להכיל לפחות 8 תווים").max(200, "הסיסמה ארוכה מדי"),
  signupCode: z.string().trim().max(100).optional(),
});

export const categoryInputSchema = z.object({
  name: z.string().trim().min(1, "חובה לתת לקטגוריה שם").max(60, "שם הקטגוריה ארוך מדי"),
  groupName: z.string().trim().min(1, "יש לבחור קבוצה").max(60, "שם הקבוצה ארוך מדי"),
  icon: z.string().trim().min(1).max(40),
});

/** Shape of a JSON backup file (see /api/export). */
export const backupSchema = z.object({
  app: z.literal("my-recipe-book"),
  version: z.literal(1),
  exportedAt: z.string(),
  categories: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      groupName: z.string(),
      icon: z.string(),
      sortOrder: z.number().optional(),
    }),
  ),
  recipes: z.array(
    z.object({
      id: z.string(),
      title: z.string().min(1),
      description: z.string().default(""),
      image: z.string().nullable().optional(),
      preparationTime: z.number().nullable().optional(),
      cookingTime: z.number().nullable().optional(),
      servings: z.number().nullable().optional(),
      notes: z.string().default(""),
      sourceUrl: z.string().nullable().optional(),
      isFavorite: z.boolean().default(false),
      createdAt: z.string().optional(),
      categoryIds: z.array(z.string()).default([]),
      ingredients: z.array(ingredientSchema).default([]),
      steps: z.array(stepSchema).default([]),
    }),
  ),
});

export type Backup = z.infer<typeof backupSchema>;
