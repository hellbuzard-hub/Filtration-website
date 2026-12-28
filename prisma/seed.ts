/**
 * Seed script. Idempotent: safe to run again after catalog edits.
 *   npm run db:seed
 *
 * - Upserts suppliers by slug, products by slug and variants by SKU.
 * - Creates the first admin from SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD.
 * - Creates a demo customer with sample locations only when SEED_DEMO_EMAIL
 *   and SEED_DEMO_PASSWORD are set (local development and CI, never production).
 * No credentials are hard-coded.
 */
import { config } from "dotenv";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { products, suppliers } from "./data/catalog";
import { BRAND } from "../src/lib/brand";
import { emailSchema, passwordSchema } from "../src/lib/validation";
import { addDays, isoDay } from "../src/lib/subscriptions/schedule";

config({ path: ".env.local" });
config();

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set (see .env.example)");

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });

async function seedSuppliers() {
  const ids = new Map<string, string>();
  for (const { slug, ...data } of suppliers) {
    const s = await prisma.supplier.upsert({ where: { slug }, create: { slug, ...data }, update: data });
    ids.set(slug, s.id);
  }
  return ids;
}

async function seedCatalog(supplierIds: Map<string, string>) {
  for (const { variants, ...p } of products) {
    const data = { ...p, partNumbers: (p.partNumbers ?? []).map((n) => n.toUpperCase()), fits: p.fits ?? [] };
    const product = await prisma.product.upsert({
      where: { slug: p.slug },
      create: data,
      update: { ...data, active: true },
    });
    for (const { supplier, ...v } of variants) {
      const supplierId = supplier ? supplierIds.get(supplier) : undefined;
      if (supplier && !supplierId) throw new Error(`Unknown supplier ${supplier} on ${v.sku}`);
      const vData = {
        ...v,
        active: true,
        packSize: v.packSize ?? 1,
        productId: product.id,
        supplierId: supplierId ?? null,
      };
      await prisma.variant.upsert({ where: { sku: v.sku }, create: vData, update: vData });
    }
  }
  // Retire anything no longer in the catalog. Never delete: subscriptions and
  // (later) orders still point at old variants.
  const retiredProducts = await prisma.product.updateMany({
    where: { slug: { notIn: products.map((p) => p.slug) }, active: true },
    data: { active: false },
  });
  const retiredVariants = await prisma.variant.updateMany({
    where: { sku: { notIn: products.flatMap((p) => p.variants.map((v) => v.sku)) }, active: true },
    data: { active: false },
  });
  if (retiredProducts.count || retiredVariants.count) {
    console.log(
      `Retired ${retiredProducts.count} products and ${retiredVariants.count} variants no longer in the catalog`,
    );
  }
  const count = products.reduce((n, p) => n + p.variants.length, 0);
  console.log(`Catalog: ${products.length} products, ${count} variants, ${suppliers.length} suppliers`);
}

async function seedUser(prefix: "SEED_ADMIN" | "SEED_DEMO", role: "ADMIN" | "CUSTOMER", name: string) {
  const rawEmail = process.env[`${prefix}_EMAIL`];
  const rawPassword = process.env[`${prefix}_PASSWORD`];
  if (!rawEmail || !rawPassword) {
    console.log(`${prefix}_EMAIL / ${prefix}_PASSWORD not set: skipping ${role.toLowerCase()} account`);
    return null;
  }
  const email = emailSchema.parse(rawEmail);
  const password = passwordSchema.parse(rawPassword);
  const passwordHash = await bcrypt.hash(password, 12);
  const user = await prisma.user.upsert({
    where: { email },
    create: { email, name, passwordHash, role },
    update: { passwordHash, role },
  });
  // An admin made before the rebrand still has the old company name. A name someone chose is left alone.
  await prisma.user.updateMany({ where: { email, name: "Filtronix admin" }, data: { name } });
  console.log(`${role === "ADMIN" ? "Admin" : "Demo customer"} ready: ${email}`);
  return user;
}

/**
 * Sample locations for the demo customer: a home inside the service area,
 * an office outside it and a restaurant on Industrial service. Each is created
 * once, by name, so re-running the seed adds new ones without duplicating.
 */
async function seedDemoLocations(userId: string) {
  const existing = new Set(
    (await prisma.location.findMany({ where: { userId }, select: { name: true } })).map((l) => l.name),
  );
  const today = isoDay(Date.now());
  const day = (offset: number) => new Date(`${addDays(today, offset)}T00:00:00Z`);
  const variant = async (sku: string) => (await prisma.variant.findUniqueOrThrow({ where: { sku } })).id;

  type Sub = {
    sku: string;
    label: string;
    quantity?: number;
    plan?: "VALUE" | "GOOD" | "BEST" | "INDUSTRIAL";
    interval: number;
    age: number;
    paused?: boolean;
  };
  const subs = async (list: Sub[]) =>
    Promise.all(
      list.map(async (s) => ({
        variantId: await variant(s.sku),
        label: s.label,
        quantity: s.quantity ?? 1,
        plan: s.plan ?? "GOOD",
        intervalDays: s.interval,
        installedOn: day(-s.age),
        // Visit 7 days before due, never in the past.
        nextShipOn: s.paused ? null : day(Math.max(0, s.interval - s.age - 7)),
        status: s.paused ? ("PAUSED" as const) : ("ACTIVE" as const),
      })),
    );

  if (!existing.has("Home"))
    await prisma.location.create({
      data: {
        userId,
        name: "Home",
        kind: "HOME",
        line1: "41 Alder Lane",
        city: "Kettering",
        region: "OH",
        postalCode: "45429",
        subscriptions: {
          create: await subs([
            { sku: "PF-RF-EDR1RXD1", label: "Kitchen refrigerator", plan: "GOOD", interval: 180, age: 168 },
            { sku: "PF-CB-STD10-5", label: "Under-sink, carbon stage", interval: 180, age: 70 },
            { sku: "PF-RO-50", label: "Under-sink, RO membrane", interval: 730, age: 300 },
            { sku: "PF-AF-20X25X1-M11", label: "Furnace return", quantity: 2, plan: "BEST", interval: 90, age: 52 },
            { sku: "PF-SH-VC", label: "Primary shower", interval: 90, age: 20, paused: true },
          ]),
        },
      },
    });
  if (!existing.has("Eastside Office"))
    await prisma.location.create({
      data: {
        userId,
        name: "Eastside Office",
        kind: "BUSINESS",
        line1: "1800 Industrial Way",
        line2: "Suite 4",
        city: "Fairborn",
        region: "OH",
        postalCode: "45324",
        poNumber: "PO-24-1187",
        subscriptions: {
          create: await subs([
            {
              sku: "PF-AF-24X24X2-M13",
              label: "Office air handler 2",
              quantity: 4,
              plan: "BEST",
              interval: 90,
              age: 84,
            },
            { sku: "PF-SED-BB20-5", label: "Building water, sediment stage", quantity: 2, interval: 90, age: 31 },
            { sku: "PF-RF-RPWFE", label: "Break room refrigerator", interval: 180, age: 190 },
          ]),
        },
      },
    });
  if (!existing.has("Riverside Diner"))
    await prisma.location.create({
      data: {
        userId,
        name: "Riverside Diner",
        kind: "BUSINESS",
        line1: "220 North Limestone Street",
        city: "Springfield",
        region: "OH",
        postalCode: "45502",
        industrialService: true,
        subscriptions: {
          create: await subs([
            { sku: "PF-FS-EVI2000", label: "Ice machine", plan: "INDUSTRIAL", interval: 180, age: 150 },
            { sku: "PF-FS-COF-S", label: "Coffee brewer", plan: "INDUSTRIAL", interval: 180, age: 40 },
            {
              sku: "PF-FS-HOOD-20X20-P6",
              label: "Line hood, grease filters",
              quantity: 2,
              plan: "INDUSTRIAL",
              interval: 365,
              age: 200,
            },
            {
              sku: "PF-AF-20X25X2-M11",
              label: "Dining room air handler",
              quantity: 4,
              plan: "INDUSTRIAL",
              interval: 90,
              age: 75,
            },
            {
              sku: "PF-SED-BB20-5",
              label: "Building water, sediment stage",
              plan: "INDUSTRIAL",
              interval: 90,
              age: 10,
            },
          ]),
        },
      },
    });
  console.log("Demo locations ready");
}

async function main() {
  const supplierIds = await seedSuppliers();
  await seedCatalog(supplierIds);
  await seedUser("SEED_ADMIN", "ADMIN", `${BRAND} admin`);
  const demo = await seedUser("SEED_DEMO", "CUSTOMER", "Demo customer");
  if (demo) await seedDemoLocations(demo.id);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
