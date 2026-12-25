/**
 * Copia las fotos de productos del sitio viejo (Netlify Blobs) a Workers KV. Se corre una vez, antes
 * de cambiar el dominio, y solo lee del sitio y de la base. Repetirlo no duplica nada.
 *   pnpm cf:fotos https://<sitio>.netlify.app --kv=<id del namespace FOTOS>
 * Usa DATABASE_URL del .env (la de producción) y la sesión de `pnpm wrangler login`.
 * Con --local las guarda en el KV de `pnpm cf:preview`.
 */
import "dotenv/config";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { like } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { productImages } from "../src/lib/db/schema";

const PREFIX = "/fotos/";
const args = process.argv.slice(2);
const namespace = args.find((a) => a.startsWith("--kv="))?.slice("--kv=".length);
const target = args.includes("--local") ? ["--binding", "FOTOS", "--local"] : ["--namespace-id", namespace ?? "", "--remote"];
const origin = args.find((a) => /^https?:\/\//.test(a));
if (!origin) throw new Error("Pasá la URL del sitio viejo: pnpm cf:fotos https://<sitio>.netlify.app");
if (!namespace && !args.includes("--local")) throw new Error("Pasá --kv=<id> (panel de Cloudflare → Storage → KV)");
if (!process.env.DATABASE_URL) throw new Error("Falta DATABASE_URL");

const wrangler = path.join(path.dirname(createRequire(import.meta.url).resolve("wrangler/package.json")), "bin/wrangler.js");

async function main() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const rows = await drizzle(pool).select({ url: productImages.url }).from(productImages).where(like(productImages.url, `${PREFIX}%`));
  await pool.end();

  const urls = [...new Set(rows.map((r) => r.url))];
  const dir = mkdtempSync(path.join(tmpdir(), "fotos-"));
  let failed = 0;
  try {
    for (const url of urls) {
      const key = url.slice(PREFIX.length);
      const res = await fetch(new URL(url, origin));
      if (!res.ok) {
        console.error(`✗ ${key}: el sitio respondió ${res.status}`);
        failed++;
        continue;
      }
      const file = path.join(dir, "foto");
      writeFileSync(file, Buffer.from(await res.arrayBuffer()));
      const metadata = JSON.stringify({ contentType: res.headers.get("content-type") ?? "application/octet-stream" });
      // Sin shell: la clave y los metadatos van como argumentos, también en Windows.
      execFileSync(
        process.execPath,
        [wrangler, "kv", "key", "put", key, "--path", file, "--metadata", metadata, ...target],
        { stdio: ["ignore", "ignore", "inherit"] },
      );
      console.log(`✓ ${key}`);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  console.log(`${urls.length - failed} de ${urls.length} fotos copiadas`);
  if (failed) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
