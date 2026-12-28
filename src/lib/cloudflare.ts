import "server-only";
import { getCloudflareContext } from "@opennextjs/cloudflare";

/** Lo que usamos de Workers KV (ver `kv_namespaces` en wrangler.jsonc). */
type FotosKV = {
  put(key: string, value: ArrayBuffer, options: { metadata: { contentType: string } }): Promise<void>;
  getWithMetadata(key: string, type: "arrayBuffer"): Promise<{ value: ArrayBuffer | null; metadata: { contentType?: string } | null }>;
  delete(key: string): Promise<void>;
};

/** true dentro de un Worker de Cloudflare; false en local (`next dev`), en el build y en Netlify. */
export const onCloudflare = () => globalThis.navigator?.userAgent === "Cloudflare-Workers";

/** Objeto único por request: sirve de clave para lo que no se puede compartir entre requests. */
export const requestScope = (): object => getCloudflareContext().ctx;

/**
 * Conexión a la base por Hyperdrive, si el binding está configurado. Mantiene conexiones abiertas a Neon,
 * así cada request se ahorra abrir la suya. Tiene que tener el caché de consultas apagado: si no, un
 * horario recién reservado puede seguir apareciendo libre.
 */
export const hyperdriveUrl = (): string | undefined =>
  (getCloudflareContext().env as { HYPERDRIVE?: { connectionString: string } }).HYPERDRIVE?.connectionString;

export function fotosKV(): FotosKV {
  const { FOTOS } = getCloudflareContext().env as { FOTOS?: FotosKV };
  if (!FOTOS) throw new Error("Falta el binding FOTOS (Workers KV) en wrangler.jsonc.");
  return FOTOS;
}
