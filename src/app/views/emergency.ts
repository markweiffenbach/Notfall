// Reiter „Ernstfall“: Checklisten mit den passenden Daten aus dem Ordner (Telefonnummern, Aufbewahrungsorte, Verträge).
import { DIRECTIVES, section as sectionDef } from '../../core/catalog';
import { CHECKLISTS, ChecklistItem, ItemLink, checkId, checklist } from '../../core/checklists';
import { formatDE } from '../../core/dates';
import type { Check, Entry } from '../../core/model';
import { directiveOf } from '../../core/summary';
import { h, icon } from '../dom';
import { store } from '../store';
import { Page, card, navRow, navigate, section, today } from '../ui';
import { directivePage } from './directives';
import { entryPage, personPage, sectionPage } from './folder';
import { medicalIdRow } from './medicalid';

export const emergencyPage = (): Page => ({
  id: 'emergency', title: 'Ernstfall', large: true,
  render() {
    const first = store.sectionEntries('kontakte').filter((e) => e.fields.role === 'Im Notfall zuerst anrufen');
    return h('div', { class: 'page stack' },
      h('div', { class: 'banner bad' }, icon('alert', 'icon big'), h('div', null, h('div', { class: 'strong' }, 'Notruf 112'),
        h('p', { class: 'sub' }, 'Ärztlicher Bereitschaftsdienst 116 117 · Giftnotruf: Giftinformationszentrum des Bundeslands'))),
      first.length ? section('Zuerst anrufen', ...first.map(callRow)) : null,
      section('Notfallpass auf dem iPhone', ...store.persons.map(medicalIdRow),
        h('div', { class: 'row caption' }, 'Rettungskräfte sehen den Notfallpass auf dem Sperrbildschirm. Die App stellt die Angaben aus dem Ordner dafür zusammen.')),
      section('Checklisten', ...CHECKLISTS.map((c) => {
        const all = c.phases.flatMap((p) => p.items);
        const done = all.filter((i) => store.isChecked(checkId(c.id, i.id))).length;
        return navRow([icon(c.icon, 'icon accent'), h('div', { class: 'grow' }, h('div', { class: 'row-title' }, c.title), h('div', { class: 'caption' }, done ? `${done} von ${all.length} erledigt` : c.subtitle))],
          () => navigate(checklistPage(c.id)));
      })),
      h('p', { class: 'caption pad' }, 'Die Checklisten zeigen bei jedem Schritt die passenden Angaben aus eurem Ordner. Abgehakte Punkte werden beim Austausch auch auf das andere iPhone übertragen. Keine Rechtsberatung – Stand Dezember 2026.'));
  },
});

function callRow(e: Entry): HTMLElement {
  const phone = e.fields.phone;
  return h('div', { class: 'row' }, icon('phone', 'icon accent'),
    h('div', { class: 'grow' }, h('div', { class: 'row-title' }, e.title), e.fields.relation ? h('div', { class: 'caption' }, e.fields.relation) : null),
    phone ? h('a', { class: 'pill call', href: 'tel:' + phone.replace(/[^\d+]/g, '') }, icon('phone', 'icon tiny'), ' ', phone) : h('span', { class: 'caption' }, 'keine Nummer'));
}

export function checklistPage(id: string): Page {
  const list = checklist(id)!;
  return {
    id: 'checklist:' + id, title: list.title,
    render() {
      const all = list.phases.flatMap((p) => p.items);
      const done = all.filter((i) => store.isChecked(checkId(id, i.id))).length;
      return h('div', { class: 'page stack' },
        h('p', { class: 'caption pad' }, list.subtitle),
        ...list.phases.map((phase) => section(phase.title, ...phase.items.map((item) => itemView(id, item)))),
        done ? h('button', { class: 'text-button', onclick: () => { if (confirm('Alle Haken dieser Checkliste entfernen?')) void store.resetChecklist(id); } }, 'Haken zurücksetzen') : null);
    },
  };
}

function itemView(listId: string, item: ChecklistItem): HTMLElement {
  const cid = checkId(listId, item.id);
  const checked = store.isChecked(cid);
  const c = store.checks.find((x) => x.id === cid);
  return h('div', { class: `check-item ${checked ? 'done' : ''}` },
    h('label', { class: 'check-head' },
      h('input', { type: 'checkbox', class: 'toggle', checked, onchange: (e: Event) => {
        const on = (e.target as HTMLInputElement).checked;
        void store.upsert<Check>('checks', { id: cid, done: on, date: on ? today() : undefined });
      } }),
      h('div', { class: 'grow' }, h('div', { class: 'row-title' }, item.title), checked && c?.date ? h('div', { class: 'caption' }, `erledigt am ${formatDE(c.date)}`) : null)),
    item.detail ? h('p', { class: 'caption check-detail' }, item.detail) : null,
    item.link ? linked(item.link) : null);
}

/** Passende Angaben aus dem Ordner direkt beim Checklisten-Punkt. */
function linked(link: ItemLink): HTMLElement | null {
  const box = (...kids: (HTMLElement | null)[]) => h('div', { class: 'check-links' }, ...kids);
  if (link.kind === 'contacts') {
    const list = store.sectionEntries('kontakte').filter((e) => !link.role || e.fields.role === link.role);
    return list.length ? box(...list.map(callRow)) : box(h('div', { class: 'row caption' }, 'Noch keine Kontakte für den Notfall eingetragen.'));
  }
  if (link.kind === 'person') {
    return box(...store.persons.map((p) => navRow([icon('person', 'icon accent'), h('div', { class: 'grow' }, h('div', { class: 'row-title' }, `Notfallinfos ${p.name}`),
      h('div', { class: 'caption' }, [p.medication ? 'Medikamente' : '', p.allergies ? 'Allergien' : '', p.doctor ? `Hausarzt: ${p.doctor}` : ''].filter(Boolean).join(' · ') || 'noch keine Angaben'))],
    () => navigate(personPage(p.id)))));
  }
  if (link.kind === 'directives') {
    const rows: HTMLElement[] = [];
    for (const p of store.persons) {
      for (const typeId of link.types) {
        const type = DIRECTIVES.find((t) => t.id === typeId)!;
        const d = directiveOf(store.directives, p.id, typeId);
        const text = !d || d.status === 'fehlt' ? 'nicht vorhanden' : d.status === 'nicht-noetig' ? 'nicht nötig' : d.status === 'in-arbeit' ? 'in Arbeit' : d.location ? `liegt: ${d.location}` : 'vorhanden, Ort nicht eingetragen';
        rows.push(navRow([icon('doc', 'icon accent'), h('div', { class: 'grow' }, h('div', { class: 'row-title' }, `${type.label} ${p.name}`), h('div', { class: 'caption' }, text))],
          () => navigate(directivePage(p.id, typeId))));
      }
    }
    return box(...rows);
  }
  if (link.kind === 'wishes') {
    const list = store.sectionEntries('wuensche');
    if (!list.length) return box(h('div', { class: 'row caption' }, 'Keine Wünsche eingetragen.'));
    return box(...list.map((e) => navRow([icon('flower', 'icon accent'), h('div', { class: 'grow' }, h('div', { class: 'row-title' }, `Wünsche ${store.person(e.personId)?.name ?? ''}`),
      h('div', { class: 'caption' }, [e.fields.burial, e.fields.place].filter(Boolean).join(' · ') || e.title))], () => navigate(entryPage(e.id)))));
  }
  const s = sectionDef(link.section)!;
  const filter = (e: Entry) => (!link.afterDeath || e.fields.afterDeath === link.afterDeath) && (!link.type || link.type.includes(e.fields.type));
  const list = store.sectionEntries(link.section).filter(filter);
  if (!list.length) return null;
  const shown = list.slice(0, 4);
  return box(...shown.map((e) => navRow([icon(s.icon, 'icon accent'), h('div', { class: 'grow' }, h('div', { class: 'row-title' }, e.title),
    h('div', { class: 'caption' }, [e.fields.type, e.fields.number, e.fields.afterDeath, e.fields.where].filter(Boolean).join(' · ')))], () => navigate(entryPage(e.id)))),
  list.length > shown.length ? h('button', { class: 'row link', onclick: () => navigate(sectionPage(link.section, filter, s.short)) }, `Alle ${list.length} anzeigen`) : null);
}

export const emergencyCard = () => card(h('div', { class: 'card-title' }, 'Im Ernstfall'), ...CHECKLISTS.map((c) => h('button', { class: 'pill', onclick: () => navigate(checklistPage(c.id)) }, c.title)));
