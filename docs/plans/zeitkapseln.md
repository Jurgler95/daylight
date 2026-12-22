# Zeitkapseln

Stand: 2026-12-22, Status: freigegeben, gebaut. Grundlage: 1.7.0 (`cbe09d2`), Branch `feature/zeitkapseln`. Fachlich geprüft am 2026-12-09, am 2026-12-22 mit dem heutigen Code abgeglichen, um die Gestaltung ergänzt und noch einmal unabhängig geprüft. Der Brief für schwere Tage gehört nicht dazu (E11).

## Kurzfassung

Man schreibt sich selbst einen Brief, versiegelt ihn und kann ihn erst an einem gewählten Tag wieder lesen. Der Brief kann Fotos enthalten, Vorhersagen, die man beim Öffnen abhakt, und Fragen an das spätere Ich, die man dann beantwortet. Der Umschlag liegt im Kalender schon auf seinem Tag. An diesem Tag kommt eine Benachrichtigung, das Siegel bricht beim Antippen, und die Antwort kann gleich wieder ein neuer Brief werden. Anlässe zum Schreiben sind der Jahreswechsel und Stellen, an denen die App ohnehin zurückschaut.

**Woran man misst, ob es gelungen ist:** Wer heute einen Brief mit Foto versiegelt, die App aktualisiert, Sicherungen einspielt und das Handy wechselt, findet den Brief am Öffnungstag vollständig und bis dahin ungesehen vor. Wo ein Brief verloren geht (Ersetzen, Rückgängig, Löschen), sagt die App es vorher. Und das Öffnen fühlt sich wie ein eigener, schöner Moment an, nicht wie ein umgefärbter Wendepunkt.

## Ausgangslage

- **Erinnerungen:** eigenes Modul `modules/daylight-reminders` (kein Firebase), braucht nur eine kleine Änderung (siehe „Abweichungen beim Bau“). `schedule(id, at, channelId, title, body, url, local, moodUrl)` stellt einmalige Alarme und stellt sie nach Neustart, Update und Zeitzonenwechsel wieder. `lib/notifications/useReminderSync.ts` baut den ganzen Plan neu (`planReminders` in `plan.ts`, `REMINDER_DAYS = 14` Tage voraus) und ersetzt alles, aber nur wenn sich die Signatur ändert. Die Rückkehr in die App plant schon neu (`tick`), stellt bei gleicher Signatur aber nichts. `hasPermission` ist asynchron und liegt nirgends im Zustand.
- **Fest auf heutige Arten verdrahtet:** `syncReminders` und `requestPermission` (`client.ts`) kennen nur den Kanal `reminders`, `reminderLink` nur Eintrag oder Heute, `moodLink` nimmt nur `outlook` aus, `doneReminderKeys` kennt nur Eintragstage.
- **Kalender:** `MONTHS_AHEAD = 3` (`app/(tabs)/calendar.tsx`). `CalendarMarker` teilen sich Kalender und Tagesleiste (`useCalendarMarkers`), `isAhead` prüft auf das Feld `planned`, `sameMarker` vergleicht nur bekannte Felder. Ein Tipp auf einen Tag öffnet ihn auf Heute. `WeekRow` zeichnet nur neu, wenn sich ein Marker ändert (`sameWeek`), `MonthList` gibt nur `markers` als `extraData` weiter. In `DayGlyph` ist oben rechts (Wendepunkt, Ausblick) und unten links (Tag markieren) belegt, und künftige Tage mit Plan oder Ausblick haben einen eigenen `return`-Zweig.
- **Heute** (`app/(tabs)/index.tsx`): Künftige Tage haben einen eigenen Zweig `isFuture`. Wegtipp-Zustände von Karten liegen als Spalten in `settings`. `firstWeek` sagt, ob das Tagebuch jünger als eine Woche ist.
- **Rückblick gibt es schon:** `LookbackCard` zeigt vier Zeilen (Woche, Monat, halbes Jahr, Jahr) und klappt nicht auf. Dazu Monats- und Jahresrückblicke (`app/summary/[key].tsx`). Darum enthält die Kapsel keinen Schnappschuss und keine Auswertung.
- **Wendepunkt setzen** (`app/turning/new.tsx`) wechselt nach 2 s zu `/turning/[id]`.
- **Fotos:** Dateien im privaten Ordner, Zeilen in `entry_photos`, Auswahl über `pickPhotos`. `sweepPhotos` löscht jede Datei, die weder in `allPhotoFileNames` (`db/repositories/photos.ts`) noch in `keep` steht. Alle Aufräumrunden, auch die beim Start, holen `keep` zentral aus `keptPhotoNames()` (`lib/export/undoFile.ts`). `app/photo/[name].tsx` zeigt jeden gültigen Namen aus der Route.
- **Entwürfe:** `lib/entry/savedDrafts.ts` kennt nur Einträge und verwirft nach 14 Tagen. Wiederverwendbar sind die Schnittstelle `DraftStorage` und das Muster von `draftFile.ts`.
- **Sicherung:** `lib/export/schema.ts` mit optionalen Feldern ohne Versionssprung (Muster `turning_points`, `experiments`). Nur auf `entry_photos` schauen heute: `archive.ts`, `auto.ts` (`backupContent`), `pending.ts` (`photosToWrite`), `import.ts` (`usablePhotos`, `previewImport`, `applyImport`), `importWithUndo.ts` (`keep`), `undo.ts` (`saveImportUndo`).
- **Leeren:** `clearJournal` nutzen JSON-Ersetzen, CSV-Ersetzen (`lib/daylio/apply.ts`) und `deleteAllData`. „Alle Daten löschen“ (`app/more/delete.tsx`) löscht die ganze Datenbankdatei, alle Fotodateien und die Eintrag-Entwürfe.
- **Import-Vorschau:** `ImportSummary` kennt als Verlust nur `experimentsLost`. `app/more/import.tsx` sperrt den Knopf bei 0 Einträgen. Die Rückfrage vor dem Rückgängigmachen (`useImportUndo.ts`) zählt nur Einträge (`entriesChangedSince` über `updated_at`).
- **Migrationen:** letzte ist `0029`, nächste `0030`, erzeugt mit `npm run db:generate`, nie von Hand. Zeitstempel sind ISO-Text.

## Entscheidungen

| Nr. | Entscheidung | Begründung | von |
|---|---|---|---|
| E1 | Nur eigene Briefe. Keine versiegelte Notiz an einem Eintrag. | Passt nicht. | Paul, 2026-12-09 |
| E2 | Kein vorzeitiges Öffnen, auf keinem Weg in der App. | Sonst verliert die Kapsel ihren Reiz. | Paul, 2026-12-09 |
| E3 | Nichts gegen eine vorgestellte Uhr. | Wer schummelt, schummelt nur sich selbst. | Paul, 2026-12-09 |
| E4 | Das Siegel ist nicht an die Stimmung gekoppelt, es hat eine feste Gestalt im Design der App. | Paul. | Paul, 2026-12-09 |
| E5 | Kein Schnappschuss, keine Auswertung „Seitdem“. Der geöffnete Brief nennt den Tag, an dem er geschrieben wurde; ein Tipp öffnet diesen Tag. | Der Rückblick existiert schon. | Paul, 2026-12-09 |
| E6 | Kein Countdown auf Heute. Umschläge im Kalender und unter „Zeitkapseln“, nicht in der Tagesleiste auf Heute. Im Kalender erscheint der Umschlag, sobald sein Tag in den drei Monaten liegt, die der Kalender vorausreicht; der Kalender wird dafür nicht verlängert. | Paul. Die Tagesleiste nutzt dieselben Marker wie der Kalender, darum kommen die Briefe als eigene Daten nur an den Kalender. | Paul, 2026-12-09 |
| E7 | Am Öffnungstag kommt eine Benachrichtigung. Der Umschlag öffnet sich erst beim Antippen in der App. | Paul. | Paul, 2026-12-09 |
| E8 | Vorhersagen (beim Öffnen abhaken) und Fragen (beim Öffnen beantworten). | Paul. | Paul, 2026-12-09 |
| E9 | Die Antwort kann direkt wieder eine Kapsel werden. | Paul. | Paul, 2026-12-09 |
| E10 | Anlass: Brief ins neue Jahr. Die Karte „Ein Jahr Daylight“ kommt vorerst nicht, siehe „Später“. | Vor Herbst 2027 sähe sie niemand: Gezählt wird ab der ersten Nutzung, und die App ist erst seit Ende September 2026 öffentlich. | Paul, 2026-12-22 |
| E11 | Der Brief für schwere Tage gehört nicht in diesen Plan. Er wird eine offene, ergänzbare Notfallkarte und kommt als eigene Idee später. | Review der Nutzererfahrung: Ein versiegelter Brief veraltet und hilft genau dann schlecht, wenn man ihn braucht. | Paul, 2026-12-09 |
| E12 | Keine Auszeichnung, keine Serie, nichts zum Sammeln. | Haltung der App. | Vorschlag |
| E13 | Keine Verschlüsselung und keine Kodierung. Die Sicherung enthält die Briefe im Klartext, kein Text verspricht Geheimhaltung. | Ohne Sicherung gingen Briefe beim Gerätewechsel verloren. Verschlüsselung wäre Schein, weil der Schlüssel in der App läge. Eine Kodierung wie Base64 brächte kaum etwas, müsste aber in Import, Zusammenführen und Rückgängig mitgeführt werden. Wer die Sicherung von Hand öffnet, schummelt sich selbst (E3). | Vorschlag |
| E14 | Fotos gehören gleich dazu, bis zu 3 je Brief. Sie sind wie der Text bis zum Öffnen nicht zu sehen. | Paul. Ein Foto von heute ist in einem Jahr oft das Schönste am Brief. | Paul, 2026-12-09 |
| E15 | Keine neuen Berechtigungen außer der vorhandenen für Benachrichtigungen, kein Internet. Texte in allen zehn Sprachen. | Haltung der App. | wie bisher |
| E16 | Kein Push, kein Pull Request, keine Versionsnummer, keine Updatehistorie beim Bau. | Das macht später `/deploy`. | wie bisher |
| E17 | Ersetzen per CSV behält die Kapseln. Ersetzen mit einer JSON-Sicherung ohne Kapseln löscht sie, auch wenn die Sicherung aus einer Version stammt, die keine kannte. Die Vorschau sagt das vorher mit Anzahl, getrennt nach ungelesen und geöffnet. | Eine CSV beschreibt nur Einträge, Kapseln hängen nicht an Einträgen. „Ersetzen“ heißt sonst überall: Danach gilt die Sicherung. | Paul, 2026-12-22 |
| E18 | Eigener Benachrichtigungskanal „Post von dir“. | Wer den Kanal der täglichen Erinnerung stummschaltet, soll die Briefe trotzdem bekommen. | Vorschlag |
| E19 | Der Schreibbildschirm startet schlank: ein Textfeld mit einem einzigen Anstoß als Platzhalter und die Frist. Vorhersagen und Fragen liegen zugeklappt darunter. Zwei Sätze sind ein vollwertiger Brief. | Review der Nutzererfahrung: Wer die App abends kurz öffnet, schreibt sonst keinen. | Paul, 2026-12-09 |
| E20 | Beim allerersten Brief sind außerhalb des Neujahrsfensters 3 Monate vorgewählt, danach 1 Jahr. | Review der Nutzererfahrung: Wer ein Jahr warten muss, vergisst das Feature, bevor er Öffnen und Antworten einmal erlebt hat. | Paul, 2026-12-09 |
| E21 | Auf der Karte „Post von dir“ gibt es „Später lesen“. Der Brief bleibt dann still unter „Zeitkapseln“ liegen, ohne erneute Karte. | Ein Brief kann in eine schlechte Phase fallen, die Karte soll nicht drängen. | Paul, 2026-12-09 |
| E22 | Vorhersagen haben drei Antworten: „Eingetreten“, „Anders gekommen“, „Nicht eingetreten“. | Weniger hartes Urteil über sich selbst, das Leben läuft selten nach Ja oder Nein. | Paul, 2026-12-09 |
| E23 | Die Benachrichtigung kommt zur spätesten Uhrzeit der täglichen Erinnerung, wenn diese an ist, sonst um 18:00. | Persönliche Post passt eher zum Abend als zum Weg zur Arbeit. | Paul, 2026-12-09 |
| E24 | Schreiben, Lesen und Liste im normalen Look der App. Nur Versiegeln und Öffnen spielen vor einem hellen Taghimmel, mit weißem Umschlag und einem Siegel als kleine Sonne. Der geöffnete Brief trägt einen Poststempel mit beiden Daten. Einzelheiten unter „Gestaltung“. | Es soll aussehen, als gehörte es immer schon zu Daylight. So schön wie ein Wendepunkt, aber der Tag zu dessen Nacht. | Paul, 2026-12-22 |
| E25 | Versiegeln dauert etwa 3 Sekunden: rund 1 s gedrückt halten, dann etwa 2 s Szene, per Tipp überspringbar. | Man versiegelt selten, der Moment darf wirken. | Paul, 2026-12-22 |
| E26 | Bei reduzierter Bewegung bleibt echtes Halten nötig. Mit TalkBack und anderen Bedienungshilfen kommt stattdessen eine Rückfrage. Nie versiegelt ein einzelner Tipp. | Versiegeln ist endgültig. Der heutige `HoldButton` löst bei reduzierter Bewegung laut Code sofort aus. | Annahme, 2026-12-22 |
| E27 | Der Brief wird gespeichert, sobald das Halten fertig ist. Die Frage nach Benachrichtigungen kommt erst nach der Szene, auf dem fertigen Umschlag. | Ein Dialog zwischen Halten und Szene zerreißt den Moment, und der Brief ist schon sicher, falls Android die App beim Systemdialog beendet. Ersetzt „vor dem Schreiben fragen“. | Annahme, 2026-12-22 |
| E28 | Entfallen. Import rückgängig stellt genau den alten Stand her. Seit dem Import geschriebene Briefe gehen dabei verloren, auch bei einem Schnappschuss aus 1.7.0. Die Rückfrage nennt die Anzahl vorher. | Eine Regel ohne Ausnahme, dieselbe wie bei Einträgen. | Paul, 2026-12-22 |
| E29 | Der Halteknopf ist ein eigener `SealButton`. Der `HoldButton` der Wendepunkte bleibt unverändert. | Er folgt anderen Regeln (Farben, Dauer, Rückfrage, reduzierte Bewegung). Die Schwachstelle beim Wendepunkt ist ein eigener Restpunkt. | Annahme, 2026-12-22 |

## Zielbild

### Datenmodell (Migration `0030`)

`time_capsules`
- `id` integer, Primärschlüssel
- `body` text, Pflicht, getrimmt, 1 bis 10.000 Zeichen
- `written_on` text `YYYY-MM-DD`, der Tag des Versiegelns
- `open_on` text `YYYY-MM-DD`, Pflicht
- `opened_at` text (ISO-Zeitstempel), leer solange nicht geöffnet
- `deferred` boolean, Standard false: „Später lesen“ getippt, keine Karte mehr (E21)
- `reply_to` integer, optional, Fremdschlüssel auf `time_capsules.id` mit `on delete set null`
- `created_at`, `updated_at` über den Helfer `timestamps`

`time_capsule_items`
- `id` integer, Primärschlüssel
- `capsule_id` integer, Fremdschlüssel auf `time_capsules.id` mit `on delete cascade`
- `kind` text, `'prediction'` oder `'question'`
- `text` text, 1 bis 200 Zeichen
- `sort_order` integer
- `outcome` text, nur Vorhersagen: `'yes'`, `'different'`, `'no'` oder leer (E22)
- `answer` text, nur Fragen, höchstens 2.000 Zeichen, leer bis beantwortet

`time_capsule_photos`
- `id` integer, Primärschlüssel
- `capsule_id` integer, Fremdschlüssel auf `time_capsules.id` mit `on delete cascade`
- `file_name` text, eindeutig innerhalb dieser Tabelle (Name über `newPhotoName`)
- `sort_order` integer

`settings` bekommt `capsule_new_year_done` integer (das begrüßte Jahr), als optionales Feld in `settingsSchema` der Sicherung, damit es einen Gerätewechsel übersteht.

Der Zustand wird abgeleitet, nicht gespeichert: **versiegelt** (`opened_at` leer, `open_on` nach heute), **da** (`opened_at` leer, `open_on` heute oder früher), **geöffnet** (`opened_at` gesetzt).

### Repository (`db/repositories/capsules.ts`)

- **Ungeöffnete Briefe geben keinen Inhalt her.** Listen und `getCapsule` liefern für alles ohne `opened_at` einen eigenen Typ `ClosedCapsule` ohne Text, Fotos, Vorhersagen und Fragen, auch keine Anzahl davon. Nur `OpenedCapsule` trägt Inhalt. So kann kein Bildschirm ihn versehentlich zeigen.
- `sealCapsule` prüft Länge, Frist, Anzahl und Fotonamen und schreibt Brief, Punkte und Fotos in einer Transaktion.
- `openCapsule(db, id, today, now)` setzt `opened_at` nur, wenn `open_on <= today`, sonst wirft es (E2). Es gibt den Inhalt zurück. Ein zweiter Aufruf ändert nichts.
- Dazu `deferCapsule`, `setOutcome`, `setAnswer` (nur geöffnet), `deleteCapsule` (immer erlaubt).
- Ausschließlich Sicherung und Zusammenführen lesen rohe Zeilen, über eigene Funktionen.
- Die Fotoansicht braucht keine eigene Sperre: Kein Bildschirm nennt die zufälligen Dateinamen vor dem Öffnen, und wer sie aus der Sicherung kennt, hat dort auch den Brief (E3, E13).
- `updated_at` ändert sich bei jeder Änderung durch die Person, auch beim Öffnen, Abhaken und Beantworten. Darauf stützt sich die Rückfrage beim Rückgängigmachen.

### Regeln (`lib/capsules/rules.ts`, rein)

- **Frist beim Anlegen:** 1, 3, 6 Monate, 1 Jahr, 2 Jahre oder ein Wunschdatum. Frühestens 7 Tage nach heute, spätestens 10 Jahre. Monate als Kalendermonate über `addMonthsToDateString`. Im Neujahrsfenster steht als erster Vorschlag zusätzlich das feste Datum, etwa „1. Januar 2028“, und ist vorgewählt. Sonst gilt die Vorwahl nach E20. „Erster Brief“ heißt: Es gibt keine Zeile in `time_capsules`.
- **Vorhersagen und Fragen:** je höchstens 5, leere Zeilen werden beim Versiegeln verworfen.
- **Fotos:** höchstens 3 je Brief. Nach dem Versiegeln nicht änderbar.
- **Nach dem Versiegeln:** kein Bearbeiten, keine neue Frist. Löschen geht immer, mit Rückfrage („Du hast ihn noch nicht gelesen. Gelöscht ist er weg.“).
- **Öffnen:** nur im Zustand „da“ (E2). Dabei wird `opened_at` gesetzt und die Benachrichtigung `capsule:<id>` vom Bildschirm genommen.
- **Nach dem Öffnen:** Abhaken und Beantworten geht jederzeit, auch später noch. Der Brieftext bleibt unveränderlich.
- **Antwort:** neue Kapsel mit `reply_to`. Im Neujahrsfenster wird der Jahreswechsel vorgeschlagen, sonst dieselbe Frist wie beim beantworteten Brief: der passende Vorschlag, wenn `open_on` genau darauf fiel, sonst der Abstand in Tagen als Wunschdatum, begrenzt auf 7 Tage bis 10 Jahre. Die geöffnete Antwort zeigt oben „Antwort auf deinen Brief vom 9. Dezember 2026“, ein Tipp öffnet den alten Brief.
- **Neujahrsregel:** Das Fenster geht vom 26. Dezember bis 6. Januar. Das begrüßte Jahr Y ist im Dezember das nächste, im Januar das laufende Jahr. Vorgeschlagene Frist ist der 1. Januar von Y + 1. Ränder: am 26.12.2026 geschrieben öffnet er am 1.1.2028 (371 Tage), am 6.1.2027 geschrieben ebenfalls am 1.1.2028 (360 Tage). Die Karte gilt für Y als erledigt, wenn sie weggetippt oder im Fenster ein Brief versiegelt wurde.

### Entwurf (`lib/capsules/draft.ts`)

- Eigener Speicher über `DraftStorage`, eigene Datei `capsule-draft.json` im privaten Ordner, ohne Verfallsdatum. Schlüssel `new` und `reply:<id>@<created_at>`. Ein Entwurf hält Text, Punkte, Fotonamen und die Wahl der Frist, bei „1 Jahr“ also den Vorschlag und nicht das Datum. Der Neujahrsvorschlag wird dagegen als festes Datum gespeichert und erscheint außerhalb des Fensters als Wunschdatum.
- Geschrieben wird 500 ms nach der letzten Änderung, sofort nach einem gewählten Foto und beim Verlassen. Er geht beim Versiegeln und beim Verwerfen.
- Ein Antwort-Entwurf merkt sich auch `created_at` des beantworteten Briefs. Fehlt der Brief oder passt der Zeitstempel nicht (gelöscht, oder dieselbe id nach Ersetzen und Rückgängig ein anderer Brief), wird daraus ein normaler neuer Brief ohne `reply_to`. Geprüft wird beim Öffnen des Entwurfs und noch einmal beim Versiegeln.
- `keptPhotoNames()` nimmt seine Fotos auf. Ohne das löscht der nächste Start sie.
- Liegt ein Wunschdatum beim Weiterschreiben zu nah, ist die Frist als fehlend markiert.
- Ein unlesbarer Entwurf wird still verworfen, nie eine Fehlermeldung mit Inhalt. „Alle Daten löschen“ entfernt die Datei.

### Benachrichtigung

- Neue Art `'capsule'` in `lib/notifications/plan.ts`. Schlüssel `capsule:<id>`, Zeitpunkt `open_on` zur Uhrzeit nach E23 (mit `local`), Link `daylight://capsule/<id>`, keine Stimmungsknöpfe, eigener Kanal `capsules` (E18). Der Kanal entsteht erst, wenn der Plan einen Brief enthält oder nach der Berechtigung für einen Brief gefragt wird, damit ihn niemand ohne Briefe in den Systemeinstellungen sieht. `PlannedReminder` trägt dafür Kanal und Link selbst.
- Geplant werden, unabhängig von `reminder_enabled` und `REMINDER_DAYS`, alle ungeöffneten und nicht zurückgelegten Briefe, deren Zeitpunkt noch kommt. Das schließt den Öffnungstag selbst bis zur Uhrzeit ein. Der Test rechnet mit 50 Kapseln gegen `ANDROID_ALARM_LIMIT`.
- **Abgleich robust machen:** `useReminderSync` hält den Stand der Berechtigung im Zustand, liest ihn beim Start, bei jeder Rückkehr in die App und nach jeder Anfrage neu und nimmt ihn in die Signatur auf. Wer die Berechtigung später in den Systemeinstellungen erteilt, bekommt die Briefe trotzdem gestellt.
- `doneReminderKeys` nennt `capsule:<id>` für geöffnete, zurückgelegte und gelöschte Briefe. Gelöschte kennt die Datenbank nicht mehr, deshalb nimmt `deleteCapsule` am Bildschirm die Meldung selbst weg.
- Text ohne Inhalt: Titel „Post von dir“, Text „Ein Brief vom 9. Dezember 2026 ist da.“
- **Berechtigung (E27):** Fehlt sie, steht nach der Szene unter dem Umschlag „Soll Daylight dir Bescheid geben, wenn er da ist?“ mit „Ja, bitte“ und „Nein“. Nur ein Ja fragt das System. Ein Nein gilt bis zum nächsten Brief. Lehnt das System ab, auch ohne sichtbaren Dialog, steht dort: Der Brief kommt als Karte auf Heute, und Benachrichtigungen lassen sich in den Systemeinstellungen erlauben (Muster `ReminderPrompt`). Ohne Reminder-Modul (`notificationsAvailable`) erscheint die Frage nicht. Ohne Berechtigung kommt der Brief als Karte auf Heute.
- Ohne exakte Alarme kann die Meldung einige Minuten später kommen. Eine neue Berechtigung dafür gibt es nicht (E15).

### Oberfläche

- **Mehr, Zeitkapseln** (`app/more/capsules.tsx`): oben „Neuer Brief“ und ein angefangener Entwurf, dann „Da“ (auch zurückgelegte), „Unterwegs“ (geschrieben am, öffnet am), „Geöffnet“ (neueste zuerst). Leerer Zustand mit einem Satz, wofür das gut ist.
- **Schreiben** (`app/capsule/new.tsx`, optional `?reply=<id>`), schlank nach E19: Textfeld mit einem Anstoß („Was soll dein späteres Ich über heute wissen?“), darunter die Frist, „Foto hinzufügen“, zugeklappt „Vorhersagen“ („In einem Jahr …“) und „Fragen an dich“ („Hast du …?“). Ein Satz, dass der Brief bis dahin in der App nicht lesbar ist und mit der Sicherung umzieht.
- **Öffnen** (`app/capsule/[id].tsx`): „versiegelt“ zeigt nur den Umschlag mit Öffnungsdatum. „Da“ zeigt den Umschlag und „Tippen zum Öffnen“, dann die Szene. „Geöffnet“ zeigt gleich den Brief: Poststempel, „Geschrieben am 9. Dezember 2026“ (Tipp öffnet den Tag, wenn er Einträge hat), Text, Fotos, Vorhersagen mit drei Antworten (E22), Fragen mit Antwortfeld, unten „Antworten“. Ein fehlender Brief zeigt „Diesen Brief gibt es nicht mehr“. Löschen liegt oben rechts.
- **Kalender:** Briefe kommen als eigene Map `Datum → { closed, opened }` nur an `MonthList`, nicht in `CalendarMarker`. So bleibt die Tagesleiste von selbst frei (E6). `DayGlyph` zeichnet das Zeichen unten rechts, auch ohne Eintrag und ohne Marker, geschlossen vor geöffnet, wenn beides auf einen Tag fällt. Ein geöffneter Brief bleibt auf `open_on` stehen, egal wann man ihn geöffnet hat. Die Map läuft durch `MonthList` (auch in `extraData`), `WeekRow` (auch in `sameWeek`, mit stabilen Objekten je Tag wie bei den Markern) und `DayCell` bis in **beide** Zweige von `DayGlyph`. `useDayLabel` nutzt auch Heute, der Zusatz für Briefe kommt deshalb als optionaler Wert nur vom Kalender. Vorlesetext („Brief öffnet“, ab seinem Tag „Brief ist da“, dann „Brief geöffnet“) und Legende kommen dazu.
- **Heute, Tag eines Briefs:** Ein Tipp im Kalender öffnet wie bisher den Tag. Dort steht eine kleine Umschlagkarte, auch auf künftigen Tagen (Zweig `isFuture`): „Brief vom 9. Dezember 2026, öffnet am 9. Dezember 2027“, ohne Inhalt. Ist er geöffnet: „Brief vom …, geöffnet“. Ein Tipp öffnet `/capsule/[id]`. Am heutigen Tag entfällt sie, solange die Karte „Post von dir“ denselben Brief zeigt.
- **Heute, „Post von dir“:** weit oben, direkt nach den Einträgen oder der Stimmungsauswahl und vor allen anderen Karten, sobald ein Brief da, nicht geöffnet und nicht zurückgelegt ist. „Öffnen“ und „Später lesen“ (E21). Bei mehreren eine Karte „3 Briefe von dir sind da“, „Öffnen“ führt zur Liste, „Später lesen“ legt alle zurück.
- **Anlässe:** Karte „Ein Brief ins neue Jahr?“ auf Heute, wegtippbar, unterhalb der Tagesinhalte. Dazu je eine leise Zeile „Einen Brief an dich schreiben“:
  - in `LookbackCard`, nur wenn der Tag vor einem Jahr einen Eintrag hat und die Neujahrskarte nicht da ist,
  - auf `/turning/[id]`, nur direkt nach dem Setzen, über einen Routenparameter, den `turning/new` mitgibt,
  - am Ende der Jahreszusammenfassung, nicht bei Monaten.
  In der ersten Woche (`firstWeek`) erscheint nichts davon.
- `/capsule` kommt in `OVERLAY_BUSY_PATHS`, damit kein Sternhinweis und keine Serienfeier über dem Brief liegt.

### Was die Kapseln nicht berühren

- Nicht in Suche, Wortstatistik, Einblicken, Zusammenfassungen, PDF-Bericht, Serien, Erfolgen, auch geöffnete Briefe nicht: Sie sind keine Einträge.
- Nicht im CSV-Export. Widgets bleiben unverändert.

### Sicherung, Import, Löschen

- **Eine Quelle für Fotonamen:** `payloadPhotoNames(payload)` nennt die Fotos aus Einträgen und Kapseln. Alle sechs Stellen aus der Ausgangslage nutzen sie. `allPhotoFileNames` zählt auch `time_capsule_photos`. Fehlt beim Import eine Fotodatei, kommt der Brief ohne dieses Foto.
- **JSON-Sicherung:** optionale Felder `time_capsules`, `time_capsule_items`, `time_capsule_photos` ohne Versionssprung, Klartext (E13). `buildExport` schreibt sie immer, auch leer. Fehlen sie, gelten sie als leer. Geprüft wird nur, was die Datenbank braucht: gültige Verweise in `reply_to` und `capsule_id`, eindeutige ids, eindeutige Fotonamen innerhalb der Kapseln, gültige Daten, erlaubte Werte für `kind` und `outcome`, `open_on` nicht vor `written_on`. Mindestfrist, Höchstfrist, Anzahl und Höchstlängen prüft allein `sealCapsule`: Ein Fehler hier lehnt die ganze Sicherung mit allen Einträgen ab, und eine später geänderte Regel dürfte alte Dateien nicht unlesbar machen. Fehlermeldungen nennen Feld und Grund, nie den Wert.
- **Ersetzen mit JSON** ohne Kapseln löscht sie (E17), die Vorschau sagt es vorher, getrennt nach ungelesen und geöffnet („2 versiegelte Briefe gehen verloren, du hast sie noch nicht gelesen“). Gezählt wird wie bei `experimentsLost`: nur was in der Sicherung wirklich fehlt.
- **Ersetzen mit CSV** behält die Kapseln (E17). `clearJournal` rührt sie nicht an. Nur `replaceAll` und `deleteAllData` löschen sie ausdrücklich. `summarizePlan` meldet dafür 0 Verluste.
- **Einfügen:** `reply_to` zeigt auf dieselbe Tabelle. Erst alle Kapseln ohne `reply_to` einfügen, dann die Verweise setzen, sonst scheitern Fremdschlüssel über Blockgrenzen (`chunked`).
- **Zusammenführen:** Dieselbe Kapsel ist es, wenn `written_on`, `open_on` und `body` gleich sind. Dann gewinnt der weiter fortgeschrittene Stand: geöffnet vor versiegelt, zurückgelegt vor nicht zurückgelegt, je Punkt (gleiche Art und gleicher Text) eine gesetzte Antwort vor einer leeren. Widersprechen sich zwei gesetzte Werte, gewinnt der auf dem Gerät. Fehlende Fotos werden bis zur Grenze von 3 ergänzt. `reply_to` wird über die neuen ids umgeschrieben. Ein Fotoname, der schon an einer anderen Kapsel hängt, wird ausgelassen.
- **Import ohne Einträge:** Die Sperre in `app/more/import.tsx` zählt Kapseln mit. Eine Sicherung nur mit Briefen lässt sich einspielen, die Vorschau nennt ihre Zahl.
- **Rückgängig:** Der Schnappschuss nimmt Kapseln und ihre Fotos mit, das Zurücksetzen ist dasselbe Ersetzen wie bei einer Sicherung, ohne Sonderweg (E28). Kennt er keine Briefe, weil er aus 1.7.0 stammt, sind danach alle weg. Ein seit dem Import geöffneter Brief ist wieder ungeöffnet, seine Antworten sind verloren.
- **Rückfrage dazu:** `capsulesChangedSince(db, doneAt)` zählt über `updated_at` wie bei Einträgen, getrennt nach seitdem geschriebenen Briefen („3 Briefe, die du seitdem geschrieben hast, gehen verloren“, über `created_at`) und seitdem nur geöffneten oder beantworteten. „Seitdem hast du keinen Eintrag angelegt oder geändert“ allein reicht nicht mehr, der Satz nennt auch Briefe. Der Import selbst setzt keinen dieser Zeitstempel nach `doneAt`.
- **Falle:** `isInfo` in `undo.ts` verwirft Info-Dateien mit fehlenden Pflichtfeldern, danach löscht `tidyImportUndo` den Schnappschuss. `ImportUndoInfo` bekommt deshalb kein neues Pflichtfeld. Es braucht auch kein optionales.
- **Alle Daten löschen:** neu ist das Entfernen der Entwurfsdatei. Außerdem nimmt es vor dem Löschen der Datenbank die Meldungen `capsule:<id>` fälliger Briefe über `dismissReminders` vom Bildschirm, `cancelAll` löscht nur Alarme.
- Wiederherstellung mit einem `open_on`, das vorbei ist: Der Brief ist sofort da (Karte), keine nachgeholte Benachrichtigung.

## Gestaltung

### Grundidee

Schreiben, Lesen und Liste sehen aus wie der Rest von Daylight: `LogoBackdrop`, weiße runde Karten, die normale App-Schrift, das Akzentblau. Nur wenn ein Brief versiegelt oder geöffnet wird, geht der Himmel auf: ein heller Taghimmel mit ein paar ruhigen Wolken, sanfter Sonnenschein, davor ein weißer Umschlag mit blauen Kanten. Das Siegel ist eine kleine Sonne, ihr gewellter Rand und die Spirale stammen aus dem Logo. Beim Halten geht sie im Knopf auf, beim Öffnen bricht sie und setzt Licht frei. Das ist der Tag zur Nacht des Wendepunkts.

**Nicht übernehmen vom Wendepunkt:** Sterne, Horizont, Sonnenaufgang, Strahlen, Funken, heller Blitz. **Übernehmen:** das Vollbild-Modal mit Überblendung, gestaffelte Auftritte, das Halten mit Takt, das Schütteln bei leerem Feld, die Wiederkehr des Bildes in Karte, Liste und Kalender. Im dunklen Design ist der Himmel ein ruhiges Abendblau, ohne Sterne und ohne Horizont.

Keine neuen Abhängigkeiten. Reanimated 4.5, react-native-svg, expo-linear-gradient und expo-haptics reichen.

### Farben

Schreiben, geöffneter Brief und Liste nehmen alle Farben aus dem Theme (`useTheme`) und die Bausteine aus `components/ui`. Eigene Farben gibt es nur für Himmel, Umschlag und Siegel, in `components/capsules/sky.ts` (`SKY_LIGHT`, `SKY_DARK`), eine Konstante wie `DAWN` außerhalb des Themes.

| Rolle | Hell | Dunkel | Verwendung |
|---|---|---|---|
| `sky` | `#74B4F6`, `#A9D3FB`, `#DCEEFF`, `#FFF3CF` | `#14284C`, `#1C3560`, `#264470`, `#2C4972` | Verlauf von oben nach unten |
| `cloud` | `#FFFFFF`, höchstens 70 Prozent | `#7C9CCB`, höchstens 16 Prozent | Wolken, nach unten auslaufend |
| `glow` | `#FFFAE6`, 95 Prozent | `#F3E3C4`, 20 Prozent | Sonnenschein hinter dem Umschlag, zum Rand hin nach 0. Hell wird er dabei weiß (`glowEdge`), sonst entsteht über dem Blau ein grünlicher Rand |
| `text`, `textSoft` | `#13213A`, `#263A5C` | `#E9EFF9`, `#DFE6F3` | Text direkt auf dem Himmel |
| `envelope`, `envelopeFold`, `envelopeInside`, `envelopeEdge` | `#FFFFFF`, `#F1F7FF`, `#CFE2FA`, `#9CC0EE` | `#BFD0E8`, `#CBD9ED`, `#8CA5C9`, `#7F9AC2` | Umschlag außen, Klappe und untere Falte, innen, Kanten |
| `onEnvelope` | `#13213A` | gleich | Datum auf dem Umschlag |
| `paperBack` | `#FFFFFF` | `#3D5984` | Leere Rückseite des gefalteten Briefs |
| `sun`, `sunEdge`, `sunMark` | `#FFC93C`, `#E8920C`, `#6B3A00` | `#F3BC45`, `#C97F12`, `#5A3000` | Siegel, Rand, Spirale |
| `light` | `#FFEBA8` | `#FFE9B0` | Licht aus dem gebrochenen Siegel |
| `shade` | `#0B2A55` | `#050D1C` | Schatten und die dunkle Seite beim Klappen |

Alle Texte auf dem Himmel liegen bei mindestens 4,5:1, auf jeder Stelle des Verlaufs, auch mit Wolke und Sonnenschein darunter. `contrast.test.ts` rechnet das nach. Text steht am Ende immer mit voller Deckkraft da. Der Sonnenschein ist fast weiß, ein echtes Gelb macht das Blau darunter grau.

### Schrift

- Überall die App-Schrift. Brieftext und Platzhalter: `LETTER_TEXT`, also `typography.body` mit 25 Punkten Zeilenhöhe.
- Datum als Kopfzeile auf der Karte: `caption` in Akzentblau, Großbuchstaben über `upper`.
- Kein positiver Zeichenabstand an kurzen Texten: Android schneidet sonst den letzten Buchstaben ab (Hinweis in `tokens.ts`). Zentrierte Zeilen bekommen die volle Breite, sonst fehlt aus demselben Grund das letzte Wort.

### Bausteine (`components/capsules/`)

- `SkyBackdrop`: Verlauf mit vier stillen Wolken. `Glow`: rundes Licht, für den Sonnenschein und das brechende Siegel.
- `LetterBar`: Kopfzeile für Schreiben und Lesen, mit `LogoBackdrop` darunter und runden Knöpfen wie im Rest der App.
- `Envelope`: Breite `min(Bildschirm - 64, 320)`, Verhältnis 1,45 zu 1. Ebenen von hinten: Schatten, offene Klappe, Innenseite, Brief, Tasche mit V-Ausschnitt, geschlossene Klappe (Dreieck bis 58 Prozent der Höhe, Spitze gerundet), Siegel auf der Spitze. Das Öffnungsdatum steht unten auf der Tasche.
- `SunSeal`: 72 Punkte groß, `RING.d` und `SPIRAL.d` aus `logoPaths.ts`. Zum Brechen zwei Hälften, geschnitten an derselben Zickzacklinie von oben nach unten (`crack.ts`, reine Funktion mit Test).
- `FoldedLetter` und `Hinge`: der Brief in drei Dritteln und das Gelenk, an dem Brief und Klappe sich drehen.
- `Postmark`: zwei Kreise (Durchmesser 92), darin das Datum des Schreibens, rechts anschließend vier Wellenlinien, darunter das Datum des Öffnens. Akzentblau mit voller Deckkraft, um -8 Grad gedreht. Die Daten kurz mit Jahr (`formatShortWithYear`).
- `MiniEnvelope`: derselbe Umschlag vereinfacht, 40 breit, in Akzentblau, geschlossen mit Sonnenpunkt oder offen mit herausschauendem Blatt. Für Liste, Karten und Heute.

### Aufbau je Bildschirm

**Schreiben.** Vollbild-Modal, `animation: 'fade'`, Hintergrund wie überall.
1. Oben Schließen und „Neuer Brief“.
2. Eine Karte über die ganze Breite: heutiges Datum, bei einer Antwort „Antwort auf deinen Brief vom …“, darunter das Textfeld, mindestens 8 Zeilen hoch, wächst mit dem Text, ohne Rahmen.
3. Fotos in derselben Karte als gerundete Vorschaubilder mit Entfernen-Knopf (Ziel 48). „Foto hinzufügen“ verschwindet bei drei.
4. Unter der Karte: „Wann darf er aufgehen?“, Chips, die umbrechen, gewählt in Akzentblau. Im Neujahrsfenster zuerst „1. Januar 2028“. Darunter das ausgerechnete Datum als Satz: „Öffnet am 22. Dezember 2027“.
5. Zwei zugeklappte Karten „Vorhersagen“ und „Fragen an dich“ mit Anzahl. Aufgeklappt mit Zeilen, eine leere Zeile steht immer bereit.
6. Der Satz zur Lesbarkeit, dann der Halteknopf „Zum Versiegeln halten“ im Verlauf der Hauptknöpfe.

Auftritt, nur beim ersten Öffnen: Karte bei 100 ms von unten (450 ms), Frist bei 300 ms, Rest bei 420 ms, je 350 ms. Der Cursor steht nicht von selbst im Feld, damit die Karte zu sehen ist. Bei einem weitergeschriebenen Entwurf steht alles sofort da.

Leeres Blatt beim Halten: Die Karte schüttelt sich wie beim Wendepunkt (300 ms), das Feld bekommt den Fokus, darunter „Schreib zuerst ein paar Worte“ in `danger`, vorgelesen. Das Fenster im Halteknopf bleibt ohne Sonne, der Knopf wird nicht durchsichtig, denn er bleibt bedienbar und sagt, was fehlt. Verlassen mit Inhalt fragt nicht, der Entwurf bleibt; ein kurzer Hinweis in der Liste zeigt ihn. „Verwerfen“ gibt es dort, mit Rückfrage.

**Versiegelt.** Umschlag vor dem Himmel, darunter „Öffnet am …“ und „Geschrieben am …“. Tippen bewegt ihn kurz (1 zu 0,98 zu 1) und sagt nichts weiter. Kein Countdown.

**Da.** Umschlag vor dem Himmel, darunter „Ein Brief vom 9. Dezember 2026“ und „Tippen zum Öffnen“. Er atmet: Maßstab 1 bis 1,015, 2.400 ms je Richtung.

**Geöffnet.** Rollbar vor dem normalen Hintergrund: Karte mit Poststempel oben rechts, Datum als Verweis, Text, Fotos. Darunter je eine Karte für Vorhersagen (drei Knöpfe je Zeile, bei großer Schrift untereinander) und Fragen. Unten „Antworten“ als Hauptknopf. Der Text ist auswählbar.

**Liste** im normalen Design der App (`Screen`, `Card`) mit `MiniEnvelope`. **„Post von dir“** und die Anlasskarten auf Heute sind ebenfalls normale Karten mit `MiniEnvelope`, „Öffnen“ ist der Hauptknopf, „Später lesen“ ein Textknopf.

**Kalenderzeichen:** `MiniEnvelope`, geschlossen oder offen, 20 breit unten rechts am Kreis, auf einem sonst leeren künftigen Tag 26 breit in der Mitte. In der Legende derselbe Umschlag.

### Drehbuch Versiegeln

**Halten, 1.000 ms.** Ein eigener `SealButton` (E29) mit den Halteregeln aus „Technische Fallen“. Im runden Fenster des Knopfs geht die Sonne auf, darum füllt sich der Ring in `sun`. Takt `haptics.hold()` alle 175 ms. Loslassen lässt beides in 320 ms zurücklaufen, erneutes Drücken beginnt immer wieder bei 0. Fertig: `haptics.landmark()`, Brief speichern, Tastatur schließen. Schlägt das Speichern fehl, kommt die Meldung, der Knopf ist wieder scharf und nichts bewegt sich.

**Szene, 2.000 ms ab Speichern.** Sie läuft auf einer eigenen Ebene über dem Bildschirm mit einem Stellvertreter der Karte (Datum und Anfang des Textes), nie mit dem echten Textfeld. Der Stellvertreter hat immer dieselbe Größe (Kartenbreite mal 0,8 der Breite) und erscheint in der Mitte des Bildschirms, egal wie lang der Brief ist und wohin die Seite gerollt war. Er besteht aus drei beschnittenen Dritteln (`overflow: hidden`), jedes zeigt denselben Inhalt um seine Höhe versetzt. Beim Öffnen dient derselbe Baustein rückwärts.

| ms | Was | Kurve |
|---|---|---|
| 0 bis 200 | Die ganze Seite blendet aus, der Stellvertreter blendet ein und schrumpft auf Umschlagbreite minus 24 | out quad |
| 80 bis 560 | Der Himmel kommt hinter dem Brief hervor | in-out quad |
| 180 bis 640 | Der Brief steigt an seinen Platz über dem Umschlag | in-out cubic |
| 200 bis 480 | Unteres Drittel klappt nach oben, `haptics.tick()` bei 200 | in-out cubic |
| 420 bis 700 | Oberes Drittel klappt nach unten, `haptics.tick()` bei 420 | in-out cubic |
| 550 bis 850 | Offener Umschlag kommt von unten (60 Punkte, Deckkraft 0 nach 1), mit ihm gut die Hälfte des Sonnenscheins | out cubic |
| 850 bis 1.150 | Gefalteter Brief gleitet in die Tasche | in-out cubic |
| 1.150 bis 1.420 | Klappe schließt sich | in-out quad |
| 1.420 bis 1.560 | Siegel setzt auf, Maßstab 1,5 nach 0,94, Deckkraft 0 nach 1 | in quad |
| 1.560 | `haptics.landmark()`, Umschlag gibt 2 Punkte nach | |
| 1.560 bis 1.700 | Siegel federt auf 1 zurück, die Spirale erscheint, der Sonnenschein wird ganz hell | out quad |
| 1.700 bis 2.000 | Öffnungsdatum auf dem Umschlag, darunter „Dein Brief ist unterwegs“ | out quad |

Danach bleibt der Umschlag liegen, mit „Fertig“ und, falls nötig, der Frage nach Benachrichtigungen (E27). Kein automatischer Wechsel. „Fertig“ schließt das Modal.

### Drehbuch Öffnen

Tippen speichert `opened_at` zuerst. Klappt das nicht, bleibt der Umschlag zu und es kommt eine Meldung. Der Bildschirm merkt sich „Szene läuft“ selbst, sonst springt er mit der neuen Datenlage sofort zum offenen Brief.

| ms | Was | Kurve |
|---|---|---|
| 0 bis 140 | Atmen stoppt, Umschlag drückt sich auf 0,97, `haptics.on()` | out quad |
| 0 bis 260 | Die Worte unter dem Umschlag gehen | out quad |
| 140 | Riss im Siegel, `haptics.landmark()` | |
| 140 bis 480 | Hälften kippen um -14 und 12 Grad, wandern 18 Punkte auseinander und 24 nach unten, blenden ab 300 aus | out quad |
| 140 bis 760 | Licht breitet sich aus dem Siegel aus und verblasst ab 260 | out cubic |
| 400 bis 720 | Klappe geht auf | in-out quad |
| 680 bis 1.120 | Gefalteter Brief steigt heraus, `haptics.tick()` bei 680 | out cubic |
| 1.050 bis 1.350 | Umschlag sinkt weg und blendet aus, Brief rückt dorthin, wo gleich die Karte liegt | in-out cubic |
| 1.250 bis 1.500 | Oberes Drittel klappt auf, `haptics.tick()` bei 1.250 | in-out cubic |
| 1.420 bis 1.680 | Unteres Drittel klappt auf | in-out cubic |
| 1.560 bis 1.900 | Der Himmel weicht dem normalen Hintergrund | in-out quad |
| 1.650 bis 1.870 | Stellvertreter wächst auf Kartenbreite | out quad |
| 1.860 bis 2.130 | Die echte Karte blendet darüber ein (bis 1.950), dann geht der Stellvertreter | linear |
| 1.950 bis 2.130 | Poststempel schlägt auf, Maßstab 1,4 nach 1, `haptics.confirm()` bei 2.130 | in quad |
| ab 2.130 | Fotos, Vorhersagen, Fragen, „Antworten“ nacheinander, je 80 ms Abstand, 300 ms, 12 Punkte von unten | out quad |

Beim nächsten Mal liegt der Brief gleich offen da, ohne Szene. Der Stempel steht schon.

### Überspringen

Ein Tipp irgendwo während einer Szene führt in 120 ms zum Endbild. Ausstehende Vibrationen entfallen, beim Versiegeln kommt höchstens einmal `landmark`. Die Zurück-Geste während der Szene überspringt ebenfalls, eine zweite verlässt den Bildschirm. Der Tipp, der überspringt, darf nicht zugleich „Fertig“ oder „Antworten“ auslösen: Diese Knöpfe nehmen erst 250 ms nach dem Endbild Tipps an. Geht die App in den Hintergrund, steht beim Zurückkommen das Endbild.

### Reduzierte Bewegung

- `useReducedMotion()` entscheidet beim Öffnen des Bildschirms.
- **Halten bleibt echt:** Der Ring läuft auch dann 1.000 ms, ausdrücklich mit `ReduceMotion.Never`. Er ist Rückmeldung, keine Dekoration. Die Sonne geht nicht auf, sie ist gleich ganz da.
- **Szenen:** Nur Überblenden in 200 ms vom Ausgangs- zum Endbild. Kein Falten, Atmen, Schütteln, Schlagen. Vibration: einmal `landmark` beim Versiegeln, einmal `confirm` beim Öffnen.
- Auftritte entfallen. Der Endzustand ist mit und ohne Bewegung derselbe.

### TalkBack und andere Bedienungshilfen

- **Versiegeln:** Der Knopf heißt „Brief versiegeln, öffnet am 22. Dezember 2027“. Ein Doppeltipp versiegelt nicht, er fragt: „Brief versiegeln? Du kannst ihn bis zum 22. Dezember 2027 nicht mehr lesen oder ändern.“ mit „Versiegeln“ und „Abbrechen“. Dieselbe Rückfrage kommt bei jeder Aktivierung ohne vorheriges `onPressIn`, etwa durch Schalterzugriff oder Tastatur. Ein kurzer normaler Tipp zeigt nur den Hinweis „Gedrückt halten“.
- Während der Szene ist die Ebene für Bedienungshilfen ausgeblendet. Am Ende wird einmal vorgelesen: „Dein Brief ist versiegelt. Er öffnet am …“ oder „Dein Brief vom … ist offen“, dann geht der Fokus auf „Fertig“ oder auf den Brieftext.
- Der Umschlag ist ein Knopf: „Brief vom …, da, zum Öffnen doppeltippen“. Versiegelt ist er ein Bild mit Beschriftung, kein Knopf.
- Siegel, Stempelzeichnung, `MiniEnvelope` und Lichtschein sind Dekoration und ausgeblendet. Der Stempel wird als ein Satz vorgelesen: „Geschrieben am …, geöffnet am …“.
- Der Name der Fotos lautet „Foto 1 von 2“, nie der Dateiname.
- Vorhersage-Knöpfe sind eine Auswahlgruppe mit Zustand „ausgewählt“, Text der Vorhersage im Namen.

### Große Schrift und lange Texte

- Alle Texte wachsen bis `MAX_FONT_SCALE` (1,6). Nur das Datum **auf** Umschlag und Stempel endet bei 1,2 und passt sich ein (`adjustsFontSizeToFit`, höchstens 2 Zeilen). Dieselben Daten stehen darunter als normaler Text.
- Ab 1,3 stehen die Vorhersage-Knöpfe und die Knöpfe auf „Post von dir“ untereinander, der Stempel rückt über den Text statt daneben.
- Niedrige Bildschirme und Querformat: Der Umschlag wird höchstens 38 Prozent der Höhe hoch, die Seite bleibt rollbar.
- 10.000 Zeichen: Textfeld ohne eigenes Rollen in der `KeyboardAwareScrollView`, ab 9.500 ein Zähler. Am Gerät auf Ruckeln prüfen.

### Technische Fallen

- **Eine Uhr je Szene:** ein einziger Shared Value `clock` von 0 bis 1, linear über die ganze Dauer. `sealPose` und `openPose` rechnen daraus das Bild zu jedem Zeitpunkt. Die Zeiten stehen als Daten in `components/capsules/script.ts` und sind ohne Gerät prüfbar. Überspringen heißt dann nur: Wert auf 1.
- **Vibration** hängt an `useAnimatedReaction` auf überschrittene Zeitpunkte, nicht an eigenen Timern. Beim Überspringen eine Sperre setzen.
- **`SealButton` (E29):** Halten über `withTiming(..., { reduceMotion: ReduceMotion.Never })`. Jedes Ansetzen bricht einen Rücklauf ab, setzt den Ring auf 0 und läuft die vollen 1.000 ms, anders als `HoldButton`, der die Restdauer fortsetzt. Ein Ende zählt nur, wenn der Finger noch liegt und seit diesem `onPressIn` mindestens 950 ms vergangen sind. `components/turning/HoldButton.tsx` wird nicht angefasst; dass dort bei reduzierter Bewegung schon ein Antippen reicht, ist ein Restpunkt außerhalb dieses Plans.
- **Klappen mit `rotateX`:** `perspective` steht als erster Eintrag im `transform`. Die Drehachse ist die Mitte eines doppelt so hohen Kastens (`Hinge`), denn Android rechnet mit einem anderen `transformOrigin` die Tiefe falsch. Auf `backfaceVisibility` nicht verlassen: Vorder- und Rückseite sind zwei Ansichten, die bei 90 Grad die Deckkraft tauschen.
- **Klappe zweimal zeichnen:** die offene hinter dem Brief, die geschlossene vor der Tasche, Wechsel bei 90 Grad. Den `zIndex` nicht animieren.
- **Kein `elevation` auf bewegten Teilen:** Android zeichnet sonst Schatten durch durchscheinende Flächen und ändert die Reihenfolge.
- **SVG ruht, Ansichten bewegen sich:** SVGs in `Animated.View`, nur Transform und Deckkraft ändern. Verläufe in SVG folgen auf Android der Animation nicht. `ClipPath`-ids je Instanz eindeutig.
- **Shared Values** nicht in Hilfsfunktionen lesen, keine Layout-Übergänge (Issue #7).
- **Speichern vor der Animation, nie danach.** Timer und Animationen beim Verlassen aufräumen.
- **Modal:** in `app/_layout.tsx` wie `turning/new` eintragen. `capsule/[id]` kommt auch kalt aus einer Benachrichtigung: Zurück und Schließen führen dann auf Heute. Die App-Sperre liegt darüber, der Umschlag öffnet sich nicht darunter.
- **Vor dem ersten Bild messen:** Bis die Plätze bekannt sind, bleibt der Brief unsichtbar (`WAITING` in `script.ts`). In voller Größe ist er breiter als der Umschlag.

## Umsetzung in Phasen

Jede Phase endet mit grünem `npm run typecheck`, `npm test` und `npm run db:check`, eigenen Commits und ohne halbfertige Wege in der Oberfläche. Neue Texte kommen in derselben Phase in alle zehn Sprachen (`de`, `en`, `es`, `fr`, `id`, `it`, `nl`, `pl`, `pt`, `tr`) mit deren Pluralformen, weil `locales.test.ts` sonst rot ist. Ein Fach-Review ist kein Teil der Phasen. Abhängigkeiten: 2 und 3 brauchen 1, 4a braucht 2 und 3, 4b und 5 brauchen 4a, 6 kommt zuletzt.

### Phase 1: Daten und Regeln
Schema und Migration `0030` (eigener Commit), `db/repositories/capsules.ts`, `lib/capsules/rules.ts`, `lib/capsules/useCapsules.ts`, `allPhotoFileNames` mit Kapselfotos, Löschen in `deleteAllData`. Keine Oberfläche.

**Fertig, wenn** ein Test einen Brief mit Fotos, Vorhersagen und Fragen versiegelt, vor dem Tag weder Inhalt bekommt noch öffnen kann, ihn am Tag öffnet, und alle Regeln samt Rändern getestet sind. `sweepPhotos` lässt die Fotos stehen.

### Phase 2: Entwurf, Sicherung, Rückgängig
`lib/capsules/draft.ts` samt `keptPhotoNames()` und Löschen, `payloadPhotoNames`, Schema und Serialisierung, Ersetzen, Zusammenführen, Vorschau, Import ohne Einträge, CSV, Rückgängig samt Rückfrage, Meldungen und Entwurf bei „Alle Daten löschen“. Vor jeder Oberfläche, weil hier Daten verloren gehen können.

**Fertig, wenn** ein Brief mit Foto diese Wege in Tests übersteht: ZIP-Sicherung und Wiederherstellung, automatische Sicherung, zweimaliges Zusammenführen ohne Dublette, CSV-Ersetzen, Import und Rückgängig. Eine Info-Datei aus 1.7.0 bleibt gültig, ihr Rückgängig stellt den Stand ohne Briefe her, und die Rückfrage nennt vorher die richtige Zahl. Vorschau und Rückfrage nennen Verluste ohne Inhalt.

### Phase 3: Benachrichtigung
Art `'capsule'`, eigener Kanal, Uhrzeit nach E23, Berechtigung im Zustand und in der Signatur, `doneReminderKeys`, Funktion zum Fragen der Berechtigung mit Ergebnis „abgelehnt“, Kanal nur bei Bedarf. Kann neben Phase 2 laufen.

**Fertig, wenn** Tests zeigen: geplant ohne tägliche Erinnerung und jenseits von 14 Tagen, richtige Uhrzeit mit und ohne tägliche Erinnerung, neue Signatur nach erteilter Berechtigung, kein Inhalt im Text, kein Kanal `capsules` ohne Brief, tägliche Erinnerungen unverändert.

### Phase 4a: Alle Wege, ruhige Fassung
Palette, Bausteine, Schreiben mit Auftritt, `SealButton`, Versiegeln, Öffnen, Antworten, Frage nach Benachrichtigungen, Liste und Zeile unter „Mehr“, `OVERLAY_BUSY_PATHS`. Statt der Szenen überblendet die App in 200 ms zum Endbild: genau die Fassung, die später bei reduzierter Bewegung gilt. Danach ist das Feature vollständig nutzbar. Mehrere Commits.

**Fertig, wenn** man am Emulator einen Brief mit Foto schreibt, versiegelt, in der Liste findet, einen fälligen öffnet und beantwortet, hell und dunkel, mit reduzierter Bewegung, mit TalkBack und mit Schriftgröße 1,6. Tests decken ab: kein Versiegeln durch einen Tipp, loslassen und sofort wieder drücken, Rückfrage ohne `onPressIn`, Entwurf nach Neustart, Antwort-Entwurf nach Löschen und nach Austausch des beantworteten Briefs, Neujahrsvorschlag im Februar.

### Phase 4b: Die beiden Szenen
Zuerst das Klappen am Emulator erproben (`rotateX`, sonst `scaleY`), dann `script.ts`, Versiegeln, Öffnen, Atmen, Überspringen, Vibration. Die ruhige Fassung bleibt der Zweig für reduzierte Bewegung.

**Fertig, wenn** beide Szenen am Emulator hell und dunkel sauber laufen, auch bei einem Brief über mehrere Bildschirmhöhen, Einzelbilder aus einer Aufnahme keine springenden Ebenen zeigen und Überspringen immer zum selben Endbild führt. Tests decken ab: `script.ts` lückenlos, Versiegeln genau 2.000 ms, Überspringen löst weder „Fertig“ noch „Antworten“ aus, `landmark` höchstens einmal.

### Phase 5: Kalender, Heute, Anlässe
Kalenderzeichen mit Vorlesetext und Legende, Umschlagkarte am Tag, „Post von dir“, Neujahrskarte, die drei leisen Zeilen.

**Fertig, wenn** ein Brief am künftigen Tag im Kalender steht und in der Tagesleiste nicht, gleich nach dem Versiegeln und auch auf einem Tag mit Plan oder Ausblick (je ein Test), beide Karten nach ihren Regeln kommen und gehen, in der ersten Woche nichts davon erscheint und Heute zwischen 26.12. und 6.1. mit Neujahrskarte, Jahresrückblick und Festdesign aufgeräumt aussieht.

### Phase 6: Doku, Sprachen, Abnahme
Übersetzungen nur noch gegenlesen: Ton, Länge auf Umschlag und Knöpfen, Pluralformen. `docs/development.md`: Ordner `lib/capsules` und `components/capsules`, Grundsatz zu Benachrichtigungen, und der Satz, Wendepunkte seien die einzige Stelle außerhalb von Tageslicht (ebenso der Kommentar in `app/_layout.tsx` und `dawn.ts`). Neu `docs/decisions/zeitkapseln.md`, README in beiden Sprachen. Danach die ganze „Abnahme“.

**Fertig, wenn** jede Zeile der Abnahme bestanden oder mit Grund offen ist, die Doku zum Code passt und `app.json` gegenüber `main` unverändert ist.

## Abnahme

### Automatisch
- **Regeln:** Fristen am Monatsende, 7 Tage und 10 Jahre, Vorwahl beim ersten und bei späteren Briefen, Zustand je Datum, Neujahrsregel an beiden Rändern, Wegtippen im Dezember und erneutes Öffnen der App im Januar.
- **Fotos:** Aufräumen lässt die eines versiegelten Briefs und eines Brief-Entwurfs stehen, Sicherung und Wiederherstellung bringen sie mit.
- **Zusammenführen:** Dubletten, widersprüchliche Antworten, `reply_to` vorwärts und rückwärts, mehr Kapseln als ein Einfügeblock.
- **Nachsicht:** Eine Sicherung mit einem Brief, der die heutigen Regeln verletzt (3 Tage Frist, 4 Fotos), lässt sich trotzdem einspielen.
- **Verschwiegenheit:** Mit einem auffälligen Wort im Brief, in Vorhersage und Frage taucht es in Listen, Vorlesetexten, Benachrichtigungen, Vorschau, Suche und Fehlermeldungen nirgends auf.

### Am Emulator (`Pixel_9`)

**Einrichten.** Release-APK nach `docs/development.md` bauen und installieren, dafür muss `app.json` nicht geändert werden. Das Abbild ist eines mit Play Store, `adb root` und direkter Zugriff auf die Datenbank gehen also nicht.

**Fällige Briefe.** Die Oberfläche erlaubt frühestens 7 Tage. Deshalb eine Sicherung exportieren, `time_capsules` von Hand ergänzen (`written_on` vor einem Jahr, `open_on` heute oder gestern), nach `/sdcard/Download/` schieben und über Mehr, Importieren zusammenführen. Diese Datei gehört nicht ins Repo.

**Gerätezeit.** `adb shell am start -a android.settings.DATE_SETTINGS`, automatische Zeit aus, Datum setzen, am Ende zurück auf automatisch.

**Nützliche Befehle.** Schreibt die Arbeitsumgebung eigene Werkzeuge für das Gerät vor, gehen diese vor:
```bash
adb shell am start -a android.intent.action.VIEW -d "daylight://capsule/1" de.behla.daylight
adb shell cmd uimode night yes                                    # dunkel, zurück mit no
adb shell settings put system font_scale 1.6                      # zurück mit 1.0
adb shell settings put global transition_animation_scale 0        # reduzierte Bewegung, zurück mit 1; App danach neu starten
adb shell pm revoke de.behla.daylight android.permission.POST_NOTIFICATIONS
adb shell dumpsys alarm | grep -A3 de.behla.daylight
```

| Nr. | Weg | Erwartet |
|---|---|---|
| 1 | Neuer Brief mit zwei Fotos, App im Entwurf aus der Übersicht wischen, neu starten | Text, Fotos und Frist sind noch da |
| 2 | Halten und nach einer halben Sekunde loslassen, dann ganz halten | Erst nichts, dann Szene, Umschlag in der Liste unter „Unterwegs“ |
| 3 | Szene nach 300 ms antippen | Sofort Endbild, „Fertig“ löst nicht mit aus |
| 4 | Reduzierte Bewegung an, Knopf kurz tippen, dann halten | Tipp versiegelt nicht, Halten schon, nur Überblenden |
| 5 | TalkBack an, Knopf doppeltippen | Rückfrage mit Datum, erst „Versiegeln“ versiegelt |
| 6 | Versiegelten Brief per Link, Liste und Kalender öffnen | Überall nur Umschlag und Daten |
| 7 | `open_on` heute, tägliche Erinnerung aus, Uhr auf 17:58 | 18:00 Uhr „Post von dir“, ein Tipp öffnet den Umschlag |
| 8 | Berechtigung vor dem Versiegeln entzogen, danach in den Systemeinstellungen erteilt, App geöffnet | Alarm steht in `dumpsys`, Post kommt |
| 9 | Neustart des Emulators vor dem Zeitpunkt | Post kommt |
| 10 | Brief über die Karte öffnen, während die Benachrichtigung steht | Benachrichtigung verschwindet |
| 11 | „Später lesen“ | Karte weg, auch nach Neustart, Brief unter „Da“ |
| 12 | Drei fällige Briefe | Eine Karte mit Anzahl, „Öffnen“ führt zur Liste |
| 13 | ZIP-Sicherung, „Alle Daten löschen“, wieder einspielen | Briefe, Fotos und Antworten vollständig, Versiegeltes weiter zu |
| 14 | In 1.7.0 importieren, auf den Branch aktualisieren, zwei Briefe versiegeln, Import rückgängig machen | Rückgängig wird noch angeboten, die Rückfrage nennt 2 Briefe, danach sind sie weg und der alte Stand ist da |
| 15 | Ersetzen mit einer Sicherung ohne Briefe, einmal aus 1.7.0, einmal mit leeren Feldern | Vorschau nennt den Verlust vorher, getrennt nach ungelesen und geöffnet |
| 16 | Datum auf 26.12., 1.1. und 7.1. | Neujahrskarte da, da, weg; Vorschlag 1. Januar des Folgejahres |
| 17 | Schrift 1,6 auf Polnisch und Deutsch, dazu 10.000 Zeichen | Nichts abgeschnitten, Schreiben ruckelt nicht |
| 18 | Fälligen Brief mit stehender Benachrichtigung haben, „Alle Daten löschen“ | Benachrichtigung ist weg |
| 19 | Berechtigung zweimal ablehnen, dann wieder „Ja, bitte“ | Hinweis auf Karte und Systemeinstellungen statt stiller Wirkungslosigkeit |
| 20 | Schreiben, Szene und offenen Brief hell und dunkel neben einem Wendepunkt ansehen | Gleich sorgfältig, klar der Tag zu dessen Nacht |

Fall 14 braucht zwei APKs mit derselben Signatur, die erste aus `cbe09d2` lokal gebaut.

**Nicht im Emulator prüfbar:** ob der Ruhezustand unbenutzter Apps (ab Android 12) oder ein Hersteller-Akkusparer einen Alarm ein Jahr voraus löscht. Die Karte auf Heute fängt das ab. Wie sich die Vibration anfühlt, prüft Paul am eigenen Handy.

## Abweichungen beim Bau

| Phase | Abweichung | Grund |
|---|---|---|
| 2 | Beim Zusammenführen kommen auch fehlende Vorhersagen und Fragen eines schon vorhandenen Briefs dazu. Von zwei Briefen mit gleichem Text und gleichen Tagen bleibt jeder erhalten. | Der Plan nennt nur Fotos. Sonst ginge still etwas verloren, das in der Sicherung steht. |
| 2 | Die Rückfrage beim Rückgängigmachen zählt „Später lesen“ nicht als Änderung. | Sie spricht von geöffneten und beantworteten Briefen, ein zurückgelegter ist keins von beidem. |
| 2 | Liegt ein Antwort-Entwurf ohne seinen Brief da, übernimmt ihn der nächste neue Brief, wenn dort kein eigener Entwurf liegt. | Zu ihm führt sonst kein Bildschirm mehr, und Entwürfe verfallen nicht. |
| 2 | Der Eintrag-Editor löscht keine Fotodatei mehr, auf die noch ein Brief, ein anderer Eintrag oder ein Entwurf zeigt. | Er löscht Dateien direkt, am Aufräumen vorbei. |
| 2 | „Alle Daten löschen“ nennt Briefe im Text. Nach einem Import ohne Einträge steht dort „Import abgeschlossen“. | Verluste vorher nennen. „0 Einträge importiert“ klänge nach einem Fehler. |
| 4a | Liegt ein angefangener neuer Brief da, steht in der Liste statt „Neuer Brief“ seine Karte mit „Weiterschreiben“ und „Verwerfen“. | Es gibt nur einen Entwurf für neue Briefe. Zwei Knöpfe würden zum selben Blatt führen. |
| 4a | Versiegeln wartet, solange ein gewähltes Foto noch übernommen wird, und sagt das. | Sonst ginge der Brief ohne das Foto auf die Reise. |
| 4a | Das zweite Datum im Poststempel wächst nicht mit der Schriftgröße. | Android ließ es bei großer Schrift zu einem Strich schrumpfen. Beide Daten stehen im Vorlesetext, das Schreibdatum auch als Text daneben. |
| 4b | Neue Farbwelt nach dem Bau von 4a (E24 neu gefasst). „Gestaltung“ beschreibt nur noch den neuen Stand. | Die erste sah nicht nach Daylight aus. |
| 4b | Beim Falten steigt der Brief zugleich nach oben. | Sonst käme der Umschlag durch ihn hindurch. |
| 4b | Beim Öffnen entfaltet sich der Brief dort, wo danach die Karte liegt, nicht in der Bildschirmmitte. Die Karte ist mindestens so hoch wie der Stellvertreter. | So springt beim Übergang weder Text noch Rand. |
| 4b | Eigene Zeitabschnitte für Himmel, Licht und das Ausblenden des Stellvertreters, die Teile unter dem Brief kommen ab 2.130 statt 2.150 ms. | Der Wechsel zwischen Seite und Himmel braucht sie, und es bleibt keine Lücke. |
| 4b | Beim Versiegeln gibt es zwei `landmark`: am Ende des Haltens und wenn das Siegel aufsetzt. In der Szene selbst höchstens eins. | So stehen beide in den Drehbüchern. Wer überspringt, spürt nur das erste. |
| 4b | `Button` nimmt eine `ref` an. | Der Vorlesefokus soll nach dem Versiegeln auf „Fertig“ gehen. |
| 4b | Kommt während eines offenen Briefs ein anderer aus einer Benachrichtigung, beginnt der Bildschirm neu. | Sonst liefe dessen Szene mit der abgelaufenen Uhr des ersten. |
| 5 | Das Kalenderzeichen ist der kleine Umschlag statt eines blauen Kreises mit Symbol. Auf einem leeren künftigen Tag steht er in der Mitte. | Derselbe Umschlag wie in Liste und Karten. Am Rand eines leeren Tages hinge er in der Luft. |
| 5 | Ab seinem Tag heißt ein ungeöffneter Brief im Vorlesetext „Brief ist da“. | „Brief öffnet“ wäre an einem vergangenen Tag falsch. |
| 5 | Steht die Neujahrskarte auf Heute, entfällt die leise Zeile im Rückblick. | Sonst lädt dieselbe Seite zweimal zum Schreiben ein. |
| 6 | Die Seite „Datenschutz“ nennt jetzt Briefe, auch dass versiegelte unverschlüsselt in der Sicherung liegen. | Sie zählt auf, was gespeichert wird, und Briefe fehlten dort. |
| Fix | War das Handy zur Zeit der Post aus, kommt sie beim Einschalten nach. Dafür ändert sich `restore` in `Reminders.kt`, nur für Briefe. | Ein Brief meldet sich nur einmal, oft nach einem Jahr. |
| Fix | Die Frage nach der Berechtigung steht auch in der Liste, solange Briefe unterwegs sind und sie fehlt. | Auf einem neuen Handy fragt sonst niemand. |
| Fix | „Post von dir“ und Neujahrskarte haben die Schriftgrößen der anderen Karten auf Heute, die Neujahrskarte ist gedämpft. | Entscheidung von Paul (T15). |
| Fix | Antworten werden beim Tippen gespeichert, die Datenversion steigt erst beim Verlassen von Feld, Brief oder App. | Sonst liest jede Tipppause das halbe Tagebuch neu. |
| Fix | Die Karte „Ein Brief ins neue Jahr?“ stellt auch einen schon begonnenen Brief auf den 1. Januar. | Sie nennt diesen Tag. |
| Fach-Review | Die Neujahrskarte lässt eine selbst gewählte Frist eines begonnenen Briefs stehen. | Sonst überschreibt ein Tipp still den Tag, den jemand mit Absicht gewählt hat. |
| Fach-Review | Sicherungen mit Briefen haben `schema_version` 3, der Plan sah keinen Versionssprung vor. | Ältere Versionen hätten die Briefe still weggelassen. |
| Fach-Review | Die Vorschau zählt auch Briefe, die durch das Ersetzen auf einen älteren Stand zurückfallen. | Antworten gingen sonst ohne Ankündigung verloren. |
| Fix | Nach dem Rückgängigmachen eines Imports steht im Dialog ein zweiter Satz. | Der Titel allein ließ offen, was jetzt gilt. |

## Offene Fragen an Paul

Keine. E12, E13 und E18 sind Vorschläge des Planers, E26, E27 und E29 Annahmen aus dem Abgleich mit dem Code. Paul kann sie jederzeit ändern.

## Später

- Briefwechsel über die Jahre: die Kette der Antworten als Verlauf zeigen, für Langzeitnutzer.
- Karte „Ein Jahr Daylight“ (E10), bis Sommer 2027 bauen. Beginn ist der früheste `created_at` aller Einträge, nicht ihr Datum. Erledigt ist sie, sobald sie weggetippt oder nach dem Jahrestag ein Brief versiegelt wurde. Braucht eine eigene Spalte in `settings`.
- Wendepunkte: Bei reduzierter Bewegung reicht laut Code schon ein Antippen zum Setzen. Eigener kleiner Commit.
- Veröffentlichen: Das erste Neujahrsfenster beginnt am 26. Dezember 2026. Ein Release davor braucht ein eigenes Wort von Paul (E16).

## Aufwand

Mit KI-Unterstützung etwa 3 Stunden für alle Phasen. Zeit kosten die Fotos in Sicherung und Rückgängig, der Abgleich der Benachrichtigungen und vor allem der Feinschliff von Versiegeln und Öffnen am Emulator.
