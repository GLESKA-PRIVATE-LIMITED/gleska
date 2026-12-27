import type { Metadata } from "next";
import { Archivo } from "next/font/google";
import "./globals.css";

// Wide geometric display face for major section headings (self-hosted by next/font at build time).
const displayFont = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-display", display: "swap" });

export const metadata: Metadata = {
  title: "GO LESKA AI",
  description: "AI FOR BUSINESSES AND INDUSTRIES.",
  icons: {
    icon: "/favicon.ico",
    shortcut: "/favicon.ico",
  },
};

import { LanguageProvider } from "@/context/LanguageContext";
import { AuthProvider } from "@/context/AuthContext";
import { IntlProvider } from "@/components/providers/IntlProvider";
import MSG91Cleanup from "@/components/providers/MSG91Cleanup";
import { Toaster } from "sonner";

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning className={displayFont.variable}>
      <body
        suppressHydrationWarning
        className="antialiased selection:bg-[var(--color-saffron)] selection:text-white"
      >
        <AuthProvider>
          <LanguageProvider>
            <IntlProvider>
              <MSG91Cleanup />
              {children}
              <Toaster position="top-right" richColors closeButton />
            </IntlProvider>
          </LanguageProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
