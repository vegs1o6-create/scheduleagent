import type { CalendarEvent } from "./calendar";
import type { Config, Env } from "./env";
import type { Note, Store } from "./store";
import { MAX_NOTE_LENGTH, SIGNALS, type Signal } from "./store";
import { addDays, formatDateNo, isoWeek, mondayOf, todayIn, zonedParts, zonedRfc3339 } from "./dates";
import { timingSafeEqual } from "./webhook";
import { log } from "./log";
import type { WeatherDay } from "./weather";
import type { PowerData } from "./power";
import type { BusData } from "./bus";
import { DISPLAY_HTML } from "./display-page";

export { DISPLAY_HTML };

/** Google Calendar sine faste farger for colorId 1–11. */
export const GOOGLE_COLORS: Record<string, string> = {
  "1": "#7986cb",
  "2": "#33b679",
  "3": "#8e24aa",
  "4": "#e67c73",
  "5": "#f6bf26",
  "6": "#f4511e",
  "7": "#039be5",
  "8": "#616161",
  "9": "#3f51b5",
  "10": "#0b8043",
  "11": "#d50000",
};
const DEFAULT_COLOR = "#039be5";

export interface DisplayEvent {
  title: string;
  /** "17:00–18:30", "fra 17:00" eller null for heldag. */
  time: string | null;
  location: string | null;
  color: string;
  /** Slutttidspunkt (ISO) for å tone ned hendelser som er ferdige i dag. */
  endsAt: string | null;
}

export interface DisplayDay {
  date: string;
  label: string;
  relative: string | null;
  events: DisplayEvent[];
}

export interface DisplayData {
  generatedAt: string;
  today: string;
  legend: { name: string; color: string }[];
  /** Uka som vises (mandag–søndag, eller 7 dager fra i dag), og ukenummeret. */
  days: DisplayDay[];
  weekNumber: number;
  notes: Note[];
  /** Hvor mange av kalenderne som ikke kunne leses (de andre vises likevel). */
  calendarErrors: number;
  /** Værvarsel fra Yr for de neste 7 dagene, eller null (ikke satt opp / feilet). */
  weather: WeatherDay[] | null;
  /** Strømpris for i dag (og i morgen når den er publisert), eller null. */
  power: PowerData | null;
  /** Fargen på kanten rundt skjermen (valgt med knappene), eller null. */
  signal: Signal | null;
  /** Neste avganger fra holdeplassen (Entur), eller null. */
  bus: BusData | null;
}

/** Det infoskjermen trenger, samlet slik at testene kan bytte ut deler. */
export interface DisplayDeps {
  config: Config;
  store: Store;
  /** Henter hendelser fra én kalender. */
  listEvents: (calendarId: string, timeMin: string, timeMax: string) => Promise<CalendarEvent[]>;
  calendarIds: string[];
  /** Antall dager som vises (7 for ukevisningen). */
  days: number;
  /**
   * "week": starter på mandag i inneværende uke (som en veggkalender).
   * "rolling": starter i dag. Standard er "rolling".
   */
  weekMode?: "week" | "rolling";
  /** Felles kalender for to personer («Loggboka»): får egen farge og egen plass i fargeforklaringen. */
  logbook?: { id: string; name: string; color: string };
  /** Henter værvarselet (null når posisjon ikke er satt eller kallet feiler). */
  weather?: () => Promise<WeatherDay[] | null>;
  /** Henter strømprisen (null når prisområde ikke er satt eller kallet feiler). */
  power?: () => Promise<PowerData | null>;
  /** Henter neste avganger (null når holdeplass ikke er satt eller kallet feiler). */
  bus?: () => Promise<BusData | null>;
  now: () => Date;
}

const hhmm = (p: { hour: number; minute: number }) =>
  `${String(p.hour).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}`;

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Grupperer hendelser per dag i Oslo-tid. Heldagshendelser over flere dager vises hver dag. */
export function groupByDay(
  events: (CalendarEvent & { displayColor?: string })[],
  today: string,
  dayCount: number,
  timeZone: string,
  /** Første dag som vises (standard: i dag). Hendelser som startet før den vises på denne dagen. */
  first: string = today,
): DisplayDay[] {
  const days: DisplayDay[] = [];
  const byDate = new Map<string, DisplayDay>();
  for (let i = 0; i < dayCount; i++) {
    const date = addDays(first, i);
    const day: DisplayDay = {
      date,
      label: capitalize(formatDateNo(date)),
      relative: date === today ? "I dag" : date === addDays(today, 1) ? "I morgen" : null,
      events: [],
    };
    days.push(day);
    byDate.set(date, day);
  }

  const timed: { sort: string; date: string; ev: DisplayEvent }[] = [];
  for (const ev of events) {
    const base = {
      title: ev.summary?.trim() || "(uten tittel)",
      location: ev.location?.trim() || null,
      color: ev.displayColor ?? GOOGLE_COLORS[ev.colorId ?? ""] ?? DEFAULT_COLOR,
    };
    if (ev.start.date) {
      // Heldag: end.date er eksklusiv.
      const last = ev.end.date ? addDays(ev.end.date, -1) : ev.start.date;
      for (let d = ev.start.date < first ? first : ev.start.date; d <= last; d = addDays(d, 1)) {
        if (!byDate.has(d)) break;
        timed.push({ sort: `${d} 00`, date: d, ev: { ...base, time: null, endsAt: null } });
      }
      continue;
    }
    if (!ev.start.dateTime) continue;
    const start = zonedParts(new Date(ev.start.dateTime), timeZone);
    const end = ev.end.dateTime ? zonedParts(new Date(ev.end.dateTime), timeZone) : null;
    let time = hhmm(start);
    if (end && end.date === start.date && hhmm(end) !== time) time += `–${hhmm(end)}`;
    else if (end && end.date !== start.date) time = `fra ${time}`;
    // Hendelser som startet før første viste dag, men fortsatt pågår, vises på første dag.
    const date = start.date < first ? first : start.date;
    timed.push({
      sort: `${date} 1${start.date < first ? "00:00" : time}`,
      date,
      ev: { ...base, time, endsAt: ev.end.dateTime ? new Date(ev.end.dateTime).toISOString() : null },
    });
  }
  timed.sort((a, b) => (a.sort < b.sort ? -1 : a.sort > b.sort ? 1 : 0));
  for (const t of timed) byDate.get(t.date)?.events.push(t.ev);
  return days;
}

export async function displayData(deps: DisplayDeps): Promise<DisplayData> {
  const { config } = deps;
  const now = deps.now();
  const today = todayIn(now, config.timezone);
  const first = deps.weekMode === "week" ? mondayOf(today) : today;
  const timeMin = zonedRfc3339(first, "00:00", config.timezone);
  const timeMax = zonedRfc3339(addDays(first, deps.days), "00:00", config.timezone);
  const [results, notes, weather, power, signal, bus] = await Promise.all([
    Promise.allSettled(deps.calendarIds.map((id) => deps.listEvents(id, timeMin, timeMax))),
    deps.store.getNotes(deps.now()),
    deps.weather ? deps.weather().catch(() => null) : Promise.resolve(null),
    deps.power ? deps.power().catch(() => null) : Promise.resolve(null),
    deps.store.getSignal(),
    deps.bus ? deps.bus().catch(() => null) : Promise.resolve(null),
  ]);
  // Én kalender som feiler (f.eks. manglende tilgang) skal ikke ta ned hele skjermen.
  const lists: (CalendarEvent & { displayColor?: string })[][] = [];
  results.forEach((r, i) => {
    if (r.status === "fulfilled") {
      // Alt i Loggboka vises i én farge, uansett hvilken farge hendelsene har i Google Kalender.
      const color = deps.logbook && deps.calendarIds[i] === deps.logbook.id ? deps.logbook.color : undefined;
      lists.push(color ? r.value.map((ev) => ({ ...ev, displayColor: color })) : r.value);
    } else log("display_calendar_failed", { calendarId: deps.calendarIds[i], error: String(r.reason) });
  });
  if (!lists.length) throw (results[0] as PromiseRejectedResult).reason;
  const legend = config.children
    .filter((c) => c.colorId && GOOGLE_COLORS[c.colorId])
    .map((c) => ({ name: c.name, color: GOOGLE_COLORS[c.colorId!]! }));
  if (deps.logbook) legend.push({ name: deps.logbook.name, color: deps.logbook.color });
  return {
    generatedAt: now.toISOString(),
    today,
    legend,
    days: groupByDay(lists.flat(), today, deps.days, config.timezone, first),
    weekNumber: Number(isoWeek(first).slice(6)),
    notes,
    calendarErrors: results.length - lists.length,
    weather,
    power,
    signal,
    bus,
  };
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

/**
 * Infoskjermen:
 *   GET  /skjerm?key=…              – HTML-siden
 *   GET  /skjerm/data?key=…         – kalender og notater som JSON
 *   POST /skjerm/notater?key=…      – {"text": "…"} legger til et notat
 *   POST /skjerm/notater/slett?key=… – {"id": "…"} fjerner et notat
 *   POST /skjerm/signal?key=…       – {"color": "green"|"yellow"|"red"|""} setter/fjerner fargekanten
 * Alt er beskyttet med DISPLAY_KEY.
 */
export async function handleDisplay(request: Request, env: Env, deps: DisplayDeps): Promise<Response> {
  const url = new URL(request.url);
  const expected = env.DISPLAY_KEY?.trim() ?? "";
  if (!expected) {
    return new Response(
      "Infoskjermen er ikke satt opp. Legg inn en secret DISPLAY_KEY i Cloudflare (Settings → Variables and Secrets), " +
        "og åpn /skjerm?key=<DISPLAY_KEY>.\n",
      { status: 503, headers: { "content-type": "text/plain; charset=utf-8" } },
    );
  }
  const key = (url.searchParams.get("key") ?? "").trim();
  if (!timingSafeEqual(key, expected)) {
    log("display_rejected", { path: url.pathname });
    return new Response("Feil eller manglende nøkkel. Bruk /skjerm?key=<DISPLAY_KEY>.\n", {
      status: 401,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }

  const path = url.pathname.replace(/\/+$/, "");
  if (request.method === "GET" && path === "/skjerm") {
    return new Response(DISPLAY_HTML, {
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
    });
  }
  if (request.method === "GET" && path === "/skjerm/data") {
    try {
      return json(await displayData(deps));
    } catch (err) {
      log("display_data_failed", { error: String(err) });
      return json({ error: err instanceof Error ? err.message : String(err) }, 502);
    }
  }
  if (request.method === "POST" && path === "/skjerm/notater") {
    const body = (await request.json().catch(() => null)) as { text?: unknown } | null;
    const text = typeof body?.text === "string" ? body.text.trim() : "";
    if (!text) return json({ error: "Tomt notat" }, 400);
    if (text.length > MAX_NOTE_LENGTH) return json({ error: `Maks ${MAX_NOTE_LENGTH} tegn` }, 400);
    const note = await deps.store.addNote(text, "skjerm", deps.now());
    log("note_added", { id: note.id, source: "skjerm" });
    return json({ note, notes: await deps.store.getNotes(deps.now()) });
  }
  if (request.method === "POST" && path === "/skjerm/signal") {
    const body = (await request.json().catch(() => null)) as { color?: unknown } | null;
    const color = body?.color === "" || body?.color === null ? null : body?.color;
    if (color !== null && !SIGNALS.includes(color as Signal)) return json({ error: "Ugyldig farge" }, 400);
    await deps.store.setSignal(color as Signal | null);
    log("signal_set", { color });
    return json({ signal: color });
  }
  if (request.method === "POST" && path === "/skjerm/notater/slett") {
    const body = (await request.json().catch(() => null)) as { id?: unknown } | null;
    const id = typeof body?.id === "string" ? body.id : "";
    const removed = await deps.store.removeNote(id);
    log("note_removed", { id, found: Boolean(removed), source: "skjerm" });
    return json({ removed: Boolean(removed), notes: await deps.store.getNotes(deps.now()) });
  }
  return new Response("not found", { status: 404 });
}
