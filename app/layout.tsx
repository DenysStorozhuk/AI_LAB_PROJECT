import type { Metadata, Viewport } from "next";
import "./globals.css";
import { LangProvider } from "../lib/i18n";
import { LanguageToggle } from "../components/LanguageToggle";

export const metadata: Metadata = {
  title: "POLE — Plan Out Loud Efficiently",
  description: "Скажи, що в голові — POLE перевірить, чи це реально вміщається у твій день.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#14161f",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="uk">
      <body>
        <LangProvider>
          <LanguageToggle />
          {children}
        </LangProvider>
      </body>
    </html>
  );
}
