import { log } from "./log";

/**
 * Sanntidsavganger fra Entur Journey Planner v3 (samme data som Ruter-appen).
 * Entur krever en ET-Client-Name-header som identifiserer appen, men ingen nøkkel.
 */
const ENTUR_URL = "https://api.entur.io/journey-planner/v3/graphql";
export const ENTUR_CLIENT_NAME = "vegs1o6-familiebot";

export interface Departure {
  line: string;
  /** "bus", "metro", "tram" … */
  mode: string;
  destination: string;
  quayId: string;
  /** Planlagt og forventet avgang (ISO med offset). */
  aimed: string;
  expected: string;
  realtime: boolean;
  cancelled: boolean;
}

export interface BusData {
  stopId: string;
  stopName: string;
  departures: Departure[];
}

const QUERY = `query($id: String!, $n: Int!) {
  stopPlace(id: $id) {
    id
    name
    estimatedCalls(numberOfDepartures: $n, timeRange: 14400, arrivalDeparture: departures, includeCancelledTrips: true) {
      realtime
      cancellation
      aimedDepartureTime
      expectedDepartureTime
      quay { id }
      destinationDisplay { frontText }
      serviceJourney { line { publicCode transportMode } }
    }
  }
}`;

interface EnturCall {
  realtime: boolean;
  cancellation: boolean;
  aimedDepartureTime: string;
  expectedDepartureTime: string;
  quay?: { id?: string } | null;
  destinationDisplay?: { frontText?: string } | null;
  serviceJourney?: { line?: { publicCode?: string; transportMode?: string } | null } | null;
}

interface EnturResponse {
  data?: { stopPlace?: { id: string; name: string; estimatedCalls?: EnturCall[] } | null };
  errors?: { message: string }[];
}

/** Gjør Entur-svaret om til en sortert liste, uten avganger som allerede har gått. */
export function parseDepartures(res: EnturResponse, now: Date, modes: string[] | null): BusData | null {
  const stop = res.data?.stopPlace;
  if (!stop) return null;
  const departures = (stop.estimatedCalls ?? [])
    .map((c) => ({
      line: c.serviceJourney?.line?.publicCode ?? "",
      mode: c.serviceJourney?.line?.transportMode ?? "",
      destination: c.destinationDisplay?.frontText ?? "",
      quayId: c.quay?.id ?? "",
      aimed: c.aimedDepartureTime,
      expected: c.expectedDepartureTime ?? c.aimedDepartureTime,
      realtime: Boolean(c.realtime),
      cancelled: Boolean(c.cancellation),
    }))
    .filter((d) => !modes || modes.includes(d.mode))
    .filter((d) => new Date(d.expected).getTime() >= now.getTime() - 30_000)
    .sort((a, b) => new Date(a.expected).getTime() - new Date(b.expected).getTime());
  return { stopId: stop.id, stopName: stop.name, departures };
}

/** Henter de neste avgangene fra en holdeplass. Null ved feil. */
export async function fetchDepartures(
  stopId: string,
  now: Date,
  opts: { count?: number; modes?: string[] | null } = {},
): Promise<BusData | null> {
  try {
    const res = await fetch(ENTUR_URL, {
      method: "POST",
      headers: { "content-type": "application/json", "ET-Client-Name": ENTUR_CLIENT_NAME },
      body: JSON.stringify({ query: QUERY, variables: { id: stopId, n: opts.count ?? 20 } }),
    });
    if (!res.ok) {
      log("bus_failed", { status: res.status, stopId });
      return null;
    }
    const json = (await res.json()) as EnturResponse;
    if (json.errors?.length) {
      log("bus_failed", { error: json.errors[0]!.message, stopId });
      return null;
    }
    return parseDepartures(json, now, opts.modes ?? null);
  } catch (err) {
    log("bus_failed", { error: String(err), stopId });
    return null;
  }
}

/** Gyldig NSR-ID for en holdeplass, f.eks. "NSR:StopPlace:6214". */
export function parseStopId(value: string | undefined): string | null {
  const v = (value ?? "").trim();
  return /^NSR:StopPlace:\d+$/.test(v) ? v : null;
}
