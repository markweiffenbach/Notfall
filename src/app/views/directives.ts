// Reiter „Vorsorge“: Vorsorgevollmacht, Patientenverfügung, Testament & Co. je Person.
import { DIRECTIVES, DirectiveType, STATUS_LABEL, directiveType } from '../../core/catalog';
import { formatDE } from '../../core/dates';
import type { Directive, DirectiveStatus } from '../../core/model';
import { directiveLevel, directiveOf } from '../../core/summary';
import { h, icon } from '../dom';
import { store } from '../store';
import { Page, back, badge, card, dateInput, empty, field, flash, navRow, navigate, refresh, row, section, selectInput, textArea, textInput, today } from '../ui';

export const directivesPage = (): Page => ({
  id: 'directives', title: 'Vorsorge', large: true,
  render() {
    const persons = store.persons;
    if (!persons.length) return h('div', { class: 'page' }, empty('Bitte zuerst unter „Ordner“ eine Person anlegen.'));
    const t = today();
    return h('div', { class: 'page stack' },
      h('p', { class: 'caption pad' }, 'Die wichtigsten Dokumente für den Fall, dass ihr selbst nicht mehr entscheiden könnt – und für den Todesfall. Hier steht, ob es sie gibt, wo die Originale liegen und wer bevollmächtigt ist.'),
      ...persons.map((p) => section(p.name, ...DIRECTIVES.map((type) => {
        const d = directiveOf(store.directives, p.id, type.id);
        const st = directiveLevel(d, type.reviewYears, t);
        return navRow([icon('doc', 'icon accent'), h('div', { class: 'grow' }, h('div', { class: 'row-title' }, type.label, type.core ? null : h('span', { class: 'caption' }, ' · optional')),
          h('div', { class: 'caption' }, d?.location ? `Liegt: ${d.location}` : type.core ? 'wichtig' : 'empfohlen')),
        badge(st.level, st.level === 'warn' ? 'prüfen' : undefined)], () => navigate(directivePage(p.id, type.id)));
      }))),
      card(h('div', { class: 'card-title' }, icon('info', 'icon tiny'), ' Vorlagen'),
        h('p', { class: 'sub' }, 'Kostenlose Formulare für Vorsorgevollmacht, Betreuungs- und Patientenverfügung gibt es beim Bundesministerium der Justiz (Broschüre „Betreuungsrecht“ und „Patientenverfügung“). Für Testament und Immobilien lohnt sich eine notarielle Beratung.')));
  },
});

export function directivePage(personId: string, typeId: string): Page {
  const type = directiveType(typeId)!;
  return {
    id: `directive:${personId}:${typeId}`, title: type.label,
    render() {
      const p = store.person(personId);
      if (!p) return h('div', { class: 'page' }, h('p', { class: 'caption' }, 'Diese Person gibt es nicht mehr.'));
      const d = directiveOf(store.directives, personId, typeId);
      const st = directiveLevel(d, type.reviewYears, today());
      return h('div', { class: 'page stack' },
        card(h('div', { class: 'hero-value' }, badge(st.level, st.text)), h('div', { class: 'headline' }, `${type.label} – ${p.name}`)),
        d ? section('Angaben',
          row('Stand', STATUS_LABEL[d.status]),
          d.date ? row('Erstellt / unterschrieben', formatDE(d.date)) : null,
          d.location ? row('Original liegt', d.location) : null,
          d.agents && type.agentsLabel ? row(type.agentsLabel, d.agents) : null,
          type.register ? row('Registriert', d.registered ? 'ja' : 'nein') : null,
          d.note ? h('div', { class: 'row column' }, h('span', { class: 'caption' }, 'Notiz'), h('span', { class: 'prose-text' }, d.note)) : null) : null,
        h('button', { class: d ? 'secondary' : 'primary', onclick: () => navigate(directiveForm(personId, type, d)) }, icon('edit'), d ? ' Bearbeiten' : ' Eintragen'),
        card(h('div', { class: 'card-title' }, icon('info', 'icon tiny'), ' Gut zu wissen'), h('p', { class: 'sub' }, type.hint),
          type.register ? h('p', { class: 'caption' }, `Registrierung: ${type.register}`) : null,
          type.reviewYears ? h('p', { class: 'caption' }, `Empfehlung: alle ${type.reviewYears === 2 ? '1–2' : type.reviewYears} Jahre überprüfen.`) : null));
    },
  };
}

function directiveForm(personId: string, type: DirectiveType, existing?: Directive): Page {
  const d: Partial<Directive> = existing ? { ...existing } : { personId, typeId: type.id, status: 'vorhanden' };
  return {
    id: 'directive-form', title: type.label,
    render() {
      return h('div', { class: 'page stack' },
        card(h('div', { class: 'form' },
          field('Stand', selectInput(Object.entries(STATUS_LABEL).map(([value, label]) => ({ value, label })), d.status, (v) => { d.status = v as DirectiveStatus; refresh(); })),
          d.status === 'vorhanden' || d.status === 'in-arbeit' ? [
            field('Erstellt bzw. zuletzt unterschrieben', dateInput(d.date, (v) => { d.date = v; })),
            field('Original liegt', textInput(d.location, (v) => { d.location = v; }, { placeholder: 'z. B. Ordner „Vorsorge“ im Arbeitszimmer, Kopie beim Hausarzt' })),
            type.agentsLabel ? field(type.agentsLabel, textInput(d.agents, (v) => { d.agents = v; }, { placeholder: 'Namen' })) : null,
            type.register ? h('label', { class: 'row plain toggle-row' }, h('span', { class: 'grow' }, `Eingetragen: ${type.register}`),
              h('input', { type: 'checkbox', class: 'toggle', checked: !!d.registered, onchange: (e: Event) => { d.registered = (e.target as HTMLInputElement).checked; } })) : null,
          ] : null,
          field('Notiz (optional)', textArea(d.note, (v) => { d.note = v; }, { placeholder: 'z. B. Termin beim Notar, offene Fragen' })))),
        h('button', { class: 'primary', onclick: save }, 'Speichern'));
    },
  };
  async function save() {
    const keep = d.status === 'vorhanden' || d.status === 'in-arbeit';
    await store.upsert<Directive>('directives', {
      id: d.id ?? `${personId}:${type.id}`, personId, typeId: type.id, status: d.status ?? 'vorhanden',
      date: keep ? d.date : undefined, location: keep ? d.location?.trim() || undefined : undefined, agents: keep ? d.agents?.trim() || undefined : undefined,
      registered: keep ? !!d.registered : undefined, note: d.note?.trim() || undefined,
    });
    flash('Gespeichert');
    back();
  }
}
