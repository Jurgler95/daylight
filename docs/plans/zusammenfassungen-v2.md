# Zusammenfassungen, zweite Runde: dichter und schöner

Stand: 2026-11-29, Status: Plan freigegeben, Bau startet (Branch `feature/zusammenfassungen-v2` von `integration/2026-11-27`, Stand 1.1.6)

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
