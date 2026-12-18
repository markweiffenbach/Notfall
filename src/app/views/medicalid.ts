// Notfallpass auf dem iPhone: Angaben je Feld zum Kopieren, Anleitung, Stand seit dem letzten Eintragen.
import { formatDE } from '../../core/dates';
import { MedContact, MedicalId, PassState, checkIdFor, fingerprint, medicalId, passState, vcard } from '../../core/medicalid';
import type { Check, Person } from '../../core/model';
import { h, icon } from '../dom';
import { message, store } from '../store';
import { Page, card, flash, navRow, navigate, section, shareFile, today } from '../ui';
import { personForm } from './folder';

export function medicalIdOf(p: Person): { m: MedicalId; s: PassState } {
  const m = medicalId(p, store.persons, store.entries, store.directives);
  return { m, s: passState(m, store.checks.find((c) => c.id === checkIdFor(p.id))) };
}

async function copy(text: string) {
  try { await navigator.clipboard.writeText(text); }
  catch {
    const ta = h('textarea', { style: 'position:fixed;opacity:0' }, text) as HTMLTextAreaElement;
    document.body.append(ta); ta.select(); document.execCommand('copy'); ta.remove();
  }
  flash('Kopiert');
}

const copyButton = (text: string, label: string) =>
  h('button', { class: 'pill', 'aria-label': `${label} kopieren`, onclick: () => { void copy(text); } }, icon('text', 'icon tiny'), ' Kopieren');

function saveContact(c: MedContact) {
  const file = new File([vcard(c)], `${c.name}.vcf`, { type: 'text/vcard' });
  void shareFile(file, c.name).catch((e) => alert('Kontakt konnte nicht geteilt werden: ' + message(e)));
}

function stateBanner(s: PassState): HTMLElement {
  if (s.state === 'current') return h('div', { class: 'banner ok' }, icon('check', 'icon big'),
    h('div', null, h('div', { class: 'strong' }, 'Notfallpass ist aktuell'), h('p', { class: 'sub' }, s.date ? `Eingetragen am ${formatDE(s.date)}. Seitdem hat sich nichts geändert.` : 'Seit dem Eintragen hat sich nichts geändert.')));
  if (s.state === 'changed') return h('div', { class: 'banner warn' }, icon('warn', 'icon big'),
    h('div', null, h('div', { class: 'strong' }, 'Im Notfallpass nachtragen'), h('p', { class: 'sub' }, `Seit dem Eintragen${s.date ? ` am ${formatDE(s.date)}` : ''} geändert: ${s.changed.join(', ')}.`)));
  return h('div', { class: 'banner warn' }, icon('heart', 'icon big'),
    h('div', null, h('div', { class: 'strong' }, 'Noch nicht eingetragen'), h('p', { class: 'sub' }, 'Der Notfallpass zeigt Rettungskräften die wichtigsten Angaben auf dem Sperrbildschirm – ohne Code.')));
}

export function medicalIdPage(personId: string): Page {
  return {
    id: 'notfallpass:' + personId,
    get title() { return `Notfallpass ${store.person(personId)?.name ?? ''}`.trim(); },
    render() {
      const p = store.person(personId);
      if (!p) return h('div', { class: 'page' }, h('p', { class: 'caption' }, 'Diese Person gibt es nicht mehr.'));
      const { m, s } = medicalIdOf(p);
      const mark = async () => {
        await store.upsert<Check>('checks', { id: checkIdFor(p.id), done: true, date: today(), ref: fingerprint(m) });
        flash('Als eingetragen markiert');
      };
      return h('div', { class: 'page stack' },
        stateBanner(s),
        m.missing.length ? card(h('div', { class: 'row' }, icon('warn', 'icon orange'), h('span', { class: 'small' }, `Im Ordner fehlt noch: ${m.missing.join(', ')}.`)),
          h('button', { class: 'row link', onclick: () => navigate(personForm(p)) }, icon('edit', 'icon accent'), ' Angaben ergänzen')) : null,
        card(h('div', { class: 'card-title' }, `So kommt es in den Notfallpass (auf dem iPhone von ${p.name})`),
          h('ol', { class: 'steps' },
            h('li', null, 'Die Health-App öffnen, oben rechts auf das Profilbild tippen, dann „Notfallpass“ und „Bearbeiten“. Alternativ: Einstellungen → Health → Notfallpass.'),
            h('li', null, 'Die Angaben unten einzeln mit „Kopieren“ übernehmen und im passenden Feld einfügen.'),
            h('li', null, 'Notfallkontakte hinzufügen. Der Notfallpass nimmt nur Kontakte aus der Kontakte-App – fehlt jemand, unten „Als Kontakt sichern“.'),
            h('li', null, 'Die Schalter für die Anzeige im Sperrbildschirm und das Teilen beim Notruf einschalten, dann „Fertig“.'),
            h('li', null, 'Hier „Im Notfallpass eingetragen“ antippen. Ändert sich später etwas im Ordner, zeigt die App, was nachzutragen ist.'))),
        section('Angaben für den Notfallpass', ...m.fields.map((f) => h('div', { class: 'row column' },
          h('div', { class: 'kv-line' }, h('span', { class: 'row-title' }, f.label), f.value ? copyButton(f.value, f.label) : null),
          f.value ? h('span', { class: 'prose-text' }, f.value) : h('span', { class: 'caption' }, '– im Ordner nichts eingetragen'),
          h('span', { class: 'caption' }, f.hint)))),
        section('Notfallkontakte', ...(m.contacts.length ? m.contacts.map((c) => h('div', { class: 'row column' },
          h('div', { class: 'kv-line' }, h('span', { class: 'row-title' }, c.name), h('span', { class: 'caption' }, c.relation)),
          h('div', { class: 'kv-line' }, h('a', { class: 'link', href: 'tel:' + c.phone.replace(/[^\d+]/g, '') }, c.phone),
            h('span', null, copyButton(c.phone, 'Nummer'), ' ', h('button', { class: 'pill', onclick: () => saveContact(c) }, icon('people', 'icon tiny'), ' Als Kontakt sichern')))))
          : [h('div', { class: 'row caption' }, 'Noch keine Notfallkontakte: Telefonnummer der anderen Person eintragen oder unter Kontakte jemanden als „Im Notfall zuerst anrufen“ markieren.')])),
        h('button', { class: 'primary', onclick: () => { void mark(); } }, icon('check'), s.state === 'current' ? ' Erneut als eingetragen markieren' : ' Im Notfallpass eingetragen'),
        h('p', { class: 'caption pad' }, 'Der Notfallpass ist auf dem Sperrbildschirm ohne Code lesbar. Darum stehen hier keine Versicherten-, Steuer- oder Kontonummern und keine Adresse. Die App kann den Notfallpass nicht selbst ausfüllen – das geht nur von Hand in der Health-App.'));
    },
  };
}

/** Zeile je Person für Ernstfall und Personenseite. */
export function medicalIdRow(p: Person): HTMLElement {
  const { s } = medicalIdOf(p);
  const sub = s.state === 'current' ? `aktuell${s.date ? ` (eingetragen am ${formatDE(s.date)})` : ''}` : s.state === 'changed' ? `nachtragen: ${s.changed.join(', ')}` : 'noch nicht eingetragen';
  return navRow([icon('heart', `icon ${s.state === 'current' ? 'accent' : 'orange'}`), h('div', { class: 'grow' }, h('div', { class: 'row-title' }, `Notfallpass ${p.name}`), h('div', { class: 'caption' }, sub))],
    () => navigate(medicalIdPage(p.id)));
}
