/**
 * Cron-uttrykkene i wrangler.toml. Ligger i egen fil fordi hovedfilen (src/index.ts)
 * bare kan eksportere funksjoner og Worker-objektet: Cloudflare avviser tekstverdier der.
 */
export const CRON_DRIVE_POLL = "*/5 * * * *";
export const CRON_SUNDAY = "0 16,17 * * SUN";
