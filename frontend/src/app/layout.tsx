import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "xgScout — Recruitment Committee & Matchday Tactical Console",
  description:
    "Multi-agent European football scouting committee and opposition matchday briefing workstation",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-canvas font-sans text-slate-100 selection:bg-turf/20 selection:text-slate-100">
        {children}
      </body>
    </html>
  );
}
