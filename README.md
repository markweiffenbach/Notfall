# Notfallordner (PWA)

Web-App für das iPhone, gebaut wie die Renten-Web-App ([RetirementApp](https://github.com/markweiffenbach/RetirementApp)) und die
[Gesundheits-App](https://github.com/markweiffenbach/Gesundheit). Sie beantwortet die Frage: „Was muss der andere wissen, wenn mir
etwas passiert?“

**Adresse:** https://markweiffenbach.github.io/Notfall/ – in Safari öffnen → Teilen → **Zum Home-Bildschirm**.

| Reiter | Inhalt |
| --- | --- |
| **Übersicht** | Zugang zu den Ernstfall-Checklisten; je Person und gemeinsam: was vollständig ist und was fehlt; jährliche Überprüfung; Ausdruck |
| **Ordner** | Personen mit Notfallinfos (Blutgruppe, Allergien, Medikamente, Implantate, Hausarzt, Krankenkasse, Nummern) und die Abschnitte Kontakte, Konten & Depots, Versicherungen & Renten, Verträge & Abos, Immobilie/Fahrzeuge/Wertsachen, digitaler Nachlass, „Wo liegt was?“, persönliche Wünsche |
| **Vorsorge** | Vorsorgevollmacht, Patientenverfügung, Betreuungsverfügung, Testament, Kontovollmacht über den Tod hinaus, Organspende, Bestattungsverfügung – vorhanden?, wo liegt das Original?, wer ist bevollmächtigt?, registriert?, mit Erklärungen |
| **Ernstfall** | Notrufnummern, „Zuerst anrufen“ zum Antippen, Checklisten für Unfall/plötzliche Erkrankung, Pflegefall und Todesfall – bei jedem Schritt die passenden Daten aus dem Ordner; Haken werden zwischen den iPhones abgeglichen |
| **Daten** | Personen, Austausch, Ausdruck, Datenschutz, Hinweise |

Abschnitte und Vorsorgedokumente: `src/core/catalog.ts`, Checklisten: `src/core/checklists.ts`, Vollständigkeit: `src/core/summary.ts`.
Stand der Hinweise: Dezember 2026. Keine Rechtsberatung.

**Excel-Import (wie bei der Renten- und der Gesundheits-App):** *Daten → Aus Excel-Datei übernehmen* liest eine .xlsx-Datei,
z. B. `Notfallordner.xlsx` aus Google Drive (Dateiauswahl → Durchsuchen → Drive). Erkannt werden die Blätter **Personen**
(Notfallinfos), je ein Blatt pro Abschnitt – **Kontakte, Konten, Versicherungen, Verträge, Besitz, Digital, Dokumente, Wünsche** –
und **Vorsorge** (Person, Dokument, Status, Datum, Original liegt, Bevollmächtigt, Registriert). Die Spalten heißen wie die Felder
in der App, dazu „Person“ (leer = gemeinsam) und „Hinweis“; Auswahlwerte werden der passenden Option zugeordnet. Die App zeigt
vorher, was neu, geändert oder entfernt wird. Jede Zeile bekommt eine feste ID – erneutes Übernehmen erzeugt keine Doppelungen,
in der Datei gelöschte Zeilen verschwinden auch in der App (nur in Abschnitten, deren Blatt in der Datei steht), direkt in der App
angelegte Einträge bleiben unberührt (`src/core/xlsximport.ts`). Leere Zellen bei Personen ändern nichts. Die Datei wird nur auf
dem iPhone gelesen.

**Excel-Export (Excel als Datenbank):** *Daten → Excel-Datei übernehmen oder sichern → Als Excel-Datei sichern* schreibt den
ganzen Ordner als `Notfallordner.xlsx` im selben Aufbau wie der Import (`src/core/xlsxexport.ts`, `src/core/xlsxwrite.ts`) – auch
in der App angelegte oder geänderte Einträge. Die Spalte „ID (nicht ändern)“ verbindet jede Zeile mit dem Eintrag in der App; bei
einer solchen Datei gilt sie als vollständig, in Excel gelöschte Zeilen werden beim Übernehmen auch in der App entfernt. Vor dem
Übernehmen warnt die App, wenn seit dem letzten Abgleich in der App bearbeitete Einträge überschrieben oder entfernt würden.

**Weitergabe aus anderen Apps:** Dateien mit dem Blatt „Weitergabe“ (aus der Versicherungs- oder Gesundheits-App) ändern nur
Einträge, die aus dieser App stammen (ID `von-<app>:…`); eigene und aus der eigenen Excel-Datei übernommene Einträge bleiben
unangetastet. Ein vorhandener Eintrag mit derselben Vertragsnummer wird ergänzt statt doppelt angelegt. Der Abgleich mit der eigenen
Excel-Datei bleibt davon unberührt.

**Notfallpass auf dem iPhone (Ernstfall, Personenseite):** Eine Web-App kann den Notfallpass der Health-App nicht selbst
füllen. `src/core/medicalid.ts` stellt die Angaben je Person nach den Feldern des Notfallpasses zusammen (Erkrankungen, medizinische
Notizen, Allergien, Medikamente, Blutgruppe, Notfallkontakte), jeweils zum Kopieren, dazu eine Anleitung und Notfallkontakte als vCard.
Nach „Im Notfallpass eingetragen“ merkt sich die App je Feld eine Prüfsumme (keine Inhalte) und zeigt in der Übersicht, was sich
seitdem geändert hat. Keine Versicherten-, Steuer- oder Kontonummern und keine Adresse – der Notfallpass ist ohne Code lesbar.

**Ausdruck:** eine **Kurzfassung auf höchstens zwei DIN-A4-Seiten** für Vertrauenspersonen (wen anrufen, Notfallinformationen, Vorsorgedokumente
und wo sie liegen, was mit Konten, Versicherungen, Verträgen und digitalen Konten geschehen soll – bewusst ohne Konto-, Vertrags-, Steuer- und
Versichertennummern und ohne Adressen; `src/core/brief.ts`), der ganze Ordner als Papierfassung (für den Fall, dass niemand an die iPhones kommt)
und eine Notfallkarte in Scheckkartengröße fürs Portemonnaie.

**Datenschutz** – wie bei der Renten- und der Gesundheits-App:

> Dieses Repository enthält **keine** persönlichen Daten, nur Programmcode. Die Testdaten sind frei erfunden.

* Kein Server, keine Cloud, kein Tracking; Content-Security-Policy `connect-src 'none'`.
* Gespeichert in IndexedDB, verschlüsselt mit AES-256-GCM; entsperrt mit **Face ID** (Passkey/PRF, ab iOS 18) oder Passwort.
  Beim Verlassen sofort gesperrt, Sichtschutz im App-Umschalter.
* Keine Passwörter, PINs oder TANs speichern – die App weist darauf hin.
* Austausch zwischen zwei iPhones über eine verschlüsselte Datei (AirDrop), Stände werden zusammengeführt.

## Entwicklung

```bash
npm ci
npm test            # Tests mit erfundenen Daten
npm run typecheck
npm run build       # baut nach dist/
```

**Veröffentlichen:** `.github/workflows/pages.yml` baut bei jedem Push auf `main` und veröffentlicht über GitHub Pages
(Einstellungen → Pages → Source: *GitHub Actions*).

## Gemeinsame Bausteine

`src/shared/` ist in allen fünf Apps (Renten, Gesundheit, Notfall, Fristen, Versicherungen) identisch:
verschlüsselte Ablage (`vault.ts`), Austauschdatei (`sealed.ts`), Zusammenführen (`merge.ts`),
Excel-Schreiber (`xlsxwrite.ts`) und dauerhafter Speicher (`persist.ts`). Was jede App über sich angibt
(Name der Datenbank, Passkey-Kennung, Format der Austauschdatei), steht in `src/app/config.ts` und darf
sich nie ändern.

`npm test` prüft zuerst, dass `src/shared/` zur Prüfsummen-Liste passt. Bei einer gewollten Änderung:
`node tools/shared.mjs stamp`, dann `node tools/shared.mjs sync ../notfall ../fristen …` in die anderen Apps
kopieren und dort jeweils testen.
