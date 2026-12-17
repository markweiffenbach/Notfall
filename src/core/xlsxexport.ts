// Excel-Export: Der ganze Ordner als .xlsx im selben Aufbau wie der Import („Notfallordner.xlsx“). So kann die
// Excel-Datei in Google Drive die Datenbank bleiben: in der App pflegen → als Excel sichern → in Drive ersetzen.
// Die Spalte „ID (nicht ändern)“ verbindet jede Zeile mit dem Eintrag in der App – auch mit direkt in der App
// angelegten Einträgen –, damit ein erneuter Import nichts doppelt anlegt.
import { DIRECTIVES, SECTIONS, STATUS_LABEL } from './catalog';
import type { Directive, Entry, NotfallData, Person } from './model';
import { alive } from './model';
import { XCell, XSheet, buildXlsx } from '../shared/xlsxwrite';

export const ID_HEADER = 'ID (nicht ändern)';

const PERSON_COLUMNS: [string, keyof Person, 'date'?][] = [
  ['Name', 'name'], ['Vollständiger Name', 'fullName'], ['Geburtsdatum', 'birthDate', 'date'], ['Geburtsort', 'birthPlace'],
  ['Adresse', 'address'], ['Telefon', 'phone'], ['Steuer-ID', 'taxId'], ['Rentenversicherungsnummer', 'pensionNo'],
  ['Krankenversicherung', 'healthInsurer'], ['Versichertennummer', 'healthInsuranceNo'], ['Blutgruppe', 'bloodType'],
  ['Allergien', 'allergies'], ['Vorerkrankungen', 'conditions'], ['Medikamente', 'medication'], ['Implantate', 'implants'],
  ['Hausarzt', 'doctor'], ['Telefon Hausarzt', 'doctorPhone'], ['Hinweis', 'note'],
];

const width = (label: string) => Math.min(40, Math.max(12, label.length + 4));

export function exportSheets(data: NotfallData, today: string): XSheet[] {
  const persons = alive(data.persons).sort((a, b) => a.name.localeCompare(b.name, 'de'));
  const nameOf = (id?: string) => (id ? data.persons.find((p) => p.id === id && !p.deleted)?.name : undefined);
  const sheets: XSheet[] = [];

  sheets.push({
    name: 'Personen',
    rows: [PERSON_COLUMNS.map(([l]) => l), ...persons.map((p) => PERSON_COLUMNS.map(([, k, t]): XCell => {
      const v = p[k] as string | undefined;
      return t === 'date' && v ? { date: v } : v;
    }))],
    widths: PERSON_COLUMNS.map(([l]) => width(l)),
  });

  const entries = alive(data.entries);
  for (const s of SECTIONS) {
    const header = ['Person', s.titleLabel, ...s.fields.map((f) => f.label), 'Hinweis', ID_HEADER];
    const list = entries.filter((e) => e.section === s.id)
      .sort((a, b) => (nameOf(a.personId) ?? '').localeCompare(nameOf(b.personId) ?? '', 'de') || a.title.localeCompare(b.title, 'de'));
    sheets.push({
      name: s.label,
      rows: [header, ...list.map((e: Entry): XCell[] => [
        nameOf(e.personId) ?? 'gemeinsam', e.title, ...s.fields.map((f) => e.fields[f.key] || undefined), e.note, e.id,
      ])],
      widths: header.map((l, i) => (i === header.length - 1 ? 22 : width(l))),
    });
  }

  const directives = alive(data.directives).filter((d) => nameOf(d.personId))
    .sort((a, b) => nameOf(a.personId)!.localeCompare(nameOf(b.personId)!, 'de') || DIRECTIVES.findIndex((x) => x.id === a.typeId) - DIRECTIVES.findIndex((x) => x.id === b.typeId));
  const dHeader = ['Person', 'Dokument', 'Status', 'Datum', 'Original liegt', 'Bevollmächtigte', 'Registriert', 'Hinweis'];
  sheets.push({
    name: 'Vorsorge',
    rows: [dHeader, ...directives.map((d: Directive): XCell[] => [
      nameOf(d.personId), DIRECTIVES.find((x) => x.id === d.typeId)?.label ?? d.typeId, STATUS_LABEL[d.status] ?? d.status,
      d.date ? { date: d.date } : undefined, d.location, d.agents, d.registered === undefined ? undefined : d.registered ? 'ja' : 'nein', d.note,
    ])],
    widths: dHeader.map(width),
  });

  sheets.push({
    name: 'Anleitung',
    rows: [['Notfallordner – Excel-Datei'],
      [`Aus der App gesichert am ${today.split('-').reverse().join('.')}.`],
      ['Diese Datei hat denselben Aufbau wie beim Import: Ihr könnt sie in Excel oder Google Tabellen weiterpflegen und in der App wieder übernehmen (Daten → Excel).'],
      ['Die Spalte „ID (nicht ändern)“ verbindet jede Zeile mit dem Eintrag in der App. Für neue Zeilen leer lassen; beim Kopieren einer Zeile die ID löschen.'],
      ['Eine gelöschte Zeile wird beim nächsten Übernehmen auch in der App entfernt (die App zeigt das vorher an).'],
      ['Personen werden über den Namen erkannt, Vorsorgedokumente über Person und Dokument.']],
    widths: [110],
  });
  return sheets;
}

export function exportXlsx(data: NotfallData, today: string): Uint8Array {
  return buildXlsx(exportSheets(data, today));
}
