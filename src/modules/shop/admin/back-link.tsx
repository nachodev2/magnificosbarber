import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="group -ml-2 inline-flex h-11 w-fit items-center gap-2 rounded-md px-2 text-label text-ink-muted transition-colors duration-[var(--mb-duration-fast)] ease-out-strong hover:text-ink focus-visible:outline-2 focus-visible:outline-focus"
    >
      <ArrowLeft
        aria-hidden="true"
        className="size-4 transition-transform duration-[var(--mb-duration-fast)] ease-out-strong group-hover:-translate-x-0.5"
      />
      {children}
    </Link>
  );
}
