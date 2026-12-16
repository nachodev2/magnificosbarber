"use client";

import { ArrowDown, ArrowUp, Check, Pencil, Trash2, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useActionState, useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/cn";
import { transition } from "@/lib/motion";
import { deleteCategory, moveCategory, saveCategory, setCategoryActive, type FormState } from "./actions";
import { ConfirmButton } from "./confirm";

export type AdminCategory = { id: string; name: string; active: boolean; productCount: number };

export function CategoriesManager({ categories }: { categories: AdminCategory[] }) {
  return (
    <div className="flex flex-col gap-8">
      <NewCategoryForm />
      {categories.length ? (
        <ul className="flex flex-col divide-y divide-line rounded-lg border border-line bg-surface-raised">
          <AnimatePresence initial={false}>
            {categories.map((c, i) => (
              <motion.li
                key={c.id}
                layout="position"
                transition={transition.snappy}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, transition: transition.exit }}
              >
                <CategoryRow category={c} first={i === 0} last={i === categories.length - 1} />
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      ) : null}
    </div>
  );
}

function NewCategoryForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(saveCategory, undefined);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={action} className="flex flex-col gap-3 sm:flex-row sm:items-start" noValidate>
      <Field label="Nueva categoría" error={state?.errors?.name} className="flex-1">
        <Input name="name" placeholder="Ej. Decants, Cuidado de la barba" maxLength={40} autoComplete="off" />
      </Field>
      <Button type="submit" variant="secondary" loading={pending} className="sm:mt-7">
        Agregar
      </Button>
    </form>
  );
}

function CategoryRow({ category, first, last }: { category: AdminCategory; first: boolean; last: boolean }) {
  const [editing, setEditing] = useState(false);
  const [active, setOptimisticActive] = useOptimistic(category.active);
  const [, startTransition] = useTransition();

  return (
    <div className={cn("flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:gap-4 sm:px-6", !active && "text-ink-muted")}>
      <div className="min-w-0 flex-1">
        {editing ? (
          <RenameForm category={category} onDone={() => setEditing(false)} />
        ) : (
          <div className="flex items-center gap-2">
            <div className="flex min-w-0 flex-col">
              <span className={cn("truncate text-title", active ? "text-ink" : "text-ink-muted")}>{category.name}</span>
              <span className="text-caption text-ink-muted">
                {category.productCount === 1 ? "1 producto" : `${category.productCount} productos`}
                {!active ? " · oculta en la tienda" : null}
              </span>
            </div>
            <IconButton label={`Renombrar ${category.name}`} onClick={() => setEditing(true)}>
              <Pencil aria-hidden="true" className="size-4" />
            </IconButton>
          </div>
        )}
      </div>

      {!editing ? (
        <div className="flex items-center justify-between gap-1 sm:justify-end">
          <div className="flex">
            <IconButton label="Subir" disabled={first} onClick={() => startTransition(() => moveCategory(category.id, "up"))}>
              <ArrowUp aria-hidden="true" className="size-4" />
            </IconButton>
            <IconButton label="Bajar" disabled={last} onClick={() => startTransition(() => moveCategory(category.id, "down"))}>
              <ArrowDown aria-hidden="true" className="size-4" />
            </IconButton>
          </div>
          <Switch
            label={active ? "Visible" : "Oculta"}
            className="[&_label]:sr-only"
            checked={active}
            onCheckedChange={(next) =>
              startTransition(async () => {
                setOptimisticActive(next);
                await setCategoryActive(category.id, next);
              })
            }
          />
          <ConfirmButton
            variant="ghost"
            size="sm"
            aria-label={`Borrar ${category.name}`}
            className="text-ink-muted hover:text-danger"
            title={`¿Borrar "${category.name}"?`}
            description={
              category.productCount
                ? "Sus productos no se borran: quedan sin categoría y siguen a la venta."
                : "No tiene productos."
            }
            confirmLabel="Borrar categoría"
            onConfirm={() => deleteCategory(category.id)}
          >
            <Trash2 aria-hidden="true" className="size-4" />
          </ConfirmButton>
        </div>
      ) : null}
    </div>
  );
}

function RenameForm({ category, onDone }: { category: AdminCategory; onDone: () => void }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveCategory, undefined);
  useEffect(() => {
    if (state?.ok) onDone();
  }, [state, onDone]);
  return (
    <form action={action} className="flex items-start gap-2" noValidate>
      <input type="hidden" name="id" value={category.id} />
      <Field label="Nombre" error={state?.errors?.name} className="flex-1 [&>label]:sr-only">
        <Input
          name="name"
          defaultValue={category.name}
          maxLength={40}
          autoFocus
          onKeyDown={(e) => e.key === "Escape" && onDone()}
        />
      </Field>
      <Button type="submit" size="md" loading={pending} aria-label="Guardar nombre" className="w-11 px-0">
        <Check aria-hidden="true" className="size-4" />
      </Button>
      <Button variant="ghost" size="md" onClick={onDone} aria-label="Cancelar" className="w-11 px-0">
        <X aria-hidden="true" className="size-4" />
      </Button>
    </form>
  );
}

function IconButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className="grid size-11 shrink-0 place-items-center rounded-md text-ink-muted transition-[transform,background-color,color] duration-[var(--mb-duration-fast)] ease-out-strong hover:bg-surface-sunken hover:text-ink active:scale-90 disabled:pointer-events-none disabled:opacity-30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
    >
      {children}
    </button>
  );
}
