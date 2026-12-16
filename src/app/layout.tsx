import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import { env } from "@/lib/env";
import "./globals.css";

const archivo = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-archivo" });

export const metadata: Metadata = {
  metadataBase: new URL(env("NEXT_PUBLIC_SITE_URL")),
  title: { default: "PureFlow Filtration: water and air filters on schedule", template: "%s · PureFlow Filtration" },
  description:
    "Water and air filters for homes and facilities, matched to your equipment and delivered before they're due. Skip, move or pause any delivery.",
};

export const viewport: Viewport = {
  themeColor: "#0e2a33",
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${archivo.variable} h-full`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
