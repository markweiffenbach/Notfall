// Kurzfassung des Ordners für Vertrauenspersonen: das Wichtigste auf höchstens zwei DIN-A4-Seiten.
// Bewusst ohne Konto-, Versicherungs-, Steuer- und Rentennummern und ohne Adressen.
import { DIRECTIVES } from './catalog';
import type { Directive, Entry, Person } from './model';
import { directiveOf } from './summary';

export const BRIEF_MAX = { contacts: 10, documents: 8, accounts: 8, insurances: 8, contracts: 6, digital: 6 };

export interface BriefInput { persons: Person[]; entries: Entry[]; directives: Directive[] }

export interface Brief {
  contacts: { name: string; role: string; phone: string }[];
  moreContacts: number;
  health: { person: string; born?: string; rows: [string, string][] }[];
  directives: { person: string; label: string; status: Directive['status'] | 'nicht erfasst'; date?: string; location: string; agents: string }[];
  documents: { title: string; where: string }[];
  accounts: { title: string; type: string; power: string; who: string }[];
  insurances: { title: string; type: string; afterDeath: string; beneficiary: string; where: string; who: string }[];
  contracts: { title: string; type: string; afterDeath: string; contact: string }[];
  digital: { title: string; wish: string; access: string; who: string }[];
  wishes: { person: string; burial: string; place: string }[];
  more: Record<'documents' | 'accounts' | 'insurances' | 'contracts' | 'digital', number>;
}

const FIRST = 'Im Notfall zuerst anrufen';
const RANK = [FIRST, 'Familie', 'Bevollmächtigte Person', 'Hausarzt / Hausärztin', 'Facharzt / Fachärztin', 'Freunde / Nachbarn', 'Notar / Notarin',
  'Rechtsanwalt / Rechtsanwältin', 'Pflegedienst', 'Bestatter', 'Bankberatung', 'Versicherungsmakler', 'Steuerberatung', 'Arbeitgeber', 'Sonstige'];
const rank = (r?: string) => { const i = RANK.indexOf(r ?? ''); return i < 0 ? RANK.length : i; };
const oneLine = (s?: string) => (s ?? '').replace(/\s*\n\s*/g, '; ').trim();

export function brief(d: BriefInput): Brief {
  const persons = d.persons.filter((p) => !p.deleted);
  const entries = d.entries.filter((e) => !e.deleted);
  const of = (section: string) => entries.filter((e) => e.section === section);
  const who = (id?: string) => (id ? persons.find((p) => p.id === id)?.name ?? '' : 'gemeinsam');
  const cap = <T>(list: T[], max: number): [T[], number] => [list.slice(0, max), Math.max(0, list.length - max)];

  // Kontakte: zuerst die Notfallkontakte, dann die Personen selbst, dann nach Rolle
  const contactList = [
    ...of('kontakte').filter((e) => e.fields.phone || e.fields.phone2)
      .map((e) => ({ name: e.title + (e.fields.relation ? ` (${e.fields.relation})` : ''), role: e.fields.role ?? '', phone: [e.fields.phone, e.fields.phone2].filter(Boolean).join(', '), r: rank(e.fields.role) })),
    ...persons.filter((p) => p.phone).map((p) => ({ name: p.fullName || p.name, role: 'Person im Ordner', phone: p.phone!, r: 0.5 })),
  ].sort((a, b) => a.r - b.r);
  const [contacts, moreContacts] = cap(contactList.map(({ r: _r, ...c }) => c), BRIEF_MAX.contacts);

  const health = persons.map((p) => ({
    person: p.fullName || p.name,
    born: p.birthDate,
    rows: ([
      ['Blutgruppe', p.bloodType], ['Allergien', oneLine(p.allergies)], ['Vorerkrankungen', oneLine(p.conditions)], ['Medikamente', oneLine(p.medication)],
      ['Implantate', oneLine(p.implants)], ['Hausarzt', [p.doctor, p.doctorPhone].filter(Boolean).join(', ')], ['Krankenkasse', p.healthInsurer],
    ] as [string, string | undefined][]).filter((x): x is [string, string] => !!x[1]?.trim()),
  }));

  const directives = persons.flatMap((p) => DIRECTIVES.flatMap((t) => {
    const x = directiveOf(d.directives, p.id, t.id);
    if (!x && !t.core) return [];
    if (x?.status === 'nicht-noetig') return [];
    return [{ person: p.name, label: t.label, status: x?.status ?? ('nicht erfasst' as const), date: x?.date, location: x?.location ?? '', agents: oneLine(x?.agents) }];
  }));

  const [documents, moreDocuments] = cap(of('dokumente').map((e) => ({ title: e.title, where: e.fields.where ?? '' })), BRIEF_MAX.documents);
  const [accounts, moreAccounts] = cap(of('konten').map((e) => ({ title: e.title, type: e.fields.type ?? '', power: e.fields.power ?? '', who: who(e.personId) })), BRIEF_MAX.accounts);
  const [insurances, moreInsurances] = cap(of('versicherungen')
    .sort((a, b) => Number(!!b.fields.beneficiary || /melden|auszahl/i.test(b.fields.afterDeath ?? '')) - Number(!!a.fields.beneficiary || /melden|auszahl/i.test(a.fields.afterDeath ?? '')))
    .map((e) => ({ title: e.title, type: e.fields.type ?? '', afterDeath: e.fields.afterDeath ?? '', beneficiary: e.fields.beneficiary ?? '', where: e.fields.where ?? '', who: who(e.personId) })), BRIEF_MAX.insurances);
  const [contracts, moreContracts] = cap(of('vertraege').map((e) => ({ title: e.title, type: e.fields.type ?? '', afterDeath: e.fields.afterDeath ?? '', contact: e.fields.contact ?? '' })), BRIEF_MAX.contracts);
  const [digital, moreDigital] = cap(of('digital').map((e) => ({ title: e.title, wish: e.fields.wish ?? '', access: e.fields.access ?? '', who: who(e.personId) })), BRIEF_MAX.digital);
  const wishes = of('wuensche').filter((e) => e.fields.burial || e.fields.place)
    .map((e) => ({ person: who(e.personId), burial: e.fields.burial ?? '', place: e.fields.place ?? '' }));

  return { contacts, moreContacts, health, directives, documents, accounts, insurances, contracts, digital, wishes,
    more: { documents: moreDocuments, accounts: moreAccounts, insurances: moreInsurances, contracts: moreContracts, digital: moreDigital } };
}
