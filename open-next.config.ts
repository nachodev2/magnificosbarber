import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import staticAssetsIncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/static-assets-incremental-cache";

// La app no usa ISR ni "use cache": lo prerenderizado sale de los assets estáticos (gratis e ilimitados).
export default defineCloudflareConfig({ incrementalCache: staticAssetsIncrementalCache });
