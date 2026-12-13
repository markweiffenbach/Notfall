// Checklisten für den Ernstfall (Stand Dezember 2026). Keine Rechtsberatung – im Zweifel Notar, Anwalt,
// Bestatter oder Pflegeberatung fragen.

/** Verweis auf Daten im Ordner, die bei einem Punkt angezeigt werden. */
export type ItemLink =
  | { kind: 'contacts'; role?: string }
  | { kind: 'directives'; types: string[] }
  | { kind: 'section'; section: string; afterDeath?: string; type?: string[] }
  | { kind: 'person' }
  | { kind: 'wishes' };

export interface ChecklistItem { id: string; title: string; detail: string; link?: ItemLink }
export interface Phase { title: string; items: ChecklistItem[] }
export interface Checklist { id: string; title: string; subtitle: string; icon: string; phases: Phase[] }

export const CHECKLISTS: Checklist[] = [
  {
    id: 'notfall', title: 'Unfall oder plötzliche Erkrankung', subtitle: 'Krankenhaus, nicht ansprechbar, nicht entscheidungsfähig', icon: 'hospital',
    phases: [
      { title: 'Sofort', items: [
        { id: 'notruf', title: 'Notruf 112 – außerhalb der Sprechzeiten ärztlicher Bereitschaftsdienst 116 117', detail: 'Im Ausland gilt in der EU ebenfalls die 112. Auf Kreuzfahrten zuerst das Bordhospital bzw. die Rezeption.' },
        { id: 'infos', title: 'Notfallinformationen an Ärzte geben', detail: 'Medikamente, Allergien, Vorerkrankungen, Implantate, Hausarzt, Krankenkasse.', link: { kind: 'person' } },
        { id: 'vollmacht', title: 'Vorsorgevollmacht und Patientenverfügung vorlegen', detail: 'Das Original bzw. eine Kopie ins Krankenhaus mitnehmen. Ohne Vollmacht dürfen Ehepartner nach § 1358 BGB in Gesundheitsfragen bis zu 6 Monate entscheiden – die Ärztin oder der Arzt bestätigt das schriftlich.', link: { kind: 'directives', types: ['vorsorgevollmacht', 'patientenverfuegung'] } },
        { id: 'anrufen', title: 'Wichtige Personen informieren', detail: 'Familie und enge Freunde.', link: { kind: 'contacts', role: 'Im Notfall zuerst anrufen' } },
      ] },
      { title: 'In den ersten Tagen', items: [
        { id: 'termine', title: 'Termine absagen, Arbeitgeber informieren', detail: 'Auch gebuchte Reisen prüfen – Reiserücktrittsversicherung mit ärztlichem Attest melden.' },
        { id: 'haushalt', title: 'Haus, Post, Haustiere versorgen', detail: 'Wer hat einen Schlüssel? Wer kümmert sich um Briefkasten, Pflanzen, Haustiere?', link: { kind: 'section', section: 'besitz' } },
        { id: 'zahlungen', title: 'Laufende Zahlungen sicherstellen', detail: 'Mit Kontovollmacht bzw. Gemeinschaftskonto Rechnungen weiter bezahlen.', link: { kind: 'directives', types: ['kontovollmacht'] } },
        { id: 'versicherung', title: 'Versicherungen melden', detail: 'Unfallversicherung (Fristen im Vertrag beachten), Krankentagegeld, Auslandskrankenversicherung.', link: { kind: 'section', section: 'versicherungen', type: ['Unfallversicherung', 'Krankenversicherung', 'Reiseversicherung'] } },
      ] },
      { title: 'Wenn es länger dauert', items: [
        { id: 'sozialdienst', title: 'Sozialdienst des Krankenhauses ansprechen', detail: 'Hilft bei Reha, Anschlussheilbehandlung, Kurzzeitpflege und Anträgen.' },
        { id: 'krankengeld', title: 'Krankengeld bzw. Lohnfortzahlung klären', detail: 'Bei Arbeitnehmern zahlt der Arbeitgeber 6 Wochen, danach die Krankenkasse Krankengeld.' },
      ] },
    ],
  },
  {
    id: 'pflege', title: 'Pflegefall', subtitle: 'Wenn dauerhaft Hilfe im Alltag nötig wird', icon: 'heart',
    phases: [
      { title: 'Zuerst', items: [
        { id: 'antrag', title: 'Pflegegrad bei der Pflegekasse beantragen', detail: 'Ein formloser Anruf oder Brief genügt. Leistungen gibt es ab dem Monat der Antragstellung – deshalb sofort beantragen, auch wenn noch Unterlagen fehlen. Danach begutachtet der Medizinische Dienst (bzw. Medicproof bei Privatversicherten).', link: { kind: 'section', section: 'versicherungen', type: ['Krankenversicherung', 'Pflege(zusatz)versicherung'] } },
        { id: 'beratung', title: 'Kostenlose Pflegeberatung nutzen', detail: 'Anspruch auf Pflegeberatung (§ 7a SGB XI) bei der Pflegekasse oder einem Pflegestützpunkt. Privatversicherte: compass private pflegeberatung.' },
        { id: 'vollmacht', title: 'Vorsorgevollmacht bereitlegen', detail: 'Für Anträge, Heimvertrag, Bank und Behörden.', link: { kind: 'directives', types: ['vorsorgevollmacht', 'betreuungsverfuegung'] } },
        { id: 'tagebuch', title: 'Pflegetagebuch führen', detail: 'Ein bis zwei Wochen lang notieren, wobei Hilfe nötig ist und wie lange – hilft bei der Begutachtung.' },
      ] },
      { title: 'Danach', items: [
        { id: 'zusatz', title: 'Pflegezusatzversicherung melden', detail: 'Leistungen hängen meist vom Pflegegrad ab – Bescheid weiterleiten.', link: { kind: 'section', section: 'versicherungen', type: ['Pflege(zusatz)versicherung'] } },
        { id: 'umbau', title: 'Wohnung anpassen', detail: 'Zuschuss der Pflegekasse für Umbauten (z. B. bodengleiche Dusche) bis 4.180 € je Maßnahme; Hausnotruf und Pflegehilfsmittel ebenfalls über die Pflegekasse.' },
        { id: 'entlastung', title: 'Entlastung für Pflegende organisieren', detail: 'Entlastungsbetrag, Verhinderungs- und Kurzzeitpflege, Tagespflege – bei der Pflegeberatung nach dem aktuellen Stand fragen.' },
        { id: 'schwerbehindert', title: 'Schwerbehindertenausweis prüfen', detail: 'Antrag beim Versorgungsamt; bringt z. B. steuerliche Pauschbeträge.' },
        { id: 'steuer', title: 'Steuerliche Entlastung nutzen', detail: 'Pflege-Pauschbetrag für pflegende Angehörige, Pflegekosten als außergewöhnliche Belastung, haushaltsnahe Dienstleistungen.' },
      ] },
    ],
  },
  {
    id: 'todesfall', title: 'Todesfall', subtitle: 'Was in welcher Reihenfolge zu tun ist', icon: 'flower',
    phases: [
      { title: 'Sofort', items: [
        { id: 'arzt', title: 'Arzt rufen: Leichenschau und Totenschein', detail: 'Zu Hause: Hausarzt oder ärztlicher Bereitschaftsdienst 116 117. Im Krankenhaus oder Heim kümmert sich das Personal darum.' },
        { id: 'angehoerige', title: 'Angehörige und enge Freunde informieren', detail: '', link: { kind: 'contacts', role: 'Im Notfall zuerst anrufen' } },
        { id: 'bestatter', title: 'Bestatter beauftragen', detail: 'Wünsche zur Bestattung und ggf. Bestattungsvorsorgevertrag beachten. Der Bestatter übernimmt auf Wunsch viele Behördengänge.', link: { kind: 'wishes' } },
      ] },
      { title: 'In den ersten Tagen', items: [
        { id: 'standesamt', title: 'Sterbefall beim Standesamt anzeigen, Sterbeurkunden besorgen', detail: 'Spätestens am dritten Werktag (oft erledigt das der Bestatter). Mehrere Sterbeurkunden bestellen – Banken, Versicherungen und Rentenstellen brauchen sie.', link: { kind: 'section', section: 'dokumente' } },
        { id: 'leben', title: 'Lebens- und Sterbegeldversicherungen melden', detail: 'Die Meldefristen in den Verträgen sind teils sehr kurz (wenige Tage).', link: { kind: 'section', section: 'versicherungen', afterDeath: 'melden – Leistung beantragen' } },
        { id: 'testament', title: 'Testament beim Nachlassgericht abliefern', detail: 'Wer ein Testament findet, muss es unverzüglich beim Amtsgericht (Nachlassgericht) abgeben (§ 2259 BGB) – auch wenn es ungültig erscheint.', link: { kind: 'directives', types: ['testament'] } },
        { id: 'arbeitgeber', title: 'Arbeitgeber bzw. Dienstherr informieren', detail: '' },
        { id: 'bank', title: 'Banken informieren', detail: 'Mit Kontovollmacht über den Tod hinaus bleiben Zahlungen möglich. Daueraufträge prüfen.', link: { kind: 'section', section: 'konten' } },
      ] },
      { title: 'In den ersten Wochen', items: [
        { id: 'rente', title: 'Rente: Vorschuss und Hinterbliebenenrente beantragen', detail: 'Witwen- bzw. Witwerrente bei der Deutschen Rentenversicherung beantragen (Rentenberatung oder Versichertenälteste helfen). Für die ersten drei Monate („Sterbevierteljahr“) gibt es die volle Rente des Verstorbenen – den Vorschuss innerhalb von 30 Tagen beim Renten Service der Deutschen Post beantragen. Betriebsrenten und Versorgungswerke getrennt anschreiben.', link: { kind: 'section', section: 'versicherungen', type: ['Gesetzliche Rente', 'Betriebsrente', 'Private Rentenversicherung', 'Riester / Rürup'] } },
        { id: 'kasse', title: 'Krankenkasse informieren', detail: 'Eigene Versicherung klären, falls man familienversichert war.', link: { kind: 'section', section: 'versicherungen', type: ['Krankenversicherung', 'Pflege(zusatz)versicherung'] } },
        { id: 'vertraege', title: 'Verträge kündigen oder umschreiben', detail: 'Strom, Telefon, Abos, Vereine, Rundfunkbeitrag; Kfz-Versicherung und Zulassung umschreiben.', link: { kind: 'section', section: 'vertraege' } },
        { id: 'versicherungen', title: 'Weitere Versicherungen kündigen oder umschreiben', detail: 'Haftpflicht, Hausrat, Wohngebäude, Kfz, Rechtsschutz.', link: { kind: 'section', section: 'versicherungen', afterDeath: 'kündigen' } },
        { id: 'digital', title: 'Digitalen Nachlass regeln', detail: 'Konten nach den hinterlegten Wünschen löschen, umwandeln oder übernehmen. Apple-ID und Google-Konto über Nachlasskontakt bzw. Kontoinaktivität-Manager.', link: { kind: 'section', section: 'digital' } },
      ] },
      { title: 'Fristen danach', items: [
        { id: 'ausschlagen', title: 'Erbe annehmen oder ausschlagen (6 Wochen)', detail: 'Eine Ausschlagung ist nur innerhalb von 6 Wochen ab Kenntnis möglich (§ 1944 BGB) – wichtig, wenn Schulden zu erwarten sind. Erklärung beim Nachlassgericht oder notariell beglaubigt.' },
        { id: 'erbschein', title: 'Erbschein beantragen, falls nötig', detail: 'Nicht nötig, wenn ein notarielles Testament vorliegt oder Banken eine Vollmacht über den Tod hinaus anerkennen. Für Grundbuch-Änderungen braucht es Erbschein oder notarielles Testament mit Eröffnungsprotokoll.' },
        { id: 'finanzamt', title: 'Erbfall dem Finanzamt anzeigen (3 Monate)', detail: 'Erben müssen den Erwerb binnen 3 Monaten anzeigen (§ 30 ErbStG), wenn er nicht schon aus einem notariellen oder gerichtlich eröffneten Testament hervorgeht. Ehepartner haben einen Freibetrag von 500.000 € (plus Versorgungsfreibetrag); das selbst genutzte Familienheim kann steuerfrei bleiben, wenn es 10 Jahre weiter bewohnt wird.' },
        { id: 'grundbuch', title: 'Grundbuch berichtigen lassen', detail: 'Innerhalb von 2 Jahren nach dem Erbfall ist die Berichtigung beim Grundbuchamt gebührenfrei.', link: { kind: 'section', section: 'besitz', type: ['Immobilie (selbst genutzt)', 'Immobilie (vermietet)'] } },
        { id: 'steuer', title: 'Steuererklärung für das Todesjahr', detail: 'Für das Todesjahr ist noch die gemeinsame Veranlagung möglich, im Folgejahr gilt in der Regel noch der Splittingtarif („Witwensplitting“).' },
      ] },
    ],
  },
];
export const checklist = (id: string) => CHECKLISTS.find((c) => c.id === id);
export const checkId = (listId: string, itemId: string) => `${listId}:${itemId}`;
