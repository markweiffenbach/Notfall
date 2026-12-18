// Datenmodell. Jeder Datensatz hat eine ID und einen Änderungszeitpunkt, damit zwei iPhones ihre Stände
// zusammenführen können (neuere Änderung gewinnt). Gelöschte Einträge bleiben als „deleted“ markiert erhalten,
// damit das Löschen auch auf dem anderen iPhone ankommt.
import type { ISODate } from './dates';

export interface Rec { id: string; updatedAt: number; deleted?: boolean }

/** Person mit Stammdaten und Notfallinformationen (für Ärzte und Rettungsdienst). */
export interface Person extends Rec {
  name: string;
  fullName?: string;
  birthDate?: ISODate;
  birthPlace?: string;
  address?: string;
  phone?: string;
  /** Steuer-Identifikationsnummer */
  taxId?: string;
  /** Rentenversicherungsnummer */
  pensionNo?: string;
  healthInsurer?: string;
  healthInsuranceNo?: string;
  bloodType?: string;
  allergies?: string;
  conditions?: string;
  medication?: string;
  /** z. B. Herzschrittmacher, Stent, künstliches Gelenk */
  implants?: string;
  doctor?: string;
  doctorPhone?: string;
  note?: string;
}

/** Eintrag in einem Abschnitt des Ordners (Kontakt, Konto, Versicherung, Vertrag …). Felder je nach Abschnitt. */
export interface Entry extends Rec {
  section: string;
  /** Leer = gemeinsam */
  personId?: string;
  title: string;
  fields: Record<string, string>;
  note?: string;
}

export type DirectiveStatus = 'vorhanden' | 'in-arbeit' | 'fehlt' | 'nicht-noetig';

/** Vorsorgedokument einer Person (Vorsorgevollmacht, Patientenverfügung, Testament …). */
export interface Directive extends Rec {
  personId: string;
  typeId: string;
  status: DirectiveStatus;
  /** Erstellt bzw. zuletzt unterschrieben */
  date?: ISODate;
  /** Wo liegt das Original? */
  location?: string;
  /** Bevollmächtigte bzw. gewünschte Betreuer */
  agents?: string;
  /** Im Zentralen Vorsorge- bzw. Testamentsregister eingetragen */
  registered?: boolean;
  note?: string;
}

/** Abgehakter Punkt einer Checkliste (ID = „liste:punkt“, damit beide iPhones denselben Datensatz meinen). */
export interface Check extends Rec {
  done: boolean;
  date?: ISODate;
  /** Notfallpass: Fingerabdruck der eingetragenen Angaben, um spätere Änderungen zu erkennen */
  ref?: string;
}

export interface NotfallData {
  format: 'notfallordner';
  version: 1;
  persons: Person[];
  entries: Entry[];
  directives: Directive[];
  checks: Check[];
}

export type Collection = 'persons' | 'entries' | 'directives' | 'checks';
export const COLLECTIONS: Collection[] = ['persons', 'entries', 'directives', 'checks'];

export const emptyData = (): NotfallData => ({ format: 'notfallordner', version: 1, persons: [], entries: [], directives: [], checks: [] });

export function uid(): string {
  const b = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}

export const alive = <T extends Rec>(list: T[]) => list.filter((r) => !r.deleted);

/** Prüft eingelesene Daten grob auf die erwartete Form. */
export function isNotfallData(v: unknown): v is NotfallData {
  const d = v as NotfallData;
  return !!d && d.format === 'notfallordner' && COLLECTIONS.every((c) => Array.isArray(d[c]));
}
