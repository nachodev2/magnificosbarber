import { getPublicFile } from "@/lib/storage";

/** Sirve las fotos de productos. Las claves llevan un sufijo al azar: se cachean para siempre. */
export async function GET(_request: Request, { params }: RouteContext<"/fotos/[...key]">) {
  const { key } = await params;
  const file = await getPublicFile(key.join("/")).catch(() => null);
  if (!file) return new Response("No encontrado", { status: 404 });
  return new Response(new Uint8Array(file.data), {
    headers: {
      "Content-Type": file.contentType,
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
