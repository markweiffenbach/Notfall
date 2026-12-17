// Zentrale App-Daten: alle Datensätze (entschlüsselt nur im Speicher, solange die App entsperrt ist).
import { decryptExchange, encryptExchange } from '../core/exchange';
import { mergeData, MergeStats } from '../core/merge';
import { COLLECTIONS, Check, Collection, Directive, Entry, NotfallData, Person, Rec, alive, emptyData, isNotfallData, uid } from '../core/model';
import type { ImportPlan } from '../core/xlsximport';
import { Vault } from '../shared/vault';

type Listener = () => void;
/** Einstellungen nur dieses iPhones (werden nicht ausgetauscht). */
interface Prefs {
  filter?: string; exchangePassword?: string; lastExchange?: number;
  /** Zeitpunkt der letzten Sicherung (gesendete oder gespeicherte Austauschdatei) */
  lastBackup?: number;
  /** Erinnerung an die Sicherung nach so vielen Tagen (0 = aus) */
  backupDays?: number;
  /** Zuletzt mit der Excel-Datei abgeglichen (übernommen oder als Excel gesichert) */
  lastExcelSync?: number;
}
export const DEFAULT_BACKUP_DAYS = 30;

export class NotfallStore {
  readonly vault = new Vault();
  data: NotfallData | null = null;
  prefs: Prefs = {};
  private listeners = new Set<Listener>();
  private saving: Promise<void> = Promise.resolve();

  subscribe(fn: Listener) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit() { for (const l of this.listeners) l(); }

  async load() {
    const d = await this.vault.getJSON<NotfallData>('db');
    this.data = d && isNotfallData(d) ? d : emptyData();
    this.prefs = (await this.vault.getJSON<Prefs>('prefs')) ?? {};
    this.emit();
  }

  unload() { this.data = null; this.prefs = {}; }

  private persist() {
    const snapshot = this.data;
    const prefs = this.prefs;
    this.saving = this.saving.then(async () => {
      if (!snapshot || !this.vault.isUnlocked) return;
      await this.vault.putJSON('db', snapshot);
      await this.vault.putJSON('prefs', prefs);
    }).catch((e) => { console.error(e); alert('Speichern fehlgeschlagen: ' + (e instanceof Error ? e.message : e)); });
    return this.saving;
  }

  // ---------- Sicherung ----------

  get backupDays() { return this.prefs.backupDays ?? DEFAULT_BACKUP_DAYS; }

  /** Tage seit der letzten Sicherung (null = noch nie). */
  daysSinceBackup(now = Date.now()): number | null {
    return this.prefs.lastBackup ? Math.floor((now - this.prefs.lastBackup) / 86_400_000) : null;
  }

  /** Sicherung fällig? Nur wenn überhaupt Daten vorhanden sind und die Erinnerung eingeschaltet ist. */
  backupDue(now = Date.now()): boolean {
    if (!this.backupDays || !this.data) return false;
    const hasData = COLLECTIONS.some((c) => c !== 'persons' && alive(this.data![c] as Rec[]).length > 0);
    if (!hasData) return false;
    const d = this.daysSinceBackup(now);
    return d === null || d >= this.backupDays;
  }

  async markBackedUp() { this.prefs.lastBackup = Date.now(); await this.persist(); this.emit(); }

  async setPref<K extends keyof Prefs>(k: K, v: Prefs[K]) { this.prefs[k] = v; await this.persist(); this.emit(); }

  get persons(): Person[] { return this.data ? alive(this.data.persons).sort((a, b) => a.name.localeCompare(b.name, 'de')) : []; }
  person(id: string | undefined) { return this.persons.find((p) => p.id === id); }
  get entries(): Entry[] { return this.data ? alive(this.data.entries) : []; }
  entry(id: string) { return this.entries.find((e) => e.id === id); }
  sectionEntries(section: string): Entry[] {
    return this.entries.filter((e) => e.section === section).sort((a, b) => a.title.localeCompare(b.title, 'de'));
  }
  get directives(): Directive[] { return this.data ? alive(this.data.directives) : []; }
  get checks(): Check[] { return this.data ? alive(this.data.checks) : []; }
  isChecked(id: string) { return !!this.checks.find((c) => c.id === id)?.done; }

  async upsert<T extends Rec>(c: Collection, rec: Omit<T, 'id' | 'updatedAt'> & Partial<Pick<T, 'id'>>): Promise<T> {
    if (!this.data) throw new Error('gesperrt');
    const full = { ...rec, id: rec.id ?? uid(), updatedAt: Date.now() } as unknown as T;
    const list = this.data[c] as unknown as T[];
    const i = list.findIndex((r) => r.id === full.id);
    if (i >= 0) list[i] = full; else list.push(full);
    await this.persist();
    this.emit();
    return full;
  }

  async upsertMany<T extends Rec>(c: Collection, recs: (Omit<T, 'id' | 'updatedAt'> & Partial<Pick<T, 'id'>>)[]) {
    if (!this.data) throw new Error('gesperrt');
    const now = Date.now();
    const list = this.data[c] as unknown as T[];
    for (const rec of recs) {
      const full = { ...rec, id: rec.id ?? uid(), updatedAt: now } as unknown as T;
      const i = list.findIndex((r) => r.id === full.id);
      if (i >= 0) list[i] = full; else list.push(full);
    }
    await this.persist();
    this.emit();
  }

  private markDeleted(c: Collection, id: string, now: number) {
    const list = this.data![c] as Rec[];
    const i = list.findIndex((r) => r.id === id);
    // Nur ID und Löschvermerk behalten – die Inhalte werden entfernt
    if (i >= 0) list[i] = { id, updatedAt: now, deleted: true };
  }

  /** Übernimmt die Änderungen aus einer Excel-Datei (siehe core/xlsximport.ts). */
  async applyImport(plan: ImportPlan) {
    if (!this.data) throw new Error('gesperrt');
    const now = Date.now();
    for (const c of COLLECTIONS) {
      const list = this.data[c] as Rec[];
      for (const rec of plan.upserts[c]) {
        const full = { ...rec, updatedAt: now };
        const i = list.findIndex((r) => r.id === full.id);
        if (i >= 0) list[i] = full; else list.push(full);
      }
      for (const id of plan.removals[c]) this.markDeleted(c, id, now);
    }
    await this.persist();
    this.emit();
  }

  async remove(c: Collection, id: string) {
    if (!this.data) return;
    const now = Date.now();
    this.markDeleted(c, id, now);
    if (c === 'persons') {
      for (const e of this.data.entries) if (!e.deleted && e.personId === id) this.markDeleted('entries', e.id, now);
      for (const d of this.data.directives) if (!d.deleted && d.personId === id) this.markDeleted('directives', d.id, now);
    }
    await this.persist();
    this.emit();
  }

  /** Checkliste: alle Haken einer Liste entfernen. */
  async resetChecklist(listId: string) {
    if (!this.data) return;
    const now = Date.now();
    this.data.checks = this.data.checks.map((c) => (c.id.startsWith(listId + ':') && c.done ? { ...c, done: false, date: undefined, updatedAt: now } : c));
    await this.persist();
    this.emit();
  }

  // ---------- Austausch ----------

  async exportExchange(password: string): Promise<string> {
    if (!this.data) throw new Error('gesperrt');
    return encryptExchange(this.data, password);
  }

  async importExchange(text: string, password: string): Promise<MergeStats> {
    if (!this.data) throw new Error('gesperrt');
    const incoming = await decryptExchange(text, password);
    const { data, stats } = mergeData(this.data, incoming);
    this.data = data;
    this.prefs.lastExchange = Date.now();
    await this.persist();
    this.emit();
    return stats;
  }

  async rememberExchangePassword(pw: string | undefined) { this.prefs.exchangePassword = pw; await this.persist(); }

  async wipe() {
    this.unload();
    await this.vault.wipe();
    this.emit();
  }
}

export const store = new NotfallStore();
export const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
