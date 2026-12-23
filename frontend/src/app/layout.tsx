import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "xgScout — Recruitment Committee & Matchday Tactical Dossier",
  description:
    "European football recruitment committee and opposition matchday tactical analysis workstation",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-canvas font-sans text-[14px] leading-5 text-ink selection:bg-ember/15 selection:text-ink">
        {children}
      </body>
    </html>
  );
}
