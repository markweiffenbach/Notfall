// Tests des Rechenkerns – ausschließlich mit erfundenen Daten.
import assert from 'node:assert/strict';
import { DIRECTIVES, SECTIONS } from '../src/core/catalog';
import { CHECKLISTS, checkId } from '../src/core/checklists';
import { decryptExchange, encryptExchange } from '../src/core/exchange';
import { mergeData } from '../src/core/merge';
import { Directive, Entry, NotfallData, Person, emptyData } from '../src/core/model';
import { REVIEW_ID, directiveLevel, overallLevel, personItems, progress, reviewDue, sharedItems } from '../src/core/summary';
import { matchBloodType, matchDirective, matchOption, overwrittenSince, planImport, readTables } from '../src/core/xlsximport';
import { exportXlsx } from '../src/core/xlsxexport';
import { BRIEF_MAX, brief } from '../src/core/brief';
import { fingerprint, medicalId, passItem, passState, vcard } from '../src/core/medicalid';
import type { Entry as XEntry, Person as XPerson } from '../src/core/model';
import { emptyData as xEmpty } from '../src/core/model';
import { deviceKind, deviceText, setupProblem, unlockProblem } from '../src/shared/device';
import { VaultError } from '../src/shared/vault';

const tests: [string, () => void | Promise<void>][] = [];
const test = (name: string, fn: () => void | Promise<void>) => tests.push([name, fn]);

const TODAY = '2026-12-13';
const anna: Person = { id: 'p1', updatedAt: 1, name: 'Anna' };
let n = 0;
const entry = (o: Partial<Entry>): Entry => ({ id: 'e' + ++n, updatedAt: 1, section: 'kontakte', title: 'X', fields: {}, ...o });
const dir = (o: Partial<Directive>): Directive => ({ id: 'd' + ++n, updatedAt: 1, personId: 'p1', typeId: 'vorsorgevollmacht', status: 'vorhanden', location: 'Ordner', ...o });

test('Katalog: eindeutige IDs, Felder vollständig', () => {
  const ids = new Set(SECTIONS.map((s) => s.id));
  assert.equal(ids.size, SECTIONS.length);
  for (const s of SECTIONS) {
    assert.equal(new Set(s.fields.map((f) => f.key)).size, s.fields.length, s.id);
    for (const k of s.subtitle) assert.ok(s.fields.some((f) => f.key === k), `${s.id}: ${k}`);
    for (const f of s.fields) if (f.type === 'select') assert.ok(f.options?.length, `${s.id}.${f.key}`);
  }
  assert.equal(new Set(DIRECTIVES.map((d) => d.id)).size, DIRECTIVES.length);
});

test('Checklisten: eindeutige Punkte, Verweise zeigen auf vorhandene Daten', () => {
  for (const c of CHECKLISTS) {
    const items = c.phases.flatMap((p) => p.items);
    assert.equal(new Set(items.map((i) => i.id)).size, items.length, c.id);
    for (const i of items) {
      const l = i.link;
      if (!l) continue;
      if (l.kind === 'section') {
        const s = SECTIONS.find((x) => x.id === l.section);
        assert.ok(s, `${c.id}.${i.id}: Abschnitt ${l.section}`);
        const typeOpts = s!.fields.find((f) => f.key === 'type')?.options ?? [];
        for (const t of l.type ?? []) assert.ok(typeOpts.includes(t), `${c.id}.${i.id}: Art „${t}“`);
        if (l.afterDeath) assert.ok(s!.fields.find((f) => f.key === 'afterDeath')?.options?.includes(l.afterDeath), `${c.id}.${i.id}: ${l.afterDeath}`);
      }
      if (l.kind === 'directives') for (const t of l.types) assert.ok(DIRECTIVES.some((d) => d.id === t), t);
      if (l.kind === 'contacts' && l.role) assert.ok(SECTIONS[0].fields[0].options!.includes(l.role), l.role);
    }
  }
  assert.equal(checkId('todesfall', 'arzt'), 'todesfall:arzt');
});

test('Vorsorgedokument: Stand und Überprüfung', () => {
  assert.equal(directiveLevel(undefined, 2, TODAY).level, 'bad');
  assert.equal(directiveLevel(dir({ status: 'in-arbeit' }), 2, TODAY).level, 'open');
  assert.equal(directiveLevel(dir({ status: 'nicht-noetig' }), 2, TODAY).level, 'neutral');
  assert.equal(directiveLevel(dir({ date: '2025-06-01' }), 2, TODAY).level, 'ok');
  assert.equal(directiveLevel(dir({ date: '2023-06-01' }), 2, TODAY).level, 'warn');
  assert.equal(directiveLevel(dir({ location: '' }), 2, TODAY).level, 'warn');
});

test('Vollständigkeit je Person', () => {
  let items = personItems(anna, [], [], TODAY);
  assert.deepEqual(items.map((i) => i.level), ['warn', 'bad', 'warn']);
  const full: Person = { ...anna, doctor: 'Dr. Muster', healthInsurer: 'AOK', allergies: 'keine bekannt' };
  const ds = ['vorsorgevollmacht', 'patientenverfuegung', 'testament', 'kontovollmacht'].map((typeId) => dir({ typeId, date: '2026-01-01' }));
  items = personItems(full, [entry({ section: 'wuensche', personId: 'p1' })], ds, TODAY);
  assert.equal(overallLevel(items), 'ok');
  assert.deepEqual(progress(items), { done: 3, total: 3 });
  // Ein fehlendes Kerndokument
  items = personItems(full, [], ds.slice(1), TODAY);
  assert.match(items[1].detail, /Vorsorgevollmacht/);
  assert.equal(items[1].level, 'warn');
});

test('Gemeinsame Abschnitte', () => {
  let items = sharedItems([]);
  assert.equal(items[0].level, 'bad');
  items = sharedItems([entry({ fields: { role: 'Familie' } })]);
  assert.equal(items[0].level, 'warn');
  items = sharedItems([entry({ fields: { role: 'Im Notfall zuerst anrufen' } }), entry({ section: 'konten', title: 'Bank' })]);
  assert.equal(items[0].level, 'ok');
  assert.equal(items.find((i) => i.id === 'konten')!.level, 'ok');
  assert.ok(!items.some((i) => i.id === 'wuensche'), 'Wünsche zählen je Person');
});

test('Jährliche Überprüfung', () => {
  assert.equal(reviewDue([], TODAY).due, true);
  assert.equal(reviewDue([{ id: REVIEW_ID, updatedAt: 1, done: true, date: '2026-03-01' }], TODAY).due, false);
  assert.equal(reviewDue([{ id: REVIEW_ID, updatedAt: 1, done: true, date: '2025-11-01' }], TODAY).due, true);
});

test('Zusammenführen: Haken und Einträge beider iPhones', () => {
  const a: NotfallData = { ...emptyData(), checks: [{ id: 'todesfall:arzt', updatedAt: 1, done: true }], entries: [entry({ id: 'k', title: 'alt', updatedAt: 1 })] };
  const b: NotfallData = { ...emptyData(), checks: [{ id: 'todesfall:arzt', updatedAt: 2, done: false }], entries: [entry({ id: 'k', title: 'neu', updatedAt: 3 })] };
  const { data } = mergeData(a, b);
  assert.equal(data.checks[0].done, false);
  assert.equal(data.entries[0].title, 'neu');
});

test('Austauschdatei: verschlüsselt und nur mit Passwort lesbar', async () => {
  const data: NotfallData = { ...emptyData(), persons: [{ ...anna, medication: 'Ramipril' }] };
  const text = await encryptExchange(data, 'geheim123', 100_000);
  assert.ok(!text.includes('Ramipril'));
  assert.deepEqual(await decryptExchange(text, 'geheim123'), data);
  await assert.rejects(decryptExchange(text, 'falsch123'), /Falsches/);
  await assert.rejects(decryptExchange('{"format":"fristen-austausch"}', 'x'), /keine Austauschdatei/);
});

// ---------- Excel-Import (erfundene Daten) ----------

const xt = (name: string, rows: (string | number | null)[][]) => ({ name, rows: rows.map((r) => r.map((v) => (v === null ? (undefined as unknown as null) : v))) });
const notfallTables = () => [
  xt('Anleitung', [['Text']]),
  xt('Personen', [['Name', 'Vollständiger Name', 'Geburtsdatum', 'Rentenversicherungsnummer', 'Blutgruppe', 'Telefon Hausarzt', 'Hausarzt'],
    ['Anna', 'Anna Beispiel', '02.04.1963', '12 020463 X 001', 'A+', '0000 111', 'Dr. Erfunden']]),
  xt('Kontakte', [['Name', 'Person', 'Rolle', 'Beziehung / Firma', 'Telefon', 'Hinweis'],
    ['Ben Beispiel', 'Anna', 'Im Notfall', 'Ehepartner', 1234567, 'erfunden'], ['Praxis Muster', '', 'Hausarzt', null, null, null]]),
  xt('Versicherungen', [['Gesellschaft / Träger', 'Person', 'Art', 'Vertrags- / Versicherungsnummer', 'Im Todesfall'],
    ['Muster Leben', 'Anna', 'Lebensversicherung', 'LV-1', 'melden'], ['Neue Kasse', '', 'Exotisch', null, null]]),
  xt('Vorsorge', [['Person', 'Dokument', 'Status', 'Datum', 'Original liegt', 'Bevollmächtigt', 'Registriert (ja/nein)'],
    ['Anna', 'Vorsorgevollmacht', 'vorhanden', '01.02.2024', 'Schrank', 'Ben', 'ja'], ['Anna', 'Patientenverfügung', null, null, null, null, null]]),
  xt('Wünsche', [['Person', 'Überschrift', 'Bestattung'], ['Anna', null, 'Seebestattung']]),
];

test('Excel: Auswahlwerte und Blutgruppen deuten', () => {
  assert.equal(matchOption('oder-Konto', ['Einzelkonto', 'Gemeinschaftskonto (oder-Konto)']), 'Gemeinschaftskonto (oder-Konto)');
  assert.equal(matchOption('Eigener Text', ['A', 'B']), 'Eigener Text');
  assert.equal(matchBloodType('0 neg'), '0 Rh−');
  assert.equal(matchBloodType('AB+'), 'AB Rh+');
  assert.equal(matchDirective('Testament'), 'testament');
});

test('Excel: Personen, Abschnitte und Vorsorge übernehmen', () => {
  const plan = planImport(notfallTables() as never, xEmpty());
  const anna = (plan.upserts.persons as XPerson[]).find((p) => p.name === 'Anna')!;
  assert.equal(anna.fullName, 'Anna Beispiel');
  assert.equal(anna.birthDate, '1963-04-02');
  assert.equal(anna.bloodType, 'A Rh+');
  assert.equal(anna.doctorPhone, '0000 111');
  assert.equal(anna.doctor, 'Dr. Erfunden');
  assert.equal(anna.pensionNo, '12 020463 X 001');
  const entries = plan.upserts.entries as XEntry[];
  assert.equal(entries.length, 5);
  const ben = entries.find((e) => e.title === 'Ben Beispiel')!;
  assert.equal(ben.section, 'kontakte');
  assert.equal(ben.personId, anna.id);
  assert.equal(ben.fields.role, 'Im Notfall zuerst anrufen');
  assert.equal(ben.fields.phone, '1234567');
  assert.equal(entries.find((e) => e.title === 'Praxis Muster')!.personId, undefined);
  const lv = entries.find((e) => e.title === 'Muster Leben')!;
  assert.equal(lv.fields.afterDeath, 'melden – Leistung beantragen');
  assert.equal(entries.find((e) => e.title === 'Neue Kasse')!.fields.type, 'Exotisch');
  const wish = entries.find((e) => e.section === 'wuensche')!;
  assert.equal(wish.title, 'Meine Wünsche');
  assert.equal(wish.fields.burial, 'Seebestattung');
  assert.equal(plan.upserts.directives.length, 1);
  assert.equal(plan.upserts.directives[0].id, `${anna.id}:vorsorgevollmacht`);
  assert.ok(plan.warnings.some((w) => w.includes('Patientenverfügung (Anna)')));
});

test('Excel: erneutes Übernehmen ohne Doppelungen, eigene Einträge bleiben', () => {
  const data = xEmpty();
  const plan = planImport(notfallTables() as never, data);
  for (const c of ['persons', 'entries', 'directives'] as const) (data[c] as unknown[]).push(...plan.upserts[c].map((r) => ({ ...r, updatedAt: 1 })));
  data.entries.push({ id: 'eigen', updatedAt: 1, section: 'kontakte', title: 'In der App', fields: {} });
  const again = planImport(notfallTables() as never, data);
  assert.equal(again.stats.entries.unchanged, 5);
  assert.equal(again.stats.entries.added + again.stats.entries.updated + again.stats.entries.removed, 0);
  const tables = notfallTables();
  tables[2].rows.splice(2, 1); // Praxis Muster aus der Datei gelöscht
  const third = planImport(tables as never, data);
  assert.equal(third.stats.entries.removed, 1);
  assert.ok(!third.removals.entries.includes('eigen'));
  // Ohne Blatt „Kontakte“ wird dort nichts entfernt
  const fourth = planImport(notfallTables().filter((t) => t.name !== 'Kontakte') as never, data);
  assert.equal(fourth.stats.entries.removed, 0);
});

test('Excel-Export: zurück übernehmen ohne Änderungen, Löschen und Überschreiben erkennen', async () => {
  const data = xEmpty();
  const plan = planImport(notfallTables() as never, data);
  for (const c of ['persons', 'entries', 'directives'] as const) (data[c] as unknown[]).push(...plan.upserts[c].map((r) => ({ ...r, updatedAt: 1 })));
  const anna = data.persons.find((p) => p.name === 'Anna')!;
  data.entries.push({ id: 'eigen', updatedAt: 1, section: 'konten', personId: anna.id, title: 'Tagesgeld', fields: { iban: 'DE00 0000 0000 0000 0000 00', type: 'Tagesgeldkonto' }, note: 'erfunden & <Test>' });
  data.directives.push({ id: `${anna.id}:testament`, updatedAt: 1, personId: anna.id, typeId: 'testament', status: 'in-arbeit', date: '2025-02-28', registered: false });
  const bytes = exportXlsx(data, TODAY);
  const tables = await readTables(bytes);
  assert.ok(tables.some((t) => t.name === 'Konten & Depots'));
  const back = planImport(tables, data);
  for (const c of ['persons', 'entries', 'directives'] as const) {
    assert.equal(back.upserts[c].length + back.removals[c].length, 0, `${c}: ${JSON.stringify(back.upserts[c])} ${back.removals[c]}`);
  }
  assert.equal(back.stats.entries.unchanged, 6);
  // Die in der App angelegte Zeile in Excel gelöscht → wird entfernt
  const konten = tables.find((t) => t.name === 'Konten & Depots')!;
  const without = tables.map((t) => (t === konten ? { ...t, rows: t.rows.filter((r) => !r.includes('eigen')) } : t));
  const del = planImport(without, data);
  assert.deepEqual(del.removals.entries, ['eigen']);
  // Inzwischen in der App geändert → Warnung vor dem Überschreiben
  const changed = { ...data, entries: data.entries.map((e) => (e.id === 'eigen' ? { ...e, updatedAt: 500, title: 'Tagesgeld neu' } : e)) };
  const warn = overwrittenSince(planImport(tables, changed), changed, 100);
  assert.deepEqual(warn, ['Konten: Tagesgeld neu – in der App geändert']);
  assert.deepEqual(overwrittenSince(planImport(tables, changed), changed, 600), []);
});

let failed = 0;
test('Weitergabe aus der Versicherungs-App: nur eigene Einträge, gleiche Nummer wird ergänzt', () => {
  const data = xEmpty();
  // vorhanden: aus der eigenen Excel-Datei übernommen, von Hand angelegt (gleiche Nummer wie ein Vertrag der Versicherungs-App)
  data.entries.push({ id: 'xl-e-alt', updatedAt: 1, section: 'versicherungen', title: 'Lebensversicherung Muster', fields: { number: 'LV-1' } });
  data.entries.push({ id: 'hand', updatedAt: 1, section: 'versicherungen', title: 'Haftpflicht (von Hand)', fields: { number: 'HP 100', beneficiary: 'Partner' }, note: 'eigene Notiz' });
  const handoff = (rows: unknown[][]) => [
    { name: 'Weitergabe', rows: [['Weitergabe', ''], ['Von', 'Versicherungs-App'], ['An', 'Notfallordner']] },
    { name: 'Versicherungen', rows: [['ID', 'Gesellschaft / Träger', 'Art', 'Vertrags- / Versicherungsnummer', 'Ansprechpartner / Telefon', 'Hinweis'], ...rows] },
  ];
  const r1 = ['c1', 'Muster Vers. – Haftpflicht', 'Privathaftpflicht', 'HP100', 'Hotline: 0800 1', 'Aus der Versicherungs-App'];
  const r2 = ['c2', 'Muster Vers. – Hausrat', 'Hausrat', 'HR-200', '', 'Aus der Versicherungs-App'];
  const plan = planImport(handoff([r1, r2]) as never, data);
  assert.equal(plan.source, 'versicherungen');
  assert.equal(plan.stats.entries.removed, 0, 'die alte Excel-Zeile bleibt');
  assert.equal(plan.stats.entries.added, 1);
  assert.equal(plan.stats.entries.updated, 1);
  const twin = plan.upserts.entries.find((e) => e.id === 'hand') as XEntry;
  assert.equal(twin.title, 'Haftpflicht (von Hand)');
  assert.equal(twin.fields.beneficiary, 'Partner');
  assert.equal(twin.fields.contact, 'Hotline: 0800 1');
  assert.equal(twin.note, 'eigene Notiz');
  const added = plan.upserts.entries.find((e) => e.id !== 'hand') as XEntry;
  assert.equal(added.id, 'von-versicherungen:c2');
  assert.equal(added.fields.type, 'Hausrat');
  for (const e of plan.upserts.entries) { const i = data.entries.findIndex((x) => x.id === e.id); if (i >= 0) data.entries[i] = { ...(e as XEntry), updatedAt: 2 }; else data.entries.push({ ...(e as XEntry), updatedAt: 2 }); }
  // Erneut: nichts Neues; Hausrat gibt es in der Versicherungs-App nicht mehr → nur dieser Eintrag wird entfernt
  assert.equal(planImport(handoff([r1, r2]) as never, data).stats.entries.unchanged, 2);
  const gone = planImport(handoff([r1]) as never, data);
  assert.deepEqual(gone.removals.entries, ['von-versicherungen:c2']);
  // Die eigene Excel-Datei mit ID-Spalte entfernt Weitergabe-Einträge nur, wie bisher bei vollständigen Blättern
  const own = planImport([{ name: 'Versicherungen', rows: [['ID', 'Gesellschaft / Träger'], ['xl-e-alt', 'Lebensversicherung Muster']] }] as never, data);
  assert.equal(own.source, null);
});

test('Weitergabe aus der Gesundheits-App: nur Personenangaben, ähnliche Namen werden zugeordnet', () => {
  const data = xEmpty();
  data.persons.push({ id: 'p1', updatedAt: 1, name: 'Anna', fullName: 'Anna Muster', bloodType: 'A+', allergies: 'alt', doctor: 'Dr. Früher' } as XPerson);
  data.entries.push({ id: 'xl-e-1', updatedAt: 1, section: 'kontakte', title: 'Nachbarin', fields: {} });
  const file = [
    { name: 'Weitergabe', rows: [['Von', 'Gesundheits-App']] },
    { name: 'Personen', rows: [['Name', 'Allergien', 'Vorerkrankungen', 'Medikamente', 'Hausarzt'],
      ['Anna Muster', 'Penicillin (Hautausschlag)', 'Bluthochdruck', 'Ramipril, 5 mg', null],
      ['Ben Beispiel', null, null, null, 'Dr. Neu']] },
  ];
  const plan = planImport(file as never, data);
  assert.equal(plan.source, 'gesundheit');
  assert.equal(plan.stats.entries.removed, 0);
  assert.equal(plan.stats.persons.updated, 1);
  assert.equal(plan.stats.persons.added, 1);
  const anna = plan.upserts.persons.find((p) => p.id === 'p1') as XPerson;
  assert.equal(anna.name, 'Anna');
  assert.equal(anna.allergies, 'Penicillin (Hautausschlag)');
  assert.equal(anna.medication, 'Ramipril, 5 mg');
  assert.equal(anna.bloodType, 'A+', 'nicht weitergegebene Angaben bleiben');
  assert.equal(anna.doctor, 'Dr. Früher', 'leere Zelle ändert nichts');
  assert.ok(plan.warnings.some((w) => w.includes('Neu im Notfallordner: Ben Beispiel')));
});

test('Kurzfassung: Reihenfolge, Grenzen, keine Nummern', () => {
  const p: Person = { ...anna, fullName: 'Anna Test', phone: '0170 1', bloodType: '0 Rh+', taxId: '12345678901', pensionNo: 'RV-999', healthInsurer: 'Testkasse', healthInsuranceNo: 'KV-777', address: 'Teststraße 1' };
  const entries: Entry[] = [
    entry({ title: 'Nachbar', fields: { role: 'Freunde / Nachbarn', phone: '0621 2' } }),
    entry({ title: 'Bruder', fields: { role: 'Im Notfall zuerst anrufen', phone: '0170 3' } }),
    entry({ title: 'Ohne Telefon', fields: { role: 'Familie' } }),
    ...Array.from({ length: 12 }, (_, i) => entry({ section: 'konten', title: 'Konto ' + i, fields: { type: 'Girokonto', iban: 'DE00 1234 ' + i } })),
    entry({ section: 'versicherungen', title: 'Hausrat', fields: { number: 'VS-1', afterDeath: 'kündigen' } }),
    entry({ section: 'versicherungen', title: 'Risiko-LV', fields: { number: 'VS-2', afterDeath: 'melden – Leistung beantragen', beneficiary: 'Partner' } }),
  ];
  const b = brief({ persons: [p], entries, directives: [dir({}), dir({ typeId: 'organspende', status: 'nicht-noetig' })] });
  assert.equal(b.contacts[0].name, 'Bruder');
  assert.equal(b.contacts[1].name, 'Anna Test');
  assert.ok(!b.contacts.some((c) => c.name === 'Ohne Telefon'));
  assert.equal(b.accounts.length, BRIEF_MAX.accounts);
  assert.equal(b.more.accounts, 12 - BRIEF_MAX.accounts);
  assert.equal(b.insurances[0].title, 'Risiko-LV');
  assert.ok(b.directives.some((d) => d.label === 'Vorsorgevollmacht' && d.status === 'vorhanden'));
  assert.ok(b.directives.some((d) => d.status === 'nicht erfasst'));
  assert.ok(!b.directives.some((d) => d.label.startsWith('Organspende')));
  const text = JSON.stringify(b);
  for (const secret of ['12345678901', 'RV-999', 'KV-777', 'Teststraße', 'DE00', 'VS-1', 'VS-2']) assert.ok(!text.includes(secret), secret);
  assert.ok(text.includes('Testkasse'));
});

test('Notfallpass: Felder, Kontakte, Stand seit dem Eintragen', () => {
  const anna: Person = { id: 'p1', updatedAt: 1, name: 'Anna', fullName: 'Anna Muster', birthDate: '1970-04-03', bloodType: 'A+', allergies: 'Penicillin (Ausschlag)',
    medication: 'Ramipril 5 mg\n  ASS 100 ', conditions: 'Bluthochdruck', implants: 'Stent (2021)', doctor: 'Dr. Haus', doctorPhone: '06232 1234',
    healthInsurer: 'Muster BKK', healthInsuranceNo: 'A123456789', taxId: '12 345 678 901', address: 'Musterweg 1' };
  const ben: Person = { id: 'p2', updatedAt: 1, name: 'Ben', phone: '0170 111' };
  const entries: Entry[] = [
    { id: 'k1', updatedAt: 1, section: 'kontakte', title: 'Petra Muster', fields: { role: 'Im Notfall zuerst anrufen', phone: '0151 222', relation: 'Schwester' } },
    { id: 'k2', updatedAt: 1, section: 'kontakte', title: 'Ben (Handy)', fields: { role: 'Im Notfall zuerst anrufen', phone: '0170111' } },
    { id: 'k3', updatedAt: 1, section: 'kontakte', title: 'Anna Muster', fields: { role: 'Im Notfall zuerst anrufen', phone: '0160 333' } },
    { id: 'k4', updatedAt: 1, section: 'kontakte', title: 'Steuerberater', fields: { role: 'Steuerberater', phone: '0621 9' } },
  ];
  const directives: Directive[] = [{ id: 'd1', updatedAt: 1, personId: 'p1', typeId: 'patientenverfuegung', status: 'vorhanden', location: 'Ordner im Arbeitszimmer' }];
  const m = medicalId(anna, [anna, ben], entries, directives);
  const f = Object.fromEntries(m.fields.map((x) => [x.id, x.value]));
  assert.equal(f.name, 'Anna Muster');
  assert.equal(f.birth, '03.04.1970');
  assert.equal(f.medication, 'Ramipril 5 mg\nASS 100');
  assert.equal(f.notes, 'Implantate: Stent (2021)\nHausarzt: Dr. Haus, Tel. 06232 1234\nKrankenversicherung: Muster BKK\nPatientenverfügung vorhanden – liegt: Ordner im Arbeitszimmer');
  const all = m.fields.map((x) => x.value).join(' ');
  for (const secret of ['A123456789', '12 345 678 901', 'Musterweg']) assert.ok(!all.includes(secret), `${secret} gehört nicht auf den Sperrbildschirm`);
  // Ben als Person, Petra als Notfallkontakt; Bens zweiter Eintrag (gleiche Nummer) und Anna selbst nicht
  assert.deepEqual(m.contacts.map((c) => c.name), ['Ben', 'Petra Muster']);
  assert.deepEqual(m.missing, []);
  assert.deepEqual(medicalId(ben, [anna, ben], [], []).missing, ['Blutgruppe', 'Geburtsdatum', 'Notfallkontakt mit Telefonnummer']);
  // Stand
  assert.equal(passState(m, undefined).state, 'never');
  const check = { id: 'notfallpass:p1', updatedAt: 1, done: true, date: '2026-12-01', ref: fingerprint(m) };
  assert.deepEqual(passState(m, check), { state: 'current', date: '2026-12-01' });
  assert.equal(passItem(passState(m, check)).level, 'ok');
  const later = medicalId({ ...anna, medication: 'Ramipril 10 mg' }, [anna, { ...ben, phone: '0170 999' }], entries, directives);
  const st = passState(later, check);
  assert.deepEqual(st, { state: 'changed', date: '2026-12-01', changed: ['Medikamente', 'Notfallkontakte'] });
  assert.equal(passItem(st).detail, 'Seit dem Eintragen geändert: Medikamente, Notfallkontakte');
  assert.ok(!check.ref.includes('Ramipril'), 'nur Prüfsummen, keine Inhalte');
  // vCard
  const card = vcard({ id: 'x', name: 'Petra Muster', phone: '0151 222', relation: 'Schwester; Patin' });
  assert.ok(card.includes('N:Muster;Petra;;;\r\n') && card.includes('TEL;TYPE=CELL:0151 222') && card.includes('NOTE:Schwester\\; Patin'));
});

test('Gerät und Entsperrung: Bezeichnungen und Hilfe bei Fehlern', () => {
  const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15';
  const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1';
  assert.equal(deviceKind(iphone, 5), 'iphone');
  assert.equal(deviceKind(mac, 0), 'mac');
  assert.equal(deviceKind(mac, 5), 'ipad', 'iPads melden sich als Mac');
  assert.equal(deviceKind('Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 0), 'other');
  const m = deviceText('mac'), i = deviceText('iphone');
  assert.deepEqual([m.bio, m.diesem, i.bio, i.diesem], ['Touch ID', 'diesem Mac', 'Face ID', 'diesem iPhone']);
  assert.match(setupProblem(new VaultError('cancelled'), false, m)!, /zugeklappt.*Schlüsselbund.*Passwort festlegen/);
  assert.match(setupProblem(new VaultError('cancelled'), false, i)!, /^Face ID wurde abgebrochen.*Passwort festlegen/);
  assert.match(setupProblem(new VaultError('confirm'), false, m)!, /„Mit Touch ID schützen“/);
  assert.match(setupProblem(new VaultError('confirm'), true, m)!, /„Touch ID einrichten“ tippen\.$/);
  assert.match(setupProblem(new VaultError('prf-unsupported'), false, i)!, /ab iOS 18/);
  assert.equal(setupProblem(new DOMException('voll', 'QuotaExceededError'), false, m), null, 'Speicherfehler ist kein Touch-ID-Problem');
  assert.equal(setupProblem(new Error('x'), false, m), null);
  assert.equal(unlockProblem(new VaultError('wrong-password'), true, m), 'Falsches Passwort.');
  assert.match(unlockProblem(new VaultError('cancelled'), true, m), /^Touch ID wurde abgebrochen.*Passwort eingeben/);
  assert.doesNotMatch(unlockProblem(new VaultError('cancelled'), false, i), /Passwort/);
});

for (const [name, fn] of tests) {
  try { await fn(); console.log('✓', name); }
  catch (e) { failed++; console.error('✗', name); console.error(e); }
}
console.log(failed ? `${failed} Test(s) fehlgeschlagen` : `Alle ${tests.length} Tests bestanden`);
if (failed) process.exit(1);
