// Reiter „Übersicht“: Ernstfall-Zugang, wie vollständig der Ordner ist, Überprüfung, Ausdruck.
import { formatDE } from '../../core/dates';
import type { Check, Person } from '../../core/model';
import { Item, REVIEW_ID, overallLevel, personItems, progress, reviewDue, sharedItems } from '../../core/summary';
import { h, icon } from '../dom';
import { store } from '../store';
import { Page, badge, card, dot, flash, navRow, navigate, section, switchTab, today } from '../ui';
import { exchangePage, personsSetupPage } from './data';
import { excelPage } from './excel';
import { emergencyCard } from './emergency';
import { personPage, sectionPage } from './folder';
import { printPage } from './print';
import { medicalIdOf, medicalIdPage } from './medicalid';
import { passItem } from '../../core/medicalid';
import { device } from '../../shared/device';

export const overviewPage = (): Page => ({
  id: 'overview', title: 'Notfallordner', large: true,
  render() {
    if (!store.persons.length) return welcome();
    const t = today();
    const shared = sharedItems(store.entries);
    const review = reviewDue(store.checks, t);
    return h('div', { class: 'page stack' },
      backupBanner(),
      emergencyCard(),
      ...store.persons.map((p) => {
        const items = allItems(p, t);
        const pr = progress(items);
        return section(p.name, ...items.map((i) => itemRow(i, () => i.id === 'person' ? navigate(personPage(p.id)) : i.id === 'directives' ? switchTab('directives') : i.id === 'notfallpass' ? navigate(medicalIdPage(p.id)) : navigate(sectionPage('wuensche')))),
          h('div', { class: 'row caption' }, `${pr.done} von ${pr.total} Punkten vollständig`));
      }),
      section('Gemeinsam', ...shared.map((i) => itemRow(i, () => navigate(sectionPage(i.id))))),
      overallLevel(shared) === 'ok' && store.persons.every((p) => overallLevel(allItems(p, t)) === 'ok')
        ? h('div', { class: 'banner ok' }, icon('checkCircle', 'icon big'), h('div', { class: 'strong' }, 'Der Ordner ist vollständig')) : null,
      card(h('div', { class: 'card-title' }, icon('calendar', 'icon tiny'), ' Einmal im Jahr überprüfen'),
        h('p', { class: 'sub' }, review.date ? `Zuletzt überprüft am ${formatDE(review.date)}.` : 'Noch nie als überprüft markiert.'),
        review.due ? h('p', { class: 'sub warn-text' }, 'Bitte Konten, Verträge, Kontakte und Vorsorgedokumente durchsehen.') : null,
        h('button', { class: 'secondary', onclick: async () => { await store.upsert<Check>('checks', { id: REVIEW_ID, done: true, date: today() }); flash('Als überprüft markiert'); } }, icon('check'), ' Heute überprüft')),
      navRowCard('printer', 'Ausdrucken & Notfallkarte', 'Papierfassung für den echten Ordner', () => navigate(printPage())));
  },
});

const allItems = (p: Person, t: string): Item[] => [...personItems(p, store.entries, store.directives, t), passItem(medicalIdOf(p).s)];

function itemRow(i: Item, onclick: () => void): HTMLElement {
  return navRow([dot(i.level), h('div', { class: 'grow' }, h('div', { class: 'row-title' }, i.label), h('div', { class: 'caption' }, i.detail)),
    i.level === 'ok' ? null : badge(i.level === 'bad' ? 'bad' : 'warn', i.level === 'bad' ? 'fehlt' : 'ergänzen')], onclick);
}

const navRowCard = (iconName: string, title: string, sub: string, onclick: () => void) =>
  section(null, navRow([icon(iconName, 'icon accent'), h('div', { class: 'grow' }, h('div', { class: 'row-title' }, title), h('div', { class: 'caption' }, sub))], onclick));

function welcome(): HTMLElement {
  return h('div', { class: 'page stack' },
    card(h('div', { class: 'lock-hero' }, icon('shield', 'icon hero')),
      h('h2', { class: 'center' }, 'Willkommen'),
      h('p', { class: 'sub center' }, 'Der Notfallordner beantwortet die Frage: „Was muss der andere wissen, wenn mir etwas passiert?“ – Vollmachten, Kontakte, Konten, Versicherungen, Verträge, digitaler Nachlass, Wünsche und Checklisten für den Ernstfall.')),
    h('button', { class: 'primary', onclick: () => navigate(personsSetupPage()) }, icon('people'), ' Personen anlegen'),
    h('button', { class: 'secondary', onclick: () => navigate(excelPage()) }, icon('download'), ' Aus Excel-Datei übernehmen'),
    h('button', { class: 'secondary', onclick: () => navigate(exchangePage()) }, icon('sync'), ' Daten vom anderen iPhone übernehmen'),
    h('p', { class: 'caption pad' }, 'Tipp: Nicht alles auf einmal. Am wichtigsten sind die Notfallinfos, die Kontakte für den Notfall und die Vorsorgedokumente.'));
}


/** Erinnerung an die Sicherung: Ohne Sicherung wären die Daten beim Löschen der App oder Verlust des iPhones weg. */
function backupBanner(): HTMLElement | null {
  if (!store.backupDue()) return null;
  const days = store.daysSinceBackup();
  return h('button', { class: 'banner warn backup-banner', onclick: () => navigate(exchangePage()) }, icon('archive', 'icon big'),
    h('div', { class: 'grow' }, h('div', { class: 'strong' }, days === null ? 'Noch keine Sicherung' : `Letzte Sicherung vor ${days} Tagen`),
      h('p', { class: 'sub' }, `Die Daten liegen nur auf ${device.diesem}. Jetzt eine verschlüsselte Sicherung per AirDrop ans andere iPhone senden oder in „Dateien“ sichern.`)),
    icon('back', 'icon chevron'));
}
