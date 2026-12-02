# Dauer-Skalen über Monat und Jahr aufsummiert

## Status

Umgesetzt am 2026-12-02 auf `main` (abb72fc), nach einem Fach-Review mit zwei Prüfern überarbeitet. Druckbild mit Chrome headless geprüft, noch nicht auf dem Gerät. Keine Version gehoben, das macht `/deploy`.

## Was es ist

Wer eine Dauer-Skala führt (Sport, Lesen), sieht in der Monats- und Jahreszusammenfassung den Abschnitt „Wofür du dir Zeit genommen hast“: je Skala die Minuten insgesamt und an wie vielen Tagen, den typischen Tag, den längsten Tag und den Vorzeitraum. Im PDF-Bericht steht je Monat neben „Ø Sport“ die Spalte „Sport gesamt“ mit Minuten und Tagen.

## Entscheidungen

- **Nie nur die Summe (AGENTS.md):** Zur Summe gehören die Tage, der typische Tag (Median) und der längste Tag. Den längsten Tag nennt die Zeile nur, wenn er über dem Median liegt; bei lauter gleichen Tagen sagte er nichts. Ein eigener üblicher Bereich je Dauer-Skala wie bei der Stimmung ist offen.
- **0 Minuten sind kein Tag:** Ein Wert von 0 zählt weder in Summe, Tagen und Median noch im PDF-Schnitt (`durationDays` in `lib/insights/scales.ts`). In der App entsteht keine 0, beim Import schon. Ein Tageswert ist wie überall die Summe der Einträge, gedeckelt auf 24 h.
- **Nur gezeigte Tage:** Der Abschnitt nennt Tage mit Datum und Minuten, deshalb rechnet er wie Wörter und Top-Aktivitäten nur mit Tagen, die nicht aus den Zusammenfassungen genommen sind (E6). Ein ausgeblendeter Tag fehlt auch in der Summe, sonst hätte sich die Zeile widersprochen („4 h 30 min an 3 Tagen, am längsten 40 min“) oder einen einzelnen ausgeblendeten Tag verraten.
- **Vorzeitraum wie beim Stimmungsvergleich:** nur mit genug Tagen mit Eintrag auf beiden Seiten (`MIN_MONTH_DAYS`, `MIN_YEAR_DAYS`), damit ein Tagebuch, das am 30. Oktober begann, nicht als Oktober verglichen wird. Ein Jahr „bisher“ bekommt keinen Vorzeitraum, weil sein Teil gegen ein ganzes Jahr stünde. Ob dort stattdessen derselbe Zeitraum des Vorjahrs stehen soll, ist offen.
- **Nur aktive Skalen:** Archivierte Dauer-Skalen erscheinen weder in der Zusammenfassung noch im Bericht, auch nicht in älteren Zeiträumen.
- **Teilen:** Skalennamen gelten als privat wie Aktivitäten (E14) und kommen nur mit dem Schalter „Namen zeigen“ auf die Karte. Die Karte zeigt je Skala nur Summe und Tage, weil eine Zeile dort rund 30 Zeichen fasst, und ohne Doppelpunkt, an dem eine Karte ohne Namen sonst trennt.
- **PDF, Summe ohne Mindestmenge:** Der Monatsschnitt braucht weiter 5 Werte, die Summe keine. Ein Monat, den der Zeitraum anschneidet, nennt darunter seine Tage im Zeitraum („4. bis 30. Sep.“), damit eine kleine Summe am Rand nicht wie ein Einbruch aussieht. Ein Hinweis unter der Tabelle erklärt „gesamt“.
- **PDF, Breite:** Summe und Tage stehen zweizeilig in einer Zelle, Köpfe dürfen umbrechen. Mit mehr als 7 Spalten (`MONTH_COLUMNS_BESIDE`) steht die Monatstabelle unter der Verteilung über die volle Breite, mit mehr als 10 (`MONTH_COLUMNS_FULL`) in kleinerer Schrift und mit Umbruch in den Zellen. Gemessen bei 527 px Inhaltsbreite (A4): bis zu drei Bewertungs- und vier Dauer-Skalen mit Schlaf passen.
