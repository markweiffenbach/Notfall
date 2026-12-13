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

**Ausdruck:** der ganze Ordner als Papierfassung (für den Fall, dass niemand an die iPhones kommt) und eine Notfallkarte in
Scheckkartengröße fürs Portemonnaie.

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
