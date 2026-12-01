/** Shared button styles (used by <button> and <Link>). */
type Variant = "primary" | "secondary" | "ghost" | "danger" | "soft";
type Size = "sm" | "md" | "lg" | "icon";

const base =
  "inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-all duration-200 select-none disabled:opacity-50 disabled:pointer-events-none active:scale-[0.97] whitespace-nowrap";

const variants: Record<Variant, string> = {
  primary: "bg-brown text-cream shadow-soft hover:bg-brown-dark hover:shadow-lift",
  secondary: "bg-paper text-ink border border-beige-dark hover:border-brown/40 hover:bg-white",
  soft: "bg-beige/70 text-ink hover:bg-beige",
  ghost: "text-ink-soft hover:text-ink hover:bg-beige/60",
  danger: "bg-danger text-white hover:brightness-95",
};

const sizes: Record<Size, string> = {
  sm: "h-9 px-4 text-sm",
  md: "h-11 px-5 text-[0.95rem]",
  lg: "h-13 px-7 text-base",
  icon: "h-11 w-11",
};

export function btn(variant: Variant = "primary", size: Size = "md", extra = ""): string {
  return `${base} ${variants[variant]} ${sizes[size]} ${extra}`;
}
