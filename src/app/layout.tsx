import type { Metadata, Viewport } from "next";
import { Header } from "@/components/header";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Pit Board", template: "%s · Pit Board" },
  description: "You raise it. We fix it. Everyone sees it. The IMF service standard for IIFT Kolkata.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#ffffff" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-IN">
      <body className="min-h-dvh font-sans antialiased">
        <Header />
        <main id="main" className="mx-auto max-w-5xl px-4 pb-16 pt-4">
          {children}
        </main>
      </body>
    </html>
  );
}
