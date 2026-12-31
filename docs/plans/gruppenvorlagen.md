# Gruppenvorlagen

Stand: 2026-12-31, Status: gebaut (2026-12-31)

## Kurzfassung

Unter „Aktivitäten und Gruppen“ gibt es sechs fertige Gruppen, etwa Körper oder Reize und Energie. Man öffnet eine, tippt ab, was man nicht braucht, und übernimmt den Rest auf einmal, statt alles selbst zu tippen. Danach sind es gewöhnliche Gruppen, die man umbenennen, ergänzen und archivieren kann. Anlass ist Issue 16.

## Ausgangslage

- Gruppennamen sind ohne Rücksicht auf Groß- und Kleinschreibung und Akzente eindeutig, Aktivitätsnamen nur innerhalb ihrer Gruppe. Archivierte zählen mit.
- `createGroup` und `createActivity` geben einen archivierten Treffer still zurück, er bliebe unsichtbar.
- `tidyStandards` übersetzt beim Sprachwechsel nur die Standardnamen der App.
- Gruppen und Aktivitäten lassen sich archivieren, aber nicht löschen.
- Vor dem Bau: Typecheck sauber, 195 Suites mit 2064 Tests grün.

## Entscheidungen

| Nr. | Entscheidung | Begründung | von, Datum |
|---|---|---|---|
| E1 | Sechs Gruppen: Körper, Reize und Energie, Ruhe und Auszeit, Essen und Trinken, Haushalt und Erledigungen, Medien und Bildschirm, zusammen 69 Aktivitäten | Alltag, den die Standardgruppen nicht abdecken | Paul, 2026-12-31 |
| E2 | Alkohol ist als neutrales Wort dabei. Medikamente, Zyklus und Selbstverletzung nicht | Keine Einnahmekontrolle, keine Diagnosen | Paul, 2026-12-31 |
| E3 | Steht eine Aktivität schon in einer anderen Gruppe, ist sie nicht vorausgewählt, mit Hinweis „schon in …“, aber antippbar | Zwei gleiche Namen teilen die Auswertungen auf | Paul, 2026-12-31 |
| E4 | Alles andere ist vorausgewählt, Ablauf und Aussehen wie in der Vorschau | Ein Tipp genügt | Paul, 2026-12-31 |
| E5 | Name „Gruppenvorlagen“, englisch „Group templates“ | Passt zu „Gruppen sortieren“ und „Neue Gruppe“ | Annahme |
| E6 | Vorlagen zählen nicht für „Eigene Handschrift“, erreichte Stufen bleiben | Sonst wären alle Stufen auf einmal frei | Annahme |
| E7 | „Beschreibt die Stimmung“ ist aus | Die Einblicke sollen den Zusammenhang mit der Stimmung prüfen | Annahme |
| E8 | Eine vorhandene Gruppe, auch archiviert oder in anderer Sprache, wird ergänzt. Gewählte archivierte Aktivitäten werden wieder aktiv, nicht gewählte bleiben, wie sie sind | Keine zweite Gruppe „Body“ neben „Körper“ | Annahme |
| E9 | Eine übernommene Vorlage bleibt offen, solange etwas fehlt | Nachholen ohne Tippen | Annahme |
| E10 | Keine Migration, keine neuen Standardgruppen beim ersten Start, keine eigenen Vorlagen | Klein halten | Annahme |

## Phase 1: Vorlagen, Übernahme, Bildschirme

- Umfang: Inhalte in zehn Sprachen, `addTemplate` und `templateStatus`, Übersicht und Auswahl, Erfolg „Eigene Handschrift“, 17 Symbole im Katalog.
- Dateien: `lib/templates/`, `db/repositories/templates.ts`, `app/more/templates.tsx`, `app/more/template/[key].tsx`, `app/more/activities.tsx`, `components/ui/Screen.tsx` (feste Fußleiste), `lib/achievements/`, `lib/icons/catalog.ts`, `lib/i18n/locales/`.
- Tests: vorhandene, umbenannte und archivierte Gruppen, archivierte Aktivitäten, gleiche Namen in anderer Gruppe, Sprachwechsel, doppeltes Antippen, Namenskollisionen in allen Sprachen, Symbole.
- Fertig, wenn: Übernehmen aus allen sechs Vorlagen genau die gewählten Aktivitäten im Eintrag anbietet, Typecheck und alle Tests grün sind.

## Abnahme

- Prüffrage: Bekommt jemand mit eigenem, teils archiviertem „Körper“ und einem „Kopfschmerzen“ in einer anderen Gruppe genau die gewählten Aktivitäten im Eintrag, auch nach Sprachwechsel und erneutem Öffnen, ohne ungewollte Doppelte und ohne Verlust alter Einträge?
- Sollzahlen: 12, 12, 11, 11, 11 und 12 Aktivitäten.
- Durchklicken: Mehr, Aktivitäten und Gruppen, Gruppenvorlagen, Körper, zwei abwählen, hinzufügen, neuer Eintrag. Dann noch einmal öffnen und Fehlendes ergänzen. Hell, dunkel und mit großer Schrift.

## Nicht im Umfang

Untergruppen aus dem Issue, eigene Vorlagen, Übersetzen übernommener Gruppen beim Sprachwechsel, Löschen von Gruppen, Symbole im CSV-Import.

## Abweichungen beim Bau

- Eine archivierte Gruppe kommt nur mit dem Gewählten zurück. Ihre übrigen Aktivitäten waren vorher nicht zur Auswahl und bleiben es, dafür werden sie einzeln archiviert.
- Als Vorlage erkennt der Erfolg eine Aktivität an Name (in jeder Sprache) und unverändertem Symbol. Wer beides selbst genauso angelegt hatte, behält seine Stufe über die zuletzt gemeldeten Sterne. Dieser Stand liegt nur auf dem Gerät, nicht in der Sicherung.
