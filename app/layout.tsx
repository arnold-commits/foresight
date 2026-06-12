import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Foresight — see your money decision before you make it",
  description:
    "Describe a business decision in plain English. Foresight builds a personalized financial model, runs conservative / expected / optimistic scenarios with U.S. tax implications, and shows you the future on an interactive timeline.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen font-sans">{children}</body>
    </html>
  );
}
