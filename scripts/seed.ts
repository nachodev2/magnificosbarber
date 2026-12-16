/**
 * Carga inicial. Idempotente: se puede correr varias veces.
 *   pnpm db:seed          → cuenta admin (Luciano) + barbero Luciano Castro
 *   pnpm db:seed --demo   → además servicios, horarios y productos de ejemplo (precios inventados)
 *
 * Usa su propio pool porque src/lib/db importa "server-only" (solo corre dentro de Next).
 */
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "../src/lib/db/schema";

const demo = process.argv.includes("--demo");

const url = process.env.DATABASE_URL;
if (!url) throw new Error("Falta DATABASE_URL");

const email = process.env.SEED_ADMIN_EMAIL;
const password = process.env.SEED_ADMIN_PASSWORD;
const name = process.env.SEED_ADMIN_NAME ?? "Luciano Castro";
if (!email || !password) throw new Error("Definí SEED_ADMIN_EMAIL y SEED_ADMIN_PASSWORD en .env");
if (password.length < 10) throw new Error("SEED_ADMIN_PASSWORD tiene que tener al menos 10 caracteres");

const pool = new Pool({ connectionString: url });
const db = drizzle(pool, { schema });

async function seedAdmin() {
  const existing = await db.query.adminUsers.findFirst({ where: eq(schema.adminUsers.email, email!) });
  if (existing) {
    console.log(`· Admin ${email} ya existe`);
    return existing.id;
  }
  const id = randomUUID();
  await db.transaction(async (tx) => {
    await tx.insert(schema.adminUsers).values({ id, name, email: email!, emailVerified: true, role: "admin" });
    await tx.insert(schema.adminAccounts).values({
      id: randomUUID(),
      accountId: id,
      providerId: "credential",
      userId: id,
      password: await hashPassword(password!),
    });
  });
  console.log(`✓ Admin ${email} creado`);
  return id;
}

async function seedBarber(adminUserId: string) {
  const existing = await db.query.barbers.findFirst();
  if (existing) {
    console.log(`· Ya hay barberos (${existing.name})`);
    return existing.id;
  }
  const [barber] = await db
    .insert(schema.barbers)
    .values({ name: "Luciano Castro", adminUserId })
    .returning({ id: schema.barbers.id });
  console.log("✓ Barbero Luciano Castro creado");
  return barber.id;
}

async function seedDemo(barberId: string) {
  if (await db.query.services.findFirst()) {
    console.log("· Ya hay servicios, no cargo el demo");
    return;
  }
  const rows = await db
    .insert(schema.services)
    .values([
      { name: "Corte", durationMin: 45, priceArs: 12000, depositPercent: 30, sortOrder: 1 },
      { name: "Corte + barba", durationMin: 60, priceArs: 15000, depositPercent: 30, sortOrder: 2 },
      { name: "Barba", durationMin: 30, priceArs: 7000, depositPercent: 30, sortOrder: 3 },
      { name: "Mascarilla facial", durationMin: 20, priceArs: 6000, depositPercent: 30, countsForLoyalty: false, sortOrder: 4 },
    ])
    .returning({ id: schema.services.id });
  await db.insert(schema.barberServices).values(rows.map((s) => ({ barberId, serviceId: s.id })));

  // Martes a sábado, 10–13 y 16–21 (hora de Tucumán).
  const slots = [2, 3, 4, 5, 6].flatMap((weekday) => [
    { barberId, weekday, startTime: "10:00", endTime: "13:00" },
    { barberId, weekday, startTime: "16:00", endTime: "21:00" },
  ]);
  await db.insert(schema.schedules).values(slots);

  const [cat] = await db
    .insert(schema.productCategories)
    .values({ name: "Cuidado del pelo", slug: "cuidado-del-pelo" })
    .returning({ id: schema.productCategories.id });
  await db.insert(schema.products).values([
    { categoryId: cat.id, name: "Cera mate", slug: "cera-mate", priceArs: 9000, stock: 10 },
    { categoryId: cat.id, name: "Aceite para barba", slug: "aceite-para-barba", priceArs: 8000, stock: 6 },
  ]);
  console.log("✓ Demo: 4 servicios, horarios mar–sáb y 2 productos");
}

async function main() {
  const adminId = await seedAdmin();
  const barberId = await seedBarber(adminId);
  if (demo) await seedDemo(barberId);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
