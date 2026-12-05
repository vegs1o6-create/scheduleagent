import { addDays, todayIn, zonedParts } from "./dates";
import { log } from "./log";

/**
 * Strømpris (spotpris) fra hvakosterstrommen.no – samme kilde som
 * «Electricity Prices»-MCP-en hos allemannsdata.com. Prisene er per time
 * (eller per kvarter, som slås sammen til timer) og oppgis her i øre/kWh,
 * med mva når `vat` er satt. Nettleie og påslag er ikke med.
 */

/** Rå rad fra hvakosterstrommen.no. */
export interface RawPrice {
  NOK_per_kWh: number;
  time_start: string;
  time_end?: string;
}

export interface HourPrice {
  /** Lokal dato (YYYY-MM-DD) og time (0–23). */
  date: string;
  hour: number;
  /** Øre per kWh (avrundet til én desimal), inkl. mva hvis satt. */
  ore: number;
}

export interface PowerData {
  /** Prisområde, f.eks. "NO1" (Oslo/Øst-Norge). */
  area: string;
  vatIncluded: boolean;
  today: HourPrice[];
  /** Morgendagens priser – publiseres rundt kl. 13, ellers null. */
  tomorrow: HourPrice[] | null;
  /** Prisen for timen vi er i nå (null hvis den mangler). */
  now: number | null;
  currentHour: number;
  min: number;
  max: number;
  avg: number;
  /** Billigste sammenhengende 3-timers vindu fra nå og fremover (i dag + ev. i morgen). */
  cheapest: { date: string; fromHour: number; toHour: number; avg: number } | null;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Slår sammen rader (time eller kvarter) til timespriser i lokal tid. */
export function toHourly(rows: RawPrice[], timeZone: string, vat: number): HourPrice[] {
  const buckets = new Map<string, { date: string; hour: number; sum: number; n: number }>();
  for (const r of rows) {
    if (typeof r.NOK_per_kWh !== "number" || !r.time_start) continue;
    const p = zonedParts(new Date(r.time_start), timeZone);
    const key = `${p.date} ${p.hour}`;
    const b = buckets.get(key) ?? { date: p.date, hour: p.hour, sum: 0, n: 0 };
    b.sum += r.NOK_per_kWh;
    b.n += 1;
    buckets.set(key, b);
  }
  return [...buckets.values()]
    .map((b) => ({ date: b.date, hour: b.hour, ore: round1((b.sum / b.n) * 100 * (1 + vat)) }))
    .sort((a, b) => (a.date === b.date ? a.hour - b.hour : a.date < b.date ? -1 : 1));
}

export function summarizePower(
  area: string,
  vat: number,
  today: HourPrice[],
  tomorrow: HourPrice[] | null,
  now: Date,
  timeZone: string,
): PowerData | null {
  if (!today.length) return null;
  const p = zonedParts(now, timeZone);
  const prices = today.map((h) => h.ore);
  const current = today.find((h) => h.date === p.date && h.hour === p.hour) ?? null;

  // Billigste 3-timers vindu fra og med nåværende time.
  const upcoming = [...today, ...(tomorrow ?? [])].filter(
    (h) => h.date > p.date || (h.date === p.date && h.hour >= p.hour),
  );
  let cheapest: PowerData["cheapest"] = null;
  const span = Math.min(3, upcoming.length);
  for (let i = 0; span > 0 && i + span <= upcoming.length; i++) {
    const win = upcoming.slice(i, i + span);
    const avg = win.reduce((s, h) => s + h.ore, 0) / span;
    if (!cheapest || avg < cheapest.avg) {
      const last = win[win.length - 1]!;
      cheapest = { date: win[0]!.date, fromHour: win[0]!.hour, toHour: (last.hour + 1) % 24, avg: round1(avg) };
    }
  }

  return {
    area,
    vatIncluded: vat > 0,
    today,
    tomorrow,
    now: current ? current.ore : null,
    currentHour: p.hour,
    min: Math.min(...prices),
    max: Math.max(...prices),
    avg: round1(prices.reduce((s, n) => s + n, 0) / prices.length),
    cheapest,
  };
}

function priceUrl(date: string, area: string): string {
  const [y, m, d] = date.split("-");
  return `https://www.hvakosterstrommen.no/api/v1/prices/${y}/${m}-${d}_${area}.json`;
}

async function fetchDay(date: string, area: string): Promise<RawPrice[] | null> {
  const res = await fetch(priceUrl(date, area), {
    headers: { "user-agent": "familiebot/1.0 github.com/vegs1o6-create/scheduleagent" },
    // Dagens priser endres ikke; morgendagens finnes først rundt kl. 13 (404 før det).
    cf: { cacheEverything: true, cacheTtlByStatus: { "200-299": 3600, "404": 600, "500-599": 0 } },
  } as RequestInit);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`hvakosterstrommen.no svarte ${res.status}`);
  return (await res.json()) as RawPrice[];
}

/** Henter dagens (og morgendagens, hvis publisert) strømpriser. Null ved feil. */
export async function fetchPower(area: string, vat: number, now: Date, timeZone: string): Promise<PowerData | null> {
  const today = todayIn(now, timeZone);
  try {
    const [rawToday, rawTomorrow] = await Promise.all([
      fetchDay(today, area),
      fetchDay(addDays(today, 1), area).catch(() => null),
    ]);
    if (!rawToday) {
      log("power_failed", { reason: "no_prices_today", area });
      return null;
    }
    const tomorrow = rawTomorrow ? toHourly(rawTomorrow, timeZone, vat) : null;
    return summarizePower(area, vat, toHourly(rawToday, timeZone, vat), tomorrow?.length ? tomorrow : null, now, timeZone);
  } catch (err) {
    log("power_failed", { error: String(err), area });
    return null;
  }
}

/** Gyldige prisområder i Norge. */
export function parseArea(value: string | undefined): string | null {
  const v = (value ?? "").trim().toUpperCase();
  return /^NO[1-5]$/.test(v) ? v : null;
}
