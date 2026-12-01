"use client";

import { Globe, Lock, ShieldCheck } from "lucide-react";
import type { Visibility } from "@/lib/domain/types";
import { AdminCodeForm } from "@/components/admin-code-form";

/** "המתכונים שלי" or "מתכונים כלליים"; choosing general asks for the admin code when needed. */
export function VisibilityPicker({
  value,
  onChange,
  isAdmin,
  onAdminActivated,
  lockedGeneral,
}: {
  value: Visibility;
  onChange: (v: Visibility) => void;
  isAdmin: boolean;
  onAdminActivated: () => void;
  lockedGeneral: boolean;
}) {
  const options = [
    {
      value: "private" as const,
      title: "המתכונים שלי",
      text: "פרטי – רק את/ה רואה אותו",
      Icon: Lock,
      disabled: lockedGeneral,
    },
    {
      value: "general" as const,
      title: "מתכונים כלליים",
      text: isAdmin ? "כל המשתמשים יראו אותו" : "כל המשתמשים יראו אותו · דורש קוד מנהל",
      Icon: Globe,
      disabled: false,
    },
  ];

  return (
    <div className="space-y-4">
      <div role="radiogroup" aria-label="איפה לשמור את המתכון" className="grid gap-3 sm:grid-cols-2">
        {options.map((o) => {
          const checked = value === o.value;
          return (
            <label
              key={o.value}
              className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition-all has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-sage-dark ${
                checked ? "border-sage-dark bg-sage-light/60 shadow-soft" : "border-beige-dark bg-paper hover:border-sage"
              } ${o.disabled ? "pointer-events-none opacity-50" : ""}`}
            >
              <input
                type="radio"
                name="visibility-choice"
                className="sr-only"
                checked={checked}
                disabled={o.disabled}
                onChange={() => onChange(o.value)}
              />
              <span
                className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${
                  checked ? "bg-sage-dark text-white" : "bg-beige text-brown"
                }`}
                aria-hidden
              >
                <o.Icon className="h-5 w-5" />
              </span>
              <span>
                <span className="block font-semibold">{o.title}</span>
                <span className="hint">{o.text}</span>
              </span>
            </label>
          );
        })}
      </div>

      {lockedGeneral && (
        <p className="hint">
          זה מתכון כללי שמישהו אחר יצר, ולכן הוא נשאר כללי. כדי לקבל גרסה פרטית אפשר להשתמש ב&quot;העתקה למתכונים שלי&quot;.
        </p>
      )}

      {value === "general" &&
        (isAdmin ? (
          <p className="flex items-center gap-2 text-sm font-semibold text-sage-dark">
            <ShieldCheck className="h-4 w-4" aria-hidden />
            יש לך הרשאות מנהל – אפשר לשמור במתכונים הכלליים
          </p>
        ) : (
          <div className="rounded-2xl bg-rose-light/60 p-4">
            <p className="mb-3 font-semibold">כדי לשמור במתכונים הכלליים צריך קוד מנהל</p>
            <AdminCodeForm compact onActivated={onAdminActivated} />
          </div>
        ))}
    </div>
  );
}
