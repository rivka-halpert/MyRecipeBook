import { ChefHat } from "lucide-react";

/**
 * Recipe photo or a warm placeholder. Images are already resized and converted to WebP at upload,
 * so a plain <img> with lazy loading is used (works for both local and Supabase URLs without config).
 */
export function RecipeImage({
  src,
  alt,
  className = "",
  eager = false,
}: {
  src: string | null;
  alt: string;
  className?: string;
  eager?: boolean;
}) {
  if (!src) {
    return (
      <div
        className={`grid place-items-center bg-gradient-to-br from-beige to-rose-light/70 text-brown/45 ${className}`}
        role="img"
        aria-label={`אין תמונה עבור ${alt}`}
      >
        <ChefHat className="h-1/3 max-h-16 w-1/3 max-w-16" strokeWidth={1.2} aria-hidden />
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- images are pre-optimized (WebP, max 1600px) at upload time
    <img
      src={src}
      alt={alt}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      className={`object-cover ${className}`}
    />
  );
}
