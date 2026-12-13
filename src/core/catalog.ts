// Abschnitte des Notfallordners und Vorsorgedokumente (Stand Dezember 2026).

export type FieldType = 'text' | 'multiline' | 'select' | 'phone' | 'email';
export interface FieldDef { key: string; label: string; type: FieldType; options?: string[]; placeholder?: string; hint?: string }

export interface SectionDef {
  id: string;
  label: string;
  /** Kurzer Name für Listen */
  short: string;
  icon: string;
  intro: string;
  titleLabel: string;
  titlePlaceholder: string;
  fields: FieldDef[];
  /** Feld, das in Listen unter dem Titel steht */
  subtitle: string[];
  warning?: string;
  /** Eintrag gehört immer zu einer Person (nicht „gemeinsam“). */
  perPerson?: boolean;
}

/** Was im Todesfall mit einem Vertrag passieren soll – Grundlage für die Checkliste. */
export const AFTER_DEATH = ['melden – Leistung beantragen', 'kündigen', 'auf Partner umschreiben', 'läuft weiter', 'noch klären'];

export const CONTACT_ROLES = [
  'Im Notfall zuerst anrufen', 'Familie', 'Freunde / Nachbarn', 'Hausarzt / Hausärztin', 'Facharzt / Fachärztin', 'Bevollmächtigte Person',
  'Notar / Notarin', 'Rechtsanwalt / Rechtsanwältin', 'Steuerberatung', 'Bankberatung', 'Versicherungsmakler', 'Arbeitgeber', 'Bestatter', 'Pflegedienst', 'Sonstige',
];

export const SECTIONS: SectionDef[] = [
  {
    id: 'kontakte', label: 'Wichtige Kontakte', short: 'Kontakte', icon: 'people',
    intro: 'Wer soll im Notfall angerufen werden, wer hat Vollmachten, wer kennt sich mit euren Finanzen aus?',
    titleLabel: 'Name', titlePlaceholder: 'z. B. Petra Muster', subtitle: ['role', 'phone'],
    fields: [
      { key: 'role', label: 'Rolle', type: 'select', options: CONTACT_ROLES },
      { key: 'relation', label: 'Beziehung / Firma', type: 'text', placeholder: 'z. B. Schwester, Praxis Dr. Muster' },
      { key: 'phone', label: 'Telefon', type: 'phone' },
      { key: 'phone2', label: 'Weitere Nummer', type: 'phone' },
      { key: 'email', label: 'E-Mail', type: 'email' },
      { key: 'address', label: 'Adresse', type: 'multiline' },
    ],
  },
  {
    id: 'konten', label: 'Konten & Depots', short: 'Konten', icon: 'bank',
    intro: 'Alle Konten, Depots, Karten und Kredite – damit nichts vergessen wird und laufende Zahlungen weitergehen.',
    titleLabel: 'Bank / Anbieter', titlePlaceholder: 'z. B. Hausbank', subtitle: ['type', 'iban'],
    warning: 'Keine PINs, TANs oder Passwörter eintragen. Für den Online-Zugang nur notieren, wo die Zugangsdaten zu finden sind.',
    fields: [
      { key: 'type', label: 'Art', type: 'select', options: ['Girokonto', 'Tagesgeld', 'Festgeld', 'Depot', 'Kreditkarte', 'Bausparvertrag', 'Kredit / Darlehen', 'Schließfach', 'Kryptowerte', 'Sonstiges'] },
      { key: 'iban', label: 'IBAN / Depot- oder Kartennummer', type: 'text', placeholder: 'Es genügen die letzten 4 Stellen' },
      { key: 'holder', label: 'Inhaber', type: 'select', options: ['Einzelkonto', 'Gemeinschaftskonto (oder-Konto)', 'Gemeinschaftskonto (und-Konto)'] },
      { key: 'power', label: 'Vollmacht', type: 'text', placeholder: 'z. B. Kontovollmacht über den Tod hinaus für …' },
      { key: 'access', label: 'Online-Zugang', type: 'text', placeholder: 'z. B. Zugangsdaten im Passwortmanager' },
      { key: 'contact', label: 'Ansprechpartner', type: 'text', placeholder: 'Name, Telefon' },
      { key: 'standing', label: 'Wichtige Daueraufträge / Lastschriften', type: 'multiline' },
    ],
  },
  {
    id: 'versicherungen', label: 'Versicherungen & Renten', short: 'Versicherungen', icon: 'shield',
    intro: 'Versicherungen, Renten- und Pensionsansprüche. Besonders wichtig: Lebens- und Sterbegeldversicherungen müssen nach einem Todesfall schnell gemeldet werden.',
    titleLabel: 'Gesellschaft / Träger', titlePlaceholder: 'z. B. Deutsche Rentenversicherung', subtitle: ['type', 'number'],
    fields: [
      { key: 'type', label: 'Art', type: 'select', options: ['Gesetzliche Rente', 'Betriebsrente', 'Private Rentenversicherung', 'Riester / Rürup', 'Lebensversicherung', 'Risikolebensversicherung', 'Sterbegeldversicherung', 'Unfallversicherung', 'Krankenversicherung', 'Pflege(zusatz)versicherung', 'Privathaftpflicht', 'Hausrat', 'Wohngebäude', 'Kfz', 'Rechtsschutz', 'Reiseversicherung', 'Sonstige'] },
      { key: 'number', label: 'Vertrags- / Versicherungsnummer', type: 'text' },
      { key: 'beneficiary', label: 'Bezugsberechtigt', type: 'text', placeholder: 'z. B. Ehepartner' },
      { key: 'afterDeath', label: 'Im Todesfall', type: 'select', options: AFTER_DEATH },
      { key: 'contact', label: 'Ansprechpartner / Telefon', type: 'text' },
      { key: 'where', label: 'Unterlagen liegen', type: 'text', placeholder: 'z. B. Ordner „Versicherungen“, Fach 2' },
    ],
  },
  {
    id: 'vertraege', label: 'Verträge, Abos & Mitgliedschaften', short: 'Verträge', icon: 'doc',
    intro: 'Laufende Verträge, die im Ernstfall gekündigt, umgeschrieben oder weitergeführt werden müssen.',
    titleLabel: 'Anbieter / Verein', titlePlaceholder: 'z. B. Stadtwerke', subtitle: ['type', 'afterDeath'],
    fields: [
      { key: 'type', label: 'Art', type: 'select', options: ['Strom', 'Gas / Wärme', 'Wasser', 'Internet / Telefon', 'Mobilfunk', 'Rundfunkbeitrag', 'Streaming / Abo', 'Zeitung / Zeitschrift', 'Verein / Mitgliedschaft', 'Miete / Pacht', 'Leasing', 'Wartungsvertrag', 'Sonstiges'] },
      { key: 'number', label: 'Kunden- / Vertragsnummer', type: 'text' },
      { key: 'afterDeath', label: 'Im Todesfall', type: 'select', options: AFTER_DEATH },
      { key: 'contact', label: 'Kontakt / Kündigungsweg', type: 'text', placeholder: 'z. B. Kündigungsbutton auf der Website, Adresse' },
    ],
  },
  {
    id: 'besitz', label: 'Immobilie, Fahrzeuge & Wertsachen', short: 'Besitz', icon: 'house',
    intro: 'Haus oder Wohnung, Fahrzeuge, Schließfach, Wertsachen, Haustiere – und wo Schlüssel und Unterlagen sind.',
    titleLabel: 'Bezeichnung', titlePlaceholder: 'z. B. Wohnhaus', subtitle: ['type'],
    fields: [
      { key: 'type', label: 'Art', type: 'select', options: ['Immobilie (selbst genutzt)', 'Immobilie (vermietet)', 'Fahrzeug', 'Boot / Wohnmobil', 'Schließfach', 'Schmuck / Wertsachen', 'Kunst / Sammlung', 'Haustier', 'Sonstiges'] },
      { key: 'details', label: 'Angaben', type: 'multiline', placeholder: 'z. B. Grundbuch Blatt …, Kennzeichen, Tierarzt' },
      { key: 'keys', label: 'Schlüssel', type: 'text', placeholder: 'z. B. Ersatzschlüssel bei Nachbarn' },
      { key: 'where', label: 'Unterlagen liegen', type: 'text' },
    ],
  },
  {
    id: 'digital', label: 'Digitaler Nachlass', short: 'Digital', icon: 'globe',
    intro: 'E-Mail, Apple-ID, Google, soziale Netzwerke, Shops, Bezahldienste, Cloud-Speicher – und was damit passieren soll. Tipp: Bei Apple einen Nachlasskontakt und bei Google den Kontoinaktivität-Manager einrichten.',
    titleLabel: 'Dienst', titlePlaceholder: 'z. B. Apple-ID', subtitle: ['type', 'wish'],
    warning: 'Keine Passwörter eintragen! Nur, wo die Zugangsdaten zu finden sind (z. B. Passwortmanager mit Notfallzugang oder versiegelter Umschlag).',
    fields: [
      { key: 'type', label: 'Art', type: 'select', options: ['E-Mail', 'Apple-ID / iCloud', 'Google-Konto', 'Microsoft-Konto', 'Soziales Netzwerk', 'Messenger', 'Online-Shop', 'Bezahldienst (z. B. PayPal)', 'Cloud-Speicher / Fotos', 'Streaming', 'Passwortmanager', 'Website / Domain', 'Sonstiges'] },
      { key: 'user', label: 'Benutzername / E-Mail-Adresse', type: 'text' },
      { key: 'wish', label: 'Wunsch', type: 'select', options: ['löschen', 'in Gedenkzustand versetzen', 'an Partner übergeben', 'Daten / Fotos sichern, dann löschen', 'weiter nutzen'] },
      { key: 'legacy', label: 'Nachlasskontakt eingerichtet', type: 'select', options: ['ja', 'nein', 'gibt es bei diesem Dienst nicht'] },
      { key: 'access', label: 'Zugangsdaten zu finden', type: 'text', placeholder: 'z. B. Passwortmanager, Notfallzugang für …' },
    ],
  },
  {
    id: 'dokumente', label: 'Wo liegt was?', short: 'Dokumente', icon: 'folder',
    intro: 'Wo die Originale liegen: Urkunden, Ausweise, Renten- und Steuerunterlagen, Grundbuch, Fahrzeugbrief.',
    titleLabel: 'Dokument', titlePlaceholder: 'z. B. Heiratsurkunde', subtitle: ['where'],
    fields: [
      { key: 'type', label: 'Art', type: 'select', options: ['Geburtsurkunde', 'Heirats- / Partnerschaftsurkunde', 'Familienstammbuch', 'Personalausweis / Reisepass', 'Rentenunterlagen', 'Steuerunterlagen', 'Grundbuch / Kaufvertrag', 'Fahrzeugbrief (Zulassungsbescheinigung Teil II)', 'Zeugnisse', 'Arzt- / Krankenunterlagen', 'Sonstiges'] },
      { key: 'where', label: 'Liegt', type: 'text', placeholder: 'z. B. Arbeitszimmer, Schrank links, Ordner „Urkunden“' },
    ],
  },
  {
    id: 'wuensche', label: 'Persönliche Wünsche', short: 'Wünsche', icon: 'flower', perPerson: true,
    intro: 'Wünsche zur Bestattung, zur Trauerfeier und was sonst wichtig ist. Das entlastet die Angehörigen sehr.',
    titleLabel: 'Überschrift', titlePlaceholder: 'z. B. Meine Wünsche', subtitle: ['burial'],
    fields: [
      { key: 'burial', label: 'Bestattung', type: 'select', options: ['Erdbestattung', 'Feuerbestattung (Urne)', 'Seebestattung', 'Baumbestattung (z. B. Friedwald)', 'anonym', 'noch offen'] },
      { key: 'place', label: 'Ort / Friedhof', type: 'text' },
      { key: 'ceremony', label: 'Trauerfeier', type: 'multiline', placeholder: 'z. B. klein, Musik, Redner, Blumen oder Spenden statt Blumen' },
      { key: 'notify', label: 'Bitte benachrichtigen', type: 'multiline', placeholder: 'Wer soll informiert werden?' },
      { key: 'funeralProvision', label: 'Bestattungsvorsorge', type: 'text', placeholder: 'z. B. Vertrag mit Bestatter …, Sterbegeldversicherung' },
      { key: 'other', label: 'Sonstiges', type: 'multiline', placeholder: 'z. B. Haustiere, persönliche Gegenstände, Botschaften' },
    ],
  },
];
export const section = (id: string) => SECTIONS.find((s) => s.id === id);

// ---------- Vorsorgedokumente ----------

export interface DirectiveType {
  id: string;
  label: string;
  /** Gehört zum Kern (zählt für „vollständig“). */
  core: boolean;
  hint: string;
  /** Feldbeschriftung für Bevollmächtigte o. Ä. (leer = Feld nicht zeigen) */
  agentsLabel?: string;
  /** Registrierung, die möglich ist */
  register?: string;
  /** Alle wie viele Jahre überprüfen */
  reviewYears?: number;
}

export const DIRECTIVES: DirectiveType[] = [
  { id: 'vorsorgevollmacht', label: 'Vorsorgevollmacht', core: true, agentsLabel: 'Bevollmächtigt', register: 'Zentrales Vorsorgeregister (Bundesnotarkammer)', reviewYears: 5,
    hint: 'Regelt, wer für dich entscheidet – Gesundheit, Wohnen, Geld, Behörden –, wenn du es selbst nicht mehr kannst. Ehepartner sind ohne Vollmacht nicht umfassend vertretungsberechtigt: Das Notvertretungsrecht (§ 1358 BGB) gilt nur für Gesundheitsfragen und höchstens 6 Monate. Für Immobilien- und Kreditgeschäfte ist eine notarielle Beglaubigung bzw. Beurkundung sinnvoll. Im Zentralen Vorsorgeregister eingetragen, findet das Betreuungsgericht die Vollmacht.' },
  { id: 'patientenverfuegung', label: 'Patientenverfügung', core: true, register: 'Zentrales Vorsorgeregister (zusammen mit einer Vollmacht)', reviewYears: 2,
    hint: 'Legt fest, welche medizinischen Maßnahmen du in bestimmten Situationen willst oder ablehnst (z. B. Wiederbelebung, künstliche Ernährung, Beatmung). Muss schriftlich und möglichst konkret sein. Alle 1–2 Jahre lesen und mit aktuellem Datum neu unterschreiben – das zeigt, dass sie noch deinem Willen entspricht.' },
  { id: 'betreuungsverfuegung', label: 'Betreuungsverfügung', core: false, agentsLabel: 'Gewünschte Betreuung', register: 'Zentrales Vorsorgeregister (Bundesnotarkammer)', reviewYears: 5,
    hint: 'Für den Fall, dass trotz Vollmacht eine gerichtliche Betreuung nötig wird: wer Betreuer werden soll (oder wer nicht) und welche Wünsche gelten. Oft Teil des Vollmacht-Formulars.' },
  { id: 'testament', label: 'Testament / Erbvertrag', core: true, agentsLabel: 'Erben / Testamentsvollstreckung', register: 'Zentrales Testamentsregister (bei amtlicher Verwahrung oder notariell)', reviewYears: 5,
    hint: 'Eigenhändig (komplett handschriftlich mit Ort, Datum und Unterschrift) oder notariell. Ohne Testament gilt die gesetzliche Erbfolge: Ehepartner erben neben Kindern bzw. Eltern und Geschwistern nur einen Teil, unverheiratete Partner gar nichts. Ein gemeinschaftliches Testament („Berliner Testament“) ist nur für Ehepaare und eingetragene Lebenspartner möglich. Ein notarielles Testament ersetzt meist den Erbschein.' },
  { id: 'kontovollmacht', label: 'Kontovollmacht über den Tod hinaus', core: true, agentsLabel: 'Bevollmächtigt',
    hint: 'Damit kann der Partner nach einem Todesfall sofort Rechnungen bezahlen, ohne auf den Erbschein zu warten. Banken akzeptieren oft nur ihr eigenes Formular – bei jeder Bank einzeln einrichten. Bei Gemeinschaftskonten (oder-Konto) kann jeder Inhaber ohnehin verfügen.' },
  { id: 'organspende', label: 'Organspende-Erklärung', core: false, register: 'Organspende-Register (seit 2024)',
    hint: 'Organspendeausweis oder Eintrag im Online-Register des Bundes. Die Entscheidung sollte zur Patientenverfügung passen (z. B. Intensivmedizin bis zur Feststellung des Hirntods).' },
  { id: 'bestattungsverfuegung', label: 'Bestattungsverfügung', core: false,
    hint: 'Schriftliche Wünsche zur Bestattung (siehe auch „Persönliche Wünsche“). Mit einem Bestattungsvorsorgevertrag lassen sich Ablauf und Kosten vorab regeln.' },
];
export const directiveType = (id: string) => DIRECTIVES.find((d) => d.id === id);

export const STATUS_LABEL: Record<string, string> = { vorhanden: 'vorhanden', 'in-arbeit': 'in Arbeit', fehlt: 'fehlt noch', 'nicht-noetig': 'nicht nötig' };

export const BLOOD_TYPES = ['', 'A Rh+', 'A Rh−', 'B Rh+', 'B Rh−', 'AB Rh+', 'AB Rh−', '0 Rh+', '0 Rh−', 'unbekannt'];
