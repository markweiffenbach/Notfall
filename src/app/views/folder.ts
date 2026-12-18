// Reiter „Ordner“: Personen mit Notfallinfos und die Abschnitte (Kontakte, Konten, Versicherungen …).
import { BLOOD_TYPES, FieldDef, SECTIONS, SectionDef, section as sectionDef } from '../../core/catalog';
import { ageOn, formatDE, isValidISO, todayISO } from '../../core/dates';
import type { Entry, Person } from '../../core/model';
import { h, icon } from '../dom';
import { store } from '../store';
import {
  Page, back, card, confirmDelete, dateInput, empty, field, flash, navRow, navigate, personSelect, refresh, row, section, selectInput, textArea, textInput, today, toolButton,
} from '../ui';
import { medicalIdRow } from './medicalid';

export const folderPage = (): Page => ({
  id: 'folder', title: 'Ordner', large: true,
  render() {
    return h('div', { class: 'page stack' },
      section('Personen & Notfallinfos',
        ...store.persons.map((p) => navRow([h('div', { class: 'avatar small' }, p.name.slice(0, 1).toUpperCase()),
          h('div', { class: 'grow' }, h('div', { class: 'row-title' }, p.name), h('div', { class: 'caption' }, personLine(p)))], () => navigate(personPage(p.id)))),
        h('button', { class: 'row link', onclick: () => navigate(personForm({})) }, icon('plus', 'icon accent'), ' Person hinzufügen')),
      section('Abschnitte', ...SECTIONS.map((s) => {
        const n = store.sectionEntries(s.id).length;
        return navRow([icon(s.icon, 'icon accent'), h('div', { class: 'grow' }, h('div', { class: 'row-title' }, s.label), h('div', { class: 'caption' }, n ? `${n} ${n === 1 ? 'Eintrag' : 'Einträge'}` : 'noch leer'))],
          () => navigate(sectionPage(s.id)));
      })));
  },
});

export function personLine(p: Person): string {
  const bits: string[] = [];
  if (p.birthDate) bits.push(`${ageOn(p.birthDate, today())} Jahre`);
  if (p.bloodType && p.bloodType !== 'unbekannt') bits.push(`Blutgruppe ${p.bloodType}`);
  if (p.allergies?.trim()) bits.push('Allergien');
  if (p.medication?.trim()) bits.push('Medikamente');
  return bits.join(' · ') || 'Notfallinfos ergänzen';
}

// ---------- Abschnitt ----------

export function sectionPage(id: string, filter?: (e: Entry) => boolean, titleOverride?: string): Page {
  const s = sectionDef(id)!;
  return {
    id: 'section:' + id, title: titleOverride ?? s.short,
    toolbar: () => [toolButton('plus', 'Neuer Eintrag', () => navigate(entryForm(s, {})))],
    render() {
      const all = store.sectionEntries(id);
      const list = filter ? all.filter(filter) : all;
      const groups = new Map<string, Entry[]>();
      for (const e of list) {
        const k = e.personId ? store.person(e.personId)?.name ?? 'Gemeinsam' : 'Gemeinsam';
        groups.set(k, [...(groups.get(k) ?? []), e]);
      }
      return h('div', { class: 'page stack' },
        h('p', { class: 'caption pad' }, s.intro),
        s.warning ? h('div', { class: 'banner warn' }, icon('lock', 'icon big'), h('p', { class: 'sub' }, s.warning)) : null,
        !list.length ? empty(filter ? 'Keine passenden Einträge.' : 'Noch keine Einträge.', h('button', { class: 'primary', onclick: () => navigate(entryForm(s, {})) }, icon('plus'), ' Eintrag hinzufügen')) : null,
        ...[...groups].map(([name, entries]) => section(groups.size > 1 || name !== 'Gemeinsam' ? name : null, ...entries.map((e) => entryRow(s, e)))),
        list.length ? h('button', { class: 'secondary', onclick: () => navigate(entryForm(s, {})) }, icon('plus'), ' Eintrag hinzufügen') : null);
    },
  };
}

export function entryRow(s: SectionDef, e: Entry): HTMLElement {
  const sub = s.subtitle.map((k) => e.fields[k]).filter((x) => x?.trim()).join(' · ');
  return navRow([icon(s.icon, 'icon accent'), h('div', { class: 'grow' }, h('div', { class: 'row-title' }, e.title), sub ? h('div', { class: 'caption' }, sub) : null)],
    () => navigate(entryPage(e.id)));
}

// ---------- Eintrag ----------

export function entryPage(id: string): Page {
  return {
    id: 'entry:' + id,
    get title() { return store.entry(id)?.title ?? 'Eintrag'; },
    toolbar: () => [toolButton('edit', 'Bearbeiten', () => { const e = store.entry(id); if (e) navigate(entryForm(sectionDef(e.section)!, e)); })],
    render() {
      const e = store.entry(id);
      if (!e) return h('div', { class: 'page' }, h('p', { class: 'caption' }, 'Diesen Eintrag gibt es nicht mehr.'));
      const s = sectionDef(e.section)!;
      return h('div', { class: 'page stack' },
        section(s.label,
          row(s.titleLabel, e.title),
          !s.perPerson ? row('Gehört zu', e.personId ? store.person(e.personId)?.name ?? '–' : 'Gemeinsam') : row('Person', store.person(e.personId)?.name ?? '–'),
          ...s.fields.filter((f) => e.fields[f.key]?.trim()).map((f) => valueRow(f, e.fields[f.key]))),
        e.note ? section('Notiz', h('p', { class: 'pad-box sub prose-text' }, e.note)) : null);
    },
  };
}

function valueRow(f: FieldDef, v: string): HTMLElement {
  if (f.type === 'phone') return row(f.label, h('a', { class: 'row-value link', href: 'tel:' + v.replace(/[^\d+]/g, '') }, v));
  if (f.type === 'email') return row(f.label, h('a', { class: 'row-value link', href: 'mailto:' + v.trim() }, v));
  if (f.type === 'multiline') return h('div', { class: 'row column' }, h('span', { class: 'caption' }, f.label), h('span', { class: 'prose-text' }, v));
  return row(f.label, v);
}

export function entryForm(s: SectionDef, initial: Partial<Entry>): Page {
  const d: Partial<Entry> = { section: s.id, ...initial, fields: { ...(initial.fields ?? {}) } };
  if (s.perPerson && !d.personId) d.personId = store.persons[0]?.id;
  if (s.id === 'wuensche' && !d.title) d.title = 'Meine Wünsche';
  const isNew = !initial.id;
  let error = '';
  return {
    id: 'entry-form', title: isNew ? `Neu: ${s.short}` : 'Bearbeiten',
    render() {
      return h('div', { class: 'page stack' },
        s.warning ? h('div', { class: 'banner warn' }, icon('lock', 'icon big'), h('p', { class: 'sub' }, s.warning)) : null,
        card(h('div', { class: 'form' },
          field(s.titleLabel, textInput(d.title, (v) => { d.title = v; }, { placeholder: s.titlePlaceholder, autocapitalize: 'words' })),
          store.persons.length ? field(s.perPerson ? 'Person' : 'Gehört zu', personSelect(d.personId, (v) => { d.personId = v; }, !s.perPerson)) : null,
          ...s.fields.map((f) => field(f.label, control(f, d.fields!), f.hint)))),
        card(field('Notiz (optional)', textArea(d.note, (v) => { d.note = v; }))),
        error ? h('p', { class: 'error' }, error) : null,
        h('button', { class: 'primary', onclick: save }, isNew ? 'Speichern' : 'Änderungen speichern'),
        !isNew ? h('button', { class: 'secondary danger', onclick: remove }, icon('trash'), ' Eintrag löschen') : null);
    },
  };
  async function save() {
    if (!d.title?.trim()) { error = `Bitte „${s.titleLabel}“ angeben.`; refresh(); return; }
    const fields: Record<string, string> = {};
    for (const f of s.fields) { const v = d.fields![f.key]?.trim(); if (v) fields[f.key] = v; }
    const saved = await store.upsert<Entry>('entries', { id: d.id, section: s.id, personId: d.personId, title: d.title.trim(), fields, note: d.note?.trim() || undefined });
    flash('Gespeichert');
    back();
    if (isNew) navigate(entryPage(saved.id));
  }
  async function remove() {
    if (!d.id || !confirmDelete(`„${d.title}“`)) return;
    await store.remove('entries', d.id);
    back(); back();
  }
}

function control(f: FieldDef, values: Record<string, string>): HTMLElement {
  const set = (v: string) => { values[f.key] = v; };
  if (f.type === 'select') {
    const opts = f.options ?? [];
    const cur = values[f.key];
    const list = cur && !opts.includes(cur) ? [...opts, cur] : opts;
    return selectInput([{ value: '', label: 'bitte wählen' }, ...list.map((o) => ({ value: o, label: o }))], cur ?? '', set);
  }
  if (f.type === 'multiline') return textArea(values[f.key], set, { placeholder: f.placeholder ?? '' });
  return textInput(values[f.key], set, {
    placeholder: f.placeholder ?? '', ...(f.type === 'phone' ? { type: 'tel', inputmode: 'tel' } : {}), ...(f.type === 'email' ? { type: 'email', inputmode: 'email', autocapitalize: 'off' } : {}),
  });
}

// ---------- Person ----------

export function personPage(id: string): Page {
  return {
    id: 'person:' + id,
    get title() { return store.person(id)?.name ?? 'Person'; },
    toolbar: () => [toolButton('edit', 'Bearbeiten', () => { const p = store.person(id); if (p) navigate(personForm(p)); })],
    render() {
      const p = store.person(id);
      if (!p) return h('div', { class: 'page' }, h('p', { class: 'caption' }, 'Diese Person gibt es nicht mehr.'));
      const r = (label: string, v: string | undefined, phone = false) => (v?.trim()
        ? (phone ? row(label, h('a', { class: 'row-value link', href: 'tel:' + v.replace(/[^\d+]/g, '') }, v)) : v.includes('\n') ? h('div', { class: 'row column' }, h('span', { class: 'caption' }, label), h('span', { class: 'prose-text' }, v)) : row(label, v))
        : null);
      const medical = [r('Blutgruppe', p.bloodType), r('Allergien / Unverträglichkeiten', p.allergies), r('Vorerkrankungen', p.conditions), r('Medikamente', p.medication), r('Implantate', p.implants),
        r('Hausarzt / Hausärztin', p.doctor), r('Telefon Hausarzt', p.doctorPhone, true)].filter(Boolean) as HTMLElement[];
      const basics = [r('Vollständiger Name', p.fullName), p.birthDate ? row('Geboren', `${formatDE(p.birthDate)}${p.birthPlace ? ' in ' + p.birthPlace : ''}`) : null, r('Adresse', p.address), r('Telefon', p.phone, true),
        r('Krankenkasse', p.healthInsurer), r('Versichertennummer', p.healthInsuranceNo), r('Rentenversicherungsnummer', p.pensionNo), r('Steuer-ID', p.taxId)].filter(Boolean) as HTMLElement[];
      return h('div', { class: 'page stack' },
        section('Für Ärzte und Rettungsdienst', ...(medical.length ? medical : [h('div', { class: 'row caption' }, 'Noch keine medizinischen Angaben.')]), medicalIdRow(p)),
        section('Stammdaten', ...(basics.length ? basics : [h('div', { class: 'row caption' }, 'Noch keine Stammdaten.')])),
        p.note ? section('Notiz', h('p', { class: 'pad-box sub prose-text' }, p.note)) : null,
        h('button', { class: 'secondary', onclick: () => navigate(personForm(p)) }, icon('edit'), ' Angaben bearbeiten'));
    },
  };
}

export function personForm(initial: Partial<Person>): Page {
  const d: Partial<Person> = { ...initial };
  const isNew = !initial.id;
  let error = '';
  const t = (key: keyof Person, label: string, placeholder = '', attrs: Record<string, unknown> = {}) =>
    field(label, textInput(d[key] as string | undefined, (v) => { (d as Record<string, unknown>)[key] = v; }, { placeholder, ...attrs }));
  const ta = (key: keyof Person, label: string, placeholder = '') =>
    field(label, textArea(d[key] as string | undefined, (v) => { (d as Record<string, unknown>)[key] = v; }, { placeholder, rows: 2 }));
  return {
    id: 'person-form', title: isNew ? 'Neue Person' : d.name ?? 'Person',
    render() {
      return h('div', { class: 'page stack' },
        card(h('div', { class: 'form' },
          t('name', 'Rufname', 'Vorname', { autocapitalize: 'words' }),
          t('fullName', 'Vollständiger Name (optional)', 'Vorname(n) Nachname, ggf. Geburtsname', { autocapitalize: 'words' }),
          field('Geburtsdatum', dateInput(d.birthDate, (v) => { d.birthDate = v; })),
          t('birthPlace', 'Geburtsort'),
          ta('address', 'Adresse'),
          t('phone', 'Telefon', '', { type: 'tel', inputmode: 'tel' }))),
        section('Für Ärzte und Rettungsdienst', h('div', { class: 'form pad-box' },
          field('Blutgruppe', selectInput(BLOOD_TYPES.map((b) => ({ value: b, label: b || 'bitte wählen' })), d.bloodType ?? '', (v) => { d.bloodType = v || undefined; })),
          ta('allergies', 'Allergien / Unverträglichkeiten', 'z. B. Penicillin, Kontrastmittel – oder „keine bekannt“'),
          ta('conditions', 'Vorerkrankungen', 'z. B. Bluthochdruck, Diabetes Typ 2'),
          ta('medication', 'Medikamente (mit Dosis)', 'z. B. Ramipril 5 mg morgens; Blutverdünner unbedingt angeben'),
          t('implants', 'Implantate', 'z. B. Herzschrittmacher, Stent, künstliches Hüftgelenk'),
          t('doctor', 'Hausarzt / Hausärztin', 'Name, Praxis'),
          t('doctorPhone', 'Telefon Hausarzt', '', { type: 'tel', inputmode: 'tel' }))),
        section('Versicherung & Nummern', h('div', { class: 'form pad-box' },
          t('healthInsurer', 'Krankenkasse / Krankenversicherung'),
          t('healthInsuranceNo', 'Versichertennummer'),
          t('pensionNo', 'Rentenversicherungsnummer', 'steht auf der Renteninformation'),
          t('taxId', 'Steuer-Identifikationsnummer', '11 Ziffern', { inputmode: 'numeric' }))),
        card(field('Notiz (optional)', textArea(d.note, (v) => { d.note = v; }))),
        h('p', { class: 'caption pad' }, 'Ausführliche Impf- und Laborwerte gehören in die Gesundheits-App – hier nur, was im Notfall sofort wichtig ist.'),
        error ? h('p', { class: 'error' }, error) : null,
        h('button', { class: 'primary', onclick: save }, isNew ? 'Person anlegen' : 'Speichern'),
        !isNew ? h('button', { class: 'secondary danger', onclick: remove }, icon('trash'), ` ${d.name} mit allen eigenen Einträgen löschen`) : null);
    },
  };
  async function save() {
    if (!d.name?.trim()) { error = 'Bitte einen Rufnamen angeben.'; refresh(); return; }
    if (d.birthDate && (!isValidISO(d.birthDate) || d.birthDate > todayISO())) { error = 'Bitte das Geburtsdatum prüfen.'; refresh(); return; }
    const clean: Partial<Person> = {};
    for (const [k, v] of Object.entries(d)) if (typeof v !== 'string' || v.trim()) (clean as Record<string, unknown>)[k] = typeof v === 'string' ? v.trim() : v;
    await store.upsert<Person>('persons', { ...(clean as Person), id: d.id });
    flash(isNew ? `${d.name.trim()} angelegt` : 'Gespeichert');
    back();
  }
  async function remove() {
    if (!d.id || !confirmDelete(`${d.name} mit allen eigenen Einträgen und Vorsorgedokumenten`)) return;
    await store.remove('persons', d.id);
    back(); back();
  }
}
