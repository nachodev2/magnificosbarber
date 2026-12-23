// eslint-disable-next-line @typescript-eslint/ban-ts-comment -- lo genera `pnpm cf:build`: puede no existir al chequear tipos
// @ts-ignore
import openNext from "../.open-next/worker.js";

type Env = { CRON_SECRET?: string; WORKER_SELF_REFERENCE: { fetch: typeof fetch } };

const worker = {
  fetch: openNext.fetch,

  /**
   * Cron cada 10 min (`triggers` en wrangler.jsonc). Llama a la app por el binding a sí mismo para que
   * el trabajo corra al lado de la base: `placement` solo vale para fetch, no para scheduled.
   * Sin CRON_SECRET no hace nada: así se prueba el sitio sin duplicar los recordatorios de Netlify.
   */
  async scheduled(_event: unknown, env: Env) {
    if (!env.CRON_SECRET) return console.log("[cron] apagado: falta CRON_SECRET");
    const res = await env.WORKER_SELF_REFERENCE.fetch("https://cron.internal/api/cron/tareas", {
      headers: { Authorization: `Bearer ${env.CRON_SECRET}` },
    });
    console.log(`[cron] /api/cron/tareas → ${res.status} ${await res.text()}`);
  },
};

export default worker;
