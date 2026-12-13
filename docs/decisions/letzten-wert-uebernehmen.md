# Letzten Wert übernehmen, etwa fürs Gewicht

## Status

Umgesetzt am 2026-12-02 auf Branch `feature/letzten-wert-uebernehmen`, aufgebaut auf `main` (0fe6c72). Fach-Review gelaufen, Befunde eingearbeitet. Noch nicht auf dem Gerät geprüft. Keine Version gehoben, keine Updatehistorie, das macht `/deploy`.

## Was es ist

Eine Einstellung pro Skala, „Letzten Wert übernehmen“, standardmäßig aus. Ist sie an, startet ein neuer Eintrag mit dem zuletzt gespeicherten Wert dieser Skala. Wer sein Gewicht trackt und an einem Tag nicht gewogen hat, muss nichts eintragen.

## Entscheidungen

- **Stur übernommen:** Der Wert steht vorbefüllt im Eintrag und wird beim Speichern wie ein eingetippter gespeichert, ohne Kennzeichnung und ohne Sonderbehandlung in den Auswertungen. Wer die Option einschaltet, weiß, was er tut. Bewusst in Kauf genommen: Bleibt ein Wert wochenlang gleich, sind Trend, Zusammenhänge und die Aufteilung nach Wertebereich entsprechend flach. Der übliche Bereich (`lib/insights/usual.ts`) rechnet nur mit der Stimmung und bleibt unberührt.
- **Welcher Wert:** der des letzten Eintrags vor dem Tag des neuen Eintrags (Datum, dann Uhrzeit, dann der später angelegte), egal wie lange her. Beim Nachtragen für einen vergangenen Tag zählt also nur, was davor lag, nicht ein späterer Wert.
- **Nicht in einen Tag mit Wert:** Hat der Tag für die Skala schon einen Wert, bleibt das Feld leer, damit kein Wert doppelt im Tag steht.
- **Nur Zahl und Bewertung, keine Dauer:** Eine Dauer ist eine Menge pro Tag (Sport, Lesen) und wird pro Tag summiert. Fortgeschrieben würde sie Ruhetage mit Minuten füllen. Die Seite der Skala zeigt den Schalter bei Dauern nicht, und `carriedScaleValues` lässt Dauern auch dann aus, wenn eine Sicherung sie markiert.
- **Vorbefüllt heißt nicht geändert:** Die übernommenen Werte gehören zum Stand beim Öffnen. Schließen ohne Änderung fragt nicht, und ein gespeicherter Entwurf ohne weitere Änderung wird nicht angeboten.
- **Datum umgestellt:** Stellt man in einem neuen Eintrag das Datum um, werden die übernommenen Werte für den neuen Tag neu bestimmt (`recarry` in `lib/entry/draft.ts`). Was der Nutzer geändert oder geleert hat, bleibt. Die Werte des verlassenen Tages werden beim Wechsel für das Datum des Entwurfs gelesen, nicht für den Tag, an dem der Editor geöffnet wurde. So stimmt es auch bei einem fortgesetzten Entwurf, der schon auf einem anderen Tag stand.
- **Nur neue Einträge im Editor:** Bearbeiten eines Eintrags ändert nichts. Importe legen Einträge ohne Vorbefüllung an.
- **Speicherung:** `scales.carry_over` (Migration `0025_carry_over`, ein `ADD COLUMN`). In der Sicherung optional, ältere Sicherungen übernehmen nichts. Beim Zusammenführen behält eine vorhandene Skala ihre eigene Einstellung, wie bei `describes_mood`.

## Bekannt, nicht gelöst

- Wird morgens ein Wert übernommen und später am Tag in einem weiteren Eintrag doch gemessen, ist der Tageswert das Mittel aus beiden. Den Morgenwert löscht der Nutzer selbst.
- Ein geleerter Wert kommt zurück, wenn man das Datum erst auf einen Tag mit Wert und dann auf einen ohne stellt. Bewusst so gelassen.
- Ein Tippfehler (794 statt 79,4) wird in die folgenden Einträge übernommen, bis man ihn korrigiert. Tippfehler lassen sich nicht vermeiden, bewusst so gelassen.

## Werte von heute übernehmen (Knopf im Editor, 2026-12-13)

Aus einer Play-Rezension: Wer mehrmals am Tag einträgt, will Aktivitäten und Skalen nicht jedes Mal neu wählen. Ein neuer Eintrag bietet deshalb über den Aktivitäten den Knopf „Werte von heute 14:30 übernehmen“ an (beim Nachtragen „Werte von 14:30 übernehmen“). Anders als die Einstellung oben schreibt er bewusst Werte in einen Tag, der schon welche hat: Der Nutzer tippt selbst, und es ist derselbe Tag.

- **Quelle:** der späteste Eintrag desselben Tages, der übernehmbare Werte hat. Ein reiner Stimmungseintrag (aus Benachrichtigung oder Widget) wird übersprungen, sonst fehlte der Knopf nach jeder Erinnerung am Mittag. Beim Nachtragen kann das auch ein späterer Eintrag des Tages sein; die Uhrzeit steht im Knopf.
- **Nur ergänzen:** Gewählte Aktivitäten bleiben, ein Skalenwert, den der Entwurf schon hat, auch. Stimmung, Notiz und Fotos gehören zum Moment und werden nie übernommen. Nur aktive Aktivitäten und Skalen, keine Dauer (wird pro Tag summiert und zählte sonst doppelt).
- **Einmal angeboten:** Der Knopf verschwindet nach dem Tippen oder sobald man Aktivitäten oder Skalen von Hand ändert, und kommt nicht wieder. Ein Knopf, der beim Tippen kommt und geht, schöbe die Aktivitäten unter dem Finger weg.
- **Auswertungen:** unverändert richtig. Aktivitäten zählen je Tag als Vereinigung, Zahl und Bewertung werden je Tag gemittelt; ein übernommener Wert ändert den Tageswert also nicht.

