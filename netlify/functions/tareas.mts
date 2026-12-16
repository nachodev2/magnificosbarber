/**
 * Netlify Scheduled Function: cada 10 minutos llama a /api/cron/tareas (vencidos,
 * recordatorios y cola de avisos). Gratis en el plan Free. Usa las variables del sitio:
 * URL la define Netlify y CRON_SECRET la cargás vos.
 */
export default async function tareas() {
  const res = await fetch(`${process.env.URL}/api/cron/tareas`, {
    headers: { Authorization: `Bearer ${process.env.CRON_SECRET ?? ""}` },
  });
  console.log(`[cron] /api/cron/tareas → ${res.status} ${await res.text()}`);
}

export const config = { schedule: "*/10 * * * *" };
