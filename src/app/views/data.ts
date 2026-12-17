// Reiter „Daten“: Personen, Austausch zwischen den iPhones, Ausdruck, Datenschutz, Hinweise, Löschen.
import { formatDE, isValidISO, todayISO } from '../../core/dates';
import type { Person } from '../../core/model';
import { h, icon } from '../dom';
import { DEFAULT_BACKUP_DAYS, message, store } from '../store';
import { excelPage } from './excel';
import { VaultError, platformAuthenticatorAvailable } from '../../shared/vault';
import {
  Page, back, card, field, navRow, navigate, pickFile, refresh, row, section, selectInput, shareFile, textInput,
} from '../ui';
import { personForm, personPage } from './folder';
import { printPage } from './print';
import { isPersisted, persistenceText } from '../../shared/persist';

let onWiped: () => void = () => {};
export function setOnWiped(fn: () => void) { onWiped = fn; }

export const dataPage = (): Page => ({
  id: 'data', title: 'Daten', large: true,
  render() {
    return h('div', { class: 'page stack' },
      section('Personen',
        ...store.persons.map((p) => navRow([icon('person', 'icon accent'), h('div', { class: 'grow' }, h('div', { class: 'row-title' }, p.name),
          h('div', { class: 'caption' }, p.birthDate ? `geb. ${formatDE(p.birthDate)}` : 'Angaben ergänzen'))], () => navigate(personPage(p.id)))),
        h('button', { class: 'row link', onclick: () => navigate(personForm({})) }, icon('plus', 'icon accent'), ' Person hinzufügen')),
      section('Excel',
        navRow([icon('download', 'icon accent'), h('div', { class: 'grow' }, h('div', { class: 'row-title' }, 'Excel-Datei übernehmen oder sichern'),
          h('div', { class: 'caption' }, 'z. B. „Notfallordner.xlsx“ in Google Drive – in beide Richtungen'))], () => navigate(excelPage()))),
      section('Zwischen den iPhones austauschen',
        navRow([icon('sync', 'icon accent'), h('div', { class: 'grow' }, h('div', { class: 'row-title' }, 'Austausch per AirDrop'),
          h('div', { class: 'caption' }, store.prefs.lastExchange ? `Zuletzt empfangen am ${formatDE(todayISO(new Date(store.prefs.lastExchange)))}` : 'Wichtig: Im Ernstfall muss das andere iPhone alles haben'))], () => navigate(exchangePage()))),
      section('Papier',
        navRow([icon('printer', 'icon accent'), h('div', { class: 'grow' }, h('div', { class: 'row-title' }, 'Ausdrucken & Notfallkarte'),
          h('div', { class: 'caption' }, 'Für den echten Ordner und das Portemonnaie'))], () => navigate(printPage()))),
      backupSection(),
      securitySection(),
      section('Gespeichert auf diesem iPhone',
        row('Einträge im Ordner', String(store.entries.length)),
        row('Vorsorgedokumente', String(store.directives.filter((d) => d.status === 'vorhanden').length))),
      section(null, navRow([icon('info', 'icon accent'), h('span', { class: 'row-label' }, 'Hinweise, Quellen & Haftung')], () => navigate(infoPage()))),
      h('button', { class: 'secondary danger', onclick: wipeAll }, icon('trash'), ' Alle Daten von diesem iPhone löschen'));
  },
});

// ---------- Personen ----------

/** Ersteinrichtung: beide Namen auf einmal. */
export function personsSetupPage(): Page {
  const names = ['', ''];
  let error = '';
  return {
    id: 'persons-setup', title: 'Personen',
    render() {
      return h('div', { class: 'page stack' },
        h('p', { class: 'caption pad' }, 'Für wen ist der Ordner? Konten, Verträge und Kontakte gelten meist für beide gemeinsam, Notfallinfos, Vorsorgedokumente und Wünsche pro Person.'),
        card(h('div', { class: 'form' },
          field('Person 1', textInput(names[0], (v) => { names[0] = v; }, { placeholder: 'Vorname', autocapitalize: 'words' })),
          field('Person 2 (optional)', textInput(names[1], (v) => { names[1] = v; }, { placeholder: 'Vorname', autocapitalize: 'words' })))),
        error ? h('p', { class: 'error' }, error) : null,
        h('button', { class: 'primary', onclick: async () => {
          const list = names.map((n) => n.trim()).filter(Boolean);
          if (!list.length) { error = 'Bitte mindestens einen Namen angeben.'; refresh(); return; }
          await store.upsertMany<Person>('persons', list.map((name) => ({ name })));
          back();
        } }, 'Weiter'),
        h('button', { class: 'secondary', onclick: () => { back(); navigate(excelPage()); } }, icon('download'), ' Stattdessen aus Excel-Datei übernehmen'));
    },
  };
}

// ---------- Austausch ----------

export function exchangePage(): Page {
  let pw = store.prefs.exchangePassword ?? '';
  let remember = !!store.prefs.exchangePassword;
  let busy = false, info = '', error = '';
  const run = async (fn: () => Promise<void>) => {
    if (busy) return;
    error = ''; info = '';
    if (pw.length < 8) { error = 'Das Austausch-Passwort braucht mindestens 8 Zeichen.'; refresh(); return; }
    busy = true; refresh();
    try {
      await store.rememberExchangePassword(remember ? pw : undefined);
      await fn();
    } catch (e) { error = message(e); }
    busy = false; refresh();
  };

  // Teilen geht in Safari nur direkt nach einem Tipp. Dauert das Verschlüsseln zu lange, ist die Datei danach fertig
  // und ein zweiter Tipp teilt sie sofort.
  let ready: File | undefined;
  const share = async (file: File) => {
    try {
      const result = await shareFile(file, 'Notfallordner – Austausch');
      ready = undefined;
      if (result !== 'cancelled') await store.markBackedUp();
      if (result === 'shared') info = 'Datei gesendet. Auf dem anderen iPhone im Notfallordner unter „Daten → Austausch“ empfangen.';
      if (result === 'saved') info = 'Datei wurde gespeichert.';
    } catch (e) {
      if (e instanceof DOMException && e.name === 'NotAllowedError') { ready = file; info = 'Die Datei ist fertig verschlüsselt. Bitte noch einmal auf „Datei senden“ tippen.'; }
      else throw e;
    }
  };
  const send = () => {
    if (ready && !busy) { const f = ready; error = ''; void share(f).then(refresh, (e) => { error = message(e); refresh(); }); return; }
    return run(async () => {
      const text = await store.exportExchange(pw);
      await share(new File([text], `notfallordner-${todayISO()}.json`, { type: 'application/json' }));
    });
  };

  // Die Dateiauswahl muss sofort im Tipp geöffnet werden: Nach einem „await“ (hier: Passwort merken) ignoriert Safari
  // das Öffnen. Deshalb erst auswählen, danach Passwort merken und einlesen.
  const receive = () => {
    if (busy) return;
    error = ''; info = '';
    if (pw.length < 8) { error = 'Das Austausch-Passwort braucht mindestens 8 Zeichen.'; refresh(); return; }
    // Ohne Typ-Filter: iOS graut per AirDrop empfangene .json-Dateien in „Dateien“ sonst je nach Herkunft aus
    void pickFile('').then((file) => {
      if (!file) return;
      return run(async () => {
        const text = await file.text();
        if (!/^\s*\{/.test(text)) throw new Error(`„${file.name}“ ist keine Austauschdatei des Notfallordners. Bitte die per AirDrop empfangene Datei „notfallordner-….json“ wählen.`);
        const stats = await store.importExchange(text, pw);
        const parts = [stats.added ? `${stats.added} neu` : '', stats.updated ? `${stats.updated} aktualisiert` : '', stats.deleted ? `${stats.deleted} gelöscht` : ''].filter(Boolean);
        info = parts.length ? `Übernommen: ${parts.join(', ')}.` : 'Alles war schon auf dem neuesten Stand.';
        info += ' Die Datei kann jetzt in der Dateien-App gelöscht werden.';
      });
    });
  };

  return {
    id: 'exchange', title: 'Austausch',
    render() {
      const pwInput = h('input', { type: 'password', class: 'text', value: pw, placeholder: 'Austausch-Passwort (mind. 8 Zeichen)', autocomplete: 'off',
        oninput: (e: Event) => { pw = (e.target as HTMLInputElement).value; ready = undefined; } });
      return h('div', { class: 'page stack' },
        card(h('div', { class: 'card-title' }, 'So bleiben beide iPhones auf demselben Stand'),
          h('ol', { class: 'small' },
            h('li', null, 'Einmal gemeinsam ein Austausch-Passwort festlegen und auf beiden iPhones gleich eintragen.'),
            h('li', null, 'Wer etwas eingetragen hat: „Datei senden“ → AirDrop → anderes iPhone.'),
            h('li', null, 'Auf dem anderen iPhone die Datei sichern („In Dateien sichern“), dann hier „Datei empfangen“.')),
          h('p', { class: 'caption' }, 'Beide Stände werden zusammengeführt – nichts wird überschrieben, nur Neueres übernommen. Auch Löschungen werden übertragen.')),
        card(h('div', { class: 'form' }, field('Austausch-Passwort', pwInput),
          h('label', { class: 'row plain toggle-row' }, h('span', { class: 'grow' }, 'Auf diesem iPhone merken (verschlüsselt)'),
            h('input', { type: 'checkbox', class: 'toggle', checked: remember, onchange: (e: Event) => { remember = (e.target as HTMLInputElement).checked; } })))),
        error ? h('p', { class: 'error' }, error) : null,
        info ? h('div', { class: 'banner ok' }, icon('checkCircle', 'icon big'), h('p', { class: 'sub' }, info)) : null,
        h('button', { class: 'primary', disabled: busy || !store.persons.length, onclick: send }, icon('share'), busy ? ' Bitte warten …' : ' Datei senden'),
        h('button', { class: 'secondary', disabled: busy, onclick: receive }, icon('download'), ' Datei empfangen'),
        card(h('div', { class: 'card-title' }, 'Datenschutz beim Austausch'),
          h('ul', { class: 'small' },
            h('li', null, 'Die Datei ist mit AES-256 verschlüsselt; ohne das Austausch-Passwort ist sie nicht lesbar.'),
            h('li', null, 'AirDrop überträgt direkt von iPhone zu iPhone, ohne Server.'),
            h('li', null, 'Bitte nicht per E-Mail oder Cloud verschicken und die Datei nach dem Empfang löschen.'),
            h('li', null, 'Die Datei eignet sich auch als Sicherung (z. B. auf einem USB-Stick) – sie ist nur mit dem Passwort lesbar.'))));
    },
  };
}

// ---------- Datenschutz ----------

function securitySection(): HTMLElement {
  const body = h('div', { class: 'group-body' },
    h('div', { class: 'row plain' }, icon('phone', 'icon accent'), 'Daten nur auf diesem iPhone, verschlüsselt (AES-256)'),
    h('div', { class: 'row plain' }, icon('wifioff', 'icon accent'), 'Kein Netzwerkzugriff, keine Cloud, kein Tracking'));
  void store.vault.methods().then(async (m) => {
    body.append(h('div', { class: 'row plain' }, icon('face', 'icon accent'), `Sperre bei jedem Öffnen: ${[m.passkey ? 'Face ID' : '', m.password ? 'Passwort' : ''].filter(Boolean).join(' oder ')}`));
    body.append(h('div', { class: 'row caption' }, persistenceText(await isPersisted())));
    if (!m.password) body.append(h('button', { class: 'row link', onclick: addPassword }, icon('key', 'icon accent'), ' Zusätzlich ein Passwort festlegen (falls Face ID nicht geht)'));
    if (!m.passkey && await platformAuthenticatorAvailable()) {
      body.append(h('button', { class: 'row link', onclick: async () => {
        try { await store.vault.setUpWithPasskey(); alert('Face ID ist eingerichtet.'); refresh(); }
        catch (e) { alert(e instanceof VaultError && e.reason === 'prf-unsupported' ? 'Dieses Gerät kann Face ID nicht zum Verschlüsseln nutzen (ab iOS 18 möglich).' : 'Face ID konnte nicht eingerichtet werden.'); }
      } }, icon('face', 'icon accent'), ' Face ID einrichten'));
    }
  });
  return h('section', { class: 'group' }, h('h2', { class: 'group-title' }, 'Datenschutz'), body);
}

async function addPassword() {
  const pw = prompt('Neues Passwort (mind. 8 Zeichen):');
  if (!pw) return;
  if (pw.length < 8) { alert('Das Passwort muss mindestens 8 Zeichen haben.'); return; }
  if (prompt('Passwort wiederholen:') !== pw) { alert('Die Passwörter stimmen nicht überein.'); return; }
  await store.vault.setUpWithPassword(pw);
  alert('Passwort ist eingerichtet.');
  refresh();
}

async function wipeAll() {
  if (!confirm('Alle Daten von diesem iPhone löschen?\n\nPersonen, Einträge, Vorsorgedokumente und die Schlüssel werden entfernt. Das andere iPhone ist davon nicht betroffen.')) return;
  if (!confirm('Wirklich alles löschen? Das lässt sich nicht rückgängig machen.')) return;
  await store.wipe();
  onWiped();
}

// ---------- Hinweise ----------

const infoPage = (): Page => ({
  id: 'info', title: 'Hinweise',
  render() {
    const p = (t: string) => h('p', { class: 'sub' }, t);
    return h('div', { class: 'page stack prose' },
      card(h('h4', null, 'Keine Rechtsberatung'), p('Die Hinweise und Checklisten geben den allgemeinen Stand (Dezember 2026) wieder und ersetzen keine Beratung durch Notar, Rechtsanwalt, Steuerberatung, Bestatter oder Pflegeberatung. Vollmachten und Testamente sind nur wirksam, wenn sie die Formvorschriften erfüllen – die App selbst ersetzt keines dieser Dokumente.')),
      card(h('h4', null, 'Was gehört hier nicht hinein?'), p('Keine Passwörter, PINs oder TANs. Notiert nur, wo die Zugangsdaten zu finden sind – z. B. in einem Passwortmanager mit Notfallzugang oder in einem versiegelten Umschlag beim Original-Ordner.')),
      card(h('h4', null, 'Quellen'), p('Bürgerliches Gesetzbuch (u. a. § 1358 Notvertretungsrecht für Ehegatten, § 1944 Ausschlagungsfrist, § 2259 Ablieferungspflicht für Testamente), Personenstandsgesetz (Anzeige des Sterbefalls), Erbschaftsteuergesetz (§ 30 Anzeigepflicht), SGB XI (Pflege), Deutsche Rentenversicherung (Sterbevierteljahr, Hinterbliebenenrente), Bundesministerium der Justiz (Vorsorgevollmacht, Patientenverfügung), Bundesnotarkammer (Zentrales Vorsorge- und Testamentsregister).')),
      card(h('h4', null, 'Datenschutz'), p('Alle Daten liegen verschlüsselt (AES-256-GCM) nur auf diesem iPhone. Die App hat keinerlei Netzwerkzugriff (per Content-Security-Policy gesperrt), keine Analyse-Tools und keinen Server. Entsperrt wird mit Face ID (Passkey) oder Passwort. Beim Verlassen der App wird sofort gesperrt.'),
        p('Wichtig: Damit der Ordner im Ernstfall hilft, muss das andere iPhone ihn auch haben (Austausch) und die andere Person ihn entsperren können. Zusätzlich eine Papierfassung ausdrucken.'),
        p('Wird das App-Symbol vom Home-Bildschirm gelöscht, sind die Daten weg. Deshalb regelmäßig mit dem anderen iPhone austauschen.')));
  },
});

// ---------- Sicherung ----------

/** Wann zuletzt gesichert wurde und wann die App wieder daran erinnert. */
function backupSection(): HTMLElement {
  const days = store.daysSinceBackup();
  return section('Sicherung',
    navRow([icon('archive', 'icon accent'), h('div', { class: 'grow' }, h('div', { class: 'row-title' }, 'Jetzt sichern'),
      h('div', { class: `caption ${store.backupDue() ? 'warn-text' : ''}` }, days === null ? 'Noch keine Sicherung erstellt' : `Letzte Sicherung ${days === 0 ? 'heute' : `vor ${days} ${days === 1 ? 'Tag' : 'Tagen'}`} (${formatDE(todayISO(new Date(store.prefs.lastBackup!)))})`))], () => navigate(exchangePage())),
    h('label', { class: 'field inline' }, h('span', { class: 'field-label grow' }, 'Erinnern nach'),
      selectInput([{ value: '14', label: '2 Wochen' }, { value: '30', label: '4 Wochen' }, { value: '60', label: '2 Monaten' }, { value: '90', label: '3 Monaten' }, { value: '0', label: 'nie' }],
        String(store.prefs.backupDays ?? DEFAULT_BACKUP_DAYS), (v) => { void store.setPref('backupDays', Number(v)); })),
    h('div', { class: 'row caption' }, 'Eine Sicherung ist die verschlüsselte Austauschdatei: per AirDrop ans andere iPhone senden (dann hat es eine vollständige Kopie) oder über „In Dateien sichern“ ablegen.'));
}
