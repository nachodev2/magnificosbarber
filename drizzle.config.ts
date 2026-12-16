import "dotenv/config";
import { defineConfig } from "drizzle-kit";

if (!process.env.DATABASE_URL) {
  throw new Error("Falta DATABASE_URL. Copiá .env.example a .env.local o .env.");
}

export default defineConfig({
  schema: "./src/lib/db/schema/index.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    // Para migrar usá la conexión directa de Neon (sin -pooler) si el pooler da problemas.
    url: process.env.DATABASE_MIGRATION_URL || process.env.DATABASE_URL,
  },
  strict: true,
  verbose: true,
});
