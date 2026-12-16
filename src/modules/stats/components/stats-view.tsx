import Link from "next/link";
import { cn } from "@/lib/cn";
import { formatArs, formatDuration } from "@/lib/format";
import { PERIODS, type PeriodKey, type Stats } from "../queries";

function Tile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-line bg-surface-raised p-4 sm:p-6">
      <dt className="text-overline text-ink-muted">{label}</dt>
      <dd className="flex flex-col gap-1">
        <span className="text-display-m text-ink" data-numeric>
          {value}
        </span>
        {hint ? <span className="text-caption text-ink-muted">{hint}</span> : null}
      </dd>
    </div>
  );
}

export function PeriodTabs({ current }: { current: PeriodKey }) {
  return (
    <nav aria-label="Período" className="mb-6 flex self-start rounded-md border border-line-strong bg-surface-raised p-1">
      {(Object.keys(PERIODS) as PeriodKey[]).map((key) => (
        <Link
          key={key}
          href={key === "30d" ? "/admin/estadisticas" : `/admin/estadisticas?periodo=${key}`}
          aria-current={key === current ? "page" : undefined}
          className={cn(
            "flex h-9 min-w-20 items-center justify-center rounded-sm px-3 text-label",
            "transition-colors duration-[var(--mb-duration-fast)] ease-out-strong",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
            key === current ? "bg-primary text-on-primary" : "text-ink-muted hover:text-ink",
          )}
        >
          {PERIODS[key].label}
        </Link>
      ))}
    </nav>
  );
}

/** Diferencia real vs. planificado, en palabras (no solo color). */
function Deviation({ real, planned }: { real: number | null; planned: number }) {
  if (real == null) return <span className="text-ink-muted">—</span>;
  const diff = real - planned;
  if (Math.abs(diff) < 3) return <span className="text-ink-muted">en tiempo</span>;
  return <span className={diff > 0 ? "text-danger" : "text-ink"}>{diff > 0 ? `+${diff} min` : `${diff} min`}</span>;
}

export function StatsView({ stats, showBarbers }: { stats: Stats; showBarbers: boolean }) {
  const attended = stats.finished + stats.noShow;
  const noShowRate = attended ? Math.round((stats.noShow / attended) * 100) : 0;

  return (
    <div className="flex flex-col gap-10">
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label="Cortes" value={String(stats.finished)} hint={stats.free ? `${stats.free} gratis` : "finalizados"} />
        <Tile label="Duración promedio" value={stats.avgMinutes != null ? formatDuration(Math.max(1, stats.avgMinutes)) : "—"} hint="medida con el timer" />
        <Tile label="No vinieron" value={String(stats.noShow)} hint={attended ? `${noShowRate}% de los turnos` : undefined} />
        <Tile label="Cancelados" value={String(stats.cancelled)} />
      </dl>

      <section aria-labelledby="ingresos" className="flex flex-col gap-3">
        <h2 id="ingresos" className="text-title text-ink">
          Ingresos
        </h2>
        <dl className="grid gap-3 sm:grid-cols-3">
          <Tile label="Señas cobradas" value={formatArs(stats.depositsArs)} hint="por Mercado Pago" />
          <Tile label="Tienda" value={formatArs(stats.shopArs)} hint={`${stats.shopOrders} ${stats.shopOrders === 1 ? "pedido" : "pedidos"}`} />
          <Tile label="Cortes finalizados" value={formatArs(stats.billedArs)} hint="precio de lista, sin los gratis" />
        </dl>
      </section>

      <section aria-labelledby="por-servicio" className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h2 id="por-servicio" className="text-title text-ink">
            Duración real por servicio
          </h2>
          <p className="text-caption text-ink-muted">Sirve para ajustar la duración de cada servicio y que la agenda no se atrase.</p>
        </div>
        {stats.byService.length ? (
          <div className="overflow-x-auto rounded-lg border border-line bg-surface-raised">
            <table className="w-full min-w-[32rem] text-left">
              <thead>
                <tr className="border-b border-line text-overline text-ink-muted">
                  <th scope="col" className="px-4 py-3 font-semibold sm:px-6">Servicio</th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">Cortes</th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">Planificado</th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">Real</th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold sm:px-6">Diferencia</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line text-body" data-numeric>
                {stats.byService.map((s) => (
                  <tr key={s.id}>
                    <th scope="row" className="px-4 py-3 font-normal text-ink sm:px-6">{s.name}</th>
                    <td className="px-4 py-3 text-right text-ink">{s.count}</td>
                    <td className="px-4 py-3 text-right text-ink-muted">{formatDuration(s.plannedMinutes)}</td>
                    <td className="px-4 py-3 text-right text-ink">{s.avgMinutes != null ? formatDuration(Math.max(1, s.avgMinutes)) : "—"}</td>
                    <td className="px-4 py-3 text-right sm:px-6">
                      <Deviation real={s.avgMinutes} planned={s.plannedMinutes} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="rounded-lg border border-dashed border-line-strong px-4 py-6 text-body text-ink-muted sm:px-6">
            Todavía no hay cortes medidos en este período. Se miden al tocar “Empezar corte” y “Finalizar” en la agenda.
          </p>
        )}
      </section>

      {showBarbers && stats.byBarber.length ? (
        <section aria-labelledby="por-barbero" className="flex flex-col gap-3">
          <h2 id="por-barbero" className="text-title text-ink">
            Por barbero
          </h2>
          <ul className="flex flex-col divide-y divide-line rounded-lg border border-line bg-surface-raised">
            {stats.byBarber.map((b) => (
              <li key={b.id} className="flex items-center justify-between gap-4 px-4 py-3 sm:px-6">
                <span className="text-body text-ink">{b.name}</span>
                <span className="text-caption text-ink-muted" data-numeric>
                  {b.count} {b.count === 1 ? "corte" : "cortes"} · {b.avgMinutes != null ? formatDuration(Math.max(1, b.avgMinutes)) : "—"} promedio
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
