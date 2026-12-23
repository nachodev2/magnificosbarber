import "server-only";
import { randomBytes } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { getStore } from "@netlify/blobs";
import { fotosKV, onCloudflare } from "@/lib/cloudflare";
import { env } from "@/lib/env";

/**
 * Archivos públicos (fotos de productos). En Cloudflare van a Workers KV; en Netlify, a
 * Netlify Blobs; en desarrollo, a la carpeta `.uploads/`. Se sirven desde
 * /fotos/<clave> (app/fotos/[...key]/route.ts), así la URL no depende del proveedor.
 */
const PUBLIC_PREFIX = "/fotos/";
const LOCAL_DIR = path.join(process.cwd(), ".uploads");

/** Netlify define NETLIFY_BLOBS_CONTEXT (o NETLIFY) dentro de sus funciones. */
const onNetlify = () => Boolean(process.env.NETLIFY_BLOBS_CONTEXT || process.env.NETLIFY);
const store = () => getStore({ name: "fotos", consistency: "strong" });

function safeKey(key: string) {
  if (!/^[a-z0-9][a-z0-9/_.-]{0,200}$/i.test(key) || key.includes("..")) throw new Error("Clave de archivo inválida");
  return key;
}

export function storageAvailable() {
  return onCloudflare() || onNetlify() || env.NODE_ENV !== "production";
}

/** Guarda el archivo y devuelve la URL pública (relativa). `name` termina con un sufijo al azar. */
export async function putPublicFile(name: string, file: File): Promise<string> {
  const dot = name.lastIndexOf(".");
  const key = safeKey(`${name.slice(0, dot)}-${randomBytes(6).toString("hex")}${name.slice(dot)}`);
  const data = await file.arrayBuffer();
  if (onCloudflare()) {
    await fotosKV().put(key, data, { metadata: { contentType: file.type } });
  } else if (onNetlify()) {
    await store().set(key, data, { metadata: { contentType: file.type } });
  } else if (env.NODE_ENV !== "production") {
    const target = path.join(LOCAL_DIR, key);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, Buffer.from(data));
    await writeFile(`${target}.type`, file.type);
  } else {
    throw new Error("No hay almacenamiento de archivos configurado (Workers KV o Netlify Blobs).");
  }
  return `${PUBLIC_PREFIX}${key}`;
}

export async function getPublicFile(key: string): Promise<{ data: ArrayBuffer | Buffer; contentType: string } | null> {
  key = safeKey(key);
  if (onCloudflare()) {
    const { value, metadata } = await fotosKV().getWithMetadata(key, "arrayBuffer");
    return value && { data: value, contentType: metadata?.contentType ?? "application/octet-stream" };
  }
  if (onNetlify()) {
    const found = await store().getWithMetadata(key, { type: "arrayBuffer" });
    if (!found) return null;
    return { data: found.data, contentType: String(found.metadata.contentType ?? "application/octet-stream") };
  }
  const target = path.join(LOCAL_DIR, key);
  try {
    const [data, contentType] = await Promise.all([readFile(target), readFile(`${target}.type`, "utf8")]);
    return { data, contentType };
  } catch {
    return null;
  }
}

/** Borra archivos nuestros a partir de su URL pública. Ignora URLs ajenas. Nunca tira error. */
export async function deletePublicFiles(urls: string[]) {
  for (const url of urls) {
    if (!url.startsWith(PUBLIC_PREFIX)) continue;
    try {
      const key = safeKey(url.slice(PUBLIC_PREFIX.length));
      if (onCloudflare()) await fotosKV().delete(key);
      else if (onNetlify()) await store().delete(key);
      else await rm(path.join(LOCAL_DIR, key), { force: true }).then(() => rm(path.join(LOCAL_DIR, `${key}.type`), { force: true }));
    } catch (error) {
      console.error("[storage] no se pudo borrar", url, error);
    }
  }
}
