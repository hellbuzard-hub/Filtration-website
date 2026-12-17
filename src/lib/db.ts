import "server-only";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { env } from "./env";

// Prisma uses parameterised queries for every operation, which is our primary
// SQL-injection defence. Never build SQL strings with $queryRawUnsafe.

const onWorkers = typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers";

function createClient() {
  const adapter = new PrismaPg({
    connectionString: env("DATABASE_URL"),
    // A Worker request may hold only a few connections open at once.
    ...(onWorkers && { max: 5 }),
  });
  return new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
    // Error messages name the fields involved, never the values in the query.
    errorFormat: "minimal",
  });
}

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

// On Cloudflare Workers a connection opened during one request can't be used
// by another, so each request gets its own client, found through the
// request's execution context and dropped with it.
const perRequest = new WeakMap<object, PrismaClient>();

/**
 * The database client. On Node.js (next start, scripts, tests) one shared
 * client, created lazily and kept across dev hot reloads; on Workers, one per
 * request.
 */
export function db(): PrismaClient {
  if (onWorkers) {
    const { ctx } = getCloudflareContext();
    let client = perRequest.get(ctx);
    if (!client) {
      client = createClient();
      perRequest.set(ctx, client);
    }
    return client;
  }
  globalForPrisma.prisma ??= createClient();
  return globalForPrisma.prisma;
}
