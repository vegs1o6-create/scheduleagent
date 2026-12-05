import { addDays, todayIn, zonedParts } from "./dates";
import { log } from "./log";

/**
 * Strømpris (spotpris) fra hvakosterstrommen.no – samme kilde som
 * «Electricity Prices»-MCP-en hos allemannsdata.com. Prisene er per time
 * (eller per kvarter, som slås sammen til timer) og oppgis her i kr/kWh,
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
  /** Kroner per kWh (avrundet til hele øre), inkl. mva hvis satt. */
  kr: number;
}

export interface PowerData {
  /** Prisområde, f.eks. "NO1" (Oslo/Øst-Norge). */
  area: string;
  vatIncluded: boolean;
  today: HourPrice[];
  /** Prisen for timen vi er i nå (null hvis den mangler). */
  now: number | null;
  currentHour: number;
  /** Dagens høyeste og laveste time. */
  max: { kr: number; hour: number };
  min: { kr: number; hour: number };
  avg: number;
  /** Endring i prosent mot samme time i går (null hvis gårsdagens pris mangler). */
  changePct: number | null;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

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
    .map((b) => ({ date: b.date, hour: b.hour, kr: round2((b.sum / b.n) * (1 + vat)) }))
    .sort((a, b) => (a.date === b.date ? a.hour - b.hour : a.date < b.date ? -1 : 1));
}

export function summarizePower(
  area: string,
  vat: number,
  today: HourPrice[],
  yesterday: HourPrice[] | null,
  now: Date,
  timeZone: string,
): PowerData | null {
  if (!today.length) return null;
  const p = zonedParts(now, timeZone);
  const current = today.find((h) => h.date === p.date && h.hour === p.hour) ?? null;
  let max = today[0]!;
  let min = today[0]!;
  for (const h of today) {
    if (h.kr > max.kr) max = h;
    if (h.kr < min.kr) min = h;
  }
  const before = yesterday?.find((h) => h.hour === p.hour) ?? null;
  const changePct =
    current && before && before.kr > 0 ? Math.round(((current.kr - before.kr) / before.kr) * 1000) / 10 : null;
  return {
    area,
    vatIncluded: vat > 0,
    today,
    now: current ? current.kr : null,
    currentHour: p.hour,
    max: { kr: max.kr, hour: max.hour },
    min: { kr: min.kr, hour: min.hour },
    avg: round2(today.reduce((s, h) => s + h.kr, 0) / today.length),
    changePct,
  };
}

function priceUrl(date: string, area: string): string {
  const [y, m, d] = date.split("-");
  return `https://www.hvakosterstrommen.no/api/v1/prices/${y}/${m}-${d}_${area}.json`;
}

async function fetchDay(date: string, area: string): Promise<RawPrice[] | null> {
  const res = await fetch(priceUrl(date, area), {
    headers: { "user-agent": "familiebot/1.0 github.com/vegs1o6-create/scheduleagent" },
    // Publiserte priser endres ikke, så de kan caches.
    cf: { cacheEverything: true, cacheTtlByStatus: { "200-299": 3600, "404": 600, "500-599": 0 } },
  } as RequestInit);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`hvakosterstrommen.no svarte ${res.status}`);
  return (await res.json()) as RawPrice[];
}

/** Henter dagens strømpriser (og gårsdagens, for endringen i prosent). Null ved feil. */
export async function fetchPower(area: string, vat: number, now: Date, timeZone: string): Promise<PowerData | null> {
  const today = todayIn(now, timeZone);
  try {
    const [rawToday, rawYesterday] = await Promise.all([
      fetchDay(today, area),
      fetchDay(addDays(today, -1), area).catch(() => null),
    ]);
    if (!rawToday) {
      log("power_failed", { reason: "no_prices_today", area });
      return null;
    }
    const yesterday = rawYesterday ? toHourly(rawYesterday, timeZone, vat) : null;
    return summarizePower(area, vat, toHourly(rawToday, timeZone, vat), yesterday, now, timeZone);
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
