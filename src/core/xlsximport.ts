// Excel-Import (wie bei der Renten- und Gesundheits-App): Eine .xlsx-Datei – z. B. „Notfallordner.xlsx“ aus Google
// Drive – wird gelesen und mit den Daten in der App abgeglichen. Erkannte Blätter:
//   „Personen“ (Notfallinfos), je ein Blatt pro Ordner-Abschnitt („Kontakte“, „Konten“, „Versicherungen“, „Verträge“,
//   „Besitz“, „Digital“, „Dokumente“, „Wünsche“) und „Vorsorge“ (Vollmachten, Patientenverfügung, Testament …).
// Die Spalten heißen wie die Felder in der App; Reihenfolge und Überschriftenzeile sind frei.
//
// Regeln:
// • Jede Zeile bekommt eine feste ID aus Abschnitt, Person und Bezeichnung. Erneutes Übernehmen erzeugt keine
//   Doppelungen; geänderte Zeilen werden aktualisiert.
// • Leere Zellen bei Personen ändern nichts in der App.
// • Fehlt eine früher übernommene Zeile in der Datei, wird sie auch in der App entfernt – aber nur für Abschnitte,
//   deren Blatt in der Datei vorhanden ist. Direkt in der App angelegte Einträge bleiben immer unangetastet.
// • Weitergabe aus einer anderen App (Blatt „Weitergabe“, src/shared/handoff.ts): Nur Einträge dieser Herkunft werden
//   angelegt, geändert oder entfernt. Gibt es einen Eintrag mit derselben Vertragsnummer schon, wird er ergänzt statt
//   doppelt angelegt.
import { BLOOD_TYPES, DIRECTIVES, SECTIONS, STATUS_LABEL, SectionDef } from './catalog';
import { COLLECTIONS } from './model';
import { HandoffSource, handoffPrefix, isHandoffSheet, readHandoff } from '../shared/handoff';
import type { Collection, Directive, DirectiveStatus, Entry, NotfallData, Person, Rec } from './model';
import {
  CellValue, CollectionStats, Table, cellDate, content, emptyStats, findHeader, isImported, norm, rawText, readTables as readSheets, stableHash,
  text, yesNo,
} from './xlsxtable';

export type { CollectionStats, Table } from './xlsxtable';

type Sheet = { kind: 'persons' } | { kind: 'directives' } | { kind: 'section'; section: SectionDef };

const SECTION_ALIASES: Record<string, RegExp> = {
  kontakte: /^(kontakte?|wichtige kontakte|ansprechpartner|adressen)\b/,
  konten: /^(konten|konto|banken?|depots?|konten (und|&)? ?depots)\b/,
  versicherungen: /^(versicherungen|versicherung|renten|versicherungen (und|&)? ?renten)\b/,
  vertraege: /^(vertraege|vertrag|abos?|mitgliedschaften)\b/,
  besitz: /^(besitz|immobilien?|fahrzeuge?|wertsachen|eigentum)\b/,
  digital: /^(digital|digitaler nachlass|online|konten online|zugaenge)\b/,
  dokumente: /^(dokumente|wo liegt was|unterlagen|urkunden)\b/,
  wuensche: /^(wuensche|persoenliche wuensche|bestattung)\b/,
};

function sheetKind(name: string): Sheet | null {
  const n = norm(name);
  if (/^personen?\b|^notfallinfos?\b/.test(n)) return { kind: 'persons' };
  if (/^(vorsorge|vorsorgedokumente|vollmachten|verfuegungen)\b/.test(n)) return { kind: 'directives' };
  for (const s of SECTIONS) if (SECTION_ALIASES[s.id]?.test(n) || norm(s.label) === n || norm(s.short) === n) return { kind: 'section', section: s };
  return null;
}

export const readTables = (bytes: Uint8Array) =>
  readSheets(bytes, (n) => sheetKind(n) !== null || isHandoffSheet(n),
    'In der Datei wurde keines der Blätter „Personen“, „Kontakte“, „Konten“, „Versicherungen“, „Verträge“, „Besitz“, „Digital“, „Dokumente“, „Vorsorge“ oder „Wünsche“ gefunden.');

export interface ImportPlan {
  upserts: Record<Collection, Rec[]>;
  removals: Record<Collection, string[]>;
  stats: Record<Collection, CollectionStats>;
  /** Sammlungen, für die ein Blatt gefunden wurde */
  sheets: Collection[];
  /** Ordner-Abschnitte, für die ein Blatt gefunden wurde (nur deren alte Excel-Einträge dürfen entfernt werden) */
  sections: string[];
  warnings: string[];
  personNames: string[];
  /** Weitergabe aus einer anderen App (dann bleibt alles andere unangetastet) */
  source: HandoffSource | null;
}

type Draft<T> = Omit<T, 'updatedAt'> & { updatedAt?: number };

const SHARED = /^(beide|gemeinsam|alle|haushalt|wir|-)$/;
/** Vertragsnummern vergleichen ohne Leer- und Satzzeichen („HP 100-2“ = „HP1002“). */
const numKey = (s: string) => norm(s).replace(/ /g, '');

/** Auswahlfeld: passende Option suchen („Depot“ → „Depot“, „oder-Konto“ → „Gemeinschaftskonto (oder-Konto)“), sonst Text übernehmen. */
export function matchOption(value: string, options: string[]): string {
  const v = norm(value);
  if (!v) return '';
  return options.find((o) => norm(o) === v) ?? options.find((o) => norm(o).startsWith(v)) ?? options.find((o) => norm(o).includes(v)) ?? value.trim();
}

export function matchBloodType(value: string): string {
  const t = value.replace(/\s+/g, '').toUpperCase().replace('RH', '').replace('O', '0').replace(/POS(ITIV)?$/, '+').replace(/NEG(ATIV)?$/, '−').replace('-', '−');
  const m = /^(AB|A|B|0)([+−])$/.exec(t);
  if (m) return `${m[1]} Rh${m[2]}`;
  return BLOOD_TYPES.find((b) => b && norm(b) === norm(value)) ?? value.trim();
}

const directiveLabel = (id: string) => DIRECTIVES.find((d) => d.id === id)?.label ?? id;

export function matchDirective(value: string): string | undefined {
  const n = norm(value);
  if (!n) return undefined;
  const exact = DIRECTIVES.find((d) => d.id === n || norm(d.label) === n);
  if (exact) return exact.id;
  if (/vorsorgevollmacht|generalvollmacht/.test(n)) return 'vorsorgevollmacht';
  if (/patientenverfuegung/.test(n)) return 'patientenverfuegung';
  if (/betreuungsverfuegung/.test(n)) return 'betreuungsverfuegung';
  if (/testament|erbvertrag/.test(n)) return 'testament';
  if (/kontovollmacht|bankvollmacht/.test(n)) return 'kontovollmacht';
  if (/organspende/.test(n)) return 'organspende';
  if (/bestattung/.test(n)) return 'bestattungsverfuegung';
  return undefined;
}

export function matchStatus(value: string): DirectiveStatus | undefined {
  const n = norm(value);
  if (!n) return undefined;
  if (/^(vorhanden|ja|liegt vor|erledigt|unterschrieben)/.test(n)) return 'vorhanden';
  if (/^(in arbeit|entwurf|angefangen|begonnen)/.test(n)) return 'in-arbeit';
  if (/^(fehlt|nein|offen|noch nicht)/.test(n)) return 'fehlt';
  if (/^(nicht noetig|nicht notwendig|entfaellt)/.test(n)) return 'nicht-noetig';
  return (Object.keys(STATUS_LABEL) as DirectiveStatus[]).find((k) => norm(STATUS_LABEL[k]) === n);
}

const PERSON_FIELDS: [RegExp, keyof Person][] = [
  [/^(telefon|tel) (haus)?arzt|^hausarzt (telefon|tel)/, 'doctorPhone'],
  [/^(vollstaendiger|voller|ganzer) name|^name lang|^nachname/, 'fullName'],
  [/^(name|vorname|person)\b/, 'name'],
  [/^geburtsdatum|^geboren am|^geb\b/, 'birthDate'],
  [/^geburtsort|^geboren in/, 'birthPlace'],
  [/^(adresse|anschrift|wohnort)/, 'address'],
  [/^(telefon|handy|mobil)/, 'phone'],
  [/steuer ?(id|identifikation)|^steuer nr|^idnr/, 'taxId'],
  [/^renten(versicherungs)?(nummer|nr)|^rv nummer|sozialversicherungsnummer/, 'pensionNo'],
  [/^versicherten ?(nummer|nr)|^krankenversicherungs ?(nummer|nr)|^kv nummer/, 'healthInsuranceNo'],
  [/^kranken(versicherung|kasse)|^kv\b/, 'healthInsurer'],
  [/^blutgruppe/, 'bloodType'],
  [/^allergie/, 'allergies'],
  [/^(vorerkrankung|erkrankung|diagnose)/, 'conditions'],
  [/^(medikament|medikation)/, 'medication'],
  [/^(implantat|herzschrittmacher)/, 'implants'],
  [/^(haus)?arzt|^aerztin/, 'doctor'],
  [/^(hinweis|notiz|bemerkung|sonstiges)/, 'note'],
];

export function planImport(tables: Table[], current: NotfallData): ImportPlan {
  const warnings: string[] = [];
  const per = <T>(f: () => T) => Object.fromEntries(COLLECTIONS.map((c) => [c, f()])) as Record<Collection, T>;
  const upserts = per<Rec[]>(() => []);
  const removals = per<string[]>(() => []);
  const stats = per(emptyStats);
  const sheets = new Set<Collection>();
  const sections = new Set<string>();
  const source = readHandoff(tables);
  const prefix = source ? handoffPrefix(source) : null;

  const persons = new Map<string, Person>();
  for (const p of current.persons) if (!p.deleted) persons.set(norm(p.name), p);
  const touched = new Map<string, Person>();
  const newPersons: string[] = [];
  const personByName = (name: string): Person => {
    const key = norm(name);
    let p = touched.get(key) ?? persons.get(key);
    if (!p && prefix) {
      // Weitergabe: dieselbe Person heißt in der anderen App vielleicht etwas anders („Anna“ ↔ „Anna Muster“).
      const first = key.split(' ')[0];
      const alike = [...persons.values()].filter((x) => norm(x.fullName ?? '') === key || norm(x.name).split(' ')[0] === first);
      if (alike.length === 1) p = touched.get(norm(alike[0].name)) ?? alike[0];
    }
    if (!p) {
      p = { id: 'xl-p-' + stableHash(key), name: name.trim(), updatedAt: 0 };
      if (prefix) newPersons.push(p.name);
      touched.set(key, p);
    }
    return p;
  };
  const personOf = (raw: CellValue | undefined): Person | undefined => {
    const t = text(raw);
    return !t || SHARED.test(norm(t)) ? undefined : personByName(t);
  };

  // ---- Personen ----
  for (const t of tables.filter((x) => sheetKind(x.name)?.kind === 'persons')) {
    sheets.add('persons');
    const found = findHeader(t.rows, (h) => PERSON_FIELDS.find(([re]) => re.test(h))?.[1] ?? null, ['name']);
    if (!found) { warnings.push(`Blatt „${t.name}“: Spalte „Name“ nicht gefunden.`); continue; }
    const { header: H, start } = found;
    for (let r = start; r < t.rows.length; r++) {
      const row = t.rows[r] ?? [];
      const name = text(row[H.name]);
      if (!name) continue;
      const p: Person = { ...personByName(name) };
      const rec = p as unknown as Record<string, string | undefined>;
      for (const [, key] of PERSON_FIELDS) {
        if (key === 'name' || H[key] === undefined) continue;
        const raw = row[H[key]];
        if (raw === undefined || raw === null || text(raw) === '') continue;
        if (key === 'birthDate') {
          const d = cellDate(raw);
          if (d) p.birthDate = d; else warnings.push(`Personen, Zeile ${r + 1} (${p.name}): Geburtsdatum „${text(raw)}“ nicht erkannt.`);
        } else if (key === 'bloodType') p.bloodType = matchBloodType(text(raw));
        else rec[key] = /phone|No$|taxId/.test(key) ? rawText(raw) : text(raw);
      }
      touched.set(norm(p.name), p);
    }
  }

  const keyCount = new Map<string, number>();
  const idFor = (prefix: string, key: string) => {
    const n = (keyCount.get(prefix + key) ?? 0) + 1;
    keyCount.set(prefix + key, n);
    return `xl-${prefix}-` + stableHash(n > 1 ? `${key}#${n}` : key);
  };
  const freshEntries: Draft<Entry>[] = [];
  const usedIds = new Set<string>();
  const fullSections = new Set<string>();
  const freshDirectives: Draft<Directive>[] = [];
  const adopted = new Set<string>();

  // ---- Ordner-Abschnitte ----
  for (const t of tables) {
    const k = sheetKind(t.name);
    if (k?.kind !== 'section') continue;
    const s = k.section;
    sheets.add('entries');
    sections.add(s.id);
    const fieldLabels = s.fields.map((f) => ({ key: f.key, n: norm(f.label) }));
    const titleN = norm(s.titleLabel);
    const found = findHeader(t.rows, (h) => {
      if (/^id\b/.test(h)) return 'id';
      if (/^(person|fuer wen|wer\b|gehoert zu)/.test(h)) return 'person';
      if (/^(hinweis|notiz|bemerkung)/.test(h)) return 'note';
      if (h === titleN) return 'title';
      const exact = fieldLabels.find((f) => f.n === h);
      if (exact) return exact.key;
      if (h.startsWith(titleN) || /^(name|bezeichnung|titel|anbieter|bank|gesellschaft|dienst|dokument|ueberschrift)$/.test(h)) return 'title';
      const loose = fieldLabels.find((f) => f.n.startsWith(h) || h.startsWith(f.n));
      return loose ? loose.key : null;
    }, s.perPerson ? ['person'] : ['title']);
    if (!found) { warnings.push(`Blatt „${t.name}“: Spalte „${s.perPerson ? 'Person' : s.titleLabel}“ nicht gefunden.`); continue; }
    const { header: H, start } = found;
    // Aus der App exportierte Datei (mit ID-Spalte): Sie enthält den ganzen Abschnitt – fehlende Zeilen wurden gelöscht
    if (H.id !== undefined && !prefix) fullSections.add(s.id);
    for (let r = start; r < t.rows.length; r++) {
      const row = t.rows[r] ?? [];
      if (!row.some((v, i) => i !== H.id && v !== undefined && v !== null && text(v) !== '')) continue;
      const person = personOf(row[H.person]);
      const where = `${s.short}, Zeile ${r + 1}`;
      if (s.perPerson && !person) { warnings.push(`${where}: keine Person angegeben – Zeile übersprungen.`); continue; }
      const title = text(row[H.title]) || (s.perPerson ? 'Meine Wünsche' : '');
      if (!title) { warnings.push(`${where}: „${s.titleLabel}“ fehlt – Zeile übersprungen.`); continue; }
      const fields: Record<string, string> = {};
      for (const f of s.fields) {
        if (H[f.key] === undefined) continue;
        const raw = f.type === 'phone' || /number|iban/.test(f.key) ? rawText(row[H[f.key]]) : text(row[H[f.key]]);
        if (!raw) continue;
        fields[f.key] = f.type === 'select' && f.options ? matchOption(raw, f.options) : raw;
      }
      const derived = idFor('e', `${s.id}|${person ? norm(person.name) : '*'}|${norm(title)}`);
      // ID aus der Datei, sonst aus Abschnitt, Person und Bezeichnung (eine kopierte Zeile mit doppelter ID wird neu angelegt)
      let given = H.id !== undefined ? rawText(row[H.id]) : '';
      if (prefix) given = given ? (given.startsWith(prefix) ? given : prefix + given) : prefix + derived;
      const note = text(row[H.note]) || undefined;
      // Weitergabe: vorhandenen Eintrag mit derselben Nummer ergänzen statt doppelt anlegen
      const twin = prefix && fields.number ? current.entries.find((e) => !e.deleted && e.section === s.id && !e.id.startsWith(prefix)
        && e.fields.number && numKey(e.fields.number) === numKey(fields.number) && !usedIds.has(e.id)) : undefined;
      if (twin) {
        usedIds.add(twin.id);
        adopted.add(twin.id);
        freshEntries.push({ ...twin, fields: { ...twin.fields, ...fields }, note: twin.note ?? note });
        continue;
      }
      const id = given && !usedIds.has(given) ? given : derived;
      usedIds.add(id);
      freshEntries.push({
        id,
        section: s.id, personId: person?.id, title, fields, note,
      });
    }
  }

  // ---- Vorsorgedokumente ----
  const undated: string[] = [];
  for (const t of tables.filter((x) => sheetKind(x.name)?.kind === 'directives')) {
    sheets.add('directives');
    const found = findHeader(t.rows, (h) => {
      if (/^(person|fuer wen|wer\b)/.test(h)) return 'person';
      if (/^(dokument|art|vorsorgedokument|was)/.test(h)) return 'type';
      if (/^status|^stand$|^vorhanden/.test(h)) return 'status';
      if (/^(datum|erstellt|unterschrieben)/.test(h)) return 'date';
      if (/^(original|liegt|aufbewahrt|ort)/.test(h)) return 'location';
      if (/^(bevollmaechtigt|betreuer|erben|vertreter|gewuenschte)/.test(h)) return 'agents';
      if (/^(registriert|register|eingetragen)/.test(h)) return 'registered';
      if (/^(hinweis|notiz|bemerkung)/.test(h)) return 'note';
      return null;
    }, ['person', 'type']);
    if (!found) { warnings.push(`Blatt „${t.name}“: Spalten „Person“ und „Dokument“ nicht gefunden.`); continue; }
    const { header: H, start } = found;
    for (let r = start; r < t.rows.length; r++) {
      const row = t.rows[r] ?? [];
      const typeText = text(row[H.type]);
      if (!typeText) continue;
      const where = `Vorsorge, Zeile ${r + 1} (${typeText})`;
      const person = personOf(row[H.person]);
      if (!person) { warnings.push(`${where}: keine Person angegeben – Zeile übersprungen.`); continue; }
      const typeId = matchDirective(typeText);
      if (!typeId) { warnings.push(`${where}: Dokument nicht erkannt (z. B. Vorsorgevollmacht, Patientenverfügung, Testament).`); continue; }
      const statusText = text(row[H.status]);
      if (!statusText) { undated.push(`${directiveLabel(typeId)} (${person.name})`); continue; }
      const status = matchStatus(statusText);
      if (!status) warnings.push(`${where}: Status „${statusText}“ nicht erkannt – „fehlt noch“ angenommen.`);
      const dateRaw = row[H.date];
      const date = dateRaw !== undefined && text(dateRaw) ? cellDate(dateRaw) : null;
      if (dateRaw !== undefined && text(dateRaw) && !date) warnings.push(`${where}: Datum „${text(dateRaw)}“ nicht erkannt.`);
      const reg = yesNo(row[H.registered]);
      freshDirectives.push({
        // Dieselbe feste ID wie in der App: ein Datensatz je Person und Dokument
        id: `${person.id}:${typeId}`, personId: person.id, typeId, status: status ?? 'fehlt',
        date: date ?? undefined, location: text(row[H.location]) || undefined, agents: text(row[H.agents]) || undefined,
        registered: reg === null ? undefined : reg, note: text(row[H.note]) || undefined,
      });
    }
  }

  if (undated.length) warnings.push(`Noch ohne Status, daher nicht übernommen (in der Datei ergänzen): ${undated.join(', ')}.`);
  if (newPersons.length) warnings.push(`Neu im Notfallordner: ${newPersons.join(', ')}. Gibt es die Person schon unter einem anderen Namen, den Namen in einer der beiden Apps angleichen.`);
  if (adopted.size) warnings.push(`${adopted.size} ${adopted.size === 1 ? 'Eintrag gab' : 'Einträge gab'} es schon mit derselben Vertragsnummer – ${adopted.size === 1 ? 'er wird' : 'sie werden'} ergänzt statt doppelt angelegt.`);

  // ---- Mit vorhandenen Daten vergleichen ----
  for (const p of touched.values()) {
    const existing = current.persons.find((x) => x.id === p.id && !x.deleted);
    if (!existing) { upserts.persons.push(p); stats.persons.added++; }
    else if (content(existing) !== content(p)) { upserts.persons.push(p); stats.persons.updated++; }
    else stats.persons.unchanged++;
  }
  const diff = (c: 'entries' | 'directives', fresh: Draft<Rec>[], mayRemove: (r: Rec) => boolean) => {
    const existing = new Map((current[c] as Rec[]).map((r) => [r.id, r]));
    const seen = new Set<string>();
    for (const rec of fresh) {
      seen.add(rec.id);
      const old = existing.get(rec.id);
      if (!old || old.deleted) { upserts[c].push(rec as Rec); stats[c].added++; }
      else if (content(old) !== content(rec)) { upserts[c].push(rec as Rec); stats[c].updated++; }
      else stats[c].unchanged++;
    }
    for (const r of current[c] as Rec[]) {
      if (!r.deleted && mayRemove(r) && !seen.has(r.id)) { removals[c].push(r.id); stats[c].removed++; }
    }
  };
  if (sheets.has('entries')) {
    diff('entries', freshEntries, (r) => sections.has((r as Entry).section)
      && (prefix ? r.id.startsWith(prefix) : isImported(r.id) || fullSections.has((r as Entry).section)));
  }
  // Vorsorgedokumente werden nie entfernt – sie tragen dieselbe ID wie in der App angelegte.
  if (sheets.has('directives')) diff('directives', freshDirectives, () => false);

  return {
    upserts, removals, stats, sheets: [...sheets], sections: [...sections], warnings,
    personNames: [...new Set([...touched.values()].map((p) => p.name))],
    source,
  };
}

export const hasChanges = (plan: ImportPlan) =>
  Object.values(plan.upserts).some((l) => l.length) || Object.values(plan.removals).some((l) => l.length);

/** Datensätze, die seit `since` in der App geändert, angelegt oder gelöscht wurden und die der Import überschreiben oder entfernen würde. */
export function overwrittenSince(plan: ImportPlan, current: NotfallData, since: number): string[] {
  const out: string[] = [];
  const label = (c: Collection, r: Rec): string => {
    if (c === 'persons') return `Person ${(r as Person).name}`;
    if (c === 'directives') {
      const d = r as Directive;
      return `${directiveLabel(d.typeId)} (${current.persons.find((p) => p.id === d.personId)?.name ?? '?'})`;
    }
    const e = r as Entry;
    return `${SECTIONS.find((s) => s.id === e.section)?.short ?? 'Eintrag'}: ${e.title}`;
  };
  for (const c of COLLECTIONS) {
    const list = current[c] as Rec[];
    for (const rec of plan.upserts[c]) {
      const old = list.find((r) => r.id === rec.id);
      if (old && old.updatedAt > since) out.push(old.deleted ? `${label(c, rec)} – in der App gelöscht, käme zurück` : `${label(c, old)} – in der App geändert`);
    }
    for (const id of plan.removals[c]) {
      const old = list.find((r) => r.id === id);
      if (old && old.updatedAt > since) out.push(`${label(c, old)} – in der App angelegt oder geändert, würde entfernt`);
    }
  }
  return out;
}
