import "server-only";
import { attachDatabasePool } from "@vercel/functions";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { env } from "@/lib/env";
import * as schema from "./schema";

/**
 * Un solo pool por instancia. En Vercel (Fluid compute) `attachDatabasePool` cierra
 * las conexiones ociosas antes de que la función se suspenda.
 * En producción, DATABASE_URL es la URL *pooled* de Neon (host con `-pooler`).
 * En local sirve cualquier Postgres (ver README).
 */
const globalForDb = globalThis as unknown as { pgPool?: Pool };

const pool =
  globalForDb.pgPool ??
  new Pool({
    connectionString: env.DATABASE_URL,
    max: env.NODE_ENV === "production" ? 5 : 10,
    idleTimeoutMillis: 5_000,
  });

if (env.NODE_ENV !== "production") globalForDb.pgPool = pool;
attachDatabasePool(pool);

export const db = drizzle(pool, { schema });

export type Db = typeof db;
/** Tipo del `tx` dentro de `db.transaction(async (tx) => …)`. */
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export { schema };
