import type { Metadata, Viewport } from "next";
import { Assistant, Frank_Ruhl_Libre } from "next/font/google";
import "./globals.css";
import { SiteHeader } from "@/components/site-header";
import { ToastProvider } from "@/components/ui/toast";
import { Suspense } from "react";
import { getViewer } from "@/lib/auth/session";

const body = Assistant({
  variable: "--font-body",
  subsets: ["hebrew", "latin"],
  display: "swap",
});

const display = Frank_Ruhl_Libre({
  variable: "--font-display-serif",
  subsets: ["hebrew", "latin"],
  weight: ["500", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "ספר המתכונים שלי", template: "%s · ספר המתכונים שלי" },
  description: "ספר מתכונים דיגיטלי אישי – לשבת וליום חול",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#FAF7F0",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const viewer = await getViewer();
  return (
    <html lang="he" dir="rtl" className={`${body.variable} ${display.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <ToastProvider>
          <a
            href="#main"
            className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-cream"
          >
            דילוג לתוכן
          </a>
          <Suspense>
            <SiteHeader user={viewer && { name: viewer.name, isAdmin: viewer.isAdmin }} />
          </Suspense>
          <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-28 sm:px-6 sm:pt-10 md:pb-16">
            {children}
          </main>
        </ToastProvider>
      </body>
    </html>
  );
}
