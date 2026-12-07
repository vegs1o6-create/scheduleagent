import { z } from "zod";

export interface Env {
  STATE: KVNamespace;
  JOBS: Queue<JobMessage>;

  // Secrets (wrangler secret put ...)
  TELEGRAM_BOT_TOKEN: string;
  TELEGRAM_WEBHOOK_SECRET: string;
  TELEGRAM_ALLOWED_CHAT_ID: string;
  /** Trengs bare når AI_PROVIDER = "anthropic". */
  ANTHROPIC_API_KEY?: string;
  /** Valgfri: trengs bare for API-nøkler som ikke er knyttet til et workspace. */
  ANTHROPIC_WORKSPACE_ID?: string;
  /** Trengs når AI_PROVIDER = "foundry" (standard). */
  FOUNDRY_API_KEY?: string;
  GOOGLE_CLIENT_ID: string;
  GOOGLE_CLIENT_SECRET: string;
  GOOGLE_REFRESH_TOKEN: string;
  /** Nøkkelen i adressen til infoskjermen (/skjerm?key=...). */
  DISPLAY_KEY?: string;

  // Vars (wrangler.toml)
  TIMEZONE?: string;
  GOOGLE_CALENDAR_ID: string;
  AI_PROVIDER?: string;
  FOUNDRY_ENDPOINT?: string;
  FOUNDRY_DEPLOYMENT?: string;
  FOUNDRY_REASONING_EFFORT?: string;
  CLAUDE_MODEL?: string;
  CLAUDE_EFFORT?: string;
  REQUIRE_APPROVAL_FOR_TEXT?: string;
  AUTO_APPROVE?: string;
  CHILDREN?: string;
  BOTH_COLOR_ID?: string;
  DEFAULT_EVENT_MINUTES?: string;
  EVENT_REMINDER_MINUTES?: string;
  LOW_CONFIDENCE?: string;
  DRIVE_FOLDER_ID?: string;
  /** Kalendere som vises på infoskjermen (kommaseparert). Tom = GOOGLE_CALENDAR_ID. */
  DISPLAY_CALENDAR_IDS?: string;
  /** "week" (standard): uka fra mandag til søndag. "rolling": 7 dager fra i dag. */
  DISPLAY_WEEK?: string;
  /** Kalender-ID for Loggboka (felles kalender for to personer). Vises i egen farge og i fargeforklaringen. */
  LOGBOOK_CALENDAR_ID?: string;
  /** Posisjonen for værvarselet fra Yr på infoskjermen (tom = ingen vær). */
  WEATHER_LAT?: string;
  WEATHER_LON?: string;
  /** Prisområde for strømprisen på infoskjermen (NO1 = Oslo). Tom = ingen strømpris. */
  POWER_AREA?: string;
  /** Mva på strømprisen (0.25 = 25 %, 0 i Nord-Norge). */
  POWER_VAT?: string;
  /** Holdeplass for busstidene på infoskjermen (NSR-ID, f.eks. NSR:StopPlace:6214 = Trasop skole). Tom = ingen buss. */
  BUS_STOP_ID?: string;
}

/** Jobber som legges i køen. */
export type JobMessage =
  | { kind: "telegram_update"; update: unknown }
  | { kind: "drive_file"; file: import("./drive").DriveFile };

const ChildConfigSchema = z.object({
  name: z.string().min(1),
  colorId: z.string().optional(),
  aliases: z.array(z.string()).default([]),
});
export type ChildConfig = z.infer<typeof ChildConfigSchema>;

export type AiProvider = "foundry" | "anthropic";

/** Hvilken modell-leverandør som brukes. Standard er Microsoft Foundry. */
export function aiProvider(env: Pick<Env, "AI_PROVIDER">): AiProvider {
  return env.AI_PROVIDER?.trim().toLowerCase() === "anthropic" ? "anthropic" : "foundry";
}

export type Effort = "low" | "medium" | "high" | "xhigh" | "max";

export interface Config {
  timezone: string;
  calendarId: string;
  model: string;
  effort: Effort;
  requireApprovalForText: boolean;
  autoApprove: boolean;
  children: ChildConfig[];
  bothColorId: string | undefined;
  defaultEventMinutes: number;
  eventReminderMinutes: number;
  lowConfidence: number;
  /** Google Drive-mappe som overvåkes for nye ukeplaner (tom = av). */
  driveFolderId: string | null;
}

function flag(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value === "") return fallback;
  return value.trim().toLowerCase() === "true";
}

function num(value: string | undefined, fallback: number): number {
  const n = Number(value);
  return value !== undefined && value !== "" && Number.isFinite(n) ? n : fallback;
}

const EFFORTS: Effort[] = ["low", "medium", "high", "xhigh", "max"];

export function loadConfig(env: Env): Config {
  const children = z
    .array(ChildConfigSchema)
    .parse(JSON.parse(env.CHILDREN ?? '[{"name":"Sverre"},{"name":"Astrid"}]'));
  const effort = (env.CLAUDE_EFFORT ?? "medium") as Effort;
  return {
    timezone: env.TIMEZONE || "Europe/Oslo",
    calendarId: env.GOOGLE_CALENDAR_ID,
    model: env.CLAUDE_MODEL || "claude-sonnet-5-5",
    effort: EFFORTS.includes(effort) ? effort : "medium",
    requireApprovalForText: flag(env.REQUIRE_APPROVAL_FOR_TEXT, false),
    autoApprove: flag(env.AUTO_APPROVE, false),
    children,
    bothColorId: env.BOTH_COLOR_ID || undefined,
    defaultEventMinutes: num(env.DEFAULT_EVENT_MINUTES, 60),
    eventReminderMinutes: num(env.EVENT_REMINDER_MINUTES, 60),
    lowConfidence: num(env.LOW_CONFIDENCE, 0.7),
    driveFolderId: env.DRIVE_FOLDER_ID?.trim() || null,
  };
}
