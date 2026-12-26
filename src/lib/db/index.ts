import "server-only";
import { attachDatabasePool } from "@vercel/functions";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { hyperdriveUrl, onCloudflare, requestScope } from "@/lib/cloudflare";
import { env } from "@/lib/env";
import * as schema from "./schema";

/**
 * En producción, DATABASE_URL es la URL *pooled* de Neon (host con `-pooler`).
 * En local sirve cualquier Postgres (ver README).
 */
function createDb(max: number, connectionString = env.DATABASE_URL) {
  const pool = new Pool({
    connectionString,
    max,
    // Se reusa la conexión entre consultas cercanas en vez de cerrarla a los 5 s.
    idleTimeoutMillis: 60_000,
    keepAlive: true,
  });
  // Una conexión ociosa que se corta (Neon la cierra o la función se congela) no tiene que tirar el proceso:
  // el pool la descarta y abre otra en la próxima consulta.
  pool.on("error", (error) => console.error("[db] conexión ociosa cerrada", error.message));
  return { pool, db: drizzle(pool, { schema }) };
}

export type Db = ReturnType<typeof createDb>["db"];
/** Tipo del `tx` dentro de `db.transaction(async (tx) => …)`. */
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

const globalForDb = globalThis as unknown as { mbDb?: Db };
const dbByRequest = new WeakMap<object, Db>();

/**
 * - Cloudflare: un pool por request. Workers no deja usar en un request una conexión abierta por otro.
 * - Netlify y local: un solo pool por instancia.
 */
function currentDb(): Db {
  if (onCloudflare()) {
    const scope = requestScope();
    let found = dbByRequest.get(scope);
    if (!found) {
      found = createDb(5, hyperdriveUrl()).db;
      dbByRequest.set(scope, found);
    }
    return found;
  }
  if (!globalForDb.mbDb) {
    const created = createDb(env.NODE_ENV === "production" ? 5 : 10);
    attachDatabasePool(created.pool);
    globalForDb.mbDb = created.db;
  }
  return globalForDb.mbDb;
}

/** Se usa como siempre (`db.select()…`): cada acceso va a la conexión que corresponde. */
export const db = new Proxy({} as Db, {
  get(_target, prop) {
    const target = currentDb();
    const value: unknown = Reflect.get(target, prop, target);
    return typeof value === "function" ? value.bind(target) : value;
  },
});

export { schema };
