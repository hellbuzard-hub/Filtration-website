import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import { env } from "@/lib/env";
import "./globals.css";

const archivo = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-archivo" });

export const metadata: Metadata = {
  metadataBase: new URL(env("NEXT_PUBLIC_SITE_URL")),
  title: {
    default: "Filtronix | The right filter. At the right time. Without hassle.",
    template: "%s | Filtronix",
  },
  description:
    "Shop Filtronix air, water and industrial filters online and in person. Ask about local delivery and installation near Dayton and Springfield, Ohio.",
};

export const viewport: Viewport = {
  themeColor: "#163646",
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${archivo.variable} h-full`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
