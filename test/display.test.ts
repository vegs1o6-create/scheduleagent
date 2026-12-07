import { describe, expect, it } from "vitest";
import type { CalendarEvent } from "../src/calendar";
import { DISPLAY_HTML, displayData, groupByDay, handleDisplay, type DisplayDeps } from "../src/display";
import type { Env } from "../src/env";
import { processUpdate } from "../src/router";
import type { TgUpdate } from "../src/types";
import { callbackUpdate, makeDeps, NOW, textUpdate } from "./fakes";

const TZ = "Europe/Oslo";
const ev = (summary: string, start: CalendarEvent["start"], end: CalendarEvent["end"], colorId?: string): CalendarEvent => ({
  id: summary,
  htmlLink: "",
  summary,
  start,
  end,
  colorId,
});

function displayDeps(events: CalendarEvent[] = []) {
  const { deps } = makeDeps();
  const calls: string[] = [];
  const d: DisplayDeps = {
    config: deps.config,
    store: deps.store,
    listEvents: async (id) => {
      calls.push(id);
      return events;
    },
    calendarIds: ["familie"],
    days: 14,
    now: () => NOW,
  };
  return { d, calls };
}

const env = { DISPLAY_KEY: "hemmelig" } as unknown as Env;
const req = (path: string, body?: unknown) =>
  new Request(`https://x.dev${path}`, body ? { method: "POST", body: JSON.stringify(body) } : undefined);

describe("infoskjerm: gruppering", () => {
  it("grupperer per dag i Oslo-tid, heldag først, og bruker fargene fra kalenderen", () => {
    const days = groupByDay(
      [
        ev("Sverre: Fotball", { dateTime: "2026-09-29T15:00:00Z" }, { dateTime: "2026-09-29T16:30:00Z" }, "9"),
        ev("Astrid: Tur", { date: "2026-09-29" }, { date: "2026-09-30" }, "4"),
        ev("Sent", { dateTime: "2026-09-29T22:30:00Z" }, { dateTime: "2026-09-29T23:00:00Z" }),
      ],
      "2026-09-29",
      3,
      TZ,
    );
    expect(days.map((d) => d.relative)).toEqual(["I dag", "I morgen", null]);
    expect(days[0]!.label).toBe("Tirsdag 29.09.");
    expect(days[0]!.events.map((e) => [e.time, e.title, e.color])).toEqual([
      [null, "Astrid: Tur", "#e67c73"],
      ["17:00–18:30", "Sverre: Fotball", "#3f51b5"],
    ]);
    // 22:30 UTC = 00:30 neste dag i Oslo
    expect(days[1]!.events.map((e) => e.time)).toEqual(["00:30–01:00"]);
  });

  it("heldag over flere dager vises hver dag, også når den startet før i dag", () => {
    const days = groupByDay([ev("Høstferie", { date: "2026-09-28" }, { date: "2026-10-01" })], "2026-09-29", 5, TZ);
    expect(days.map((d) => d.events.length)).toEqual([1, 1, 0, 0, 0]);
  });
});

describe("infoskjerm: HTTP", () => {
  it("krever DISPLAY_KEY", async () => {
    const { d } = displayDeps();
    expect((await handleDisplay(req("/skjerm?key=feil"), env, d)).status).toBe(401);
    expect((await handleDisplay(req("/skjerm"), {} as Env, d)).status).toBe(503);
    const ok = await handleDisplay(req("/skjerm?key=hemmelig"), env, d);
    expect(ok.status).toBe(200);
    expect(await ok.text()).toBe(DISPLAY_HTML);
  });

  it("data inneholder kalender, forklaring og notater; notater kan legges til og fjernes", async () => {
    const { d, calls } = displayDeps([
      ev("Sverre: Fotball", { dateTime: "2026-09-29T15:00:00Z" }, { dateTime: "2026-09-29T16:00:00Z" }, "9"),
    ]);
    const add = await handleDisplay(req("/skjerm/notater?key=hemmelig", { text: "  Kjøp melk  " }), env, d);
    const { note } = (await add.json()) as { note: { id: string; text: string } };
    expect(note.text).toBe("Kjøp melk");

    const data = (await (await handleDisplay(req("/skjerm/data?key=hemmelig"), env, d)).json()) as Awaited<
      ReturnType<typeof displayData>
    >;
    expect(calls).toEqual(["familie"]);
    expect(data.today).toBe("2026-09-29");
    expect(data.days).toHaveLength(14);
    expect(data.days[0]!.events[0]!.title).toBe("Sverre: Fotball");
    expect(data.legend.map((l) => l.name)).toEqual(["Sverre", "Astrid"]);
    expect(data.notes.map((n) => n.text)).toEqual(["Kjøp melk"]);
    expect(data.weather).toBeNull();

    const del = await handleDisplay(req("/skjerm/notater/slett?key=hemmelig", { id: note.id }), env, d);
    expect(await del.json()).toEqual({ removed: true, notes: [] });
    expect((await handleDisplay(req("/skjerm/notater?key=hemmelig", { text: " " }), env, d)).status).toBe(400);
  });
});

describe("infoskjerm: Telegram", () => {
  const run = (deps: ReturnType<typeof makeDeps>["deps"], u: unknown) => processUpdate(deps, u as TgUpdate);

  it("/notat legger til, /notater viser med knapper, og knappen fjerner notatet", async () => {
    const { deps, telegram, claude } = makeDeps();
    await run(deps, textUpdate("/notat Bytte vinterdekk"));
    expect(telegram.last().text).toContain("Bytte vinterdekk");
    expect(claude.textCalls).toHaveLength(0);
    const [note] = await deps.store.getNotes();
    expect(note!.source).toBe("telegram");

    await run(deps, textUpdate("/notater"));
    expect(telegram.buttons()).toEqual([`nd:${note!.id}`]);

    await run(deps, callbackUpdate(`nd:${note!.id}`));
    expect(telegram.last().text).toContain("Fjernet");
    expect(await deps.store.getNotes()).toEqual([]);
  });

  it("/notat uten tekst forklarer bruken", async () => {
    const { deps, telegram } = makeDeps();
    await run(deps, textUpdate("/notat"));
    expect(telegram.last().text).toContain("/notat Kjøpe");
    expect(await deps.store.getNotes()).toEqual([]);
  });
});

describe("infoskjerm: vær", () => {
  it("tar med været, og en feil i værkallet stopper ikke kalenderen", async () => {
    const { d } = displayDeps();
    const day = { date: "2026-09-29", symbol: "fair_day", max: 14, min: 6, precipitation: 0 };
    expect((await displayData({ ...d, weather: async () => [day] })).weather).toEqual([day]);
    const failing = await displayData({ ...d, weather: async () => Promise.reject(new Error("nede")) });
    expect(failing.weather).toBeNull();
    expect(failing.days).toHaveLength(14);
  });
});

describe("infoskjerm: flere kalendere", () => {
  it("slår sammen kalenderne, og viser resten når én feiler", async () => {
    const { d } = displayDeps();
    const listEvents = async (id: string) => {
      if (id === "feil") throw new Error("403");
      return [ev(`Fra ${id}`, { date: "2026-09-29" }, { date: "2026-09-30" })];
    };
    const data = await displayData({ ...d, listEvents, calendarIds: ["familie", "jobb", "feil"] });
    expect(data.days[0]!.events.map((e) => e.title)).toEqual(["Fra familie", "Fra jobb"]);
    expect(data.calendarErrors).toBe(1);
    await expect(displayData({ ...d, listEvents, calendarIds: ["feil"] })).rejects.toThrow("403");
  });
});

describe("infoskjerm: strømpris", () => {
  it("tar med strømprisen, og en feil i strømkallet stopper ikke resten", async () => {
    const { d } = displayDeps();
    expect((await displayData(d)).power).toBeNull();
    const power = {
      area: "NO1",
      vatIncluded: true,
      today: [{ date: "2026-09-29", hour: 12, kr: 2.84 }],
      now: 2.84,
      currentHour: 12,
      max: { kr: 2.84, hour: 12 },
      min: { kr: 2.84, hour: 12 },
      avg: 2.84,
      changePct: -39.8,
    };
    expect((await displayData({ ...d, power: async () => power })).power).toEqual(power);
    const failing = await displayData({ ...d, power: async () => Promise.reject(new Error("nede")) });
    expect(failing.power).toBeNull();
    expect(failing.days).toHaveLength(14);
  });

  it("siden har plass til strømprisen øverst", () => {
    expect(DISPLAY_HTML).toContain('id="power"');
    expect(DISPLAY_HTML).toContain("renderPower(data.power)");
  });
});

describe("infoskjerm: fargeknapper og kant", () => {
  it("knappene setter og fjerner fargen, og den følger med i dataene til alle skjermer", async () => {
    const { d } = displayDeps();
    const data = async () =>
      (await (await handleDisplay(req("/skjerm/data?key=hemmelig"), env, d)).json()) as { signal: string | null };
    expect((await data()).signal).toBeNull();

    const set = await handleDisplay(req("/skjerm/signal?key=hemmelig", { color: "red" }), env, d);
    expect(await set.json()).toEqual({ signal: "red" });
    expect((await data()).signal).toBe("red");

    await handleDisplay(req("/skjerm/signal?key=hemmelig", { color: "green" }), env, d);
    expect((await data()).signal).toBe("green");

    await handleDisplay(req("/skjerm/signal?key=hemmelig", { color: "" }), env, d);
    expect((await data()).signal).toBeNull();
  });

  it("avviser ukjente farger og krever nøkkel", async () => {
    const { d } = displayDeps();
    expect((await handleDisplay(req("/skjerm/signal?key=hemmelig", { color: "blue" }), env, d)).status).toBe(400);
    expect((await handleDisplay(req("/skjerm/signal?key=feil", { color: "red" }), env, d)).status).toBe(401);
  });

  it("siden har tre lysknapper i venstre kolonne og en kant rundt hele skjermen", () => {
    const i = DISPLAY_HTML.indexOf('id="signals"');
    expect(i).toBeGreaterThan(0);
    expect(i).toBeLessThan(DISPLAY_HTML.indexOf("<h2>Husk</h2>"));
    expect(i).toBeGreaterThan(DISPLAY_HTML.indexOf('id="clock"'));
    for (const c of ["green", "yellow", "red"]) expect(DISPLAY_HTML).toContain(`data-color="${c}"`);
    expect(DISPLAY_HTML).toContain('<div class="frame" id="frame"></div>');
  });
});

describe("infoskjerm: busstider og oppsett", () => {
  it("tar med busstidene, og en feil i busskallet stopper ikke resten", async () => {
    const { d } = displayDeps();
    expect((await displayData(d)).bus).toBeNull();
    const bus = {
      stopId: "NSR:StopPlace:6214",
      stopName: "Trasop skole",
      departures: [
        { line: "58", mode: "bus", destination: "Bøler T", quayId: "q", aimed: "2026-09-29T10:00:00Z", expected: "2026-09-29T10:03:00Z", realtime: true, cancelled: false },
      ],
    };
    expect((await displayData({ ...d, bus: async () => bus })).bus).toEqual(bus);
    const failing = await displayData({ ...d, bus: async () => Promise.reject(new Error("nede")) });
    expect(failing.bus).toBeNull();
    expect(failing.days).toHaveLength(14);
  });

  it("høyre side har notater og buss side om side under kalenderen", () => {
    const html = DISPLAY_HTML;
    const week = html.indexOf('id="week"');
    const notes = html.indexOf('id="notes"');
    const bus = html.indexOf('id="bus"');
    expect(week).toBeGreaterThan(0);
    expect(notes).toBeGreaterThan(week);
    expect(bus).toBeGreaterThan(notes);
    expect(html).toContain("renderBus()");
  });
});

describe("infoskjerm: ukevisning, Loggboka og utseende", () => {
  // NOW = tirsdag 29.9.2026 kl. 12 i Oslo -> uke 40 går fra mandag 28.9. til søndag 4.10.
  const ev = (summary: string, start: CalendarEvent["start"], end: CalendarEvent["end"], colorId?: string): CalendarEvent => ({
    id: summary, htmlLink: "#", summary, start, end, ...(colorId ? { colorId } : {}),
  });

  it("ukemodus starter på mandag og viser 7 dager med ukenummer", async () => {
    const { d } = displayDeps();
    const data = await displayData({ ...d, days: 7, weekMode: "week" });
    expect(data.days.map((x) => x.date)).toEqual([
      "2026-09-28", "2026-09-29", "2026-09-30", "2026-10-01", "2026-10-02", "2026-10-03", "2026-10-04",
    ]);
    expect(data.weekNumber).toBe(40);
    expect(data.days[1]!.relative).toBe("I dag");
    expect(data.days[2]!.relative).toBe("I morgen");
    const rolling = await displayData({ ...d, days: 7, weekMode: "rolling" });
    expect(rolling.days[0]!.date).toBe("2026-09-29");
  });

  it("ukemodus ber om hendelser fra mandag, og hendelser tidligere i uka vises på riktig dag", async () => {
    let range: string[] = [];
    const { d } = displayDeps([
      ev("Sverre: Gym", { date: "2026-09-28" }, { date: "2026-09-29" }, "9"),
      ev("Astrid: Tur", { dateTime: "2026-10-01T07:00:00Z" }, { dateTime: "2026-10-01T09:00:00Z" }, "4"),
    ]);
    const data = await displayData({
      ...d,
      days: 7,
      weekMode: "week",
      listEvents: async (_id, min, max) => {
        range = [min, max];
        return [
          ev("Sverre: Gym", { date: "2026-09-28" }, { date: "2026-09-29" }, "9"),
          ev("Astrid: Tur", { dateTime: "2026-10-01T07:00:00Z" }, { dateTime: "2026-10-01T09:00:00Z" }, "4"),
        ];
      },
    });
    expect(range).toEqual(["2026-09-28T00:00:00+02:00", "2026-10-05T00:00:00+02:00"]);
    expect(data.days[0]!.events.map((e) => e.title)).toEqual(["Sverre: Gym"]);
    expect(data.days[3]!.events.map((e) => e.title)).toEqual(["Astrid: Tur"]);
  });

  it("Loggboka får egen farge og står i fargeforklaringen; Begge er borte", async () => {
    const { d } = displayDeps();
    const colors: Record<string, string> = {};
    const data = await displayData({
      ...d,
      days: 7,
      calendarIds: ["familie", "loggbok"],
      logbook: { id: "loggbok", name: "Loggboka", color: "#8e24aa" },
      listEvents: async (id) => [
        ev(id === "loggbok" ? "Middag med Thea" : "Sverre: Fotball", { dateTime: "2026-09-29T15:00:00Z" }, { dateTime: "2026-09-29T16:00:00Z" }, "9"),
      ],
    });
    for (const day of data.days) for (const e of day.events) colors[e.title] = e.color;
    expect(colors["Middag med Thea"]).toBe("#8e24aa");
    expect(colors["Sverre: Fotball"]).toBe("#3f51b5");
    expect(data.legend.map((l) => l.name)).toEqual(["Sverre", "Astrid", "Loggboka"]);
    expect(data.legend.map((l) => l.name)).not.toContain("Begge");
  });

  it("groupByDay med eget startpunkt flytter pågående hendelser til første viste dag", () => {
    const days = groupByDay([ev("Høstferie", { date: "2026-09-25" }, { date: "2026-09-30" })], "2026-09-29", 7, TZ, "2026-09-28");
    expect(days.map((x) => x.events.length)).toEqual([1, 1, 0, 0, 0, 0, 0]);
  });

  it("siden har lys/mørk-knapp, velger tema før den tegnes og husker valget", () => {
    expect(DISPLAY_HTML).toContain('id="theme"');
    expect(DISPLAY_HTML).toContain('data-theme');
    expect(DISPLAY_HTML).toContain("prefers-color-scheme");
    expect(DISPLAY_HTML).toContain('localStorage.setItem(THEME_KEY');
    // temaet settes i <head>, før stilarkene
    expect(DISPLAY_HTML.indexOf('setAttribute("data-theme"')).toBeLessThan(DISPLAY_HTML.indexOf("<style>"));
  });

  it("venstre kolonne har bakgrunnsbilde, klokke, vær og strøm; kalenderen er uke-rutenett", () => {
    const html = DISPLAY_HTML;
    expect(html).toContain("url(/skjerm/bakgrunn.jpg)");
    const order = ['id="clock"', 'id="weather"', 'id="power"', 'id="week"'].map((id) => html.indexOf(id));
    expect(order.every((i) => i > 0)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(html).not.toContain("Begge");
  });

  it("bakgrunnsbildet ligger som statisk fil og er med i wrangler.toml", async () => {
    const { readFileSync } = await import("node:fs");
    const toml = readFileSync(new URL("../wrangler.toml", import.meta.url), "utf8");
    expect(toml).toMatch(/\[assets\]\s+directory = "\.\/public"/);
    const jpg = readFileSync(new URL("../public/skjerm/bakgrunn.jpg", import.meta.url));
    expect([...jpg.subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
    expect(jpg.length).toBeLessThan(600_000);
  });
});

describe("iPad-visning", () => {
  it("har safe-area-padding og fullskjerm på klokka", async () => {
    const { DISPLAY_HTML } = await import("../src/display-page");
    expect(DISPLAY_HTML).toContain("env(safe-area-inset-top)");
    expect(DISPLAY_HTML).toContain("webkitRequestFullscreen");
  });
});
