"use client";

import { useRef, useState } from "react";
import { ImagePlus, RefreshCw, Trash2 } from "lucide-react";
import { btn } from "@/components/ui/button";

export interface ImageState {
  /** URL already stored (existing recipe or a previous successful upload). */
  url: string | null;
  /** A newly chosen file not uploaded yet. */
  file: File | null;
  /** Object URL for previewing `file` (created when the file is picked). */
  preview?: string | null;
}

/** Downscales big phone photos in the browser before upload (faster on mobile data). Falls back to the original. */
export async function shrinkImage(file: File, max = 2400): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size < 3 * 1024 * 1024) return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", 0.9));
    return blob ?? file;
  } catch {
    return file; // e.g. HEIC on browsers that cannot decode it; the server will try.
  }
}

export function ImagePicker({
  value,
  onChange,
  title,
}: {
  value: ImageState;
  onChange: (v: ImageState) => void;
  title: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const shown = value.preview ?? value.url;

  const update = (next: ImageState) => {
    if (value.preview) URL.revokeObjectURL(value.preview);
    onChange(next);
  };

  const pick = (files: FileList | null) => {
    const f = files?.[0];
    if (f && f.type.startsWith("image/")) update({ url: null, file: f, preview: URL.createObjectURL(f) });
  };

  return (
    <div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="sr-only"
        id="recipe-image"
        onChange={(e) => {
          pick(e.target.files);
          e.target.value = "";
        }}
      />
      {shown ? (
        <div className="group relative overflow-hidden rounded-2xl bg-beige">
          {/* eslint-disable-next-line @next/next/no-img-element -- local preview / pre-optimized image */}
          <img src={shown} alt={title ? `תמונה של ${title}` : "תמונת המתכון"} className="aspect-[16/10] w-full object-cover" />
          <div className="absolute inset-x-0 bottom-0 flex flex-wrap justify-end gap-2 bg-gradient-to-t from-ink/50 to-transparent p-3 pt-10">
            <button type="button" className={btn("secondary", "sm")} onClick={() => inputRef.current?.click()}>
              <RefreshCw className="h-4 w-4" aria-hidden />
              החלפת תמונה
            </button>
            <button
              type="button"
              className={btn("secondary", "sm", "text-danger")}
              onClick={() => update({ url: null, file: null })}
            >
              <Trash2 className="h-4 w-4" aria-hidden />
              הסרה
            </button>
          </div>
        </div>
      ) : (
        <label
          htmlFor="recipe-image"
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            pick(e.dataTransfer.files);
          }}
          className={`flex aspect-[16/10] w-full cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed text-center transition-colors ${
            dragging ? "border-sage-dark bg-sage-light" : "border-beige-dark bg-cream hover:border-sage hover:bg-sage-light/40"
          }`}
        >
          <span className="grid h-16 w-16 place-items-center rounded-full bg-paper text-sage-dark shadow-soft">
            <ImagePlus className="h-7 w-7" strokeWidth={1.6} aria-hidden />
          </span>
          <span className="font-semibold">הוספת תמונה</span>
          <span className="hint px-4">צילום מהטלפון, בחירה מהגלריה או גרירה של קובץ לכאן</span>
        </label>
      )}
    </div>
  );
}
