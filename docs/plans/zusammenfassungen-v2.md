# Zusammenfassungen, zweite Runde: dichter und schöner

Stand: 2026-11-29, Status: gebaut (2026-11-29), Branch `feature/zusammenfassungen-v2` von `integration/2026-11-27`, Stand 1.1.6

## Kurzfassung

Paul nach dem ersten Test von 1.1.5/1.1.6: Die Zusammenfassungen wirken zu leer. Abschnitte sollen stärker zusammengefasst werden, der Monat zeigt die Top 3 Wörter statt einem, die PNG-Story-Karten sollen mehr Daten auf einmal tragen, und insgesamt soll alles cooler aussehen. Grundlage ist der erste Plan `docs/plans/zusammenfassungen.md` (Entscheidungen E1 bis E15 gelten weiter, besonders Datenschutz E4/E14, Wortwahl E5, Leistung E13) und die Repo-Regel „nie nur der Schnitt“ in `AGENTS.md`.

## Ausgangslage

- Modell: `lib/summary/build.ts` (Abschnitte `MonthSection`, `YearSection`), Texte `lib/summary/texts.ts`, Auswahl der Tage `lib/summary/highlights.ts`, Zählung über und unter dem üblichen Bereich `usualCounts` in `lib/insights/usual.ts`.
- Bildschirm: `components/summary/` (`sections.tsx`, `SummaryTimeline.tsx`, `SummaryDayCard.tsx`, `PixelsSection.tsx`), Route `app/summary/[key].tsx`.
- Story-Karten: Modell `lib/summary/share.ts` (`StoryCardModel`, `cardPrivacy`), Zeichnung `components/summary/share/StoryCard.tsx` (SVG 1080 × 1920, `toDataURL`), Vorschau mit Schaltern `SharePreview.tsx`.
- Heute je Abschnitt eine eigene Karte mit wenig Inhalt: Titel, Farbband, Vergleich, Aktivitäten, ein Wort, Fotos, Meilensteine stehen einzeln.

## Entscheidungen

| Nr. | Entscheidung | Begründung | von |
|---|---|---|---|
| V1 | Monat und Jahr beginnen mit einem großen Überblick „auf einen Blick“: Titel, Farbband bzw. Pixel, Schnitt, Tage über und unter dem üblichen Bereich, Vergleich mit dem Vormonat bzw. Vorjahr, Tage, Einträge, Fotos. Ersetzt die getrennten Abschnitte Titel, Farbband und Vergleich. | Zu leer, zu viele dünne Abschnitte. | Paul, 2026-11-29 |
| V2 | Ein Abschnitt „Was deinen Monat geprägt hat“ (Jahr: „… dein Jahr …“) fasst Top 3 Aktivitäten (Tage), die Aktivität guter Tage und die Top 3 Wörter des Monats (Jahr: Top 5) zusammen. | Paul: Top 3 Wörter, mehr zusammenfassen. | Paul, 2026-11-29 |
| V3 | Neue Story-Karte „Überblick“, die als erste angeboten wird: Titel, Farbband bzw. Pixel, große Kennzahlen (Schnitt, über, unter, Tage), Top 3 Aktivitäten, Top 3 Wörter, ein Tag mit Foto. Die übrigen Karten werden ebenfalls dichter (mehrere Kennzahlen und Zeilen je Karte). | Paul: PNG-Karten sollen mehr Daten auf einmal tragen. | Paul, 2026-11-29 |
| V4 | Datenschutz unverändert: Aktivitätsnamen, Wörter, Notizen, Titel und Fotos nur per Schalter, je Karte neu aus. Ohne Schalter bleibt die Karte trotzdem voll: Symbole der Aktivitäten statt Namen, Anzahl statt Wörter, Platzhalter mit Stimmungsfarbe statt Foto. | E4, E14 gelten weiter; die Karte soll auch ohne Privates nicht leer wirken. | Grundsatz |
| V5 | Look: kräftiger und magazinartiger. Hintergrund mit einem Verlauf aus den Stimmungsfarben des Zeitraums, große Zahlen, Panels mit runden Ecken, klare Hierarchie, Motive der Jahreszeit wo es passt (`lib/seasons`). Hell und dunkel aus dem Theme, Kontrast mindestens 4,5:1 für Text. | Paul: insgesamt cooler. | Paul (Ziel), Umsetzung Vorschlag |
| V6 | Keine neuen Pakete, keine Migration, keine neuen Berechtigungen. | Haltung der App. | Grundsatz |
| V7 | Beim Teilen stehen alle Schalter (Notiz, Wörter, Titel, Aktivitäten, Foto) von Anfang an auf an, jeder lässt sich je Karte ausschalten. Ersetzt den Standard „aus“ aus E4 und E14. | Paul nach dem Test auf dem Gerät. | Paul, 2026-11-29 |
| V8 | Die Überblick-Karte zeigt den besten Tag des Zeitraums (höchste Stimmung, dann Schnitt, ein Tag mit Foto vor einem ohne), nicht den mit den meisten Fotos. Zur Wahl stehen unter „Tag auf der Karte“ die zwölf besten Tage, auch ohne Foto (dann eine Kachel in der Stimmungsfarbe, die nie die Tage je Stimmung verdrängt). | Niemand teilt eine Karte mit dem schwersten Tag. | Paul, 2026-11-29 |

## Phasen

### Phase 1: Modell und Bildschirm verdichten
Modell um Top 3 Aktivitäten, Top 3 Wörter (Jahr Top 5) und die Überblicksdaten erweitern, Abschnitte nach V1 und V2 zusammenlegen, Bildschirm umbauen. Zeitstrahl der Tage bleibt, die Tageskarten werden etwas reicher (Stimmungsfarbe als Akzent, größeres Foto).
- Fertig, wenn: Tests für Top 3 Wörter und Aktivitäten (Gleichstand, weniger als 3, ausgeblendete Tage, Aktivitäten, die die Stimmung beschreiben, bleiben außen vor wie bisher), Render-Tests der neuen Abschnitte, Leistungstest grün.

### Phase 2: Story-Karten neu
Überblick-Karte nach V3, dichtere Abschnittskarten, Look nach V5, Platzhalter nach V4. Sichtprüfung: Karten als SVG ausgeben und mit `rsvg-convert` (unter `/opt/homebrew/bin`) in PNG umwandeln und ansehen, falls sich das SVG in Jest serialisieren lässt; sonst im Bericht sagen, dass nur Paul auf dem Gerät prüfen kann.
- Fertig, wenn: Tests belegen für jeden Kartentyp, dass ohne Schalter kein Name, kein Wort, keine Notiz, kein Titel und kein Foto im SVG steht; nichts läuft in die Fußzeile (vorhandene Tests erweitern); hell und dunkel.

### Phase 3: Feinschliff Bildschirm
Überblick oben auf dem Bildschirm mit demselben Look wie die Karte (Verlauf, große Zahlen), Einblendung beim Scrollen weiter auf dem UI-Thread und mit `useReducedMotion`, Abstände und Typografie vereinheitlichen.
- Fertig, wenn: Render-Tests grün, hell und dunkel aus Theme-Tokens, keine Arbeit pro Scroll-Ereignis im JS-Thread.

## Abnahme

- Typecheck, alle Jest-Tests grün, keine neuen Pakete.
- Datenschutz wie V4, Wortwahl ohne Wertung und ohne Ursachen, Regel „nie nur der Schnitt“ eingehalten.
- Texte in allen zehn Sprachen, kurz, keine Gedankenstriche.
- Ziel-Prüffrage: Wirkt eine Monats-Zusammenfassung jetzt voll und schön genug, dass man die Überblick-Karte gern postet, auch mit allen Schaltern aus?

## Nicht im Umfang

- Zusammenhänge je Jahr, eigenes Android-Modul für Fotos im PNG, Video oder animierte Story.
- Versionsnummer, Updatehistorie, Release (macht danach der Planungs-Thread).

## Offene Fragen

Keine.

## Abweichungen beim Bau

- Phase 1, Modell: Monat und Jahr teilen die Felder des Überblicks und von „geprägt“ (`SummaryBase` in `lib/summary/build.ts`): `stats`, `usual` (Tage über und unter dem üblichen Bereich im Zeitraum, ausgeblendete Tage mitgezählt wie die übrigen Kennzahlen), `comparison`, `topActivities`, `goodDayActivity`, `words`. Phase 2 nimmt sie direkt für die Karten. `comparison` (`PeriodComparison`, vorher `MonthComparison`) gibt es nur noch mit genug Tagen auf beiden Seiten (Monat 5, Jahr 30); die eigenen Tage über und unter stehen ohne Vergleich in `usual`. `MonthUsual` heißt `UsualDays`, `topActivity` und `word` sind zu `topActivities` und `words` geworden.
- Phase 1, Jahr: bekommt ebenfalls den Vergleich mit dem Vorjahr (ein Jahr „bisher“ gegen das ganze Vorjahr), Top 3 Aktivitäten und die Aktivität guter Tage, weil V1 und V2 für beide gelten.
- Phase 1, ausgeblendete Tage: Top 3 Aktivitäten zählen wie die Wörter nur die gezeigten Tage, weil sie jetzt im selben Abschnitt wie die Wörter stehen und Inhalt eines Tages nennen. Vorher zählte die „Aktivität des Monats“ ausgeblendete Tage mit. Die Aktivität guter Tage vergleicht weiter über alle Tage, wie Schnitt und Farbband.
- Phase 1, Gleichstand: Bei gleich vielen Tagen gewinnt die Aktivität mit der kleineren Id und das Wort in alphabetischer Reihenfolge, damit sich die Reihenfolge nie verschiebt.
- Phase 1, Abschnitte: Monat `overview`, `shaped`, `timeline`, `photos`, `milestones`; Jahr `overview`, `shaped`, `chapters`, `phases`, `milestones`, `health`, `closing`. Später (2026-12-02) kam in beiden nach `shaped` der Abschnitt `durations` dazu, die Minuten der Dauer-Skalen, siehe `docs/decisions/dauer-summen.md`. Weggefallen sind Titel, Farbband bzw. Pixel, Vergleich, Aktivitäten, Wort des Monats und Wörter des Jahres als eigene Abschnitte. „Was gute Tage begleitet“ kommt jetzt vor „Gesundheit“, sonst vor das Ende. Die Pixel im Überblick öffnen weiter die große Ansicht.
- Phase 1, Story-Karten als Übergang: Der Überblick teilt bis Phase 2 die bisherige Titelkarte (Tage, Einträge, Fotos, Farbband bzw. Pixel), „geprägt“ eine Abschnittskarte mit den Aktivitätszeilen und den Wörtern, mit beiden Schaltern („Aktivitäten zeigen“, „Wörter zeigen“). Die Kartentypen Farbband und Pixel samt Legende sind entfernt, weil kein Abschnitt sie mehr anbietet.
- Phase 1, Texte: neu `summary.overview`, `summary.shaped`, `summary.activities.days`, `summary.comparison.year`, `summary.usual.detailPreviousYear`; entfernt `summary.band`, `summary.word`, `summary.words`, `summary.comparison.title`, `summary.usual.section`, `summary.usual.detail`. Englisch „What shaped your month“, Niederländisch „Wat je maand kleurde“, Indonesisch „Yang mewarnai bulanmu“, Polnisch „Co wypełniło Twój miesiąc“, damit es nicht nach Ursache klingt.
- Phase 1, Tageskarte: Streifen in der Stimmungsfarbe am linken Rand, das erste Foto über die ganze Breite (180 hoch, expo-image dekodiert in Anzeigegröße), die Notiz darüber in voller Breite.
- Phase 2, Überblick-Karte (V3): Kartentyp `overview` statt der Titelkarte. Oben Farbband bzw. Pixel, darunter vier große Zahlen (Schnitt, darüber, darunter, Tage), was nicht passt als Zeile („30 Einträge · 7 Fotos“), der Hinweis, was darüber und darunter heißt, und der Vergleich mit dem Vormonat bzw. Vorjahr (Schnitt, dann Tage darüber und darunter beider Zeiträume). Darunter zwei Spalten: Top 3 Aktivitäten mit Tagen und die Wörter mit Tagen. Unten ein Tag mit Foto (der Tag des Zeitstrahls mit den meisten Fotos, bei Gleichstand der frühere), nur wenn noch Platz ist; beim Jahr reicht der Platz unter den Pixeln meist nicht, dann fehlt der Tag. Die Aktivität guter Tage steht nur auf der Karte „geprägt“, weil die Überblick-Karte sonst überläuft. Der Überblick bietet jetzt alle drei Schalter („Wörter zeigen“, „Aktivitäten zeigen“, „Foto zeigen“).
- Phase 2, Platzhalter (V4): Aktivitäten zeigen ohne Schalter ihr Symbol (Icon-Schrift `material-community` als SVG-Text, `lib/icons/glyph.ts`), der Name fehlt und die Tage rücken an seine Stelle; auf der Tageskarte runde Symbol-Pillen. Das neutrale Wort „Aktivität“ (`summary.share.activity`) ist entfernt. Wörter ohne Schalter: grauer Balken fester Breite und die Zahl der Tage. Fotos ohne Schalter: Kachel in der hellen Stimmungsfarbe des Tages mit dem Stimmungssymbol (Tag, Überblick) bzw. einem Punkt (Fotoraster).
- Phase 2, dichtere Karten: Abschnitts- und Tageskarten bekommen unten ein Panel mit dem Zeitraum: Farbband bzw. Pixel und die vier großen Zahlen, auf der Tageskarte nur die Farben, der Tag darin umrandet. Es füllt nur den Platz, den der Abschnitt frei lässt (erst Farben und Zahlen, sonst nur Zahlen, sonst nichts); auf der Tageskarte wird es vorab reserviert, das Foto nimmt den Rest. Fotos des Monats zeigen dazu Fotos und Tage als große Zahlen, die Abschlusskarte die vier Zahlen unter den Farben.
- Phase 2, Look (V5): Hintergrund als Verlauf von der hellen Farbe der häufigsten Stimmung über die zweithäufigste zur Seitenfarbe (ohne Stimmungen der Glow), Panels in `surface` mit runden Ecken, Text nur auf Panels oder auf den hellen Stimmungsfarben. Ein Test prüft `text` und `textMuted` gegen alle Zwischenstufen des Verlaufs in hell und dunkel (mindestens 4,5:1). Motive der Jahreszeit des Monats (`appearanceOf(seasonOf(...))`) oben rechts, nur wenn jahreszeitliche Designs eingeschaltet sind; sonst und beim Jahr Ring und Spirale des Logos in den Backdrop-Farben.
- Phase 2, Sichtprüfung: Die Karten lassen sich in Jest rendern; ein Hilfsskript außerhalb des Repos (`.orchestrierung/zf2/visual/`, nicht committet) übersetzt den Baum in SVG, ersetzt die Icon-Glyphen durch Pfade aus der Schrift (rsvg auf macOS sieht die Schrift nicht) und wandelt mit `rsvg-convert` in PNG. Ob `react-native-svg` die Icon-Schrift beim `toDataURL` auf Android zieht, lässt sich nur auf dem Gerät prüfen (expo-font meldet sie beim `ReactFontManager` an, den auch `react-native-svg` nutzt).
- Phase 3, Verlauf geteilt: Die Formel des Hintergrunds steht jetzt einmal in `components/summary/MoodGround.tsx` (`groundStops`, `GroundGradient`), die Karte und der Bildschirm nutzen sie; `periodTones` (vorher `tones` in `share.ts`) ist exportiert. Gezeichnet wird auf dem Bildschirm mit `react-native-svg` (kein neues Paket), einmal je Stimmungen und Theme, nicht beim Scrollen. Der Kontrasttest prüft `text` und `textMuted` jetzt über `groundStops` gegen jeden Weg des Verlaufs, damit Karte und Bildschirm nicht auseinanderlaufen.
- Phase 3, Überblick oben: `SummaryHero` statt `SummaryHeading`. Auf dem Verlauf stehen nur Eyebrow (jetzt in `text` statt `accent`, weil nur `text` und `textMuted` auf dem Verlauf geprüft sind), Titel und Teilen; Farbband bzw. Pixel, Zahlen, Hinweis und Vergleich liegen auf einem Panel in `surface` wie auf der Karte. Während das Modell rechnet, steht derselbe Kopf auf dem Glow ohne Panel, damit nichts springt.
- Phase 3, große Zahlen: wie auf der Karte vier große Zahlen (Schriftgröße `display`, zwei mal zwei, Schnitt in der Stimmungsfarbe, die übrigen im Akzent), Einträge und Fotos als eine Zeile („30 Einträge · 7 Fotos“). Die Aufteilung (`overviewSplit`, `BIG_FIGURES` in `texts.ts`) teilen Karte und Bildschirm; `CARD_FIGURES` ist entfallen.
- Phase 3, Abstände und Typografie: Unterüberschriften in Karten („Aktivitäten“, „Wörter aus deinen Notizen“) in Großbuchstaben als `caption` wie die Beschriftungen der Zahlen und die Spaltenköpfe der Karte; Abstand über der Überschrift des Zeitstrahls wie über den Kapiteln (`spacing.md`); Farbband etwas höher (32). Die Einblendung beim Scrollen bleibt wie in Phase 3 des ersten Plans (UI-Thread, aus mit reduzierter Bewegung).
- Abschlussreview, Tage je Stimmung (V4): Die Überblick-Karte füllt den Platz unter allem anderen mit den Tagen je Stimmung (alle fünf Stufen, ausgeblendete Tage mitgezählt wie die Farben). Mit Platz eine Zeile je Stimmung mit Symbol, Name, Tagen und Balken, sonst ein geteilter Balken mit Symbolen und Tagen darunter, sonst nichts. So bleibt die Karte auch voll, wenn jemand nur Stimmungen erfasst. Stimmungsnamen gelten wie auf der Tageskarte nicht als privat. Neuer Text `summary.overview.moods`.
- Abschlussreview, Platz der Überblick-Karte: Die Aufteilung steht als reine Funktion in `lib/summary/cardLayout.ts` (`overviewLayout`, dazu die Maße der Karte und `wrapText`). Das Modell lässt den Tag mit Foto weg, wo kein Platz ist, und `cardPrivacy` bekommt dafür den `CardContext`: „Foto zeigen“ erscheint nur, wenn der Tag gezeichnet wird, sonst wird auch kein Foto geladen. Beim Jahr ist das fast immer so.
- Abschlussreview, zwei Spalten: Aktivitäten und Wörter zeigen nebeneinander nicht mehr Zeilen als die kürzere Spalte, mindestens drei; das Jahr zeigt deshalb drei statt fünf Wörter auf der Karte.
- Abschlussreview, Vergleich: Haben die Zeiträume deutlich verschieden viele Tage mit Eintrag (mehr als das 1,25-Fache, etwa ein Jahr „bisher“ gegen das ganze Vorjahr), stehen die Tage darüber und darunter als Anteil („8 % der Tage darüber, 5 % darunter, 2025 18 % und 19 %“, `summary.usual.detailPreviousShare`, `detailPreviousYearShare`), wie bei Trends und Wendepunkten. `UsualDays` hat dafür `days`.
- Abschlussreview, Kleinigkeiten: Einträge und Fotos in der Zeile unter den Zahlen mit eigener Mehrzahl (`summary.overview.entries`, `photos`); der Schnitt trägt seine Stufe im Modell (`level` an der Kennzahl, `roundLevel`), Karte und Bildschirm färben gleich; Türkisch „Ayına eşlik edenler“ statt „belirleyenler“; `periodTones` und die Tage je Stimmung (`moodDays`) stehen in `build.ts`.
