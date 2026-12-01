import sharp from "sharp";
import { UserFacingError } from "./repository";

export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
export const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif", "image/heic", "image/heif"];

/**
 * Normalizes any uploaded photo: applies EXIF rotation (phone photos), strips metadata
 * (including GPS location), limits it to 1600px and re-encodes as WebP.
 */
export async function optimizeImage(input: Buffer): Promise<Buffer> {
  if (input.byteLength > MAX_UPLOAD_BYTES) throw new UserFacingError("התמונה גדולה מדי (עד 15MB)");
  try {
    return await sharp(input, { failOn: "error" })
      .rotate()
      .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer();
  } catch {
    throw new UserFacingError("לא הצלחנו לקרוא את הקובץ. אפשר לנסות תמונה בפורמט JPG או PNG");
  }
}

export function dataUrlToBuffer(dataUrl: string): Buffer | null {
  const m = dataUrl.match(/^data:image\/[a-z0-9.+-]+;base64,(.+)$/i);
  return m ? Buffer.from(m[1], "base64") : null;
}
