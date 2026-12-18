// Ausdruck: der ganze Ordner als Papierfassung für den echten Ordner – und eine Notfallkarte fürs Portemonnaie.
import { DIRECTIVES, SECTIONS, STATUS_LABEL } from '../../core/catalog';
import { CHECKLISTS } from '../../core/checklists';
import { formatDE } from '../../core/dates';
import type { Person } from '../../core/model';
import { directiveOf } from '../../core/summary';
import { brief } from '../../core/brief';
import { block, columns, el, facts, note, pairs, preview, printSheet, sheet, table as psTable } from '../../shared/print';
import { h, icon } from '../dom';
import { store } from '../store';
import { Page, card, externalUI, today } from '../ui';

type Kid = HTMLElement | string | null | false | undefined;

function table(head: string[], rows: string[][]): HTMLElement {
  return h('table', { class: 'p-table' }, h('thead', null, h('tr', null, ...head.map((x) => h('th', null, x)))),
    h('tbody', null, ...rows.map((r) => h('tr', null, ...r.map((c) => h('td', null, c))))));
}
const kv = (pairs: [string, string | undefined][]) => h('dl', { class: 'p-kv' }, ...pairs.filter(([, v]) => v?.trim()).flatMap(([k, v]) => [h('dt', null, k), h('dd', null, v!)]));

function personBlock(p: Person): HTMLElement {
  return h('div', { class: 'p-block' }, h('h3', null, p.fullName || p.name),
    kv([['Geboren', p.birthDate ? `${formatDE(p.birthDate)}${p.birthPlace ? ' in ' + p.birthPlace : ''}` : undefined], ['Adresse', p.address], ['Telefon', p.phone],
      ['Blutgruppe', p.bloodType], ['Allergien', p.allergies], ['Vorerkrankungen', p.conditions], ['Medikamente', p.medication], ['Implantate', p.implants],
      ['Hausarzt', [p.doctor, p.doctorPhone].filter(Boolean).join(', ')], ['Krankenkasse', [p.healthInsurer, p.healthInsuranceNo].filter(Boolean).join(', Nr. ')],
      ['Rentenversicherungsnr.', p.pensionNo], ['Steuer-ID', p.taxId], ['Notiz', p.note]]));
}

/** Das komplette Dokument zum Drucken. */
export function printDocument(): HTMLElement {
  const persons = store.persons;
  const who = (id?: string) => (id ? store.person(id)?.name ?? '' : 'gemeinsam');
  const parts: Kid[] = [
    h('h1', null, 'Notfallordner'),
    h('p', { class: 'p-meta' }, `${persons.map((p) => p.name).join(' & ')} · Stand ${formatDE(today())} · Vertraulich – sicher aufbewahren`),
    h('h2', null, 'Notfallinformationen'), ...persons.map(personBlock),
  ];
  const contacts = store.sectionEntries('kontakte');
  if (contacts.length) {
    parts.push(h('h2', null, 'Wichtige Kontakte'), table(['Name', 'Rolle', 'Telefon', 'E-Mail / Adresse'],
      [...contacts].sort((a, b) => (a.fields.role === 'Im Notfall zuerst anrufen' ? -1 : 0) - (b.fields.role === 'Im Notfall zuerst anrufen' ? -1 : 0))
        .map((e) => [e.title + (e.fields.relation ? ` (${e.fields.relation})` : ''), e.fields.role ?? '', [e.fields.phone, e.fields.phone2].filter(Boolean).join(', '), [e.fields.email, e.fields.address].filter(Boolean).join(', ')])));
  }
  parts.push(h('h2', null, 'Vorsorgedokumente'), table(['Person', 'Dokument', 'Stand', 'Original liegt', 'Bevollmächtigt / Hinweis'],
    persons.flatMap((p) => DIRECTIVES.map((t) => {
      const d = directiveOf(store.directives, p.id, t.id);
      return [p.name, t.label, d ? STATUS_LABEL[d.status] + (d.date ? ` (${formatDE(d.date)})` : '') + (d.registered ? ', registriert' : '') : 'nicht erfasst', d?.location ?? '', [d?.agents, d?.note].filter(Boolean).join(' – ')];
    }))));
  for (const s of SECTIONS.filter((x) => x.id !== 'kontakte')) {
    const list = store.sectionEntries(s.id);
    if (!list.length) continue;
    parts.push(h('h2', null, s.label));
    for (const e of list) {
      parts.push(h('div', { class: 'p-block' }, h('h3', null, `${e.title}${s.perPerson ? '' : ` (${who(e.personId)})`}${s.perPerson ? ` – ${who(e.personId)}` : ''}`),
        kv([...s.fields.map((f) => [f.label, e.fields[f.key]] as [string, string | undefined]), ['Notiz', e.note]])));
    }
  }
  parts.push(h('h2', { class: 'p-break' }, 'Checklisten für den Ernstfall'));
  for (const c of CHECKLISTS) {
    parts.push(h('h3', null, c.title));
    for (const ph of c.phases) {
      parts.push(h('p', { class: 'p-phase' }, ph.title), h('ul', { class: 'p-check' }, ...ph.items.map((i) => h('li', null, h('strong', null, '☐ ' + i.title), i.detail ? h('span', null, ' – ' + i.detail) : null))));
    }
  }
  parts.push(h('p', { class: 'p-meta' }, 'Erstellt mit der App „Notfallordner“. Keine Rechtsberatung.'));
  return h('div', { class: 'p-doc' }, ...parts);
}

/** Notfallkarte im Scheckkartenformat (zum Ausschneiden) für jede Person. */
export function walletCards(): HTMLElement {
  const first = store.sectionEntries('kontakte').filter((e) => e.fields.role === 'Im Notfall zuerst anrufen').slice(0, 2);
  return h('div', { class: 'p-cards' }, ...store.persons.map((p) => {
    const vollmacht = directiveOf(store.directives, p.id, 'vorsorgevollmacht');
    const pv = directiveOf(store.directives, p.id, 'patientenverfuegung');
    const docs = [vollmacht?.status === 'vorhanden' ? 'Vorsorgevollmacht' : '', pv?.status === 'vorhanden' ? 'Patientenverfügung' : ''].filter(Boolean);
    return h('div', { class: 'p-card' },
      h('div', { class: 'p-card-title' }, 'NOTFALLKARTE'),
      h('div', { class: 'p-card-name' }, p.fullName || p.name, p.birthDate ? ` · geb. ${formatDE(p.birthDate)}` : ''),
      p.bloodType ? h('div', null, `Blutgruppe: ${p.bloodType}`) : null,
      p.allergies ? h('div', null, `Allergien: ${p.allergies}`) : null,
      p.medication ? h('div', { class: 'p-card-small' }, `Medikamente: ${p.medication.replace(/\n/g, '; ')}`) : null,
      p.implants ? h('div', { class: 'p-card-small' }, `Implantate: ${p.implants}`) : null,
      first.filter((c) => !p.name || !c.title.startsWith(p.name)).map((c) => h('div', null, `Im Notfall: ${c.title} ${c.fields.phone ?? ''}`)),
      docs.length ? h('div', { class: 'p-card-small' }, `${docs.join(' und ')} vorhanden${vollmacht?.location ? ` – liegt: ${vollmacht.location}` : ''}`) : null);
  }));
}

/** Kurzfassung: das Wichtigste für Vertrauenspersonen auf höchstens zwei Seiten – ohne Nummern und Adressen. */
export function briefSheet(): HTMLElement {
  const b = brief({ persons: store.persons, entries: store.data?.entries ?? [], directives: store.directives });
  const more = (n: number, what: string) => (n ? note(`… und ${n} weitere ${what} – siehe ganzer Ordner.`) : null);
  const present = b.directives.filter((d) => d.status === 'vorhanden').length;
  const first = b.contacts.find((c) => c.role === 'Im Notfall zuerst anrufen');
  return sheet({ app: 'Notfallordner', title: 'Kurzfassung für den Ernstfall', subtitle: store.persons.map((p) => p.fullName || p.name).join(' & '), date: formatDE(today()) },
    facts([
      ['Zuerst anrufen', first ? `${first.name.replace(/ \(.*\)$/, '')} · ${first.phone}` : 'nicht erfasst', first ? '' : 'bad'],
      ['Vorsorgedokumente vorhanden', `${present} von ${b.directives.length}`, present === b.directives.length ? 'good' : ''],
      ['Ausführlich', 'ganzer Notfallordner'],
    ]),
    b.contacts.length ? block('Im Notfall anrufen', psTable(['Name', 'Rolle', 'Telefon'], b.contacts.map((c) => [c.name, c.role, el('span', { class: 'ps-nowrap' }, c.phone)]), []), more(b.moreContacts, 'Kontakte')) : null,
    b.health.length ? block('Notfallinformationen', columns(...b.health.map((h) => el('div', null,
      el('strong', null, h.person + (h.born ? ` · geb. ${formatDE(h.born)}` : '')), h.rows.length ? pairs(h.rows) : note('Keine Angaben erfasst.'))))) : null,
    b.directives.length ? block('Vorsorgedokumente', psTable(['Person', 'Dokument', 'Stand', 'Original liegt', 'Bevollmächtigt'],
      b.directives.map((d) => [d.person, d.label, el('span', { class: d.status === 'vorhanden' ? 'ps-good' : d.status === 'fehlt' || d.status === 'nicht erfasst' ? 'ps-bad' : '' },
        (d.status === 'nicht erfasst' ? 'nicht erfasst' : STATUS_LABEL[d.status]) + (d.date ? ` (${formatDE(d.date)})` : '')), d.location, d.agents]), [])) : null,
    b.documents.length ? block('Wo liegt was?', pairs(b.documents.map((d) => [d.title, d.where || '–'])), more(b.more.documents, 'Dokumente')) : null,
    columns(
      b.accounts.length ? block('Konten & Depots', psTable(['Konto', 'Vollmacht'], b.accounts.map((a) => [`${a.title}${a.type ? ` · ${a.type}` : ''} (${a.who})`, a.power || '–']), []), more(b.more.accounts, 'Konten')) : null,
      b.insurances.length ? block('Versicherungen & Renten', psTable(['Vertrag', 'Im Todesfall'], b.insurances.map((i) => [`${i.title}${i.type ? ` · ${i.type}` : ''} (${i.who})`,
        [i.afterDeath, i.beneficiary ? `für ${i.beneficiary}` : ''].filter(Boolean).join(', ') || '–']), []), more(b.more.insurances, 'Verträge')) : null),
    columns(
      b.contracts.length ? block('Verträge & Abos', psTable(['Vertrag', 'Im Todesfall'], b.contracts.map((c) => [`${c.title}${c.type ? ` · ${c.type}` : ''}`, c.afterDeath || '–']), []), more(b.more.contracts, 'Verträge')) : null,
      b.digital.length ? block('Digitaler Nachlass', psTable(['Konto', 'Wunsch', 'Zugang'], b.digital.map((x) => [`${x.title} (${x.who})`, x.wish || '–', x.access || '–']), []), more(b.more.digital, 'Konten')) : null),
    b.wishes.length ? block('Persönliche Wünsche', pairs(b.wishes.map((w) => [w.person, [w.burial, w.place].filter(Boolean).join(', ')]))) : null,
    note('Bewusst ohne Konto-, Vertrags-, Steuer- und Versichertennummern. Alles Weitere steht im ganzen Ordner. Erstellt mit der App „Notfallordner“ – keine Rechtsberatung.'));
}

function printNow(content: HTMLElement) {
  document.querySelectorAll('.print-root').forEach((e) => e.remove());
  const root = h('div', { class: 'print-root' }, content);
  document.body.append(root);
  document.body.classList.add('printing');
  const cleanup = () => { document.body.classList.remove('printing'); root.remove(); externalUI.since = 0; };
  window.addEventListener('afterprint', cleanup, { once: true });
  externalUI.since = Date.now();
  window.print();
  // Manche Browser melden „afterprint“ nicht – dann nach einer Weile aufräumen
  setTimeout(() => { if (document.body.classList.contains('printing')) cleanup(); }, 60_000);
}

export const printPage = (): Page => ({
  id: 'print', title: 'Ausdrucken',
  render() {
    return h('div', { class: 'page stack' },
      card(h('div', { class: 'card-title' }, 'Papierfassung für den echten Ordner'),
        h('p', { class: 'sub' }, 'Falls ihr beide nicht erreichbar seid, braucht eine Vertrauensperson den Ordner auf Papier. Ausdrucken, mit den Originalen (Vollmacht, Patientenverfügung) in einen Ordner legen und der Vertrauensperson sagen, wo er steht.'),
        h('p', { class: 'caption' }, 'Im Druckdialog lässt sich auch ein PDF erstellen (Teilen → „In Dateien sichern“). Ein PDF ist nicht verschlüsselt – nicht in Cloud oder E-Mail ablegen.')),
      h('button', { class: 'primary', onclick: () => printSheet(briefSheet(), { onOpen: () => { externalUI.since = Date.now(); }, onClose: () => { externalUI.since = 0; } }) }, icon('printer'), ' Kurzfassung drucken (2 Seiten)'),
      h('button', { class: 'secondary', onclick: () => printNow(printDocument()) }, icon('printer'), ' Ganzen Ordner drucken'),
      h('button', { class: 'secondary', onclick: () => printNow(walletCards()) }, icon('card'), ' Notfallkarten drucken'),
      h('details', { class: 'disclosure-group' }, h('summary', null, 'Vorschau der Kurzfassung'), h('div', { class: 'group-body' }, preview(briefSheet()))),
      h('p', { class: 'caption pad' }, 'Kurzfassung: das Wichtigste für eine Vertrauensperson – wen anrufen, Notfallinformationen, wo die Vorsorgedokumente liegen, was mit Konten und Verträgen geschehen soll. Ohne Konto- und Vertragsnummern.'),
      h('p', { class: 'caption pad' }, 'Notfallkarte: Scheckkartengröße zum Ausschneiden – für das Portemonnaie, mit Blutgruppe, Allergien, Medikamenten und Notfallkontakt. Vorschau:'),
      h('div', { class: 'print-preview' }, walletCards()),
      h('details', { class: 'disclosure-group' }, h('summary', null, 'Vorschau des ganzen Ordners'), h('div', { class: 'group-body print-preview' }, printDocument())));
  },
});
