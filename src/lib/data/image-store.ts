import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import path from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@supabase/supabase-js";

/** Stores already-optimized recipe images (webp). */
export interface ImageStore {
  save(data: Buffer, contentType: string): Promise<string>;
  /** Deletes an image previously returned by save(). Ignores URLs it does not own. */
  remove(url: string): Promise<void>;
  /** Duplicates an image this store owns and returns the new URL; other URLs are returned unchanged. */
  copy(url: string): Promise<string | null>;
  /** Reads a locally stored image by file name (local mode only). */
  read?(name: string): Promise<Buffer | null>;
}

export const LOCAL_IMAGE_PREFIX = "/api/images/";
const SAFE_NAME = /^[0-9a-f-]{36}\.(webp|jpg|png)$/;

export class LocalImageStore implements ImageStore {
  constructor(private dir: string) {}

  async save(data: Buffer): Promise<string> {
    await mkdir(this.dir, { recursive: true });
    const name = `${randomUUID()}.webp`;
    await writeFile(path.join(this.dir, name), data);
    return LOCAL_IMAGE_PREFIX + name;
  }

  async remove(url: string): Promise<void> {
    if (!url.startsWith(LOCAL_IMAGE_PREFIX)) return;
    const name = url.slice(LOCAL_IMAGE_PREFIX.length);
    if (!SAFE_NAME.test(name)) return;
    await unlink(path.join(this.dir, name)).catch(() => {});
  }

  async copy(url: string): Promise<string | null> {
    if (!url.startsWith(LOCAL_IMAGE_PREFIX)) return url;
    const data = await this.read(url.slice(LOCAL_IMAGE_PREFIX.length));
    return data ? this.save(data) : null;
  }

  /** Reads an image for the /api/images route. Returns null for unknown or unsafe names. */
  async read(name: string): Promise<Buffer | null> {
    if (!SAFE_NAME.test(name)) return null;
    return readFile(path.join(this.dir, name)).catch(() => null);
  }
}

export const SUPABASE_BUCKET = "recipe-images";

export class SupabaseImageStore implements ImageStore {
  private sb: SupabaseClient;

  constructor(url: string, serviceRoleKey: string) {
    this.sb = createClient(url, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
  }

  async save(data: Buffer, contentType: string): Promise<string> {
    const name = `${randomUUID()}.webp`;
    const { error } = await this.sb.storage
      .from(SUPABASE_BUCKET)
      .upload(name, data, { contentType, cacheControl: "31536000", upsert: false });
    if (error) throw new Error(`Image upload failed: ${error.message}`);
    return this.sb.storage.from(SUPABASE_BUCKET).getPublicUrl(name).data.publicUrl;
  }

  async copy(url: string): Promise<string | null> {
    const marker = `/${SUPABASE_BUCKET}/`;
    const idx = url.indexOf(marker);
    if (idx === -1) return url;
    const name = url.slice(idx + marker.length);
    if (!SAFE_NAME.test(name)) return url;
    const copyName = `${randomUUID()}.webp`;
    const { error } = await this.sb.storage.from(SUPABASE_BUCKET).copy(name, copyName);
    if (error) return null;
    return this.sb.storage.from(SUPABASE_BUCKET).getPublicUrl(copyName).data.publicUrl;
  }

  async remove(url: string): Promise<void> {
    const marker = `/${SUPABASE_BUCKET}/`;
    const idx = url.indexOf(marker);
    if (idx === -1) return;
    const name = url.slice(idx + marker.length);
    if (!SAFE_NAME.test(name)) return;
    await this.sb.storage.from(SUPABASE_BUCKET).remove([name]);
  }
}
