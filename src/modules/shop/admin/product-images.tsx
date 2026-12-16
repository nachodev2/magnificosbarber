"use client";

import { ImagePlus, Star, Trash2 } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Image from "next/image";
import { useRef, useState, useTransition } from "react";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/cn";
import { transition } from "@/lib/motion";
import { deleteProductImage, makeImageCover, uploadProductImage } from "./actions";

const MAX_SIDE = 1600;
const MAX_IMAGES = 6;

/** Achica la foto en el navegador antes de subirla: las del celular pesan 3–6 MB. */
async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return file;
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.85));
  return blob ?? file;
}

export function ProductImages({
  productId,
  images,
}: {
  productId: string;
  images: { id: string; url: string; alt: string }[];
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const full = images.length >= MAX_IMAGES;

  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    setMessage(null);
    setUploading(true);
    try {
      for (const file of Array.from(files).slice(0, MAX_IMAGES - images.length)) {
        const blob = await shrink(file);
        const fd = new FormData();
        fd.set("productId", productId);
        fd.set("file", new File([blob], file.name.replace(/\.\w+$/, "") + ".webp", { type: blob.type || file.type }));
        const res = await uploadProductImage(undefined, fd);
        if (!res?.ok) {
          setMessage(res?.message ?? "No se pudo subir la foto");
          break;
        }
      }
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <section aria-labelledby="fotos-title" className="flex flex-col gap-4">
      <div className="flex items-baseline justify-between gap-4">
        <h2 id="fotos-title" className="text-title text-ink">
          Fotos
        </h2>
        <p className="text-caption text-ink-muted tabular-nums">
          {images.length} de {MAX_IMAGES}
        </p>
      </div>

      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <AnimatePresence initial={false}>
          {images.map((img, i) => (
            <motion.li
              key={img.id}
              layout
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1, transition: transition.enter }}
              exit={{ opacity: 0, scale: 0.96, transition: transition.exit }}
              className="group relative aspect-square overflow-hidden rounded-md border border-line bg-surface-sunken"
            >
              <Image src={img.url} alt={img.alt} fill unoptimized sizes="200px" className="object-cover" />
              {i === 0 ? (
                <span className="absolute top-2 left-2 rounded-sm bg-surface-raised px-2 py-0.5 text-caption font-medium text-ink">
                  Principal
                </span>
              ) : null}
              <div className="absolute inset-x-0 bottom-0 flex justify-end gap-1 p-2">
                {i > 0 ? (
                  <IconAction label="Usar como principal" onClick={() => startTransition(() => makeImageCover(img.id))}>
                    <Star aria-hidden="true" className="size-4" />
                  </IconAction>
                ) : null}
                <IconAction label="Quitar foto" onClick={() => startTransition(() => deleteProductImage(img.id))}>
                  <Trash2 aria-hidden="true" className="size-4" />
                </IconAction>
              </div>
            </motion.li>
          ))}
        </AnimatePresence>

        {!full ? (
          <li className="aspect-square">
            <label
              className={cn(
                "flex size-full cursor-pointer flex-col items-center justify-center gap-2 rounded-md border border-dashed border-line-strong text-ink-muted",
                "transition-[background-color,color,transform] duration-[var(--mb-duration-fast)] ease-out-strong",
                "hover:bg-surface-sunken hover:text-ink active:scale-[0.98]",
                "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus",
                uploading && "pointer-events-none",
              )}
            >
              {uploading ? <Spinner label="Subiendo" /> : <ImagePlus aria-hidden="true" className="size-6" strokeWidth={1.5} />}
              <span className="text-label">{uploading ? "Subiendo…" : "Agregar foto"}</span>
              <input
                ref={inputRef}
                type="file"
                accept="image/*"
                multiple
                className="sr-only"
                disabled={uploading}
                onChange={(e) => onFiles(e.target.files)}
              />
            </label>
          </li>
        ) : null}
      </ul>

      {message ? (
        <p role="alert" className="text-caption font-medium text-danger">
          {message}
        </p>
      ) : (
        <p className="text-caption text-ink-muted">La primera es la que se ve en la tienda. Fondo liso y buena luz rinden más.</p>
      )}
    </section>
  );
}

function IconAction({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="grid size-11 place-items-center rounded-md bg-surface-raised/95 text-ink shadow-raise transition-[transform,background-color] duration-[var(--mb-duration-fast)] ease-out-strong hover:bg-surface active:scale-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
    >
      {children}
    </button>
  );
}
