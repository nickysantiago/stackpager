import type { Metadata } from "next";
import { Geist, Geist_Mono, VT323 } from "next/font/google";
import { themeScript } from "@/lib/theme";
import "./globals.css";

const sans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const mono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
const lcd = VT323({ variable: "--font-vt323", subsets: ["latin"], weight: "400" });

export const metadata: Metadata = {
  title: { default: "Stackpager", template: "%s | Stackpager" },
  description:
    "Pick the tools you run. Stackpager watches them for vulnerabilities and important news, then emails you.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // The script below may set data-theme before React hydrates this element.
    <html lang="en" className={`${sans.variable} ${mono.variable} ${lcd.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
