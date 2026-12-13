// Wie vollständig ist der Ordner? Je Person und für die gemeinsamen Abschnitte.
import { DIRECTIVES, SECTIONS } from './catalog';
import { ISODate, addYears } from './dates';
import type { Check, Directive, Entry, Person } from './model';

export type Level = 'ok' | 'warn' | 'bad' | 'open' | 'neutral';
export interface Item { id: string; label: string; level: Level; detail: string }

export function directiveOf(list: Directive[], personId: string, typeId: string): Directive | undefined {
  return list.find((d) => !d.deleted && d.personId === personId && d.typeId === typeId);
}

/** Stand eines Vorsorgedokuments, inkl. Hinweis auf fällige Überprüfung. */
export function directiveLevel(d: Directive | undefined, reviewYears: number | undefined, today: ISODate): { level: Level; text: string } {
  if (!d || d.status === 'fehlt') return { level: 'bad', text: 'fehlt noch' };
  if (d.status === 'in-arbeit') return { level: 'open', text: 'in Arbeit' };
  if (d.status === 'nicht-noetig') return { level: 'neutral', text: 'nicht nötig' };
  if (reviewYears && d.date && addYears(d.date, reviewYears) < today) return { level: 'warn', text: `vorhanden – überprüfen (älter als ${reviewYears} Jahre)` };
  if (!d.location?.trim()) return { level: 'warn', text: 'vorhanden – Aufbewahrungsort fehlt' };
  return { level: 'ok', text: 'vorhanden' };
}

export function personItems(p: Person, entries: Entry[], directives: Directive[], today: ISODate): Item[] {
  const items: Item[] = [];
  const medical = [p.bloodType, p.allergies, p.medication, p.conditions].filter((x) => x?.trim()).length;
  const infoOk = !!(p.doctor?.trim() && p.healthInsurer?.trim() && medical);
  items.push({ id: 'person', label: 'Notfallinfos', level: infoOk ? 'ok' : 'warn',
    detail: infoOk ? 'Hausarzt, Krankenkasse und medizinische Angaben eingetragen' : 'Hausarzt, Krankenkasse, Medikamente oder Allergien ergänzen' });
  const core = DIRECTIVES.filter((t) => t.core);
  const handled = core.filter((t) => { const l = directiveLevel(directiveOf(directives, p.id, t.id), t.reviewYears, today).level; return l === 'ok' || l === 'neutral' || l === 'warn'; });
  const missing = core.filter((t) => !handled.includes(t)).map((t) => t.label);
  items.push({ id: 'directives', label: 'Vorsorgedokumente', level: missing.length ? (handled.length ? 'warn' : 'bad') : 'ok',
    detail: missing.length ? `Fehlt: ${missing.join(', ')}` : `${handled.length} von ${core.length} geregelt` });
  const wishes = entries.some((e) => !e.deleted && e.section === 'wuensche' && e.personId === p.id);
  items.push({ id: 'wishes', label: 'Persönliche Wünsche', level: wishes ? 'ok' : 'warn', detail: wishes ? 'eingetragen' : 'noch nichts eingetragen' });
  return items;
}

export function sharedItems(entries: Entry[]): Item[] {
  const alive = entries.filter((e) => !e.deleted);
  const count = (s: string) => alive.filter((e) => e.section === s).length;
  const items: Item[] = [];
  const first = alive.filter((e) => e.section === 'kontakte' && e.fields.role === 'Im Notfall zuerst anrufen').length;
  items.push({ id: 'kontakte', label: 'Kontakte', level: first ? 'ok' : count('kontakte') ? 'warn' : 'bad',
    detail: first ? `${count('kontakte')} Kontakte, ${first} für den Notfall` : count('kontakte') ? 'Niemand als „Im Notfall zuerst anrufen“ markiert' : 'noch keine Kontakte' });
  for (const s of SECTIONS.filter((x) => !x.perPerson && x.id !== 'kontakte')) {
    const n = count(s.id);
    items.push({ id: s.id, label: s.short, level: n ? 'ok' : 'warn', detail: n ? `${n} ${n === 1 ? 'Eintrag' : 'Einträge'}` : 'noch leer' });
  }
  return items;
}

export function overallLevel(items: Item[]): Level {
  return items.some((i) => i.level === 'bad') ? 'bad' : items.some((i) => i.level === 'warn' || i.level === 'open') ? 'warn' : 'ok';
}

export const progress = (items: Item[]) => ({ done: items.filter((i) => i.level === 'ok' || i.level === 'neutral').length, total: items.length });

/** Letzte Überprüfung des ganzen Ordners (gemeinsamer Datensatz, damit beide iPhones ihn kennen). */
export const REVIEW_ID = 'review:ordner';
export function reviewDue(checks: Check[], today: ISODate): { date?: ISODate; due: boolean } {
  const c = checks.find((x) => x.id === REVIEW_ID && !x.deleted);
  return { date: c?.date, due: !c?.date || addYears(c.date, 1) < today };
}
