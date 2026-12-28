import type { Metadata, Viewport } from "next";
import { Archivo, Marcellus } from "next/font/google";
import { BRAND, TAGLINE } from "@/lib/brand";
import { env } from "@/lib/env";
import "./globals.css";

const archivo = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-archivo" });
const marcellus = Marcellus({ subsets: ["latin"], weight: "400", variable: "--font-marcellus" });

const description =
  "Air and water filter service for homes, hotels, restaurants and industrial sites near Dayton and Springfield, Ohio. We bring every filter, fit it and take the old one away.";

export const metadata: Metadata = {
  metadataBase: new URL(env("NEXT_PUBLIC_SITE_URL")),
  title: { default: `${BRAND} | ${TAGLINE}`, template: `%s | ${BRAND}` },
  description,
  applicationName: BRAND,
  openGraph: { type: "website", siteName: BRAND, locale: "en_US" },
  twitter: { card: "summary_large_image" },
  // No phone number is published, so a phone must not turn part and model numbers into call links.
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#02224f",
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${archivo.variable} ${marcellus.variable} h-full`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
