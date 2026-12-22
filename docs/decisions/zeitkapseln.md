# Zeitkapseln

## Worum es geht

Man schreibt sich selbst einen Brief, versiegelt ihn und kann ihn erst an einem gewählten Tag wieder lesen. Dazu gehören bis zu drei Fotos, Vorhersagen, die man beim Öffnen abhakt, und Fragen, die man dann beantwortet. Der Umschlag liegt im Kalender schon auf seinem Tag, dann kommt eine Benachrichtigung, und die Antwort kann wieder ein Brief werden. Bis zum Öffnen zeigt die App nirgends etwas vom Inhalt.

## Status

Gebaut am 2026-12-22 auf dem Branch `feature/zeitkapseln` nach `docs/plans/zeitkapseln.md`. Version und Updatehistorie hebt erst `/deploy`. Der Plan ist die Spezifikation mit Drehbuch der Szenen, Farben und Abnahmeliste, Abweichungen stehen dort unter „Abweichungen beim Bau“. Hier steht, was für spätere Arbeit wichtig ist.

## Was existiert

| Datei | Inhalt |
| --- | --- |
| `db/schema.ts`, `drizzle/0030_time_capsules.sql` | Tabellen `time_capsules`, `time_capsule_items` (Vorhersagen und Fragen) und `time_capsule_photos`, dazu `settings.capsule_new_year_done` (das begrüßte Jahr) |
| `db/repositories/capsules.ts` | Versiegeln, Öffnen, Zurücklegen, Abhaken, Beantworten, Löschen. Typen: `ClosedCapsule` ohne Inhalt, `OpenedCapsule` mit Inhalt, `CapsuleHead` für Listen, nie mit Inhalt |
| `lib/capsules/` | Regeln und Fristen (`rules.ts`), Wiedererkennen beim Import (`match.ts`), Umschläge je Tag (`marks.ts`), Entwürfe (`draft.ts`, `draftFile.ts`, `useCapsuleDraft.ts`), Brücke (`useCapsules.ts`) |
| `app/capsule/new.tsx`, `app/capsule/[id].tsx`, `app/more/capsules.tsx` | Schreiben und Versiegeln, Umschlag und offener Brief, Liste |
| `components/capsules/` | Umschlag, Karte auf Heute (`EnvelopeCard.tsx`), Siegel, Poststempel, Himmel (`sky.ts`), Halteknopf (`SealButton.tsx`), Drehbuch der Szenen (`script.ts`, `useScene.ts`) |
| `components/today/CapsulePostCard.tsx`, `NewYearCard.tsx`, `components/capsules/CapsuleDayCard.tsx`, `WriteCapsuleRow.tsx` | „Post von dir“, Brief ins neue Jahr, Umschlag am Tag, leise Zeile „Einen Brief an dich schreiben“ |
| `lib/notifications/` | Art `capsule` mit eigenem Kanal, Berechtigung als Zustand (`permission.ts`), Meldungen verschwundener Briefe (`goneCapsuleKeys`) |
| `lib/export/` | Briefe in Sicherung, Import, Zusammenführen und Rückgängig |

## Entscheidungen

### Regeln

1. **Kein vorzeitiges Öffnen, auf keinem Weg in der App.** `openCapsule` wirft vor dem Tag. Gegen eine vorgestellte Uhr tut die App nichts: Wer schummelt, schummelt nur sich selbst.
2. **Ungeöffnete Briefe geben keinen Inhalt her.** Der Schutz liegt im Repository, nicht in den Bildschirmen: `ClosedCapsule` enthält weder Text noch Fotos, Vorhersagen oder Fragen, auch nicht ihre Anzahl. Fehlermeldungen nennen Feld und Grund, nie den Wert.
3. **Der Zustand wird nicht gespeichert.** Versiegelt, da oder geöffnet folgt aus `open_on`, `opened_at` und heute.
4. **Frist** zwischen 7 Tagen und 10 Jahren. Vorgewählt ist beim allerersten Brief 3 Monate, damit man Öffnen und Antworten bald erlebt, danach 1 Jahr. Vom 26. Dezember bis 6. Januar ist es der 1. Januar nach dem begrüßten Jahr. Eine Antwort bleibt so lange zu wie der beantwortete Brief.
5. **Nach dem Versiegeln ist nichts mehr änderbar,** auch die Frist nicht. Löschen geht immer, mit Rückfrage. Nach dem Öffnen bleiben nur Haken und Antworten änderbar.
6. **Drei Antworten auf eine Vorhersage:** „Eingetreten“, „Anders gekommen“, „Nicht eingetreten“. Das Leben läuft selten nach Ja oder Nein.
7. **Grenzen prüft allein das Versiegeln.** Eine Sicherung mit einem Brief außerhalb der heutigen Grenzen bleibt lesbar, sonst würde eine geänderte Regel alte Sicherungen samt allen Einträgen unbrauchbar machen.

### Entwurf und Fotos

8. **Entwürfe verfallen nicht** und stehen in keiner Sicherung. Einen neuen Brief gibt es nur einmal als Entwurf, dazu je beantworteten Brief einen. Gespeichert ist die Wahl („1 Jahr“), nicht das Datum. Ein unlesbarer Entwurf wird still verworfen. Von der Neujahrskarte aus wechselt ein begonnener Brief nur dann auf den 1. Januar, wenn seine Frist noch die Vorwahl ist oder fehlt. Eine selbst gewählte bleibt, auch wenn sie zufällig der Vorwahl gleicht (`term_chosen` im Entwurf). Dass Entwürfe in keiner Sicherung stehen, sagen die Liste und „Alle Daten löschen“.
9. **Eine Antwort merkt sich `id` und `created_at` des alten Briefs.** Nach Ersetzen oder Rückgängig kann dieselbe id ein anderer Brief sein. Passt es nicht mehr, wird daraus ein normaler neuer Brief. Auch der Schlüssel des Entwurfs nennt beides, sonst fände eine Antwort auf den fremden Brief die alten Worte vor. Ist der beantwortete Brief nach Rückgängig wieder zu, geht der begonnene Entwurf trotzdem weiter.
10. **Fotos überstehen jedes Aufräumen.** `allPhotoFileNames` zählt die Fotos der Briefe, `keptPhotoNames` die der Entwürfe und des Rückgängig-Stands. Wer Fotodateien löscht, muss beide fragen, auch der Eintrag-Editor.

### Benachrichtigung

11. **Eigener Kanal „Post von dir“,** damit eine stummgeschaltete tägliche Erinnerung die Briefe nicht mitnimmt. Er entsteht erst mit dem ersten Brief.
12. **Uhrzeit:** die späteste der täglichen Erinnerung, wenn sie an ist, sonst 18:00. Briefe werden unabhängig von der täglichen Erinnerung und beliebig weit voraus gestellt. **War das Handy zu dieser Zeit aus, kommt die Post beim Einschalten nach,** anders als die tägliche Erinnerung: Ein Brief meldet sich nur einmal. Gezeigte, geöffnete und zurückgelegte Briefe melden sich nicht noch einmal, weil sie nicht mehr gespeichert sind.
13. **Der Text nennt nur, wann der Brief geschrieben wurde.** Ein Tipp führt zum geschlossenen Umschlag.
14. **Nach der Berechtigung fragt die App erst nach dem Versiegeln,** dann ist der Brief schon sicher. Nur „Ja, bitte“ fragt das System. Die Berechtigung steht in der Signatur des Plans, deshalb werden die Briefe auch gestellt, wenn jemand sie erst später in den Systemeinstellungen erlaubt. Ohne sie kommt der Brief als Karte auf Heute. Nach einem Gerätewechsel sind Briefe da, aber keine Berechtigung. Dann fragt eine ruhige Karte in der Liste, solange Briefe unterwegs sind. „Nein“ gilt bis zum nächsten Besuch der Liste.
15. **Verschwindet ein Brief, verschwindet seine Meldung.** `useReminderSync` vergleicht `id` und `created_at` mit dem letzten Stand. Das gilt fürs Löschen ebenso wie für Ersetzen und Rückgängig, auch wenn dieselbe id danach ein anderer Brief ist.

### Kalender und Heute

16. **Umschläge laufen getrennt von den Kalendermarkern** (`useCapsuleMarks`), weil sich Kalender und Tagesleiste die Marker teilen und die Leiste frei bleiben soll. Der Kalender reicht für einen Brief nicht weiter voraus als sonst.
17. **„Später lesen“ ist endgültig still:** keine Karte und keine Benachrichtigung mehr, der Brief liegt unter „Zeitkapseln“. Er kann in eine schlechte Zeit fallen und soll nicht drängen. Weil es endgültig ist, steht der Hinweis sichtbar unter den Knöpfen, nicht nur im Vorlesetext.
18. **Einladungen bleiben leise** und erscheinen nicht in der ersten Woche: die Karte rund um Neujahr (einmal je Jahr, wegtippbar) und je eine Zeile im Rückblick mit einem Eintrag vor einem Jahr, direkt nach einem neuen Wendepunkt und am Ende der Jahreszusammenfassung. Steht die Neujahrskarte da, entfällt die Zeile im Rückblick.

### Sicherung, Import, Rückgängig

19. **Klartext in der Sicherung, auch für versiegelte Briefe.** Der Schlüssel läge in der App, eine Verschlüsselung wäre also Schein. Ohne Briefe in der Sicherung gingen sie beim Gerätewechsel verloren. Gibt es auf dem Gerät noch keine Sicherung und ist die automatische aus, sagt das der Schreibbildschirm. Kein Text der App verspricht Geheimhaltung, die Seite „Datenschutz“ nennt es ausdrücklich.
20. **Ersetzen mit einer Daylight-Sicherung heißt: Danach gilt die Sicherung.** Bringt sie einen Brief nicht mit, ist er weg, auch wenn sie aus einer Version ohne Zeitkapseln stammt. Die Vorschau nennt vorher die Anzahl, getrennt nach ungelesen und geöffnet. Als eigene Zahl nennt sie Briefe, die danach auf einem älteren Stand sind: wieder versiegelt oder mit anderen Haken und Antworten (`capsulesReset`). Eine CSV beschreibt nur Einträge und lässt die Briefe stehen.
21. **Zusammenführen:** Gleicher Text und gleiche Tage bedeuten denselben Brief. Der weiter fortgeschrittene Stand gewinnt, bei Widerspruch das Gerät. Fehlende Fotos (bis zur Grenze), Vorhersagen und Fragen kommen dazu.
22. **Rückgängig stellt genau den alten Stand her,** ohne Ausnahme für Briefe. Seit dem Import geschriebene gehen verloren, seitdem geöffnete sind wieder zu. Stammt der Stand aus einer Version ohne Zeitkapseln, darf auch die Neujahrskarte wieder kommen. Die Rückfrage nennt beide Zahlen.
23. **Verweise zwischen Briefen** (`reply_to`) werden erst gesetzt, wenn alle eingefügt sind. Sonst scheitert der Fremdschlüssel, sobald ein Verweis über einen Einfügeblock hinausreicht.

### Gestaltung und Bedienung

24. **Schreiben, Lesen und Liste sehen aus wie der Rest der App.** Eine erste Fassung in Briefpapier-Optik mit Tannengrün, Serifenschrift und rotem Siegellack wurde verworfen, weil sie nicht nach Daylight aussah. Eigene Farben gibt es nur für Himmel, Umschlag und Siegel: der helle Tag als Gegenstück zur Nacht des Wendepunkts, das Siegel als kleine Sonne mit der Spirale des Logos.
25. **Versiegeln verlangt echtes Halten von einer Sekunde,** auch bei reduzierter Bewegung. Mit TalkBack, Schalterzugriff oder Tastatur kommt stattdessen eine Rückfrage. Nie versiegelt ein einzelner Tipp. Deshalb ein eigener `SealButton` statt des `HoldButton` der Wendepunkte.
26. **Erst speichern, dann bewegen.** Versiegeln und Öffnen sind geschrieben, bevor die Szene beginnt. Überspringen, Zurück oder das Verlassen der App führen immer zum selben Endbild.
27. **Eine Uhr je Szene.** `script.ts` rechnet aus einem Wert von 0 bis 1 das ganze Bild, deshalb sind die Szenen ohne Gerät prüfbar. Bei reduzierter Bewegung gibt es statt der Szene eine Überblendung.
28. **Karten auf Heute sind so groß wie die anderen dort.** Beide Briefkarten kommen aus `EnvelopeCard`. „Post von dir“ ist eine Nachricht wie der Selbstversuch (`headline` und `caption`), die Neujahrskarte ein Angebot wie Erinnerung und Sicherung (`tone="muted"`, `label` und `caption`).
29. **Eine Antwort wird beim Tippen gespeichert, der Rest der App erfährt es erst beim Verlassen von Feld, Brief oder App.** Jede neue Datenversion liest sonst das halbe Tagebuch neu. Aus demselben Grund lesen Liste, Kalender und Heute nur `listCapsuleHeads`, ohne Inhalt.

## Bewusst nicht gebaut

| Was | Warum |
| --- | --- |
| Versiegelte Notiz an einem Eintrag | Eine Zeitkapsel ist ein eigener Brief. Einträge bleiben immer lesbar. |
| Vorzeitiges Öffnen, auch als Notausgang | Dann verliert der Brief seinen Reiz. |
| Verschlüsselung oder Kodierung in der Sicherung | Brächte keinen echten Schutz (siehe 19), müsste aber in Import, Zusammenführen und Rückgängig mitgeführt werden. |
| Sperre gegen eine vorgestellte Uhr | Schadet niemandem außer der eigenen Vorfreude. |
| Schnappschuss von damals, Auswertung „Seitdem“ | Rückblick, Zusammenfassungen und Wendepunkte zeigen das schon. Der offene Brief verweist nur auf den Tag, an dem er geschrieben wurde. |
| Countdown auf Heute, Umschläge in der Tagesleiste | Der Brief soll überraschen, nicht täglich erinnern. |
| Siegel in der Farbe der Stimmung | Das Siegel hat eine feste Gestalt, der Brief wird nicht bewertet. |
| Erfolge, Serien, Sammeln | Briefe schreibt man nicht für Sterne. |
| Briefe in Suche, Wortstatistik, Einblicken, PDF-Bericht, CSV und Widgets | Sie sind keine Einträge, auch geöffnet nicht. |
| Brief für schwere Tage | Ein versiegelter Brief veraltet und hilft schlecht, wenn man ihn braucht. Als offene, ergänzbare Karte bleibt das eine eigene Idee. |
| Karte „Ein Jahr Daylight“ | Die App ist erst seit Ende September 2026 öffentlich, vor Herbst 2027 sähe sie niemand. Bis Sommer 2027 bauen, mit eigener Spalte in `settings`. |
| Verlauf der Antworten über die Jahre | Lohnt sich erst, wenn es lange Briefwechsel gibt. Der Verweis `reply_to` ist dafür schon da. |
| Neue Berechtigung für exakte Alarme | Die Post darf ein paar Minuten später kommen. |

## Format der Sicherung

Sobald eine Sicherung Briefe enthält, trägt sie `schema_version` 3, sonst weiter 2. Das Format ist dasselbe. Versionen vor 1.7.1 kennen keine Briefe und ließen sie aus einer Datei der Version 2 still weg, Version 3 lehnen sie als zu neu ab. Auch 1.7.1 selbst liest Version 3 nicht und braucht das Update. Gelesen werden 1, 2 und 3, auch Version 2 mit Briefen, denn so hat 1.7.1 sie geschrieben.

## Offene Punkte

- **Am Handy:** Wie sich die Vibration anfühlt und ob das allererste Versiegeln nach einem Neustart flüssig läuft, lässt sich am Emulator nicht beurteilen. TalkBack einmal anhören: Ansage und Fokus nach dem Versiegeln und nach dem Öffnen.
- **Alarme über ein Jahr:** Ob der Ruhezustand unbenutzter Apps oder ein Akkusparer sie löscht, ist nicht geprüft. Die Karte auf Heute fängt das ab.
- **Wendepunkte:** Dort reicht bei reduzierter Bewegung laut Code schon ein Antippen zum Setzen. Das ist ein eigener kleiner Fix.
