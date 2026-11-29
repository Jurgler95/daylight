# Zusammenfassungen

Stand: 2026-11-29, Status: gebaut (2026-11-29) (Branch `feature/zusammenfassungen` von `integration/2026-11-27`)

## Kurzfassung

Nach jedem Monat und zum Jahresende gibt es eine Zusammenfassung: ein langer, scrollbarer Zeitstrahl mit den Tagen, die am meisten herausstechen, mit Notiz und Foto, dazu Stimmungsverlauf, Wendepunkte, Selbstversuche und was gute Tage ausmacht. Gesammelt unter Mehr › Tagebuch › „Zusammenfassungen“. Eine dezente Karte auf „Heute“ sagt: „Deine November-Zusammenfassung ist fertig.“ Zum Teilen erzeugt die App Story-Karten (1080 × 1920) als PNG, standardmäßig ohne Texte und Fotos. Alles wird beim Öffnen aus den Einträgen berechnet, nichts davon wird gespeichert.

Anlass: Viele hören laut Reddit-Auswertung nach zwei, drei Wochen auf, weil die Daten nichts erzählen; „An diesem Tag“ ist ein häufig genannter Bleibegrund; im Januar laden die meisten Leute Tagebuch-Apps, und Rückblicke werden zum Jahreswechsel geteilt.

## Ausgangslage

- **Tage als Einheit:** `lib/insights/days.ts` (`InsightDay`: Tagesmittel, Aktivitäten, Skalen). Mehrere Einträge pro Tag gibt es seit 1.1.0.
- **Üblicher Bereich:** `lib/insights/usual.ts` (`usualRanges`, `usualPosition`) misst, ob ein Tag für diese Person auffällt. Grundlage für die Auswahl der Tage.
- **Pixel und PNG:** `lib/insights/pixels.ts` (`yearPixels`) und `components/insights/PixelsFullscreen.tsx`: SVG mit `toDataURL`, dann `shareBase64` oder `saveBase64ToPickedDirectory`, Logo-Fußzeile. Muster für die Teilen-Karten.
- **Gute Serien:** `lib/insights/swings.ts` (`goodStreaks`). **Wörter:** `lib/insights/words.ts` (`noteWords`). **Zusammenhänge:** `lib/insights/links.ts`. **Wendepunkte:** `lib/turning/`. **Selbstversuche:** `lib/experiments/` (`view.ts`, `compare.ts`). **Gesundheit:** `lib/insights/healthStats.ts`.
- **PDF-Bericht:** `lib/report/model.ts` baut aus einer `ReportSource` einen Zeitraum. Teile davon (Tagesliste mit Einträgen und Fotos) lassen sich wiederverwenden.
- **Fotos:** Dateien im privaten App-Ordner (`lib/photos`), Tabelle `entry_photos`. `expo-image-manipulator` ist schon im Projekt.
- **Karten auf Heute:** `components/today/` (z. B. `BackupCard.tsx` mit Wegtippen über ein Datum in den Settings).
- **Schalter „Serie und Erfolge“:** seit 1.1.4 (`lib/streak/enabled.ts`). Die Zusammenfassungen hängen nicht daran, nennen aber bei ausgeschaltetem Schalter keine Serien.
- **Migrationen:** letzte ist `drizzle/0023_soft_baron_zemo.sql`. Erzeugen mit `npm run db:generate`.

## Entscheidungen

| Nr. | Entscheidung | Begründung | von |
|---|---|---|---|
| E1 | Unter Mehr › Tagebuch ein Eintrag „Zusammenfassungen“: Liste mit Jahren oben, darunter Monate, neueste zuerst. | Gehört zum Tagebuch wie Verlauf, Wendepunkte und Selbstversuche. | Paul, 2026-11-29 |
| E2 | Berechnung erst beim Öffnen einer Zusammenfassung, nichts gespeichert außer „angesehen“ und ausgeblendeten Tagen. Nachgetragene oder geänderte Einträge sind sofort drin. | Schnell genug, immer aktuell, keine doppelten Daten. | Paul, 2026-11-29 |
| E3 | Karte auf Heute: „Deine November-Zusammenfassung ist fertig“ bzw. „Deine Jahres-Zusammenfassung 2026 ist fertig“. Keine Push-Benachrichtigung. | Wortlaut von Paul; kein Push, damit es keinen Druck macht. | Paul (Wortlaut), 2026-11-29 |
| E4 | Teilen nur als einzelne Story-Karten. Texte und Fotos kommen nur auf eine Karte, wenn man sie für diese Karte einschaltet. Logo-Fußzeile wie beim Jahr in Pixeln. | Das Tagebuch ist privat; ein Versehen auf Instagram lässt sich nicht zurücknehmen. | Vorschlag |
| E5 | Alle wichtigen Tage kommen in den Zeitstrahl, auch sehr schwere. Keine wertenden Wörter („schlechtester Tag“), keine Aussage über Ursachen. | Weil man jeden Tag herausnehmen kann (E6), wird nichts vorab versteckt. Wortwahl wie bei den Selbstversuchen. | Paul, 2026-11-29 |
| E6 | Jeder Tag lässt sich aus allen Zusammenfassungen nehmen („Nicht in Zusammenfassungen zeigen“). Gilt für Monat und Jahr zugleich. | Einfach zu verstehen; ein Tag, den man im Monat nicht sehen will, will man im Jahr auch nicht sehen. | Vorschlag |
| E7 | Keine neuen Berechtigungen, kein Internet, keine neuen Pakete. | Haltung der App. | Grundsatz |
| E8 | Texte in allen zehn Sprachen. | Wie überall. | Grundsatz |
| E10 | Zusammenfassungen lassen sich ganz ausschalten: Schalter „Zusammenfassungen“ unter Mehr › Design neben „Serie und Erfolge“, Standard an. Aus: keine Karte auf Heute, kein Eintrag unter Mehr › Tagebuch. Spalte `settings.summaries_enabled`, Teil der Sicherung (optional, ältere Sicherungen lassen sie in Ruhe). | Wer keine Rückblicke will, soll sie nicht sehen. | Paul, 2026-11-29 |
| E11 | Teilen nur als Story-Karten, kein langes Gesamtbild. | Ein langes Bild wird auf Social Media unlesbar. | Paul, 2026-11-29 |
| E12 | Jahres-Zusammenfassung ab 20. Dezember mit „bisher“. | Teilen vor Silvester. | Paul, 2026-11-29 |
| E9 | Kein Push, kein Pull Request, keine Versionsnummer, keine Updatehistorie. | Macht später `/deploy`. | Grundsatz |
| E13 | Leistung: kein Ruckeln. (1) Nichts davon rechnet beim App-Start oder auf „Heute" mehr als eine billige Prüfung; die Karte auf Heute nutzt nur die gecachten Eintragstage (`readEntryDays` bzw. `cached(...)` aus `lib/store/dataVersion`), kein Modell. (2) Die Liste unter Mehr zählt Tage je Monat aus denselben gecachten Eintragstagen, ohne Modell. (3) Das Modell einer Zusammenfassung wird erst auf ihrem Bildschirm gerechnet, außerhalb des ersten Renderns (erst Gerüst bzw. Titel zeigen, dann rechnen), und je Schlüssel und Datenversion über `cached` gemerkt. (4) Zusammenhänge nie mit `buildLinks` synchron: den vorhandenen, in Scheiben gerechneten `useLinks` nutzen; der Abschnitt erscheint, wenn das Ergebnis da ist. (5) Zeitstrahl als virtualisierte Liste (FlatList oder vorhandenes Muster), Fotos klein und erst beim Hinscrollen laden (expo-image), keine Fotos in voller Auflösung im Zeitstrahl. (6) Scroll-Animationen nur auf dem UI-Thread (Reanimated), keine Arbeit im JS-Thread pro Scroll-Ereignis. (7) Ein Test belegt mit einem großen Beispieltagebuch (etwa 3 Jahre, mehrere Einträge pro Tag), dass das Jahresmodell in Jest unter etwa 100 ms bleibt. | Paul spürt schon heute manchmal kleine Hänger; Ruckeln ist ihm wichtig. | Paul, 2026-11-29 |
| E14 | Aktivitätsnamen kommen auf eine Story-Karte nur mit einem dritten Schalter „Aktivitäten zeigen“, Standard aus, für jede Karte neu aus. Ohne Schalter stehen graue Platzhalter (Tageskarte) bzw. das neutrale Wort „Aktivität“ (Aktivitätenkarte), keine Namen, auch keine selbst benannten. | Aktivitätsnamen waren das einzige Private, das ohne Zutun auf eine Karte kam (Abschluss-Review). | Paul, 2026-11-29 |
| E15 | „Bisher“ und das fertige Jahr werden getrennt als angesehen gemerkt (`settings.summary_seen` = `"2026~"` für „2026 bisher“, `"2026"` für das fertige Jahr, `seenKeyOf` in `period.ts`). Wer „2026 bisher“ im Dezember geöffnet oder weggetippt hat, bekommt vom 1. bis 14. Januar trotzdem die Karte fürs ganze Jahr. | Sonst gäbe es im Januar weder für das fertige Jahr noch für den Dezember eine Karte. | Paul, 2026-11-29 |

## Zielbild

### Zeiträume und Verfügbarkeit (`lib/summary/period.ts`, rein)

- Schlüssel: `"2026-11"` für einen Monat, `"2026"` für ein Jahr.
- **Monat** verfügbar ab dem 1. des Folgemonats, wenn er mindestens 5 Tage mit Eintrag hat (`MIN_MONTH_DAYS`).
- **Jahr** verfügbar ab dem 20. Dezember mit dem Zusatz „bisher“, ab dem 1. Januar ohne Zusatz, wenn es mindestens 30 Tage mit Eintrag hat (`MIN_YEAR_DAYS`).
- Die Liste zeigt alle verfügbaren Zeiträume. Leere Monate fehlen.

### Karte auf Heute (`components/today/SummaryCard.tsx`)

- Monat: vom 1. bis 14. des Folgemonats, solange noch nicht geöffnet oder weggetippt.
- Jahr: vom 20. Dezember bis 14. Januar. Liegt beides an (1. bis 14. Januar), gewinnt das Jahr; der Dezember steht trotzdem in der Liste.
- Gespeichert wird nur der Schlüssel der zuletzt angesehenen oder weggetippten Zusammenfassung (`settings.summary_seen`, gerätelokal, nicht in der Sicherung). Weil die Karte nur für den jüngsten Zeitraum und nur 14 Tage lang kommt, reicht ein Wert; eine eingespielte Sicherung bringt keine Karten für alte Monate.
- Nur auf der Seite von heute, wie die anderen Karten. Bei aktiver App-Sperre unverändert sichtbar (der Text verrät nichts aus dem Tagebuch).

### Auswahl der Tage (`lib/summary/highlights.ts`, rein)

Jeder Tag im Zeitraum bekommt eine Punktzahl, ausgeblendete Tage sind raus:
- Abstand des Tagesmittels zum eigenen üblichen Bereich (`usualRanges`), nach oben und unten gleich gewichtet (E5).
- Notiz vorhanden, längere Notiz etwas mehr (gedeckelt).
- Foto vorhanden.
- Wendepunkt an dem Tag, Start oder Ende eines Selbstversuchs.

Dann gleichmäßig verteilen: höchstens ein Tag aus drei aufeinanderfolgenden. Monat: bis zu 5 Tage. Jahr: je Monat der stärkste Tag (wenn er eine Mindestpunktzahl hat), dazu die 5 stärksten des Jahres, ohne Doppel. Reihenfolge immer nach Datum.

Sehr schwere Tage stehen wie alle anderen im Zeitstrahl, mit neutralem Text. Liegt danach eine Erholung (Tagesmittel wieder im üblichen Bereich innerhalb von 14 Tagen), darf der Zeitstrahl das sachlich zeigen („danach wieder im üblichen Bereich“).

### Aufbau einer Zusammenfassung (`lib/summary/build.ts`, rein, ein Modell für Monat und Jahr)

Monat:
1. Titel: „Dein November“, Tage mit Eintrag, Einträge, Fotos.
2. Farbband des Monats (ein Kästchen je Tag, Stimmungsfarbe).
3. Zeitstrahl: die ausgewählten Tage mit Datum, Stimmung, Aktivitäten, Notizanfang und erstem Foto. Antippen öffnet den Tag.
4. Im Vergleich zum Vormonat: ehrlich und vorsichtig („ähnlich wie im Oktober“, „etwas höher als im Oktober“), nur mit genug Tagen auf beiden Seiten.
5. Aktivität des Monats (am häufigsten) und Aktivität, die an guten Tagen öfter vorkam (nur wenn deutlich, Schwelle wie in `activityShifts`).
6. Wort des Monats aus den Notizen (`noteWords`), nur wenn es genug Tage trägt.
7. Fotos des Monats als Raster, wenn mindestens 4.
8. Wendepunkte und Selbstversuche, die in den Monat fallen, mit Verweis auf ihre Seite.

Jahr:
1. Titel: „Dein 2026“ (bis 31.12. „Dein 2026 bisher“), Kennzahlen.
2. Jahr in Pixeln, klein (`yearPixels`), antippbar zur großen Ansicht.
3. Kapitel je Monat: Monatsfarbe (Mittel), stärkster Tag mit Notiz und Foto.
4. Die längste Phase guter Tage (`goodStreaks`) und der Monat mit dem höchsten Mittel. Bei ausgeschaltetem Schalter „Serie und Erfolge“ heißt sie „längste gute Phase“, ohne Serienwort.
5. Wendepunkte und Selbstversuche des Jahres mit Ergebnis-Kurzsatz (`verdictShort`).
6. Was gute Tage ausmacht: die stärksten Zusammenhänge aus `buildLinks`, im Wortlaut der Einblicke (keine Ursache).
7. Wörter des Jahres.
8. Gesundheit, wenn Health Connect an ist: Schlaf und Schritte im Jahresmittel, besser und schlechter Monat ohne Wertung („meiste Schritte im Juni“).
9. Abschluss: Zusammenfassungskarte mit Teilen-Knopf.

Abschnitte ohne genug Daten fallen weg statt leer zu stehen.

### Bildschirme

- `app/more/summaries.tsx`: Liste (E1).
- `app/summary/[key].tsx`: der Zeitstrahl. Einblendungen beim Scrollen (Reanimated, `useReducedMotion` beachten), Farben aus dem Theme, hell und dunkel. Je Tag im Zeitstrahl ein Menü mit „Nicht in Zusammenfassungen zeigen“.
- Teilen-Knopf je Abschnitt und am Ende: öffnet eine Vorschau der Story-Karte mit zwei Schaltern „Notiz zeigen“ und „Foto zeigen“ (beide aus), dann Teilen oder Speichern.

### Teilen-Karten (`components/summary/share/`)

- 1080 × 1920, SVG mit `toDataURL` wie `PixelsFullscreen`, Fußzeile mit Logo und „Daylight“.
- Kartentypen: Titelkarte mit Kennzahlen, Farbband bzw. Jahr in Pixeln, ein einzelner Tag, Abschluss.
- Fotos: über `expo-image-manipulator` verkleinert (lange Seite 1080) und als Base64 ins SVG gelegt. Ob `toDataURL` eingebettete Bilder auf Android mitnimmt, klärt Phase 0.

### Daten und Sicherung (eine Migration)

- `settings.summary_seen` text, gerätelokal, nicht in der Sicherung.
- `settings.summaries_enabled` boolean, Standard true, Teil der Sicherung (E10).
- Tabelle `summary_hidden_days` (`date` text, Primärschlüssel, `created_at`). In die JSON-Sicherung als optionales Feld ohne Versionssprung, wie `turning_points`. Ersetzen übernimmt die Liste der Sicherung, Zusammenführen vereinigt beide.
- Eintrag gelöscht: der Tag bleibt ausgeblendet, das schadet nicht.

## Phasen

Nacheinander im Worktree `/Users/paul/src/behla/daylight-zusammenfassungen`, ein oder mehrere Commits je Phase.

### Phase 1: Modell (`lib/summary/`, rein)
Zeiträume und Verfügbarkeit (`period.ts`), Auswahl der Tage (`highlights.ts`), Modell für Monat und Jahr (`build.ts`), dazu ein Hook, der die Quelldaten liest (Einträge, Fotos, Wendepunkte, Selbstversuche, Gesundheit, ausgeblendete Tage, Schalter „Serie und Erfolge“). Die Tabelle für ausgeblendete Tage gibt es erst in Phase 2: bis dahin nimmt das Modell die ausgeblendeten Tage als Parameter.
- Fertig, wenn: Tests decken Monatsgrenzen, Schaltjahr, Jahr „bisher“ ab 20.12., Mindesttage, Verteilung (höchstens ein Tag aus drei), schwere Tage gleich gewichtet, ausgeblendete Tage, Abschnitte ohne genug Daten fallen weg. Typecheck und alle Tests grün.

### Phase 2: Daten, Sicherung, Schalter
Eine Migration mit `summary_hidden_days`, `settings.summary_seen`, `settings.summaries_enabled`. Repository, JSON-Sicherung (Export, Ersetzen, Zusammenführen, Import-Vorschau falls sie Zählungen zeigt), Schalter „Zusammenfassungen“ unter Mehr › Design, Hook `useSummariesEnabled` analog zu `lib/streak/enabled.ts`.
- Fertig, wenn: Migration mit `npm run db:generate` erzeugt, `npx drizzle-kit check` sauber, Sicherungstests für alle drei Wege, ältere Sicherung ohne die Felder lässt Schalter und Liste in Ruhe.

### Phase 3: Bildschirme und Karte auf Heute
Liste `app/more/summaries.tsx` (Eintrag unter Mehr › Tagebuch, nur bei eingeschaltetem Schalter), Zeitstrahl `app/summary/[key].tsx` mit allen Abschnitten aus dem Zielbild, Menü je Tag zum Ausblenden, Karte `components/today/SummaryCard.tsx`. Texte in allen zehn Sprachen. Nach neuen Routen `npx expo customize tsconfig.json` laut `docs/development.md`.
- Fertig, wenn: Render-Tests für Liste, Zeitstrahl (mit Beispieldaten) und Karte (kommt, geht nach Öffnen oder Wegtippen, fehlt bei ausgeschaltetem Schalter), hell und dunkel aus Theme-Tokens, `useReducedMotion` beachtet.

### Phase 4: Story-Karten zum Teilen
Vorschau mit Schaltern „Notiz zeigen“ und „Foto zeigen“ (beide aus), PNG 1080 × 1920 per SVG und `toDataURL` wie `PixelsFullscreen`, Fotos verkleinert als Base64 eingebettet, Teilen und Speichern über `lib/export/files`. Kartentypen: Titel, Farbband bzw. Jahr in Pixeln, einzelner Tag, Abschluss.
- Fertig, wenn: Tests belegen, dass ohne Schalter weder Notiztext noch Foto im SVG landen; Teilen-Knopf an jedem Abschnitt und am Ende. Ob das eingebettete Foto im PNG auf dem Gerät erscheint, prüft Paul (lässt sich in Jest nicht prüfen).

## Abnahme

- Typecheck, alle Jest-Tests, `npx drizzle-kit check` grün; `scripts/check-manifest.mjs` meldet keine neue Berechtigung (falls ohne Build prüfbar, sonst `app.json` unverändert bei Berechtigungen).
- Keine neuen Pakete in `package.json`.
- Datenschutz: Kein Notiztext und kein Foto verlässt die App ohne den jeweiligen Schalter auf der Karte.
- Wortwahl: keine wertenden Wörter, keine Ursachen, keine Gedankenstriche, alle zehn Sprachen vollständig (`lib/i18n/__tests__/locales.test.ts`).
- Ziel-Prüffrage: Würde man den Zeitstrahl eines echten Jahres gern durchscrollen und eine Karte davon posten, ohne Sorge, aus Versehen etwas Privates zu zeigen?

## Nicht im Umfang

- Push-Benachrichtigung zur Zusammenfassung.
- Ein langes Gesamtbild, Video oder animierte Story.
- Wochen- oder Quartals-Zusammenfassungen.
- Versionsnummer, Updatehistorie, Release, Store-Texte, Screenshots (macht später `/deploy`).
- Eigenes Android-Modul fürs PNG; nur falls Pauls Gerätetest zeigt, dass eingebettete Fotos fehlen, als Folgeschritt.

## Offene Fragen

Keine. F1 bis F4 sind als E5, E10, E11 und E12 entschieden (Paul, 2026-11-29).

## Abweichungen beim Bau

- Phase 0 (Gerätetest vorab) entfällt als eigene Phase: der Bau läuft ohne Paul durch, der Gerätetest des PNGs mit Foto gehört zu Pauls Durchklick vor dem letzten Fixer (Planungs-Thread, 2026-11-29).
- Phase 1, Wörter: „Wort des Monats“ und „Wörter des Jahres“ zählen Tage je Wort mit demselben Zerlegen und denselben Stoppwörtern wie `noteWords` (`words()` aus `lib/insights/words.ts`), statt `noteWords` selbst zu nehmen. `noteWords` vergleicht gute mit weniger guten Tagen und erreicht innerhalb eines Monats seine Schwellen fast nie; gesucht ist hier das häufigste Wort (Monat ab 3 Tagen, Jahr ab 5 Tagen).
- Phase 1, ausgeblendete Tage: Ein ausgeblendeter Tag erscheint nirgends als einzelner Tag (Zeitstrahl, stärkster Tag eines Kapitels, Fotoraster), und seine Notiz zählt nicht für die Wörter. Kennzahlen, Mittelwerte, Farbband und Pixel zählen ihn weiter mit, weil sie keinen einzelnen Tag zeigen.
- Phase 1, Zusammenhänge: `buildSummary` rechnet sie nicht (E13). `summaryLinks(links)` nimmt das Ergebnis von `useLinks`, `useSummary` reicht es nach, sobald es da ist. Darum steht `links` nicht in `sections` des Jahres.
- Phase 1, Karte auf Heute: die reine Regel (welcher Zeitraum, bis zum 14., Jahr vor Dezember) steht schon als `summaryForCard` in `period.ts`, damit Phase 3 nur noch die Karte baut. Dazu `peekCached` in `lib/store/dataVersion.ts`, damit ein schon gerechnetes Modell ohne Gerüst-Zwischenschritt erscheint.
- Phase 2, ausgeblendete Tage: `useSummary(key, today)` liest sie selbst aus `summary_hidden_days` (`readSummaryHiddenDays` in `lib/summary/stored.ts`, gecacht je Datenversion); der Parameter aus Phase 1 ist weg. Aus- und Einblenden laufen über `hideFromSummaries` und `showInSummaries` mit `mutate`, die Datenversion und damit jedes gemerkte Modell ändert sich. „Alle Daten löschen“ leert die Tabelle, `clearJournal` nicht: sonst würde ein Ersetzen mit einer älteren Sicherung ohne das Feld die Liste leeren.
- Phase 2, Karte: `useSummaryForCard(today)` nimmt `settings.summary_seen` aus dem Store, wenn kein Schlüssel übergeben wird, und gibt bei ausgeschaltetem Schalter null zurück. `markSummarySeen(key, today)` setzt den Wert, aber nur für den Zeitraum, den die Karte heute anbietet (Fix nach Prüfung R1: sonst brächte ein älterer Monat aus der Liste die Karte zurück). `lib/summary/index.ts` bleibt rein; Hooks und Schreibfunktionen liegen in `enabled.ts`, `stored.ts` und `useSummary.ts`.
- Phase 2, Import-Vorschau: zeigt keine Zahl ausgeblendeter Tage, wie bei den Wendepunkten. Ein Ersetzen übernimmt die Liste der Sicherung; das ist ohne Hinweis vertretbar, weil sich ein Tag mit einem Tipp wieder ausblenden lässt.
- Fix nach Prüfung R1, ausgeblendete Tage: Ein Wendepunkt an einem ausgeblendeten Tag fehlt unter „Wendepunkte und Selbstversuche“, weil er den Tag mit Datum und Titel zeigen würde. Selbstversuche bleiben, sie umfassen viele Tage. Die Erholung nach einem schweren Tag steht im Modell nur als Ja/Nein (`recovered`), nicht mit Datum, damit ein später ausgeblendeter Tag nicht darüber auftaucht.
- Fix nach Prüfung R1, Zusammenhänge: `useLinks` rechnet immer über die letzten zwei Jahre bis heute. Darum zeigt nur das laufende und das Vorjahr „Was gute Tage ausmacht“ (`yearShowsLinks`); ältere Jahre lassen den Abschnitt weg, statt Zusammenhänge späterer Jahre als ihre auszugeben. Auch beim laufenden Jahr umfasst das Ergebnis das Vorjahr mit, wie auf „Einblicke“. Eigene Zusammenhänge je Jahr bräuchten ein Fenster je Jahr in `useLinks` (offen, siehe Bericht R1).
- Phase 3, Bildschirm: Der Zeitstrahl ist eine einzige `FlatList` (`summaryRows` in `lib/summary/rows.ts`): jeder Abschnitt, jeder Tag und jedes Kapitel ist eine Zeile, also werden nur Zeilen nahe am Bildschirm gebaut und ihre Fotos erst dann geladen. Im Jahr stehen die Tage des Zeitstrahls unter dem Kapitel ihres Monats, statt eines eigenen Abschnitts. „Was gute Tage ausmacht“ kommt als eigene Zeile nach den Wendepunkten, sobald `useLinks` etwas gefunden hat; solange nichts da ist, fehlt der Abschnitt.
- Phase 3, Einblendung: Jede Zeile merkt sich beim Layout einmal ihre Lage und blendet sich mit der Scrollposition auf dem UI-Thread ein (eigene Zelle über `CellRendererComponent`, Scroll über `useAnimatedScrollHandler`), ohne JS pro Scroll-Ereignis. Mit reduzierter Bewegung fällt beides weg.
- Phase 3, Ende: Auch der Monat endet mit einer Abschlusskarte („Das war dein November“), damit es „am Ende“ einen Platz für den Teilen-Knopf gibt. Die Plätze sind `ShareSlot` aus `components/summary/share.tsx` an jedem Abschnitt, jedem Tag und am Ende; Phase 4 füllt sie über den Kontext `SummaryShare`.
- Phase 3, ausgeblendete Tage: Das Menü je Tag ist ein Dialog mit „Nicht in Zusammenfassungen zeigen“. Damit ein Tag zurückkommen kann, listet `app/more/summaries.tsx` unter der Liste die ausgeblendeten Tage mit „Wieder zeigen“.
- Phase 3, Monatsnamen: `formatMonthInText` in `lib/dates` gibt den Monat so, wie er mitten im Satz steht („Dein November“, „Tu noviembre“), `formatMonthLong` schreibt ihn immer groß.
- Phase 4, Kartentypen: Neben Titel, Farbband bzw. Jahr in Pixeln, einzelnem Tag und Abschluss gibt es eine schlichte Abschnittskarte (Überschrift, Zeilen, Wörter, Fotoraster), weil jeder Abschnitt einen Teilen-Knopf hat (Vergleich, Aktivitäten, Wort bzw. Wörter, Fotos, Wendepunkte und Selbstversuche, Gute Phasen, Gesundheit). „Was gute Tage ausmacht“ hat wie in Phase 3 keinen Platz für einen Knopf.
- Phase 4, Schalter: Es gibt je Karte höchstens einen Text- und einen Fotoschalter, und nur, wenn etwas dahinter steht. Der Textschalter heißt nach dem, was er zeigt: „Notiz zeigen“ beim Tag, „Wörter zeigen“ bei Wort des Monats und Wörtern des Jahres (sie stammen aus den Notizen), „Titel zeigen“ bei Wendepunkten und Selbstversuchen (eigene Worte; ohne Schalter stehen dort nur „Wendepunkt“ bzw. „Selbstversuch“ mit Datum). Ohne Schalter stehen graue Platzhalter für Wörter und Fotos. Die Karte eines Tages zeigt Datum, Stimmung und Aktivitäten, aber keine Titel von Wendepunkten oder Selbstversuchen. Das Fotoraster nimmt höchstens 4 Fotos, über den Monat verteilt.
- Phase 4, Datenschutz im Code: `storyCard` (`components/summary/share/model.ts`) übernimmt Notiztext, Wörter, Titel und Fotos nur bei eingeschaltetem Schalter ins Kartenmodell, und `StoryCard` zeichnet nur das Modell. Fotos lädt die Vorschau erst beim Einschalten (`loadSharePhoto`, lange Seite 1080, JPEG), die Kopie des Manipulators im Cache wird sofort gelöscht, Ausschalten verwirft das Foto. `share.tsx` ist zum Ordner `share/` mit `index.tsx` geworden, die Importe bleiben gleich.
- Abschluss-Review, Gerätetest: Kein Durchklick vor dem letzten Fix (Paul, 2026-11-29). Ob das eingebettete Foto im PNG erscheint, prüft Paul später mit der Release-APK.
- Fix nach Abschluss-Review, Zeittests (E13 Punkt 7): Die beiden Leistungstests messen fünfmal und prüfen den schnellsten Lauf gegen die Grenze (100 ms für das Modell, 150 ms mit Lesen aus der Datenbank), weil parallele Jest-Worker einzelne Läufe bremsen. Der Nachweis bleibt: das Jahresmodell eines dreijährigen Tagebuchs mit mehreren Einträgen pro Tag bleibt unter etwa 100 ms. Die Tests zum Gerüst laufen mit Fake-Timern.
- Fix nach Abschluss-Review, Tageskarte: höchstens drei Reihen Aktivitäten, der Rest als „+N“; das Foto nimmt nur den Platz bis über der Fußzeile, abzüglich Raum für drei Zeilen Notiz. Auf der Abschnittskarte zählt ein „+N“ die Zeilen, die nicht mehr über die Fußzeile passen. Ein Test prüft mit acht langen Aktivitäten, Foto und Notiz, dass nichts in die Fußzeile ragt.
- E14, Aktivitäten auf Story-Karten: Die Tageskarte zeigt ohne Schalter graue Platzhalter in wenigen festen Breiten (auch die Länge eines Namens verrät nichts), die Aktivitätenkarte das Wort „Aktivität“. Der Hinweis unter den Schaltern nennt jetzt „Texte, Aktivitäten und Fotos“. Damit ist der Satz oben („Die Karte eines Tages zeigt Datum, Stimmung und Aktivitäten“) überholt.
- E15, angesehen: `markSummarySeen` speichert `seenKeyOf(period, today)`, also `"2026~"` für „2026 bisher“; `summaryForCard` vergleicht mit demselben Schlüssel.
- Übersetzungen nach Abschluss-Review: Englisch „What goes with good days“ und Niederländisch „Wat samengaat met goede dagen“ statt Formulierungen, die nach Ursache klingen. Polnisch ohne Monatsnamen im falschen Fall („w poprzednim miesiącu ({{month}})“, „podsumowanie za {{month}}“) und mit „w … dniach“, Türkisch mit Endungen („{{month}} ayına“, „{{count}} günde“), Spanisch „Etapas buenas“ statt des Serienworts „rachas“. Deutsch bleibt „Was gute Tage ausmacht“ wie im Plan (siehe offene Empfehlung im Bericht).
- Aufräumen nach Abschluss-Review (ohne Verhaltensänderung): Die Texte jedes Abschnitts stehen einmal in `lib/summary/texts.ts` für Bildschirm und Karte. Das Kartenmodell liegt als `lib/summary/share.ts` (samt `ShareTarget`) statt unter `components/summary/share/model.ts`, `wrapText` in `StoryCard.tsx`. `ShareSlot` ist durch `ShareButton` mit einfachen Props (`section`, `day`) ersetzt, der Kontext `SummaryShare` gibt nur noch die Funktion zum Öffnen der Vorschau. Zählen je Stimmung und Vorlesetext der Pixel (`daysPerLevel`, `levelsSpoken`, `pixelsSpoken` in `lib/insights/pixels.ts`), das Pixelraster (`PixelCells`), die Logo-Fußzeile (`LogoFooter`), `activityNames` (`components/insights/names.ts`), die Reihenfolge der Aktivitäten (`activitiesInOrder` in `lib/catalog/catalog.ts`) und die Zeile ohne Seite dahinter (`InfoLine`, vorher `Fact` und ein Zweig in `LinkFindingRow`) gibt es je einmal. `InfoLine` hat die Maße von `ActivityLine` (Mindesthöhe 48), die Zeilen unter „Gute Phasen“ und „Gesundheit“ werden dadurch ein paar Punkte höher. `YearSection` kennt `links` nicht mehr, `YearChapter.day`, `summariesEnabled()` und der Parameter `seenKey` von `useSummaryForCard` sind weg. `availableSummaries` liefert die Tage je Zeitraum mit, die Liste zählt nicht mehr selbst.
- Geteilte Karte im Cache: bleibt als PNG im Cache, bis dieselbe Karte erneut geteilt oder „Alle Daten löschen“ gewählt wird, weil die Ziel-App die Datei nach dem Schließen des Teilen-Dialogs noch lesen kann. Der Kommentar in `share/photo.ts` sagt das jetzt so.
