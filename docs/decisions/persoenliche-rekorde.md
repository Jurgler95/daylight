# Persönliche Rekorde im Jahresrückblick

## Worum es geht

Die Jahreszusammenfassung zeigt Tage, die gegenüber dem eigenen Jahr herausstechen, etwa den Tag mit den meisten Wörtern oder die größte Achterbahn. Gerechnet wird in `lib/summary/records.ts`, gezeigt in `components/summary/RecordsSection.tsx`. Ein Rekord erscheint nur, wenn er für diese Person etwas bedeutet, sonst fehlt er ohne Hinweis.

## Entscheidungen

1. **Kein Rekord bei Gleichstand.** Welcher von zwei gleichen Tagen gewinnt, wäre Zufall. Zwei Rekorde haben eine zweite Regel: Bei gleich großem Aufschwung gewinnt der schnellere, bei gleich großer Achterbahn der Tag mit mehr Stufen, dann mit mehr Einträgen.
2. **Die Achterbahn ist der Abstand zwischen höchster und niedrigster Stimmung**, mindestens drei Stufen. Die Zahl verschiedener Stufen wäre falsch: Mies und Super an einem Tag sind bewegter als Okay, Gut, Super. Hat der Aufschwung am selben Tag denselben Abstand, steht nur er da.
3. **„Zurück nach … Tagen“ meint die Aktivität, nicht das Tagebuch.** Lag in der Lücke eine Pause von mehr als 30 Tagen ganz ohne Eintrag, zählt sie nicht. Was am selben Tag nach gleich langer Lücke zurückkommt, etwa nach einer Reise, steht zusammen in einer Zeile.
4. **An schweren Tagen keine Hinweise auf Aktivitäten.** Lag der Tag unter dem üblichen Bereich (`usualRanges`) oder auf einer der zwei untersten Stufen, entfallen „Zum ersten Mal“, „Zurück nach …“ und „Selten“. Sonst feiert der Rückblick den ersten Besuch im Krankenhaus. Die feste Grenze schützt Menschen, bei denen schwere Tage zur Norm gehören. Bei „Selten“ rückt kein anderer Tag nach, weil „am meisten“ dann nicht stimmte.
5. **Selten ist eine Aktivität an höchstens 5 Prozent der Tage, seit es sie gibt.** Auf das ganze Jahr gerechnet wäre alles selten, was im Dezember beginnt. „Selten“ entfällt, wenn „Zum ersten Mal“ oder „Zurück nach …“ am selben Tag dieselben Aktivitäten nennt.
6. **Aktivitäten aus einer Gruppenvorlage sind kein erstes Mal.** Ihr erster Tag sagt nur, wann die Vorlage übernommen wurde. Das gilt, solange Name und Symbol die der Vorlage sind (`isTemplateActivity`).
7. **Ausgeblendete Tage** bekommen keinen Rekord. Sie unterbrechen aber eine Lücke und verhindern ein falsches erstes Mal.
8. **Mindestmengen:** Mengen vergleichen nur Tage, an denen es sie gibt (Schreibtage mit Schreibtagen), Gesundheitswerte brauchen 30 abgeschlossene Tage und einen Mindestabstand zum üblichen Wert.
