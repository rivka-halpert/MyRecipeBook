import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";
import { btn } from "@/components/ui/button";

export default function NotFound() {
  return (
    <EmptyState
      title="הדף לא נמצא"
      action={
        <Link href="/" className={btn("primary")}>
          חזרה לעמוד הראשי
        </Link>
      }
    >
      ייתכן שהמתכון או הקטגוריה נמחקו, או שהקישור שגוי.
    </EmptyState>
  );
}
