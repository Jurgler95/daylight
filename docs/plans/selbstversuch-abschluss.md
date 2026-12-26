# Abschluss eines Selbstversuchs

Stand: 2026-12-26, Status: gebaut, noch nicht auf einem Gerät geprüft. Grundlage: 1.9.0 (`1a1fd49`), Branch `feature/selbstversuch-abschluss`.

## Kurzfassung

Wer einen Selbstversuch bis zum letzten Tag durchhält, bekommt am Tag danach eine Benachrichtigung, eine farbige Karte auf Heute und beim ersten Öffnen des Vergleichs eine kurze Feier. Gefeiert wird das Durchhalten, nie das Ergebnis: Kein Text sagt, wie der Vergleich ausfällt, und keiner verspricht einen, wenn die Tage nicht reichen. Wer vorzeitig aufhört, bekommt einen ruhigen Satz, keine Feier und keine Benachrichtigung.

## Ausgangslage

- Der Zustand eines Selbstversuchs folgt allein aus Start und Ende. „Jetzt beenden“ und ein Nein kürzen das Ende, danach ist nicht mehr zu sehen, ob er regulär fertig wurde.
- `ExperimentDoneCard` steht grau und weit unten auf Heute, `result_seen` nimmt sie weg.
- Benachrichtigungen plant `lib/notifications/plan.ts` rein, `useReminderSync` stellt sie nach jedem Schreiben neu. Briefe (`capsule`) sind das Vorbild.
- Vor dem Bau: 182 Test-Suiten, 1981 Tests grün.

## Entscheidungen

| Nr. | Entscheidung | Begründung | von |
|---|---|---|---|
| A1 | Benachrichtigung, Karte und Enthüllung samt Sonderfällen und Datenbankfeld | Der Abschluss ging bisher unter. | Paul, 2026-12-26 |
| A2 | Wer Benachrichtigungen nie erlaubt hat, wird nicht gefragt | Die Karte auf Heute reicht. | Paul, 2026-12-26 |
| A3 | Nach „Jetzt beenden“ steht der ruhige Satz nur auf der Vergleichsseite, die ruhige Karte kommt nur nach einem Nein | Wer selbst beendet, steht schon im Vergleich. | Paul, 2026-12-26 |
| A4 | „28 Tage geschafft“, darunter „An 27 Tagen mit Ja beantwortet“, ohne Antworten nur die Tage | Jedes Nein beendet den Versuch, „25 von 27“ kann es nicht geben. | Annahme |
| A5 | „Schließen“ auf der Karte gilt als gesehen, danach keine Feier | Wer schließt, will Ruhe. Kein zweites Feld. | Annahme |
| A6 | War das Handy aus, kommt die Meldung beim Einschalten nach | Sie kommt nur einmal, wie ein Brief. | Annahme |
| A7 | Feld `experiments.ended_early`; Bestand und alte Sicherungen leiten es aus dem gespeicherten Nein ab | Kleinster Wert, der die Fälle trennt. Ein altes „Jetzt beenden“ bleibt unerkannt, galt aber sofort als gesehen. | Annahme |
| A8 | Karte direkt nach der Post von dir, Uhrzeit wie bei Briefen, eigener Kanal „Selbstversuche“ | Der Eintrag des Tages bleibt oben, Kanäle lassen sich einzeln stummschalten. | Annahme |
| A9 | Auch nach einem Nein steht der ruhige Satz auf der Vergleichsseite | Gleiche Worte an beiden Orten. | Annahme |

## Phase 1: Alles

- **Feld und Regeln:** `ended_early` (nicht leer, Vorgabe falsch), gesetzt von „Jetzt beenden“ und einem Nein, zurückgesetzt von neuen Daten. Migration mit UPDATE für den Bestand. Sicherung optional, ohne Versionssprung.
- **Abschluss (`lib/experiments/finish.ts`):** `early`, `few` (regulär, aber kein Vergleich) oder `result`. Karte, Benachrichtigung und Seite fragen dieselbe Funktion.
- **Benachrichtigung:** am Tag nach dem Ende, ohne Titel des Versuchs, eine je Tag. Bei einem Versuch öffnet der Tipp den Vergleich, bei mehreren die Liste. „Dein Ergebnis ist da“ nur, wenn die Tage schon reichen, sonst neutral. Der Link gehört in die Signatur des Plans.
- **Karte auf Heute:** farbig, Häkchen, voller Balken. Ruhig und grau nach einem Nein. Bei mehreren eine nach der anderen.
- **Enthüllung:** rund 2,5 Sekunden, einmal, per Tipp überspringbar, bei reduzierter Bewegung sofort das letzte Bild. Beginnt erst entsperrt und im Vordergrund, erst dann gilt der Vergleich als gesehen.
- **Texte** in zehn Sprachen, Datenschutzseite nennt die neue Benachrichtigung.
- **Tests:** Migration, Repository, Sicherung und Zusammenführen, Plan und Abgleich, Karte, Enthüllung mit App-Sperre, Überspringen und reduzierter Bewegung.
- **Fertig, wenn:** `npm run typecheck`, `npx jest` und `npm run db:check` grün sind und die Doku den Stand beschreibt.

## Abnahme

Ziel-Prüffrage: Bekommt jemand, der 28 Tage durchhält, auf jedem Weg (Meldung hinter der App-Sperre, Karte, Liste, Import einer alten Sicherung) genau eine Feier, die nichts verspricht, was der Vergleich nicht zeigt, und jemand, der vorzeitig aufhört, auf keinem Weg eine?

Am Emulator, mit Screenshots: Karte, ruhige Karte, Enthüllung, Benachrichtigung samt Tipp.

## Nicht im Umfang

Abzeichen „Erster Selbstversuch“, Abschlussfrage „Behältst du es bei?“, Frage nach der Berechtigung, neuer Schalter in den Einstellungen, Änderungen an Vergleich und Urteil.

## Abweichungen beim Bau

- Die Vergleichsseite zählt als „beschäftigt“: Serien-Feier, Sterne und die Frage nach dem angefangenen Eintrag warten dort. Umgekehrt wartet die Feier, solange ein Blatt oder diese Frage darüberliegt.
- Die gemeinsame Meldung für mehrere führt zur Liste statt zu Heute, weil die Karten dort nach 14 Tagen verschwinden.
- Die Funken der Serien-Feier sind nach `components/ui/Sparks.tsx` gezogen, beide Feiern nutzen sie. An der Serie ändert sich nichts.
- Bei reduzierter Bewegung gibt es statt der Feier-Vibration nur die kurze Bestätigung.
