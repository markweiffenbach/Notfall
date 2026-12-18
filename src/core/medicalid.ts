// Notfallpass auf dem iPhone (Health-App): Eine Web-App kann ihn nicht selbst füllen. Deshalb stellt der
// Notfallordner die Angaben je Person so zusammen, wie die Felder im Notfallpass aufgeteilt sind – zum Kopieren
// und Einfügen. Beim Abhaken merkt sich die App einen Fingerabdruck je Feld und zeigt später, was sich seitdem
// geändert hat und im Notfallpass nachgetragen werden sollte.
//
// Der Notfallpass ist auf dem Sperrbildschirm ohne Code lesbar: Darum kommen keine Nummern (Versicherten-,
// Steuer-, Renten-Nr.) und keine Adressen hinein.
import { formatDE } from './dates';
import type { Check, Directive, Entry, Person } from './model';
import { Item, directiveOf } from './summary';
import { stableHash } from './xlsxtable';

export interface MedField { id: string; label: string; value: string; hint: string }
export interface MedContact { id: string; name: string; phone: string; relation: string; email?: string }
export interface MedicalId { fields: MedField[]; contacts: MedContact[]; missing: string[] }

export const checkIdFor = (personId: string) => `notfallpass:${personId}`;

const clean = (s?: string) => (s ?? '').split('\n').map((l) => l.trim()).filter(Boolean).join('\n');

export function medicalId(p: Person, persons: Person[], entries: Entry[], directives: Directive[]): MedicalId {
  const notes: string[] = [];
  if (p.implants?.trim()) notes.push(`Implantate: ${clean(p.implants).replace(/\n/g, '; ')}`);
  if (p.doctor?.trim()) notes.push(`Hausarzt: ${p.doctor.trim()}${p.doctorPhone?.trim() ? `, Tel. ${p.doctorPhone.trim()}` : ''}`);
  if (p.healthInsurer?.trim()) notes.push(`Krankenversicherung: ${p.healthInsurer.trim()}`);
  for (const [typeId, label] of [['patientenverfuegung', 'Patientenverfügung'], ['vorsorgevollmacht', 'Vorsorgevollmacht']] as const) {
    const d = directiveOf(directives, p.id, typeId);
    if (d?.status !== 'vorhanden') continue;
    notes.push(`${label} vorhanden${d.location?.trim() ? ` – liegt: ${d.location.trim()}` : ''}${typeId === 'vorsorgevollmacht' && d.agents?.trim() ? `; bevollmächtigt: ${d.agents.trim()}` : ''}`);
  }
  const fields: MedField[] = [
    { id: 'name', label: 'Name', value: (p.fullName || p.name).trim(), hint: 'Wird aus dem eigenen Kontakt übernommen; nur ändern, wenn er dort anders steht.' },
    { id: 'birth', label: 'Geburtsdatum', value: p.birthDate ? formatDE(p.birthDate) : '', hint: 'Im Notfallpass als Datum auswählen.' },
    { id: 'conditions', label: 'Erkrankungen', value: clean(p.conditions), hint: 'Vorerkrankungen, z. B. Diabetes Typ 2, Bluthochdruck.' },
    { id: 'notes', label: 'Medizinische Notizen', value: notes.join('\n'), hint: 'Implantate, Hausarzt, Krankenversicherung und wo Patientenverfügung und Vollmacht liegen.' },
    { id: 'allergies', label: 'Allergien und Reaktionen', value: clean(p.allergies), hint: 'Keine bekannt? Dann „keine bekannt“ eintragen – auch das hilft dem Rettungsdienst.' },
    { id: 'medication', label: 'Medikamente', value: clean(p.medication), hint: 'Mit Dosierung, eines pro Zeile.' },
    { id: 'blood', label: 'Blutgruppe', value: (p.bloodType ?? '').trim(), hint: 'Im Notfallpass aus der Liste auswählen.' },
  ];
  // Notfallkontakte: die anderen Personen im Ordner (z. B. Partner) und „Im Notfall zuerst anrufen“
  const own = [p.name, p.fullName].filter((x): x is string => !!x?.trim()).map((x) => x.trim().toLowerCase());
  const contacts: MedContact[] = [
    ...persons.filter((o) => o.id !== p.id && !o.deleted && o.phone?.trim())
      .map((o) => ({ id: 'person:' + o.id, name: (o.fullName || o.name).trim(), phone: o.phone!.trim(), relation: 'Partner/in oder Familie' })),
    ...entries.filter((e) => !e.deleted && e.section === 'kontakte' && e.fields.role === 'Im Notfall zuerst anrufen' && e.fields.phone?.trim()
      && (!e.personId || e.personId === p.id) && !own.some((n) => e.title.trim().toLowerCase().startsWith(n)))
      .map((e) => ({ id: e.id, name: e.title.trim(), phone: e.fields.phone.trim(), relation: e.fields.relation?.trim() || 'Notfallkontakt', email: e.fields.email?.trim() || undefined })),
  ].filter((c, i, all) => all.findIndex((x) => x.phone.replace(/\D/g, '') === c.phone.replace(/\D/g, '')) === i);
  const missing = [
    ...(!fields.find((f) => f.id === 'blood')!.value ? ['Blutgruppe'] : []),
    ...(!p.birthDate ? ['Geburtsdatum'] : []),
    ...(!contacts.length ? ['Notfallkontakt mit Telefonnummer'] : []),
  ];
  return { fields, contacts, missing };
}

/** Fingerabdruck je Feld (nur Prüfsummen, keine Inhalte). */
export function fingerprint(m: MedicalId): string {
  const parts = m.fields.map((f) => `${f.id}=${stableHash(f.value)}`);
  parts.push(`contacts=${stableHash(m.contacts.map((c) => `${c.name}|${c.phone}`).join(';'))}`);
  return parts.join('&');
}

export type PassState = { state: 'never' } | { state: 'current'; date?: string } | { state: 'changed'; date?: string; changed: string[] };

/** Stimmt der Notfallpass noch mit dem Ordner überein? */
export function passState(m: MedicalId, check: Check | undefined): PassState {
  if (!check?.done || !check.ref) return { state: 'never' };
  const then = new Map(check.ref.split('&').map((x) => x.split('=') as [string, string]));
  const now = new Map(fingerprint(m).split('&').map((x) => x.split('=') as [string, string]));
  const label = (id: string) => (id === 'contacts' ? 'Notfallkontakte' : m.fields.find((f) => f.id === id)?.label ?? id);
  const changed = [...now].filter(([id, v]) => then.get(id) !== v).map(([id]) => label(id));
  return changed.length ? { state: 'changed', date: check.date, changed } : { state: 'current', date: check.date };
}

/** Kontakt als vCard, falls er noch nicht in den Kontakten des iPhones ist (der Notfallpass nimmt nur Kontakte). */
export function vcard(c: MedContact): string {
  const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
  const parts = c.name.split(/\s+/);
  const last = parts.length > 1 ? parts[parts.length - 1] : '';
  const first = parts.length > 1 ? parts.slice(0, -1).join(' ') : c.name;
  return ['BEGIN:VCARD', 'VERSION:3.0', `N:${esc(last)};${esc(first)};;;`, `FN:${esc(c.name)}`, `TEL;TYPE=CELL:${c.phone}`,
    ...(c.email ? [`EMAIL:${esc(c.email)}`] : []), `NOTE:${esc(c.relation)}`, 'END:VCARD', ''].join('\r\n');
}

/** Eintrag für die Übersicht. */
export function passItem(s: PassState): Item {
  const label = 'Notfallpass auf dem iPhone';
  if (s.state === 'never') return { id: 'notfallpass', label, level: 'warn', detail: 'Noch nicht als eingetragen markiert' };
  if (s.state === 'changed') return { id: 'notfallpass', label, level: 'warn', detail: `Seit dem Eintragen geändert: ${s.changed.join(', ')}` };
  return { id: 'notfallpass', label, level: 'ok', detail: s.date ? `Eingetragen am ${formatDE(s.date)}, aktuell` : 'Eingetragen, aktuell' };
}
