import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchDepartures, parseDepartures, parseStopId } from "../src/bus";

const call = (line: string, dest: string, aimed: string, expected: string, extra: Record<string, unknown> = {}) => ({
  realtime: true,
  cancellation: false,
  aimedDepartureTime: aimed,
  expectedDepartureTime: expected,
  quay: { id: "NSR:Quay:11406" },
  destinationDisplay: { frontText: dest },
  serviceJourney: { line: { publicCode: line, transportMode: "bus" } },
  ...extra,
});

const response = {
  data: {
    stopPlace: {
      id: "NSR:StopPlace:6214",
      name: "Trasop skole",
      estimatedCalls: [
        call("79", "Åsbråten", "2026-12-07T08:25:00+01:00", "2026-12-07T08:32:00+01:00"),
        call("58", "Bøler T", "2026-12-07T08:17:00+01:00", "2026-12-07T08:28:00+01:00"),
        call("76", "Helsfyr", "2026-12-07T08:31:00+01:00", "2026-12-07T08:32:00+01:00"),
        call("T1", "Ringen", "2026-12-07T08:40:00+01:00", "2026-12-07T08:40:00+01:00", {
          serviceJourney: { line: { publicCode: "T1", transportMode: "tram" } },
        }),
        call("58", "Nydalen", "2026-12-07T08:05:00+01:00", "2026-12-07T08:05:00+01:00"),
      ],
    },
  },
};

describe("busstider (Entur)", () => {
  afterEach(() => vi.restoreAllMocks());

  it("sorterer på forventet avgang, dropper avganger som har gått og filtrerer på transportmåte", () => {
    const now = new Date("2026-12-07T07:20:00Z"); // 08:20 i Oslo
    const data = parseDepartures(response, now, ["bus"])!;
    expect(data.stopName).toBe("Trasop skole");
    expect(data.departures.map((d) => `${d.line} ${d.destination}`)).toEqual([
      "58 Bøler T", // forsinket fra 08:17 til 08:28
      "79 Åsbråten",
      "76 Helsfyr",
    ]);
    expect(data.departures[0]).toMatchObject({ aimed: "2026-12-07T08:17:00+01:00", expected: "2026-12-07T08:28:00+01:00", realtime: true });
    expect(parseDepartures(response, now, null)!.departures.some((d) => d.mode === "tram")).toBe(true);
  });

  it("tar med innstilte avganger og markerer dem", () => {
    const res = {
      data: { stopPlace: { id: "x", name: "S", estimatedCalls: [call("58", "Bøler", "2026-12-07T08:30:00+01:00", "2026-12-07T08:30:00+01:00", { cancellation: true })] } },
    };
    expect(parseDepartures(res, new Date("2026-12-07T07:20:00Z"), ["bus"])!.departures[0]!.cancelled).toBe(true);
  });

  it("returnerer null for ukjent holdeplass", () => {
    expect(parseDepartures({ data: { stopPlace: null } }, new Date(), null)).toBeNull();
  });

  it("kaller Entur med ET-Client-Name og holdeplass-ID", async () => {
    let init: RequestInit | undefined;
    let body = "";
    vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, i) => {
      init = i;
      body = String(i?.body);
      return new Response(JSON.stringify(response));
    });
    const data = await fetchDepartures("NSR:StopPlace:6214", new Date("2026-12-07T07:20:00Z"), { modes: ["bus"] });
    expect(data?.departures).toHaveLength(3);
    expect((init!.headers as Record<string, string>)["ET-Client-Name"]).toBe("vegs1o6-familiebot");
    expect(JSON.parse(body).variables).toEqual({ id: "NSR:StopPlace:6214", n: 20 });
  });

  it("returnerer null ved feil fra Entur", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("feil", { status: 500 }));
    expect(await fetchDepartures("NSR:StopPlace:6214", new Date())).toBeNull();
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ errors: [{ message: "bad" }] })));
    expect(await fetchDepartures("NSR:StopPlace:6214", new Date())).toBeNull();
  });

  it("godtar bare gyldige NSR-IDer", () => {
    expect(parseStopId(" NSR:StopPlace:6214 ")).toBe("NSR:StopPlace:6214");
    expect(parseStopId("NSR:Quay:11406")).toBeNull();
    expect(parseStopId("")).toBeNull();
    expect(parseStopId(undefined)).toBeNull();
  });
});
