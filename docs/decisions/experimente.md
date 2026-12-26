# Experimente

## Status

Gebaut am 2026-11-27 auf dem Branch `feature/experimente` in drei Phasen nach `docs/plans/experimente.md`. Nicht gepusht, kein Pull Request, keine Version gehoben, keine Updatehistorie, das macht `/deploy`. Der Plan ist die Spezifikation, seine Tabelle „Entscheidungen“ (E1 bis E17) gilt, Abweichungen stehen dort unter „Abweichungen beim Bau“.

| Prüfung | Ergebnis |
| --- | --- |
| `npm run typecheck` | sauber |
| `npx jest` | 94 Suites, 1050 Tests grün, 2 übersprungen (vor dem Bau 84 Suites, 921 Tests). Neu: `db/__tests__/experiments.test.ts`, `lib/experiments/__tests__/` (`rules`, `compare`, `noise`, `view`), `lib/export/__tests__/experiments.test.ts`, `lib/i18n/__tests__/experimentWords.test.ts`, `components/experiments/__tests__/` (`screens`, `checkIn`, `doneCard`); ergänzt: `draft.test.ts`, `useEntryEditor.test.tsx`, `summary.test.ts` |
| Unabhängige Prüfung | Eine Prüfrunde zwischen Phase 2 und 3 (im Plan „Nach Prüfung R1“) und eine Abschlussprüfung mit zwei Code-Prüfern und Durchklick; ihre Befunde sind behoben, siehe Plan „Nach Abschlussprüfung“ |
| Auf dem Gerät | Durchklick auf dem Emulator `Pixel_9` mit Release-Build in der Abschlussprüfung, vor den Korrekturen danach |

## Was existiert

| Datei | Inhalt |
| --- | --- |
| `db/schema.ts`, `drizzle/0019_shiny_skin.sql` | Tabellen `experiments` (Titel, Notiz, Start, Ende einschließlich, `check_in`, `result_seen`, Zeitstempel) und `experiment_days` (Antwort je Experiment und Tag, Kaskade beim Löschen). Keine Spalte für die geplante Dauer, kein gespeicherter Zustand. Seit 2026-12-26 dazu `ended_early` (`0031_green_morgan_stark.sql`), siehe „Abschluss melden und feiern“ |
| `db/repositories/experiments.ts` | Anlegen, Bearbeiten, „Jetzt beenden“, Löschen, `markExperimentSeen`, Antworten lesen. `setExperimentDays` speichert die Antworten des Editors für einen Tag und führt ein Nein selbst aus, in einer Transaktion |
| `lib/experiments/rules.ts` | Dauer 7 bis 84 Tage, Start ein Jahr zurück bis 60 Tage voraus, Zustand aus dem Datum (`experimentState`), Bearbeiten, Beenden, Überschneidung, wann gefragt wird (`canAnswer`, `askingOn`), Schlüssel zum Zusammenführen (`experimentKey`, `isDuplicate`) |
| `lib/experiments/compare.ts` | „Davor“ gegen „Im Experiment“ für Stimmung, Skalen, Gesundheit und Aktivitäten, Hinweise (Überschneidung, Jahreszeiten, Rückkehr zum Gewohnten), Zählung der Antworten (`checkInCounts`). Teilt die Rechnung mit `lib/turning/compare.ts` |
| `lib/insights/noise.ts` | Urteil an der eigenen Schwankung (E2, E11, E14): nicht beurteilbar, vorläufig, im Rahmen oder größer als üblich. Seit 2026-11-30 hier statt unter `lib/experiments/`, weil Wendepunkte es mitbenutzen |
| `lib/experiments/view.ts`, `useExperiments.ts` | Abschnitte der Liste, Zustandstext (`experimentStatus`), Auswahl der Dauer, Urteil in Worten samt Prozent (`verdictPercent`), welches Experiment die Karte auf Heute zeigt (`finishedToShow`); die Brücke zu den Bildschirmen |
| `app/experiments/` | Liste (`index.tsx`), Anlegen und Bearbeiten (`new.tsx`, `?id=`), Vergleich (`[id].tsx`) mit Check-in-Block, Jetzt beenden und Löschen |
| `components/experiments/` | Zeile der Liste, Karte in Einblicke, Datumszeile mit Grenzen, Frage im Editor (`CheckInCard.tsx`), Karte auf Heute (`ExperimentDoneCard.tsx`) |
| `lib/entry/draft.ts`, `lib/entry/useEntryEditor.ts`, `components/entry/EntryEditor.tsx` | Antworten im Entwurf (`check_ins`, nur Änderungen), geschrieben mit „Speichern“ im selben `mutate` wie der Eintrag |
| `app/(tabs)/index.tsx`, `app/(tabs)/insights.tsx`, `app/(tabs)/settings.tsx` | Karte auf Heute, Karte in Einblicke, Zeile „Experimente“ unter „Mehr“ |
| `lib/export/`, `db/repositories/maintenance.ts`, `app/more/import.tsx` | Sicherung mit `experiments` und `experiment_days` (optional, ohne Versionssprung), Zusammenführen, Verlust-Hinweis in der Import-Vorschau, `clearJournal` leert beide Tabellen |
| `lib/i18n/locales/*.json` | Alle Texte unter `experiments.*` in zehn Sprachen, geprüft vom Worttest |

## Entscheidungen

Die Entscheidungen E1 bis E17 stehen im Plan. Hier, was beim Bau dazukam oder für spätere Arbeit wichtig ist.

1. **Zustand nur aus dem Datum.** Geplant vor dem Start, läuft bis zum Ende, danach vorbei. Ausnahme: Ein Experiment von genau einem Tag (nur durch ein Nein am Starttag möglich) ist ab diesem Tag vorbei. Ob das Ende vorzeitig kam, lässt sich daraus nicht ablesen, das hält seit 2026-12-26 `ended_early` fest.
2. **Nein beendet (E15).** Der Editor fragt sofort nach, merkt sich das Nein im Entwurf und schreibt erst mit „Speichern“. `setExperimentDays` setzt dann das Ende auf den Vortag (am Starttag auf den Starttag), behält das Nein und entfernt spätere Antworten. Ohne Speichern passiert nichts. Danach fragt das Experiment nicht mehr.
3. **Nach Ende fest (E17).** Gefragt wird nur, solange das Experiment heute noch nicht vorbei ist (`canAnswer` prüft den Tag des Eintrags und heute). Ein alter Eintrag aus dem Zeitraum eines beendeten Experiments zeigt keine Frage, und `setExperimentDays` lehnt Ja und Nein dafür ab, nur das Zurücknehmen (`null`) geht. So kann ein spätes Nein Ende und Urteil nicht mehr ändern. Im Formular fehlt dann der Schalter „Täglich fragen“, und die Vergleichsseite sagt ohne Antworten „Zu diesem Experiment gibt es keine Antworten.“
4. **Antworten im Entwurf.** `check_ins` hält nur die Änderungen gegenüber der Datenbank: `true`, `false` oder `null` (zurückgenommen). Ein Tipp auf die gewählte Antwort nimmt sie zurück; was wieder dem gespeicherten Stand entspricht, fällt aus dem Entwurf, damit er nicht grundlos als geändert gilt. Ein anderer Tag im Editor verwirft die Änderungen. Beim Speichern gehen nur Antworten für Experimente an die Datenbank, die an dem Tag noch fragen.
5. **Antworten hängen am Tag,** nicht am Eintrag. Ein zweiter Eintrag des Tages zeigt die vorhandene Antwort, das Löschen eines Eintrags lässt sie stehen.
6. **Vergleichsseite:** „Eingehalten an X von Y Tagen mit Antwort“ und, wenn ein Nein es beendet hat, „Beendet durch ein Nein am …“. Der Block erscheint, wenn die Frage an ist oder es Antworten gibt, nicht bei geplanten. Kein Vergleich Ja-Tage gegen Nein-Tage.
7. **Karte auf Heute:** nur am heutigen Tag, seit 2026-12-26 direkt nach „Post von dir“, für ein Experiment, das vorbei ist, dessen Vergleich noch nicht gesehen wurde und dessen Ende höchstens 14 Tage her ist. Bei mehreren nur das zuletzt beendete. „Schließen“ und das Öffnen des Vergleichs setzen `result_seen`. Wer ein schon beendetes Experiment anlegt, bekommt keine Karte; ein Nein am Starttag bringt sie sofort.
8. **Zusammenführen:** Neue Experimente aus einer Sicherung bekommen `result_seen = true`, wenn ihr Ende vor heute liegt; laufende und geplante behalten `false`, damit sie nach dem Ende ihre Karte zeigen. Die Meldung am Tag danach folgt derselben Regel. Fehlt `ended_early` in einer älteren Sicherung, wird es aus dem gespeicherten Nein abgeleitet.
9. **Neue Daten entfernen Antworten nur nach Nachfrage.** `updateExperiment` löscht Antworten außerhalb eines neuen Zeitraums. Das Formular fragt vorher („Antworten entfernen?“), wenn das welche trifft (`answersOutside`), wie „Jetzt beenden“.

## Zusammenführen mit dem Branch der automatischen Sicherung

Die Migration lag auf dem Feature-Branch als `0018` in einem eigenen Commit und enthält nur die zwei Tabellen. Beim Zusammenführen mit der automatischen Sicherung am 2026-11-27 hat die Sicherung die `0018` behalten, die Tabellen der Experimente wurden mit `npm run db:generate` als `drizzle/0019_shiny_skin.sql` neu erzeugt.

## Offene Punkte

Die Wege aus dem Abschnitt „Abnahme“ im Plan sind in der Abschlussprüfung auf dem Emulator `Pixel_9` durchgeklickt. Nach den Korrekturen danach einmal auf dem Gerät ansehen:

- Vergleichsseite: Skalen- und Gesundheitszeilen mit dem Kurzurteil in eigener Zeile (lange Urteile wie „größer als üblich, 1,0 %, vorläufig“), Stimmungsbalken mit der Beschriftung darüber, auch in Französisch oder Polnisch.
- Ein beendetes Experiment: alter Eintrag aus seinem Zeitraum ohne Frage, Formular ohne Schalter „Täglich fragen“.
- Die Ja/Nein-Chips im Editor und die Verlaufsgrafik mit TalkBack.

## Name und Einstieg (2026-11-27)

In der App heißt die Funktion „Selbstversuche“ (englisch „Self-experiments“), weil „Experimente“ unter „Mehr“ nach Beta-Funktionen klingt. Code, Tabellen und Schlüssel heißen weiter `experiments`. Einstiege: Auf Heute eine Karte je laufendem Selbstversuch mit Fortschritt (`ExperimentTodayCard`), und solange keiner läuft oder geplant ist, die Zeile „Selbstversuch starten“ in der grauen Karte unter „Wendepunkt setzen“ (`extra` von `TurningDayCard`). Dazu die Zeile unter „Mehr“ direkt unter „Wendepunkte“ und die Karte in Einblicke. Über der Frage im Editor steht „Selbstversuch“.

Seit 2026-12-22 steht unter der Frage im Editor auch der Fortschritt („Tag 6 von 28“ mit Balken, `ExperimentProgressBar`). Gezählt wird bis zum Tag des Eintrags, nicht bis heute. Ein Tipp öffnet den Selbstversuch über dem Editor, der Entwurf bleibt dabei offen. Selbstversuche ohne „Täglich fragen“ erscheinen weiterhin nicht im Editor.

## Wendepunkt-Urteil, Danach und Wiederholen (2026-11-30)

Gebaut auf `integration/2026-11-27`, nicht committet. E1 bis E17 gelten weiter.

### Was gebaut ist

| Teil | Dateien |
| --- | --- |
| Rauschurteil für Wendepunkte: Stimmung, Skalen (neu auf der Wendepunkt-Seite) und Gesundheit, dieselben Stufen und Texte wie beim Selbstversuch (`experiments.noise.*`, `experiments.short.*`), nur „nicht beurteilbar“ sagt „vor dem Wendepunkt“. Hinweis bei mehreren Größen, berechneter Hinweis „Zeit davor lag unter deinem Durchschnitt“ | `lib/insights/noise.ts` (verschoben, neuer Parameter `gap`), `lib/turning/compare.ts` (`verdictState`, `verdictOn`, `verdict`, `scales`, `judged`, `regression`, gemeinsame Helfer `scaleValues`, `healthSeries`, `belowUsual`), `app/turning/[id].tsx` |
| Selbstversuch „Danach“ (A-B-A) | `lib/experiments/compare.ts` (`afterwards`), `app/experiments/[id].tsx` (`AfterwardsBlock`) |
| „Noch einmal machen“ und frühere Durchläufe | `lib/experiments/rules.ts` (`sameTitle`, `overlapsOwnRun`, `repeatLength`, Problem `runOverlap`), `lib/experiments/runs.ts` (`otherRuns`), `db/repositories/experiments.ts`, `app/experiments/new.tsx` (`?repeat=`), `app/experiments/[id].tsx` (`RunsBlock`) |
| Texte | `turning.noise.unjudgeable`, `turning.interim`, `turning.allNoVerdict`, `turning.regression`, `turning.noCauseShort`, `turning.scales`, `experiments.repeat`, `experiments.afterwards.*`, `experiments.runs.*`, `experiments.form.repeatTitle`, `experiments.form.repeatHint`, `experiments.problem.runOverlap` in zehn Sprachen |

### Entscheidungen

1. **Ein `noiseCheck` für beide.** Die Funktion liegt jetzt in `lib/insights/noise.ts`. Neu ist `gap`: Tage zwischen den beiden Strecken, beim Wendepunkt 1 (der Wendetag selbst). Die Lücke gilt auch für jedes Paar der Vorgeschichte, und kein Paar reicht auf den Wendetag oder ins Danach. Für Selbstversuche ist `gap = 0`, die Rechnung ist unverändert.
2. **Wendepunkt-Urteil erst, wenn das Danach fertig ist** (wie E12). `final`, sobald beide Seiten die Länge haben, die sie endgültig bekommen (`min(Spanne, Tage vor dem Wendepunkt)`), und der letzte Tag des Danach vor heute liegt; heute kann noch Einträge und Gesundheitswerte bekommen. Vorher `interim`: Zahlen und Verlauf wie bisher, dazu „Zwischenstand: Das Danach wächst noch. Ab dem … füllt es die gewählte Spanne“. Wird das Davor durch den Tagebuchbeginn gekürzt, ist das Urteil endgültig, sobald das Danach diese Länge hat, und lautet dann meist „nicht beurteilbar“, weil vor dem Davor keine Vorgeschichte liegt.
3. **Kein Urteil bei „Alle“.** Das Davor reicht dort bis zum ersten Eintrag, eine Vorgeschichte zum Messen der Schwankung gibt es nie. Die Seite sagt das in einem Satz und nennt eine kürzere Spanne als Weg zum Urteil.
4. **Rückkehr zum Gewohnten berechnet.** `belowUsual` (geteilt mit dem Selbstversuch, gleiche Schwellen 0,3 und 30 Tage) liefert ja, nein oder unbekannt. Ja: der berechnete Satz und „Das beschreibt deine Einträge, es zeigt keine Ursache.“ Nein: nur der kurze Satz. Unbekannt (weniger als 30 Tage vor dem Davor) bei höherem Danach: der bisherige allgemeine Satz „Wendepunkte folgen oft auf eine schwere Zeit …“, weil sich dann nicht prüfen lässt, ob er zutrifft.
5. **Danach (A-B-A) beim Selbstversuch:** so viele Kalendertage nach dem Ende, wie der Versuch tatsächlich lief (`end_date − start_date + 1`, wie das Davor, E13). Erscheint erst, wenn der letzte dieser Tage vor heute liegt, und nur, wenn der Versuch selbst einen Vergleich hat (vorbei, nicht zu kurz, genug Tage). Mindestregel wie die anderen Seiten: 7 Tage mit Eintrag, Gesundheit 7 Tage. Vorher steht „Ab dem … steht hier, wie es nach dem Ende weiterging“.
6. **Danach ohne Urteil.** Kein Rauschvergleich, kein „zurück zum Normalwert“. Nur ein getrennter, beschreibender Satz, ob die Stimmung danach näher am Davor oder am Selbstversuch lag (oder genau dazwischen), mit den drei Zahlen. Darunter „Das Ergebnis oben bleibt, wie es am Ende war …“. Das Urteil oben wird nicht neu gerechnet (E12, E17); ein Test sichert das ab.
7. **Danach zeigt** Stimmung, Stimmungsverteilung, Tage über und unter dem üblichen Bereich (drei Werte je Zeile), Skalen und Gesundheit, die oben verglichen wurden, und die Anteile der oben gelisteten Aktivitäten. Andere Selbstversuche im Danach werden genannt (etwa eine Wiederholung direkt im Anschluss).
8. **Durchläufe ohne Migration.** Zusammengehörig ist, was denselben gefalteten Titel hat (`fold`, wie `experimentKey`). Keine neue Spalte, keine Änderung an Sicherung und Import. Folge: Wer einen Titel ändert, löst den Durchlauf aus der Reihe; wer einem anderen Versuch denselben Titel gibt, hängt ihn an.
9. **Keine Überschneidung gleicher Titel.** Neue Regel `overlapsOwnRun`: Ein Selbstversuch darf keinen Tag mit einem anderen gleichen Titels teilen, geprüft im Formular (Problem `runOverlap`) und im Repository beim Anlegen und Bearbeiten. Verschiedene Titel dürfen sich weiter überschneiden (E3). Beim Zusammenführen einer Sicherung wird das nicht geprüft.
10. **„Noch einmal machen“** steht nur bei beendeten Versuchen und öffnet das Formular mit Titel, Notiz und Frage-Einstellung des Durchlaufs; Beginn heute und frei wählbar wie beim Anlegen, mit allen Regeln. Dauer: die des Durchlaufs, wenn sie eine der Wochenwahlen ist, sonst 4 Wochen (ein vorzeitig beendeter Durchlauf sagt wenig über den Plan).
11. **Weitere Durchläufe** stehen auf der Vergleichsseite untereinander, älteste zuerst, auch spätere und laufende: Zeile wie in der Liste (antippbar), darunter bei beendeten „Stimmung davor …, im Selbstversuch …“ mit Kurzurteil und die Tage über und unter dem üblichen Bereich (Regel „nie nur der Schnitt“). Keine Summe, kein Durchschnitt über Durchläufe, kein Vergleich der Durchläufe untereinander.

### Offene Punkte

- Auf dem Gerät prüfen: Danach-Karte mit langen Zeilen (drei Werte mit Pfeilen, etwa Französisch oder Polnisch), Wendepunkt-Seite mit Skalen-Karte.
- Eine Wiederholung direkt nach dem Ende hat im Davor den letzten Durchlauf. Die Seite nennt das („Im Zeitraum davor lief“), das Formular warnt nicht eigens.
- Titel als Schlüssel: Umbenennen trennt Durchläufe. Falls das stört, bräuchte es eine Spalte (Migration und Sicherung).
- Bei Wendepunkten mit kurzer Vorgeschichte heißt es fast immer „nicht beurteilbar“; das ist richtig, aber häufig. Die Schwellen (E14) sind unverändert übernommen.

## Abschluss melden und feiern (2026-12-26)

Gebaut auf `feature/selbstversuch-abschluss` nach `docs/plans/selbstversuch-abschluss.md`. Wer bis zum letzten Tag durchhält, bekommt am Tag danach eine Benachrichtigung, eine farbige Karte auf Heute und beim ersten Öffnen des Vergleichs eine kurze Feier. Gefeiert wird das Durchhalten, nie das Ergebnis.

| Teil | Dateien |
| --- | --- |
| Wie ein Selbstversuch endete: `early` (vorzeitig), `few` (regulär, zu wenige Tage für einen Vergleich), `result` | `lib/experiments/finish.ts` |
| Benachrichtigung, Kanal „Selbstversuche“ | `lib/notifications/plan.ts` (`experimentReminders`), `useReminderSync.ts`, `modules/daylight-reminders` (Nachholen in `Reminders.kt`) |
| Karte auf Heute | `components/experiments/ExperimentDoneCard.tsx` |
| Feier beim ersten Öffnen | `components/experiments/ExperimentReveal.tsx`, Ablauf in `app/experiments/[id].tsx`, Funken gemeinsam mit der Serie in `components/ui/Sparks.tsx` |

1. **`ended_early`** setzen „Jetzt beenden“ und ein Nein, neue Daten im Formular setzen es zurück. Die Migration leitet es für den Bestand aus dem gespeicherten Nein ab. Ein altes „Jetzt beenden“ bleibt unerkannt, galt aber sofort als gesehen und löst deshalb nichts aus.
2. **Kein falsches Versprechen.** Von einem Ergebnis sprechen Karte und Benachrichtigung nur, wenn beide Seiten genug Tage mit Eintrag haben (`hasEnoughDays`, gegen `compareExperiment` getestet). Sonst würdigen sie nur die Tage. Kein Text deutet an, wie der Vergleich ausfällt.
3. **Benachrichtigung** zur letzten Uhrzeit der täglichen Erinnerung wie bei Briefen, ohne den Titel des Selbstversuchs. Eine je Tag: Bei einem führt der Tipp zum Vergleich, bei mehreren zur Liste, weil die Karten auf Heute nach 14 Tagen verschwinden und die Meldung auch später gelesen werden kann. Auf Heute kommen die Karten nacheinander. War das Handy aus, kommt sie beim Einschalten nach. Wer Benachrichtigungen nie erlaubt hat, wird nicht gefragt.
4. **Link in der Signatur.** Schlüssel ist der Tag, nicht der Selbstversuch. Damit der Tipp nach einer Änderung nicht zum falschen führt, gehört der Link zu `planSignature`.
5. **Die Feier beginnt erst, wenn jemand sie sieht:** Bildschirm vorn, App entsperrt und die Rückkehr verarbeitet (`leftAt` leer, sonst liefe sie bei verzögerter Sperre kurz vor dem Sperrbildschirm an), und nichts liegt darüber (`screensCovered`: ein auf Heute offen gebliebenes Blatt oder die Frage nach dem angefangenen Eintrag). Ist der Weg frei, beginnt sie nach 0,4 Sekunden; so bleibt sie aus, wenn das Schließen gleich einen anderen Bildschirm öffnet. Ein Tipp auf die Seite startet sie sofort, damit ein nie abgemeldeter Dialog sie nicht festhält. Erst dann gilt der Vergleich als gesehen, und zwar gleich zu Beginn, damit sie nach einem Abbruch nicht noch einmal kommt.
6. **Ablauf:** 1,2 Sekunden Balken, dann Funken, Vibration und „28 Tage geschafft“, darunter „An 27 Tagen mit Ja beantwortet“, wenn es Antworten gibt. Nach 2,5 Sekunden folgt der Vergleich. Ein Tipp überspringt. Bei reduzierter Bewegung steht sofort alles da. Serien-Feier, Sterne und die Frage nach dem angefangenen Eintrag warten, solange ein Selbstversuch offen ist (`OVERLAY_BUSY_PATHS`). „Was ist neu“ und das Start-Sheet öffnen ohnehin nur auf Heute.
7. **Vorzeitiges Ende:** keine Benachrichtigung, keine Feier. Der Satz „Nach 12 Tagen beendet. Auch das sagt etwas aus.“ steht auf der Vergleichsseite statt „Lief 12 Tage“. Die ruhige graue Karte kommt nur nach einem Nein, weil „Jetzt beenden“ schon im Vergleich stattfindet.
8. **„Schließen“ gilt als gesehen,** danach gibt es keine Feier mehr.
9. **„Ersetzen“ mit einer älteren Sicherung, bewusst hingenommen:** Lief der Selbstversuch beim Sichern noch und ist er heute vorbei, kommt die Feier nach dem Einspielen, auch ein zweites Mal oder obwohl er nach dem Sichern vorzeitig beendet wurde. Die Datei weiß davon nichts. Sie als gesehen zu setzen nähme nach einem Handywechsel jedem die Feier.

Offen: auf einem Gerät mit TalkBack und mit App-Sperre ansehen, Texte in den neun anderen Sprachen von Muttersprachlern lesen lassen.
