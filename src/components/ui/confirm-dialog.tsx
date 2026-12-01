"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { btn } from "./button";

interface Props {
  open: boolean;
  title: string;
  children?: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Accessible confirmation dialog built on the native <dialog> element (focus trap + Esc for free). */
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  cancelLabel = "ביטול",
  danger,
  busy,
  onConfirm,
  onCancel,
}: Props) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onCancel();
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-3xl bg-paper p-0 text-ink shadow-lift backdrop:bg-ink/40 backdrop:backdrop-blur-[2px] open:animate-fade-up"
      aria-labelledby="confirm-title"
    >
      <div className="p-6 sm:p-7">
        <h2 id="confirm-title" className="text-xl font-bold">
          {title}
        </h2>
        {children && <div className="mt-3 text-ink-soft">{children}</div>}
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <button type="button" className={btn("secondary")} onClick={onCancel} disabled={busy}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className={btn(danger ? "danger" : "primary")}
            onClick={onConfirm}
            disabled={busy}
            autoFocus
          >
            {busy ? "רק רגע…" : confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}
