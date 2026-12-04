import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/rubik";
import "./globals.css";
import { SITE_URL } from "@/lib/config";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  // A page's own title comes first: "Werewolf — Ominigames".
  title: { default: "Ominigames — party games", template: "%s — Ominigames" },
  description: "Party games for friends in one room, each on their own phone: Impostor and Werewolf. Free, no ads. English and Mongolian.",
  appleWebApp: { capable: true, title: "Ominigames", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#cf3a2b",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
