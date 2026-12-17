import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { env } from "./env";

// Prisma uses parameterised queries for every operation, which is our primary
// SQL-injection defence. Never build SQL strings with $queryRawUnsafe.

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function createClient() {
  const adapter = new PrismaPg({ connectionString: env("DATABASE_URL") });
  return new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
    // Error messages name the fields involved, never the values in the query.
    errorFormat: "minimal",
  });
}

/** Lazily-created singleton (survives Next.js dev hot reloads). */
export function db(): PrismaClient {
  if (!globalForPrisma.prisma) globalForPrisma.prisma = createClient();
  return globalForPrisma.prisma;
}
