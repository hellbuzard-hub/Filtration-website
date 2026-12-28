import Image from "next/image";
import Link from "next/link";
import { BRAND } from "@/lib/brand";

/**
 * The company logo, without its small line of text, which can't be read at this size. The drop on its own is the app and tab icon (src/app/icon.png, apple-icon.png, favicon.ico).
 */
export function Logo() {
  return (
    <Link href="/" className="block shrink-0" aria-label={`${BRAND} home`}>
      <Image src="/pureholt-logo.webp" alt="" width={150} height={48} loading="eager" className="h-10 w-auto sm:h-12" />
    </Link>
  );
}
