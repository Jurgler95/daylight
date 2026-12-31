# Gruppenvorlagen

Stand: 2026-12-31, Status: gebaut (2026-12-31)

## Kurzfassung

Unter „Aktivitäten und Gruppen“ gibt es sieben fertige Gruppen, etwa Körper oder Reize und Rückzug. Man öffnet eine, tippt ab, was man nicht braucht, und übernimmt den Rest auf einmal, statt alles selbst zu tippen. Danach sind es gewöhnliche Gruppen, die man umbenennen, ergänzen und archivieren kann. Anlass ist Issue 16.

## Ausgangslage

- Gruppennamen sind ohne Rücksicht auf Groß- und Kleinschreibung und Akzente eindeutig, Aktivitätsnamen nur innerhalb ihrer Gruppe. Archivierte zählen mit.
- `createGroup` und `createActivity` geben einen archivierten Treffer still zurück, er bliebe unsichtbar.
- `tidyStandards` übersetzt beim Sprachwechsel nur die Standardnamen der App.
- Gruppen und Aktivitäten lassen sich archivieren, aber nicht löschen.
- Vor dem Bau: Typecheck sauber, 195 Suites mit 2064 Tests grün.

## Entscheidungen

| Nr. | Entscheidung | Begründung | von, Datum |
|---|---|---|---|
| E1 | Sieben Gruppen (siehe E14): Körper, Energie, Reize und Rückzug, Ruhe und Auszeit, Essen und Trinken, Haushalt und Erledigungen, Medien und Bildschirm, zusammen 69 Aktivitäten | Alltag, den die Standardgruppen nicht abdecken | Paul, 2026-12-31 |
| E2 | Alkohol ist als neutrales Wort dabei. Medikamente, Zyklus und Selbstverletzung nicht | Keine Einnahmekontrolle, keine Diagnosen | Paul, 2026-12-31 |
| E3 | Steht eine Aktivität schon in einer anderen Gruppe, ist sie nicht vorausgewählt, mit Hinweis „schon in …“, aber antippbar | Zwei gleiche Namen teilen die Auswertungen auf | Paul, 2026-12-31 |
| E4 | Alles andere ist vorausgewählt, beim Ergänzen gilt E15, Ablauf und Aussehen wie in der Vorschau | Ein Tipp genügt | Paul, 2026-12-31 |
| E5 | Name „Gruppenvorlagen“, englisch „Group templates“ | Passt zu „Gruppen sortieren“ und „Neue Gruppe“ | Annahme |
| E6 | Vorlagen zählen nicht für „Eigene Handschrift“, erreichte Stufen bleiben | Sonst wären alle Stufen auf einmal frei | Annahme |
| E7 | „Beschreibt die Stimmung“ ist aus, außer bei „Energie“ (E14) | Die Einblicke sollen den Zusammenhang mit der Stimmung prüfen | Annahme |
| E8 | Eine vorhandene Gruppe, auch archiviert oder in anderer Sprache, wird ergänzt. Gewählte archivierte Aktivitäten werden wieder aktiv, nicht gewählte bleiben, wie sie sind. Für archivierte Gruppen geht E12 vor | Keine zweite Gruppe „Body“ neben „Körper“ | Annahme |
| E9 | Eine übernommene Vorlage bleibt offen, solange etwas fehlt | Nachholen ohne Tippen | Annahme |
| E10 | Keine Migration, keine neuen Standardgruppen beim ersten Start, keine eigenen Vorlagen | Klein halten | Annahme |
| E11 | Einzeln archivierte Aktivitäten der eigenen Gruppe sind nicht vorausgewählt, mit Hinweis „archiviert“, aber antippbar | Was jemand bewusst weggelegt hat, kommt nicht ungefragt zurück | Paul, 2026-12-31 |
| E12 | Kommt eine archivierte Gruppe zurück, bleiben nicht gewählte alte Aktivitäten archiviert, ein Satz auf der Seite sagt das | Im Eintrag steht nur, was man gewählt hat | Paul, 2026-12-31 |
| E13 | Die Seite nennt die vorhandene Gruppe, in die ergänzt wird, mit ihrem echten Namen, die Meldung danach auch | Sonst sucht man nach dem Sprachwechsel eine Gruppe, die es nicht gibt | Prüfung, 2026-12-31 |
| E14 | „Erschöpft“, „Erholt“ und „Voller Energie“ stehen in einer eigenen Gruppe „Energie“, die beim Anlegen als „Beschreibt die Stimmung“ markiert ist. Eine vorhandene Gruppe behält ihre Einstellung | Sie sagen, wie es einem ging, und erklärten sonst den Zusammenhang der Kopfschmerzen mit schlechteren Tagen weg | Paul, 2026-12-31 |
| E15 | Hat die aktive Gruppe schon etwas aus der Vorlage, auch einzeln Archiviertes, ist nichts vorausgewählt | Was fehlt, wurde weggelassen, umbenannt oder zusammengeführt | Paul, 2026-12-31 |
| E16 | In anderen Gruppen zählt ein Name der App-Sprache, einer aus einer anderen Sprache nur mit dem Symbol der Vorlage. In der eigenen Gruppe zuerst die App-Sprache, dann jede andere | Ein Ort „Café“ ist kein „Kaffee“, Übernommenes wird nach dem Sprachwechsel trotzdem erkannt | Fach-Review, 2026-12-31 |
| E17 | Unveränderte Aktivitäten aus Vorlagen sind im Jahresrückblick kein „Erstmals eingetragen“ | Der Tag sagt nur, wann die Vorlage übernommen wurde | Fach-Review, 2026-12-31 |

## Phase 1: Vorlagen, Übernahme, Bildschirme

- Umfang: Inhalte in zehn Sprachen, `addTemplate` und `templateStatus`, Übersicht und Auswahl, Erfolg „Eigene Handschrift“, 17 Symbole im Katalog.
- Dateien: `lib/templates/`, `db/repositories/templates.ts`, `app/more/templates.tsx`, `app/more/template/[key].tsx`, `app/more/activities.tsx`, `components/ui/Screen.tsx` (feste Fußleiste), `lib/achievements/`, `lib/icons/catalog.ts`, `lib/i18n/locales/`.
- Tests: vorhandene, umbenannte und archivierte Gruppen, archivierte Aktivitäten, gleiche Namen in anderer Gruppe, Sprachwechsel, doppeltes Antippen, Namenskollisionen in allen Sprachen, Symbole.
- Fertig, wenn: Übernehmen aus allen sieben Vorlagen genau die gewählten Aktivitäten im Eintrag anbietet, Typecheck und alle Tests grün sind.

## Abnahme

- Prüffrage: Bekommt jemand mit eigenem, teils archiviertem „Körper“ und einem „Kopfschmerzen“ in einer anderen Gruppe genau die gewählten Aktivitäten im Eintrag, auch nach Sprachwechsel und erneutem Öffnen, ohne ungewollte Doppelte und ohne Verlust alter Einträge?
- Sollzahlen: 9, 3, 12, 11, 11, 11 und 12 Aktivitäten, zusammen 69.
- Durchklicken: Mehr, Aktivitäten und Gruppen, Gruppenvorlagen, Körper, zwei abwählen, hinzufügen, neuer Eintrag. Dann noch einmal öffnen und Fehlendes ergänzen. Hell, dunkel und mit großer Schrift.

## Nicht im Umfang

Untergruppen aus dem Issue, eigene Vorlagen, Übersetzen übernommener Gruppen beim Sprachwechsel, Löschen von Gruppen, Symbole im CSV-Import.

## Grenzen

- Eine umbenannte Gruppe wird nicht wiedererkannt. Wer die Vorlage dann noch einmal öffnet, bekommt eine neue Gruppe mit dem Fehlenden. Was schon in der umbenannten steht, ist abgewählt und markiert.
- Der Erfolg „Eigene Handschrift“ erkennt Vorlagen an Name und Symbol. Eine selbst angelegte Aktivität mit genau gleichem Namen und Symbol zählt nicht, eine aus der Vorlage zählt, sobald ihr Symbol geändert ist.
- Schon gemeldete Sterne bleiben nur auf demselben Gerät. Nach einer Wiederherstellung auf einem neuen Gerät können es in diesem seltenen Fall weniger sein.
- Wer eine Sicherung aus einem Tagebuch in anderer Sprache zusammenführt, hat danach zwei Gruppen nebeneinander, etwa „Körper“ und „Body“. Einträge gehen dabei nicht verloren.
- Nur gleiche Namen werden erkannt, „Kopfweh“ also nicht als „Kopfschmerzen“. Die Auswahlseite sagt das.

## Folgevorhaben

- Aktivitäten erst ab ihrer ersten Nutzung vergleichen, damit die Zeit davor nicht als „ohne“ zählt.
- Leere Gruppen löschen können.

## Abweichungen beim Bau

- Eine archivierte Gruppe kommt nur mit dem Gewählten zurück. Ihre übrigen Aktivitäten waren vorher nicht zur Auswahl und bleiben es, dafür werden sie einzeln archiviert.
- „Alle auswählen“ stellt bei einer neuen Gruppe die Vorauswahl wieder her und heißt „Vorschlag auswählen“, wenn dabei etwas abgewählt bleibt. Beim Ergänzen nimmt es alles Freie. Gibt es nichts Freies, nimmt es alle.
- Die Übersicht sagt „Schon vorhanden“ statt „Hinzugefügt“, denn die Gruppe kann auch selbst angelegt sein.
- Als Vorlage erkennt der Erfolg eine Aktivität an Name (in jeder Sprache) und unverändertem Symbol. Wer beides selbst genauso angelegt hatte, behält seine Stufe über die zuletzt gemeldeten Sterne. Dieser Stand liegt nur auf dem Gerät, nicht in der Sicherung.
