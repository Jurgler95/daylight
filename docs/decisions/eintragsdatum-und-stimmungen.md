# Eintragsdatum und Stimmungen (Issues 14, 17 und 18)

Einträge landeten am falschen Tag, weil die App nach einem Neustart durch Android einen alten Link noch einmal öffnete oder einen neuen verlor. Jetzt öffnet jeder Link genau einmal, und der Editor nennt den Tag, wenn er nicht heute ist. Dazu lassen sich Stimmungen unter „Mehr“ wieder bearbeiten, und mehr als fünf brechen in Zeilen um.

## Links und Datum

1. **Ein Link gilt einmal.** `plugins/withFreshLinks.js` leert in `onCreate` den Link der Activity, wenn sie wiederhergestellt oder aus „Letzte Apps“ gestartet wird. Folge: Nach einem Neuaufbau (Falten, Schriftgröße) öffnet er nicht noch einmal, ein angefangener Entwurf kommt über das Fortsetzen-Angebot zurück.
2. **Der neueste Link gewinnt.** `onNewIntent` setzt den Intent vor `super`, denn React Native verwirft einen Link, solange kein Kontext da ist, und liest die Start-URL später aus dem Intent.
3. **Ein Link vor dem Start der Navigation** (Datenbank und Einstellungen laden noch) wird in `lib/links/earlyLink.ts` gemerkt und danach geöffnet. Expo Router verwirft ihn sonst. Baut Android die Activity in dieser Zeit neu auf (Falten beim Laden), öffnet der noch offene Startlink trotzdem, höchstens eine Minute lang. Jeder Navigator hat eine Kennung, damit das späte Ende einer alten Activity den neuen nicht abmeldet.
4. **Datum im Editorkopf** als zweite Zeile, bei neuen und vorhandenen Einträgen, nur wenn der Eintrag nicht für heute ist. In einem anderen Jahr mit Jahreszahl.
5. **„Heute“ nach Mitternacht:** Ein gewählter Tag gilt nur an dem Tag, an dem er gewählt wurde (`pickedOn` in `lib/store/selectedDay.ts`). Ein offener Editor behält seinen Tag. Kein Zurücksetzen per Effekt, weil der eingefrorene Tab sonst einen gerade im Kalender gewählten Tag verwirft.

## Stimmungen

6. **Bearbeiten ja, anlegen und löschen nein.** Name, Stufe, Symbol und Archiv. Die letzte aktive Stimmung lässt sich nicht archivieren.
7. **Die Stufe ist änderbar, mit Rückfrage.** Einträge nehmen ihre Stufe von der Stimmung, deshalb bekommen auch alle alten die neue Farbe, und die Auswertungen ändern sich mit. Die Rückfrage sagt das.
8. **Keine zwei gleichbedeutenden Stimmungen auf einer Stufe.** `updateMood` lehnt einen Namen oder eine Stufe ab (`MoodTakenError`), wenn eine andere Stimmung der Stufe, auch eine archivierte, gleich heißt oder beide Standardnamen tragen („Gut“ und „Good“). `tidyStandards` würde sie sonst beim nächsten Start zusammenlegen. Es zählen dieselben Sprachen wie dort: Deutsch, Englisch und die App-Sprache.
9. **Archivierte im Editor** nur, wenn der Eintrag sie hat (`editorMoods`), auch nach dem Tippen auf eine andere.
10. **Bis fünf Stimmungen eine Zeile wie bisher**, ab sechs fünf gleich breite Spalten mit Umbruch.
11. **Ältere Sicherung nach einer Stufenänderung:** Beim Zusammenführen findet `movedMoods` (`lib/export/merge.ts`) die Stimmung am Namen wieder, die geänderte Stufe bleibt, und kein Eintrag kommt doppelt. Verglichen wird mit der Stufe von damals, also genauso streng wie ohne Änderung. Bedingung: Der Name ist eindeutig, und mindestens ein Eintrag der Stimmung ist schon da. Sonst könnte es die gleichnamige Stimmung eines anderen Tagebuchs sein, die bleibt mit ihrer Stufe für sich.

## Offen

- Umbenennen und danach eine ältere Sicherung zusammenführen: Einträge verdoppeln sich nicht, der alte Name kommt aber als leere Stimmung zurück. Archivieren hilft. Wer Name und Stufe geändert hat, bekommt die Einträge doppelt, weil nichts mehr die Stimmung wiedererkennt.
- Ein späterer Wechsel der App-Sprache zählt auch die neue und die vorige Sprache. Trägt eine zweite Stimmung derselben Stufe zufällig deren Standardnamen, werden beide weiterhin zusammengelegt.
- Eine einzelne Stimmung mit dem Standardnamen einer anderen Sprache („Good“ in der deutschen App) heißt nach dem nächsten Start wieder „Gut“. Einträge gehen dabei nicht verloren.
- Auf einem faltbaren Gerät zu prüfen: echtes Falten mit einem verarbeiteten Link. Im Emulator mit Android 17 bestanden Kaltstart, „Letzte Apps“ und der Neuaufbau durch geänderte Anzeigedichte. Fällt der Neuaufbau in die Ladezeit, kann der Link in seltenen Fällen verloren gehen, dann öffnet „Heute“.
