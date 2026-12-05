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

  it("gir kr/kWh inkl. 25 % mva, avrundet til hele øre", () => {
    const hours = toHourly(day("2026-12-05", () => 2.27123), TZ, 0.25);
    expect(hours).toHaveLength(24);
    expect(hours[0]).toEqual({ date: "2026-12-05", hour: 0, kr: 2.84 });
    expect(toHourly(day("2026-12-05", () => 2), TZ, 0)[5]!.kr).toBe(2);
  });

  it("slår sammen kvartersspriser til timer", () => {
    const quarters: RawPrice[] = [1, 2, 3, 4].map((v, i) => ({
      NOK_per_kWh: v,
      time_start: `2026-12-05T10:${String(i * 15).padStart(2, "0")}:00+01:00`,
    }));
    expect(toHourly(quarters, TZ, 0)).toEqual([{ date: "2026-12-05", hour: 10, kr: 2.5 }]);
  });

  it("finner pris nå, høyeste og laveste time, snitt og endring mot samme time i går", () => {
    const today = toHourly(day("2026-12-05", (h) => (h === 16 ? 3.23 : h === 7 ? 2.7 : 2.84)), TZ, 0);
    const yesterday = toHourly(day("2026-12-04", () => 4.72), TZ, 0);
    const now = new Date("2026-12-05T09:30:00Z"); // 10:30 i Oslo
    const p = summarizePower("NO1", 0, today, yesterday, now, TZ)!;
    expect(p.now).toBe(2.84);
    expect(p.currentHour).toBe(10);
    expect(p.max).toEqual({ kr: 3.23, hour: 16 });
    expect(p.min).toEqual({ kr: 2.7, hour: 7 });
    expect(p.avg).toBe(2.85);
    expect(p.changePct).toBe(-39.8);
    expect(summarizePower("NO1", 0, today, null, now, TZ)!.changePct).toBeNull();
  });

  it("henter i dag og i går fra hvakosterstrommen.no for NO1, og tåler at i går mangler", async () => {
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
      "https://www.hvakosterstrommen.no/api/v1/prices/2026/12-04_NO1.json",
    ]);
    expect(p?.now).toBe(2.5);
    expect(p?.changePct).toBeNull();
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
