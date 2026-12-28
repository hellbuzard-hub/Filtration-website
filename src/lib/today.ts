import "server-only";
import { connection } from "next/server";
import { localDay } from "@/lib/subscriptions/schedule";

/** Today's date in Ohio (yyyy-mm-dd), computed per request rather than at build time. */
export async function today() {
  await connection();
  return localDay(Date.now());
}
