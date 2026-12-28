import type { MetadataRoute } from "next";
import { BRAND, BRAND_SHORT, TAGLINE } from "@/lib/brand";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: BRAND,
    short_name: BRAND_SHORT,
    description: TAGLINE,
    start_url: "/",
    display: "browser",
    background_color: "#f5f8fc",
    theme_color: "#02224f",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
