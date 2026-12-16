import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import { env } from "@/lib/env";
import "./globals.css";

const archivo = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-archivo" });

export const metadata: Metadata = {
  metadataBase: new URL(env("NEXT_PUBLIC_SITE_URL")),
  title: {
    default: "PureFlow Filtration: filters that arrive before you need them",
    template: "%s · PureFlow Filtration",
  },
  description:
    "One supplier for air, water and industrial filters: homes, restaurants and plants. Sold online, on subscription, and delivered and replaced by hand around Dayton and Springfield, Ohio.",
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
