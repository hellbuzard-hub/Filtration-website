import "server-only";
import { connection } from "next/server";
import { isoDay } from "@/lib/subscriptions/schedule";

/** Today's date (UTC, yyyy-mm-dd), computed per request rather than at build time. */
export async function today() {
  await connection();
  return isoDay(Date.now());
}
