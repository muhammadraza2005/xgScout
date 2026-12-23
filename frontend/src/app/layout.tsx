import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "xgScout — Tactical Scouting & Matchday Zine",
  description:
    "European football recruitment committee and opposition matchday briefing workstation",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-paper font-sans text-[15px] leading-6 text-ink selection:bg-gold/30 selection:text-ink">
        {children}
      </body>
    </html>
  );
}
