import type { Metadata, Viewport } from "next";
import { bodyFont, headingFont } from "@/styles/fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Safari Social",
    template: "%s · Safari Social",
  },
  description:
    "Social media workspace for Safari Car Wash, built by Catilist.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#eae7d1",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${bodyFont.variable} ${headingFont.variable}`}>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
