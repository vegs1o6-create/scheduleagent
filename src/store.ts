import type { Extraction, Item } from "./schema";

/** Et utkast som venter på [OK] [Rett] [Avbryt]. */
export interface Draft {
  id: string;
  extraction: Extraction;
  createdAt: string;
  status: "pending" | "committed" | "cancelled";
  summaryMessageId?: number;
  origin: "pdf" | "text";
}

/** Én skrevet kalenderhendelse, koblet til punktet den kom fra. */
export interface EntryRef {
  eventId: string;
  agentKey: string;
  htmlLink: string;
  child: string | null;
  item: Item;
  /** Hjelpehendelser (f.eks. "frist i dag kl 07:30") som hører til. */
  companionIds: string[];
  /** true hvis boten opprettet hendelsen (ikke bare oppdaterte en eksisterende). */
  created: boolean;
  /** true hvis hendelsen har varsler (valgt av brukeren). */
  reminder?: boolean;
}

/** Spørsmålet «Vil du ha varsel på noen av oppføringene?» som venter på svar. */
export interface ReminderPicker {
  token: string;
  entries: EntryRef[];
  /** Kontekst som trengs for å bygge hendelsene på nytt med varsler. */
  context: { source: "ukeplan" | "fritekst"; week: string | null; child: string | null };
  selected: number[];
  messageId?: number;
}

export type Mode =
  | { kind: "awaiting_followup"; originalText: string; question: string }
  | { kind: "awaiting_correction"; draftId: string };

export interface WeekplanRecord {
  child: string | null;
  week: string;
  processedAt: string;
  entries: { agentKey: string; eventId: string; title: string; date: string; companionIds: string[] }[];
}

/** Et notat på infoskjermen (ting som ikke hører hjemme i kalenderen). */
export interface Note {
  id: string;
  text: string;
  createdAt: string;
  source: "telegram" | "skjerm" | "ukeplan";
  /** Notatet skjules automatisk etter dette tidspunktet (f.eks. når uka er over). */
  expiresAt?: string;
  /** Stabil nøkkel for notater fra ukeplaner, så samme lekse ikke legges inn to ganger. */
  key?: string;
}

/** Spørsmålet «Vil du legge noe av dette på infoskjermen?» som venter på svar. */
export interface NotePicker {
  token: string;
  candidates: { text: string; expiresAt?: string; key: string }[];
  selected: number[];
  messageId?: number;
}

export type Signal = "green" | "yellow" | "red";
export const SIGNALS: Signal[] = ["green", "yellow", "red"];

export const MAX_NOTES = 50;
export const MAX_NOTE_LENGTH = 500;

export interface PendingUndo {
  token: string;
  entries: EntryRef[];
  label: string;
}

const DAY = 86_400;

/** Tynn innpakning over KV med typede nøkler. */
export class Store {
  constructor(private readonly kv: KVNamespace) {}

  private async getJson<T>(key: string): Promise<T | null> {
    return (await this.kv.get(key, "json")) as T | null;
  }
  private async putJson(key: string, value: unknown, ttl?: number): Promise<void> {
    await this.kv.put(key, JSON.stringify(value), ttl ? { expirationTtl: ttl } : undefined);
  }

  // Dedup av Telegram-oppdateringer (køen leverer minst én gang).
  async seenUpdate(updateId: number): Promise<boolean> {
    const key = `seen:${updateId}`;
    if (await this.kv.get(key)) return true;
    await this.kv.put(key, "1", { expirationTtl: 2 * DAY });
    return false;
  }

  getDraft(id: string) {
    return this.getJson<Draft>(`draft:${id}`);
  }
  saveDraft(d: Draft) {
    return this.putJson(`draft:${d.id}`, d, 14 * DAY);
  }

  async getMode(): Promise<Mode | null> {
    return this.getJson<Mode>("mode");
  }
  setMode(mode: Mode) {
    return this.putJson("mode", mode, DAY);
  }
  /**
   * Skriver "null" i stedet for å slette: KV kan cache "finnes ikke"-svar i
   * opptil et minutt, så en nøkkel som alltid finnes gir ferskere lesing.
   */
  async clearMode() {
    await this.kv.put("mode", "null", { expirationTtl: DAY });
  }

  /** Stabel med sist opprettede oppføringer (nyeste først). */
  async getHistory(): Promise<EntryRef[][]> {
    return (await this.getJson<EntryRef[][]>("history")) ?? [];
  }
  async pushHistory(entries: EntryRef[]): Promise<void> {
    if (!entries.length) return;
    const h = await this.getHistory();
    h.unshift(entries);
    await this.putJson("history", h.slice(0, 20));
  }
  async replaceLatestHistory(entries: EntryRef[]): Promise<void> {
    const h = await this.getHistory();
    if (h.length) h[0] = entries;
    else h.unshift(entries);
    await this.putJson("history", h.slice(0, 20));
  }
  async removeFromHistory(eventIds: string[]): Promise<void> {
    const ids = new Set(eventIds);
    const h = (await this.getHistory())
      .map((group) => group.filter((e) => !ids.has(e.eventId)))
      .filter((group) => group.length > 0);
    await this.putJson("history", h);
  }
  async lastEntry(): Promise<EntryRef | null> {
    const h = await this.getHistory();
    return h[0]?.[h[0].length - 1] ?? null;
  }

  // Kobling Telegram message_id -> kalenderhendelser.
  linkMessage(messageId: number, entries: EntryRef[]) {
    return this.putJson(`msg:${messageId}`, entries, 60 * DAY);
  }
  getLinkedEntries(messageId: number) {
    return this.getJson<EntryRef[]>(`msg:${messageId}`);
  }

  getWeekplan(child: string | null, week: string) {
    return this.getJson<WeekplanRecord>(`weekplan:${child ?? "ukjent"}:${week}`);
  }
  saveWeekplan(r: WeekplanRecord) {
    return this.putJson(`weekplan:${r.child ?? "ukjent"}:${r.week}`, r, 120 * DAY);
  }

  async setLastWeekplanAt(iso: string) {
    await this.kv.put("meta:last_weekplan_at", iso);
  }
  getLastWeekplanAt() {
    return this.kv.get("meta:last_weekplan_at");
  }

  savePendingUndo(p: PendingUndo) {
    return this.putJson(`undo:${p.token}`, p, DAY);
  }
  getPendingUndo(token: string) {
    return this.getJson<PendingUndo>(`undo:${token}`);
  }
  async clearPendingUndo(token: string) {
    await this.kv.delete(`undo:${token}`);
  }

  getDriveCursor() {
    return this.kv.get("drive:cursor");
  }
  async setDriveCursor(iso: string) {
    await this.kv.put("drive:cursor", iso);
  }
  getDriveDone(fileId: string) {
    return this.kv.get(`drive:done:${fileId}`);
  }
  async setDriveDone(fileId: string, version: string) {
    await this.kv.put(`drive:done:${fileId}`, version, { expirationTtl: 180 * DAY });
  }

  saveReminderPicker(p: ReminderPicker) {
    return this.putJson(`remind:${p.token}`, p, 7 * DAY);
  }
  getReminderPicker(token: string) {
    return this.getJson<ReminderPicker>(`remind:${token}`);
  }
  async clearReminderPicker(token: string) {
    await this.kv.delete(`remind:${token}`);
  }
  /** Oppdaterer lagrede oppføringer (historikk) etter at varsler er lagt til. */
  async updateHistoryEntries(updated: EntryRef[]): Promise<void> {
    const byId = new Map(updated.map((e) => [e.eventId, e]));
    const h = (await this.getHistory()).map((group) => group.map((e) => byId.get(e.eventId) ?? e));
    await this.putJson("history", h);
  }

  /** Fargen på kanten rundt infoskjermen ("green", "yellow", "red"), eller null. */
  async getSignal(): Promise<Signal | null> {
    const v = await this.kv.get("signal");
    return v === "green" || v === "yellow" || v === "red" ? v : null;
  }
  async setSignal(signal: Signal | null): Promise<void> {
    await this.kv.put("signal", signal ?? "");
  }

  /** Notatene på infoskjermen, eldste først. Utløpte notater tas ikke med. */
  async getNotes(now: Date = new Date()): Promise<Note[]> {
    const notes = (await this.getJson<Note[]>("notes")) ?? [];
    return notes.filter((n) => !n.expiresAt || new Date(n.expiresAt) > now);
  }
  async addNote(
    text: string,
    source: Note["source"],
    now: Date,
    opts: { expiresAt?: string; key?: string } = {},
  ): Promise<Note> {
    const notes = await this.getNotes(now);
    const existing = opts.key ? notes.find((n) => n.key === opts.key) : undefined;
    if (existing) return existing;
    const note: Note = {
      id: newId(),
      text: text.trim().slice(0, MAX_NOTE_LENGTH),
      createdAt: now.toISOString(),
      source,
      ...(opts.expiresAt ? { expiresAt: opts.expiresAt } : {}),
      ...(opts.key ? { key: opts.key } : {}),
    };
    notes.push(note);
    await this.putJson("notes", notes.slice(-MAX_NOTES));
    return note;
  }
  saveNotePicker(p: NotePicker) {
    return this.putJson(`notepick:${p.token}`, p, 7 * DAY);
  }
  getNotePicker(token: string) {
    return this.getJson<NotePicker>(`notepick:${token}`);
  }
  async clearNotePicker(token: string) {
    await this.kv.delete(`notepick:${token}`);
  }
  /** Fjerner et notat. Returnerer notatet som ble fjernet, eller null. */
  async removeNote(id: string): Promise<Note | null> {
    const notes = await this.getNotes();
    const found = notes.find((n) => n.id === id) ?? null;
    if (found) await this.putJson("notes", notes.filter((n) => n.id !== id));
    return found;
  }

  async markOnce(key: string, ttl: number): Promise<boolean> {
    if (await this.kv.get(`once:${key}`)) return false;
    await this.kv.put(`once:${key}`, "1", { expirationTtl: ttl });
    return true;
  }
}

export function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}
