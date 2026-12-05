import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchPower, parseArea, summarizePower, toHourly, type RawPrice } from "../src/power";

const TZ = "Europe/Oslo";

/** 24 timespriser for en vinterdag (+01:00), i kr/kWh uten mva. */
function day(date: string, nok: (h: number) => number): RawPrice[] {
  return Array.from({ length: 24 }, (_, h) => ({
    NOK_per_kWh: nok(h),
    time_start: `${date}T${String(h).padStart(2, "0")}:00:00+01:00`,
  }));
}

describe("strømpris", () => {
  afterEach(() => vi.restoreAllMocks());

  it("gjør kr/kWh om til øre inkl. 25 % mva", () => {
    const hours = toHourly(day("2026-12-05", () => 2), TZ, 0.25);
    expect(hours).toHaveLength(24);
    expect(hours[0]).toEqual({ date: "2026-12-05", hour: 0, ore: 250 });
    expect(toHourly(day("2026-12-05", () => 2), TZ, 0)[5]!.ore).toBe(200);
  });

  it("slår sammen kvartersspriser til timer", () => {
    const quarters: RawPrice[] = [1, 2, 3, 4].map((v, i) => ({
      NOK_per_kWh: v,
      time_start: `2026-12-05T10:${String(i * 15).padStart(2, "0")}:00+01:00`,
    }));
    expect(toHourly(quarters, TZ, 0)).toEqual([{ date: "2026-12-05", hour: 10, ore: 250 }]);
  });

  it("finner pris nå, min/maks/snitt og billigste 3 timer fremover", () => {
    // Dyrest midt på dagen, billigst kl 02–05 (men den er passert kl 10)
    const today = toHourly(day("2026-12-05", (h) => (h >= 2 && h < 5 ? 0.5 : h >= 20 ? 0.8 : 2)), TZ, 0);
    const now = new Date("2026-12-05T09:30:00Z"); // 10:30 i Oslo
    const p = summarizePower("NO1", 0, today, null, now, TZ)!;
    expect(p.now).toBe(200);
    expect(p.currentHour).toBe(10);
    expect(p.min).toBe(50);
    expect(p.max).toBe(200);
    expect(p.cheapest).toEqual({ date: "2026-12-05", fromHour: 20, toHour: 23, avg: 80 });
  });

  it("billigste vindu kan ligge i morgen når prisene er publisert", () => {
    const today = toHourly(day("2026-12-05", () => 2), TZ, 0);
    const tomorrow = toHourly(day("2026-12-06", (h) => (h >= 1 && h < 4 ? 0.3 : 2)), TZ, 0);
    const p = summarizePower("NO1", 0, today, tomorrow, new Date("2026-12-05T20:00:00Z"), TZ)!;
    expect(p.cheapest).toEqual({ date: "2026-12-06", fromHour: 1, toHour: 4, avg: 30 });
  });

  it("henter fra hvakosterstrommen.no for NO1, og tåler at morgendagen ikke er publisert", async () => {
    const urls: string[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const u = String(input);
      urls.push(u);
      if (u.endsWith("2026/12-05_NO1.json")) return new Response(JSON.stringify(day("2026-12-05", () => 2)));
      return new Response("not found", { status: 404 });
    });
    const p = await fetchPower("NO1", 0.25, new Date("2026-12-05T09:30:00Z"), TZ);
    expect(urls).toEqual([
      "https://www.hvakosterstrommen.no/api/v1/prices/2026/12-05_NO1.json",
      "https://www.hvakosterstrommen.no/api/v1/prices/2026/12-06_NO1.json",
    ]);
    expect(p?.now).toBe(250);
    expect(p?.tomorrow).toBeNull();
    expect(p?.vatIncluded).toBe(true);
  });

  it("returnerer null hvis prisene ikke kan hentes", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("feil", { status: 500 }));
    expect(await fetchPower("NO1", 0.25, new Date("2026-12-05T09:30:00Z"), TZ)).toBeNull();
  });

  it("godtar bare gyldige prisområder", () => {
    expect(parseArea("no1")).toBe("NO1");
    expect(parseArea(" NO5 ")).toBe("NO5");
    expect(parseArea("")).toBeNull();
    expect(parseArea("SE3")).toBeNull();
  });
});
