# Daylight: Entwicklung

Technische Doku zu Daylight: Setup, Architektur, Logo und Release. Was die App kann, steht im README, auf Englisch in [`README.md`](../README.md) und auf Deutsch in [`README.de.md`](../README.de.md). Beide gleich halten.

## Setup

```bash
npm install
npm start            # Metro starten, QR-Code mit Expo Go (Android) scannen
npm run android      # Dev-Client bauen und starten (braucht Android SDK)
npm run typecheck    # tsc --noEmit
npm test             # jest
npm run db:generate  # Drizzle-Migration aus db/schema.ts erzeugen
```

Voraussetzungen: Node 22.18+ (die Skripte laden `lib/seasons/` als TypeScript, die Typen entfernt Node selbst), Expo Go auf einem Android-Gerät im selben Netz.

Unter Node 24.14.1 stürzt gelegentlich ein Jest-Worker mit `SIGSEGV` in der Speicherbereinigung von V8 ab (etwa ein Lauf von zehn, die Suite meldet "A jest worker process ... was terminated"). Das ist ein Fehler in Node, nicht in den Tests: erneut laufen lassen, oder Node 22 LTS bzw. ein neueres Node 24 verwenden.

Nach neuen Dateien unter `app/` einmal `npx expo customize tsconfig.json` ausführen, damit `.expo/types/router.d.ts` die Typed Routes kennt.

`app.json` blockiert `INTERNET` und `ACCESS_NETWORK_STATE` (kommt sonst von `expo-image`, Glide kommt ohne sie aus) über `android.blockedPermissions`. Ein Dev-Client-Build (nicht Expo Go) erreicht Metro nur, wenn der Eintrag vorübergehend entfernt wird. Vor dem Commit wieder eintragen.

## Architektur

| Ordner | Inhalt |
| --- | --- |
| `app/` | expo-router Routen. `(tabs)/` enthält die fünf Tabs (Heute, Kalender, Einblicke, Erfolge, Mehr), `entry/` den Eintrag-Editor als Modal (`new?date=&mood=`, `[id]`), `more/` die Unterseiten (Verlauf mit Suche, Verwaltung von Stimmungen, Aktivitäten, Gruppen und Skalen, Gruppenvorlagen mit Übersicht `templates` und Auswahl `template/[key]`, Import-Vorschau, Bericht als PDF, Löschen, Ausblick mit Backtest-Tabelle, Erinnerung, App-Sperre, Datenschutz, Updatehistorie, Über, Zusammenfassungen), `summary/[key]` eine Zusammenfassung als Zeitstrahl, `activity/[id]` und `mood/[level]` die Detailseiten der Einblicke, `experiments/` Liste, Formular und Vergleich der Experimente, `capsule/` Briefe an sich selbst (`new?reply=`, `[id]`). |
| `db/` | Drizzle-Schema (`schema.ts`), Verbindung (`client.ts`), Migrationsrunner (`migrate.ts`), synchrone Repositories (`repositories/`, inklusive Zusammenführen und Sortieren von Aktivitäten), Jest-Helfer (`testDb.ts`). |
| `drizzle/` | Von drizzle-kit generierte SQL-Migrationen. Nicht von Hand bearbeiten. Einzige Ausnahme: ein angehängtes `UPDATE`, das die neue Spalte für vorhandene Zeilen füllt (0017, 0021). |
| `lib/daylio/` | Daylio-CSV: Parser und Writer (`csv.ts`), Zeilen lesen (`parse.ts`), bekannte Namen (`known.ts`), reiner Importplan (`plan.ts`), Anwenden (`apply.ts`), Export (`write.ts`, `rows.ts`). |
| `lib/export/` | Daylight-JSON (zod, Formatmigration, Ersetzen, Zusammenführen), Formaterkennung, Import-Vorschau und Dateien. Eine gewählte ZIP (Daylight- oder Daylio-Sicherung) wird nie ganz geladen: `zipReader.ts` liest erst nur das Verzeichnis und die Datendatei, jedes Foto erst beim Schreiben (`LazyFiles`). Beim Import schreibt die Vorschau die Fotos vorab einzeln mit Fortschrittsbalken (`writePendingPhotos`), danach speichert die Transaktion nur noch die Einträge (`writePhotos` fragt erst, ob ein Foto schon da ist, und liest es dann gar nicht); wer die Vorschau dabei verlässt, bricht ab, und die schon geschriebenen Fotos werden weggeräumt. Die Kopie der Auswahl bleibt bis zum Import oder Verlassen der Vorschau liegen und wird dann gelöscht (`PendingImport.dispose`); endet die App vorher, räumt der nächste Start sie weg (`deletePickedCopies`). |
| `lib/templates/` | Gruppenvorlagen: sieben fertige Gruppen mit Symbolen (`catalog.ts`), Namen je Sprache (`names/`) und die Regel, was vorausgewählt ist (`selection.ts`). Übernommen werden sie über `db/repositories/templates.ts`, danach sind es gewöhnliche Gruppen, siehe `docs/plans/gruppenvorlagen.md`. |
| `lib/entry/` | Entwurf des Editors (rein) und `useEntryEditor`. |
| `lib/calendar/`, `lib/mood/` | Monatsraster, Tagesmarker, Screenreader-Text je Tag; Tagesmittel der Stimmung. |
| `lib/search/` | Suche über Einträge (gefaltet, Chips mit UND, Stufen, Zeitraum) und Monatsabschnitte für den Verlauf. |
| `lib/insights/` | Alle Auswertungen als reine Funktionen über Tagen (`days.ts`: ein Tag = Mittel seiner Einträge, Vereinigung seiner Aktivitäten): Zeitraum (`range.ts`), Stimmungsverlauf, Verteilung, Monate (`mood.ts`), Wochentage (`weekdays.ts`), üblicher Bereich und Tage darüber und darunter je Monat oder Zeitraum (`usual.ts`, `usualCounts`; Zusammenfassungen, Wendepunkte, Selbstversuche, Trends und der PDF-Bericht zeigen sie neben dem Schnitt, die Bereiche einmal je Datenversion über `readUsualRanges`), Schwankung und Serien (`swings.ts`), Pixel (`pixels.ts`), Stimmung mit und ohne Aktivität, auch am Folgetag, für die Aktivitätsseite und den Ausblick (`effects.ts`), geprüfte Zusammenhänge von Aktivitäten, Skalen, Schlaf und Schritten mit besseren und schlechteren Tagen (`links.ts`, in Scheiben gerechnet über `useLinks.ts`, siehe `docs/decisions/auswertung-ueblicher-bereich-und-zusammenhaenge.md`), Häufigkeit, Paare, Gruppentabelle (`activities.ts`), vor schwierigen Tagen (`beforeHard.ts`), Wörter (`words.ts`, `stopwords.ts`), Umfang (`coverage.ts`), Detailseiten (`detail.ts`), Schrumpfung und Statistik (`stats.ts`). `overview.ts` fasst alles für einen Zeitraum zusammen, `useInsights.ts` ist die Brücke. Stimmung nach Schlaf, Schritten und Training (`health.ts`). Der Ausblick nutzt `activityEffects` und `weekdayProfile` von hier. |
| `lib/report/` | Bericht als PDF für Arzt oder Therapie, rein: Zeitraum, Kennzahlen, Monate mit Tagen über und unter dem üblichen Bereich, Aktivitäten mit und ohne, Tagesliste (`model.ts`), selbständiges A4-HTML ohne Skript mit dem Verlauf als SVG (`html.ts`). `useReport.ts` liest die Daten und erzeugt das PDF mit `expo-print` auf dem Gerät, Teilen und Speichern über `lib/export/files`. Siehe `docs/decisions/pdf-bericht.md`. |
| `lib/outlook/` | Ausblick auf die nächsten sieben Tage, rein: Modell aus Langzeitmittel, Nachwirkung, Wochentag und Aktivitäten (`model.ts`), wiederkehrende Aktivitäten (`recurring.ts`), rollierender Backtest gegen Langzeitmittel und häufigste Stimmung (`backtest.ts`), Spanne und Begründung nur für Abstände, in denen das Modell beide schlägt (`outlook.ts`). `useOutlook.ts` rechnet den Backtest in Scheiben außerhalb des Renderns und hält die Fälle je Stichtag vor. |
| `lib/backgroundWork.ts` | Lange Berechnungen (Ausblick, Hinweis für morgen, Zusammenhänge) in Scheiben von 8 ms mit 16 ms Pause. Eine Pause von 0 ms ist keine: React Native zieht fällige Timer dem Rendern vor, ein angetippter Bildschirm käme dann erst spät dran. |
| `lib/notifications/`, `lib/lock/`, `lib/support/` | Erinnerungen am Abend und am Morgen nach einem fehlenden Tag, dazu „Post von dir“ am Öffnungstag eines Briefs und die Meldung am Tag nach dem Ende eines Selbstversuchs, beide auf eigenem Kanal (reiner Plan mit Texten in `plan.ts`, ob das Start-Sheet fragt in `prompt.ts`, `client.ts` stellt sie mit Deep Link zum Editor über das eigene Modul `modules/daylight-reminders` ohne Firebase, siehe `docs/decisions/erinnerungen-ohne-firebase.md` und `serie-und-erinnerung.md`; ob das System Benachrichtigungen erlaubt, steht als Zustand in `permission.ts`, damit nach einer späteren Freigabe neu gestellt wird), App-Sperre mit FLAG_SECURE (aus Zyklus), Hinweis bei längerem Tief. |
| `lib/health/` | Gesundheitsdaten aus Health Connect, nur lesend: reine Umrechnung in Tageswerte und Planung der Abgleichsfenster (`days.ts`), Abgleich mit Pause und Wiederaufnahme (`sync.ts`), `client.ts` lädt react-native-health-connect faul (nie in Expo Go), `useHealthSync.ts` gleicht beim Öffnen ab, `store.ts` treibt den Ladekreis. Details in `docs/decisions/gesundheitsdaten-health-connect.md`. |
| `lib/review/` | Einmalige Bitte um eine Bewertung im Play Store, rein (`prompt.ts`): fällig, sobald an 7 verschiedenen Tagen Einträge gespeichert wurden (gezählt nach `created_at`, also ohne Import und Beispieldaten), und nur bis „Bewerten“ oder „Nicht jetzt“ (`settings.review_prompt_done`, gerätelokal, nie in einer Sicherung). `useReviewPrompt.ts` hebt die Karte nur beim Speichern im Editor, nie beim Start, und hält sie auf Heute zurück, solange eine Feier, der StarToast oder das Start-Sheet läuft. „Bewerten“ öffnet `market://` mit einem normalen Intent, ohne Store die Webseite, ohne Play-Bibliothek. Unter „Mehr“ › „Info“ steht „Daylight bewerten“ immer, auch nach einer Antwort; wer dort bewertet, bekommt die Karte nicht mehr. |
| `lib/achievements/` | Erfolge, rein (`achievements.ts`): 17 Erfolge mit je fünf Sternen für Serien (Tage, Wochen mit mindestens fünf Tagen, Aktivitäten, Notizen, Fotos, Schlaf, Schritte) und Umfang (Tage, Wörter und Aktivitäten in sieben Tagen, Aktivitäten insgesamt, Vielfalt, eigene Aktivitäten, Fotos, Skalen, Wendepunkte von 1 bis 10, App geöffnet: erster Stern beim zweiten, fünfter beim 5000. Öffnen). Schaut nie auf die Stimmung, speichert nichts, sondern rechnet bei jedem Datenstand neu. Ausnahme „eigene Aktivitäten“: Aktivitäten aus Gruppenvorlagen (gleicher Name und gleiches Symbol) zählen nicht, schon gemeldete Sterne bleiben aber auf diesem Gerät. `useAchievements.ts` ist die Brücke. Neue Sterne meldet `components/achievements/StarToast.tsx` oben über jedem Bildschirm (nicht über einem offenen Eintrag und nicht im Erfolge-Tab), ein Tipp führt in die Erfolge. Welche Sterne schon gemeldet sind, steht gerätelokal in `settings.achievements_seen` (`news.ts`), nie in einer Sicherung, ebenso die Zahl der Öffnungen in `settings.app_opens` (`opens.ts`, `useOpenCounter.ts`: jeder Start und jede Rückkehr nach mindestens einer Minute weg). |
| `lib/streak/` | Serie aus Tagen mit Eintrag, rein: Tage bis heute und Läufe, mit den Erfolgen geteilt (`days.ts`), Zustände `active`, `atRisk`, `broken`, `none` mit fehlenden Tagen und wiederherstellbarer Länge (`streak.ts`), Chip und Rettungskarte auf Heute (`view.ts`), Feiern alle 10, 50 und 200 Tage, je Serie einmal (`celebration.ts`). `celebrate.ts` feiert nur beim Speichern im Editor, `useStreak.ts` ist die Brücke für Heute und die Feier. Was über den Seiten liegt (Start-Sheet der Erinnerung, Blatt „Neu in Version X“, Feier, StarToast), zeigt `lib/store/overlays.ts` nacheinander nach Vorrang. Details in `docs/decisions/serie-und-erinnerung.md`. |
| `lib/turning/` | Wendepunkte: Tage, die etwas verändert haben, höchstens vier je Kalenderjahr ihres Datums (`rules.ts`), nur an Tagen mit Eintrag. Mit dem letzten Eintrag eines Tages (gelöscht oder verschoben) geht auch sein Wendepunkt, der Editor fragt vorher; ein Import lässt Wendepunkte ohne Eintrag am Tag weg. `compare.ts` vergleicht jeden Wendepunkt für sich: gleich lange Fenster davor und danach (30, 90, 180 Tage oder so viel wie beide Seiten hergeben), der Tag selbst zählt zu keiner Seite. Stimmung, Verteilung, Aktivitäten und Gesundheitswerte, ab sieben Tagen mit Eintrag je Seite, mit Hinweis auf verschiedene Jahreszeiten und darauf, dass es keine Ursache zeigt. Gesetzt wird ein Wendepunkt auf Heute unter dem Eintrag oder im Editor eines bestehenden Eintrags (solange sein Tag nicht geändert ist), im eigenen Bildschirm `app/turning/new.tsx` mit der Morgendämmerungs-Palette aus `components/turning/dawn.ts` (neben dem Himmel der Zeitkapseln, `components/capsules/sky.ts`, die einzige Stelle außerhalb von "Tageslicht") und Gedrückthalten (`HoldButton`). Die Liste steckt im Verlauf hinter dem Chip „Wendepunkte“ (`/more/history?turning=1`), der Vergleich in `app/turning/[id].tsx`. Im Kalender ein Fähnchen, im Stimmungsverlauf eine gestrichelte Linie. Teil der JSON-Sicherung (`turning_points`, optional), nicht der CSV. |
| `lib/summary/` | Zusammenfassungen für Monat und Jahr (`docs/plans/zusammenfassungen.md`, zweite Runde mit Überblick, „geprägt“ und dichteren Karten in `docs/plans/zusammenfassungen-v2.md`). Rein: Zeiträume und wann sie da sind (`period.ts`), Auswahl der Tage (`highlights.ts`), ein Modell für Monat und Jahr (`build.ts`), die Zeilen des Bildschirms als flache Liste (`rows.ts`), die Texte jedes Abschnitts für Bildschirm und Story-Karte gemeinsam (`texts.ts`), das Modell der Story-Karten mit den Schaltern für Notiz, Foto und Aktivitäten (`share.ts`), die Aufteilung der Überblick-Karte, nach der auch die Schalter gehen (`cardLayout.ts`). `useSummary.ts` rechnet das Modell erst nach dem ersten Rendern und merkt es je Datenversion, Liste und Karte auf Heute lesen nur die gecachten Eintragstage; ausgeblendete Tage und „angesehen“ in `stored.ts`, der Schalter in `enabled.ts`. Bildschirme in `app/more/summaries.tsx` und `app/summary/[key].tsx`, Abschnitte, virtualisierter Zeitstrahl, der Verlauf aus den Stimmungsfarben für Überblick und Karte (`MoodGround.tsx`) und das Zeichnen der Story-Karten (`share/`) in `components/summary/`, Karte in `components/today/SummaryCard.tsx`. |
| `lib/experiments/` | Experimente: sich etwas für 1 bis 12 Wochen vornehmen und die eigenen Einträge davor und währenddessen vergleichen (`docs/decisions/experimente.md`). Rein: Regeln und Zustand aus dem Datum (`rules.ts`), Vergleich für Stimmung, Skalen, Gesundheit und Aktivitäten mit Hinweisen, geteilt mit `lib/turning/compare.ts` (`compare.ts`), Urteil an der eigenen Schwankung, erst wenn es vorbei ist (`noise.ts`), Anzeigehilfen und welche Karte Heute zeigt (`view.ts`), wie einer endete und ob beim ersten Öffnen gefeiert wird (`finish.ts`). `useExperiments.ts` ist die Brücke; gerechnet wird nur auf der Vergleichsseite. Die tägliche Frage „eingehalten?“ steht im Eintrag-Editor (`check_ins` im Entwurf), ein Nein beendet das Experiment beim Speichern. Bildschirme in `app/experiments/`, Karte in Einblicke und auf Heute, Zeile unter „Mehr“. Teil der JSON-Sicherung (`experiments`, `experiment_days`, optional), nicht der CSV. Nie ein Wort über Ursache oder Wirkung, das prüft `lib/i18n/__tests__/experimentWords.test.ts`. |
| `lib/capsules/` | Zeitkapseln: Briefe an sich selbst, die sich erst an einem gewählten Tag öffnen lassen (`docs/decisions/zeitkapseln.md`). Rein: Fristen, Grenzen, Zustand aus dem Datum und die Neujahrsregel (`rules.ts`), welcher Brief in zwei Tagebüchern derselbe ist (`match.ts`), Umschläge je Tag für den Kalender (`marks.ts`). `draft.ts` hält angefangene Briefe samt Fotos in `capsule-draft.json` ohne Verfallsdatum (`draftFile.ts`, `useCapsuleDraft.ts`), `useCapsules.ts` ist die Brücke. Ein ungeöffneter Brief kommt aus `db/repositories/capsules.ts` als `ClosedCapsule` ohne jeden Inhalt; nur Sicherung und Import in `lib/export/` lesen rohe Zeilen. Schreiben in `app/capsule/new.tsx`, Umschlag und offener Brief in `app/capsule/[id].tsx`, Liste in `app/more/capsules.tsx`. Teil der JSON-Sicherung (`time_capsules`, `time_capsule_items`, `time_capsule_photos`, optional, im Klartext), nicht der CSV. |
| `lib/catalog/` | Stimmungen, Gruppen, Aktivitäten und Skalen mit Lookups, einmal je Datenstand gelesen. Dazu die Markierung „beschreibt die Stimmung“: eine Aktivität erbt sie von ihrer Gruppe (`activityDescribesMood`). |
| `lib/seasons/` | Designs zur Jahreszeit (siehe Logo): die neun Designs mit Formen und Komposition als SVG-Markup im 108er-Raster (`designs.ts`), welches Design ein Tag trägt (`calendar.ts`: Feste vor Jahreszeiten, Ostern nach dem anonymen gregorianischen Algorithmus von Meeus, Jones und Butcher, Neujahrsfest aus einer Tabelle bis 2036), die blassen Töne für Glow, Hintergrundlogo und gestreute Motive (`appearance.ts`), `useDesign.tsx` als Brücke (`DesignProvider` im Root-Layout bestimmt das Design einmal für alle Seiten) und `useLauncherIcon.ts`, das dem Modul `modules/daylight-launcher` das gewünschte Icon auf dem Startbildschirm nennt. `designs.ts` und `calendar.ts` sind reines TypeScript ohne Imports außer `lib/dates/days.ts`, damit auch die Node-Skripte sie laden. Die Schalter stehen in `settings.design_seasons` und `settings.design_festivals` und gehören in die JSON-Sicherung (optional, ältere Sicherungen lassen sie unverändert). |
| `lib/dev/` | Synthetische Beispieldaten (ein Jahr), geladen über den Import-Pfad. |
| `lib/` sonst | `dates` (einziger Ort für date-fns, `useToday` für den Tageswechsel), `theme` (Paletten hell und dunkel mit Stimmungsfarben, `ThemeProvider` wählt nach Einstellung und Gerät, siehe `docs/decisions/dark-mode.md`), `i18n`, `haptics`, `store` (`useQuery`/`mutate`, Einstellungen, gewählter Tag, Reihenfolge der Overlays), `icons` (Typ und Symbolauswahl), `manage`, `changelog`. |
| `components/` | `ui/` Bausteine aus Zyklus (AppText, Card, Button, Chip, ListRow, Screen, Segmented, SelectRow usw., `Sparks` für die Funken beider Feiern, dazu `Logo` und der blasse `LogoBackdrop` mit der generierten Geometrie aus `logoPaths.ts`), `calendar/` Monatsliste und `DayGlyph` (künftige Tage mit Ausblick-Ring und Plänen, Umschlag am Tag eines Briefs), `capsules/` Umschlag, Sonnensiegel, Himmel, Halteknopf und die Szenen beim Versiegeln und Öffnen (eine Uhr je Szene in `useScene.ts`, das Drehbuch als reine Daten in `script.ts`), `today/` Tagesleiste, Serien-Chip, Karten zu fehlenden Tagen, Sicherungs- und Tief-Hinweis, Bitte um Bewertung, `streak/` Banner und Overlay der Serien-Feier, `experiments/` Karten, Frage im Editor und die Feier am Ende eines Selbstversuchs (`ExperimentReveal.tsx`), `outlook/` Tagesdetail künftiger Tage und Plan-Chips, `lock/` Sperrbildschirm, `settings/` Uhrzeitwahl, `entry/` Editor und Lesekarte, `history/` Verlauf und Suche, `manage/` Verwaltung (Sortieren per Ziehen, Symbolauswahl), `mood/`, `import/`, `summary/` Abschnitte und Zeitstrahl der Zusammenfassungen, `insights/` Karten der Einblicke (Verlauf als eigenes SVG, Pixel, Wochentage, Monate mit den Tagen über und unter dem üblichen Bereich, stabile Zusammenhänge, Aktivitätszeilen). |
| `scripts/` | `logo.mjs`: Icons, Splash und Logo-Geometrie aus `assets/logo.svg`, dazu Launcher- und Store-Icons je Design (siehe Logo). `store-graphics.mjs`: Play-Store-Grafiken aus `store/graphics.html`, `store-images.mjs`: Bilder für Store-Sprachen ohne eigene Grafiken (beides siehe Store-Grafiken). `store-season.mjs`: Design des Tages fürs Store-Icon. `seasons.mjs` lädt `lib/seasons/` für die Skripte. |
| `modules/`, `plugins/` | Eigene Expo-Module: `daylight-reminders` (Erinnerungen, siehe oben), `daylight-launcher` (schaltet die Aliase des Launcher-Icons), `daylight-theme` (meldet Hell oder Dunkel ans System, damit der Splash passt), `daylight-backup` (schreibt die Sicherungs-ZIP mit den Fotos auf einem Hintergrund-Thread, siehe `docs/decisions/automatische-sicherung.md`). Config-Plugins für das Manifest: Health-Connect-Link, Signatur, gesperrte Berechtigungen, keine Übertragung, `withSeasonalIcons.js` (ein Alias je Eintrag in `launcherAliases.js`), `withThemeColors.js` (Akzent, Dialoggrund und Fensterhintergrund hell und dunkel fürs native Theme). Für MainActivity: `withSyncHostDestroy.js` und `withFreshLinks.js` (ein Link öffnet genau einmal, siehe `docs/decisions/eintragsdatum-und-stimmungen.md`). |
| `lib/links/` | Link, der vor dem Start der Navigation ankommt: `app/+native-intent.ts` merkt ihn, `app/_layout.tsx` öffnet ihn danach. |
| `docs/decisions/` | Handover-Dokumente pro Phase. Vor jeder neuen Phase alle lesen. |

Grundsätze (wie in Zyklus):

- Kalendertage als `YYYY-MM-DD`, Uhrzeiten als `HH:mm`, als Strings gespeichert und verglichen. Rechnen mit Tagen nur über `lib/dates`.
- Reine Module in `lib/` ohne DB und React, daneben ein `use*.ts` als Brücke. Keine Geschäftslogik in Komponenten.
- Repositories sind synchron und nehmen `db` als erstes Argument. Tests laufen gegen better-sqlite3 in-memory, migriert mit denselben SQL-Dateien wie die App.
- Screens lesen über `useQuery` und schreiben über `mutate`.
- Jeder Import wird vollständig geparst und validiert, bevor die Datenbank angefasst wird, zeigt eine Vorschau und läuft in einer Transaktion.
- Stimmungen und Aktivitäten tragen MaterialCommunityIcons, die Oberfläche Ionicons.
- Der Eintrag-Editor schreibt erst mit "Speichern" und fragt beim Verlassen mit Änderungen nach. Felder in der Verwaltung speichern beim Verlassen und beim Schließen der Seite.
- Stimmungen, Gruppen, Aktivitäten und Skalen werden archiviert, nicht gelöscht. Doppelte Aktivitäten werden zusammengeführt.
- `android.allowBackup` steht auf `false`, damit Android Auto Backup keine Daten in die Cloud kopiert. Ab Android 12 hält das die Übertragung von Gerät zu Gerät beim Einrichten eines neuen Handys nicht auf, deshalb schließt `plugins/withNoDeviceTransfer.js` über `dataExtractionRules` alle Speicherbereiche für Cloud und Umzug aus. Auf einem neuen Handy startet Daylight also leer, die Daten kommen über eine eigene Sicherung mit. Als Ausgleich erinnert Heute nach 60 Tagen ohne JSON-Sicherung.
- Der Ausblick wird nur für Abstände gezeigt, in denen er im Backtest besser war als Langzeitmittel und häufigste Stimmung. Sonst zeigt ein künftiger Tag das Wochentagsmittel und Gewohntes. Auf Heute gibt es keine eigene Ausblickskarte mehr.
- Erinnerungen fragen die Berechtigung nur, wenn jemand sie einschaltet: unter „Mehr“ oder einmal im Start-Sheet, das sie anbietet, nie von selbst. Nach dem Versiegeln eines Briefs fragt die App, ob sie Bescheid geben soll, und erst ein Ja fragt das System. Der Text nennt höchstens die Länge der Serie, dass gestern fehlt oder wann ein Brief geschrieben wurde, nie Inhalte aus dem Tagebuch oder aus einem Brief.
- Der Inhalt eines ungeöffneten Briefs erscheint nirgends, auch nicht im Vorlesetext, in der Import-Vorschau oder in einer Fehlermeldung. Bildschirme lesen Briefe nur über `listCapsules` und `getCapsule`, nie über `readCapsuleRows`.
- Health Connect wird nur gelesen: `app.json` fordert ausschließlich `health.READ_*` an und sperrt die `WRITE_*`-Varianten. Die Gesundheitstage (`health_days`) kommen nur in die JSON-Sicherung, wenn `settings.health_in_backup` an ist (Entscheidung 12 in `docs/decisions/gesundheitsdaten-health-connect.md`).
- Das Logo liegt blass hinter jeder Seite (`LogoBackdrop` in `Screen`, Editor, Sperr- und Fehlerbildschirm), Karten sind zu 82 Prozent deckend. Die Deko-Töne `decorMark` und `decorSun` sind so hell, dass jede Textfarbe darauf 4,5:1 hält; `contrast.test.ts` prüft das. Ein Design zur Jahreszeit ersetzt Glow und Hintergrundlogo und streut ein paar Motive oben übers Bild (`SeasonScatter`). Seine Töne mischt `lib/seasons/appearance.ts` mit dem Seitenhintergrund und schwächt sie so weit ab, dass Text direkt auf der Seite (Text, gedämpfter Text, Akzent, Bernstein, Rot) und Text auf den Karten darüber 4,5:1 halten; auch das prüft `contrast.test.ts` für jedes Design.

## Logo

Das Logo "Wellenring" liegt als `assets/logo.svg` im Raster eines Android-Adaptive-Icons (108 × 108, sichtbar 18 bis 90). Es ist die einzige Quelle: App-Icon, die drei Ebenen des Adaptive Icons (Vordergrund, Hintergrund, Monochrom), Splash, Favicon, Benachrichtigungssymbol und die Geometrie für die App (`components/ui/logoPaths.ts`) werden daraus erzeugt:

```bash
node scripts/logo.mjs               # alles neu erzeugen
node scripts/logo.mjs --paths-only  # nur logoPaths.ts
```

Das Skript rastert mit `npx @resvg/resvg-js-cli` in fester Version; npx lädt es beim ersten Lauf in seinen Cache, es ist keine Abhängigkeit des Projekts. Ein Test (`components/ui/__tests__/logo.test.tsx`) schlägt an, wenn `logoPaths.ts` nicht mehr zur Quelle passt. Details in `docs/decisions/phase-6-logo-hintergrund.md`.

### Designs zur Jahreszeit

Neun Designs geben App und Icon die Farben der Jahreszeit oder eines Festes: Frühling (Tulpenbeet, 1.3. bis 31.5.), Sommer (Hochsommer, 1.6. bis 31.8.), Herbst (Laubregen, 1.9. bis 30.11.), Winter (Winternacht, 1.12. bis Ende Februar), Ostern (Küken, Ostersonntag 3 Tage davor bis 1 Tag danach), Halloween (Kürbislaterne, 27.10. bis 31.10.), Weihnachten (Rot und Gold, 20.12. bis 26.12.), Silvester und Neujahr (Feuerwerk, 27.12. bis 5.1.) und das chinesische Neujahrsfest (Laternen, 4 Tage um den Neujahrstag nach Mondkalender). Ein Fest gewinnt vor der Jahreszeit, bei zwei Festen das mit dem näheren Ankertag; die Jahreszeiten sind meteorologisch, Nordhalbkugel. Die Termine des Neujahrsfests stehen bis 2036 in `LUNAR_NEW_YEAR` in `lib/seasons/calendar.ts`, danach fällt das Fest weg, bis die Tabelle wächst.

Einzige Quelle ist `lib/seasons/designs.ts`; Ring, Stundenpunkte, Spirale und Sonne kommen weiter aus `assets/logo.svg`. Das Gerät wählt das Design selbst nach dem Datum, für die App (Glow, Hintergrundlogo, gestreute Motive) und das Icon auf dem Startbildschirm. Unter „Mehr“ › „Design“ schaltet „Design zur Jahreszeit“ alles zurück aufs Logo und das gewohnte Tageslicht, „Designs zu Festen“ lässt nur die Feste weg.

Das Icon auf dem Startbildschirm wechselt ohne neue Version: `plugins/withSeasonalIcons.js` legt für jeden Eintrag in `plugins/launcherAliases.js` eine `activity-alias` auf MainActivity an (`.launcher.logo`, `.launcher.herbst` usw., der Schlüssel unverändert im Namen) mit eigenem Adaptive Icon aus `assets/launcher/<schlüssel>-foreground.png` und `-background.png` und dem Monochrom-Layer des Logos. Die Liste darf nur wachsen: Fiele mit einem Update der Alias weg, der auf einem Gerät gerade an ist, verschwände dort das Icon. Der LAUNCHER-Intent-Filter sitzt nur an den Aliasen, ab Werk ist nur `.launcher.logo` an; findet das Modul beim Start keinen eingeschalteten Alias, schaltet es das Logo ein. Deep Links, Benachrichtigungen und Health Connect zielen weiter auf MainActivity (`modules/daylight-reminders` löst dafür den Alias auf sein Ziel auf und fällt sonst direkt auf MainActivity zurück).

JS nennt `modules/daylight-launcher` nur das gewünschte Icon, auch das Logo. Umgeschaltet wird nativ mit `PackageManager.setComponentEnabledSetting`, erst wenn keine Activity der App mehr sichtbar ist (ON_STOP von `ProcessLifecycleOwner`), denn manche Launcher schließen eine Aufgabe, deren Eintrag verschwindet. Solange ein Systembildschirm offen ist, den die App selbst geöffnet hat (`withLockSuspended`: Bildauswahl, Teilen, Berechtigungen) oder die Abfrage der App-Sperre läuft, wartet der Wechsel auf das nächste Mal. Geschrieben wird nur, was nicht schon stimmt, erst das neue Icon an, dann die übrigen aus. Öffnet jemand die App länger nicht, bleibt das alte Icon, bis sie das nächste Mal aus dem Blick geht.

`node scripts/logo.mjs` erzeugt neben den Icons des Logos auch `assets/launcher/` und die Store-Icons `store/icon-<schlüssel>.svg` (das ganze 108er-Raster). Das Basis-Icon (`icon.png`, die drei Ebenen des Adaptive Icons), Splash, Favicon, Benachrichtigungs- und Themen-Icon zeigen immer das Logo. Nach einer Änderung an einem Design das Skript laufen lassen, neu gerasterte, aber inhaltlich gleiche Dateien (etwa die Benachrichtigungssymbole) nicht mitcommitten und eine neue Version veröffentlichen. `lib/seasons/__tests__/designs.test.ts` schlägt an, wenn ein Store-Icon nicht mehr zu `designs.ts` passt oder Launcher-Ebenen fehlen; ob deren Pixel noch stimmen, prüft er nicht. `launcher.test.ts` hält die Aliasliste, die Namensregel im Kotlin-Modul und die Bilder zusammen.

## Store-Grafiken

App-Icon (512 × 512), Feature Graphic (1024 × 500) und acht Screenshots (1080 × 1920) für Google Play liegen je Store-Sprache in `fastlane/metadata/android/<locale>/images/` (`de-DE`, `en-US`, `es-ES`, `es-419`, `pt-BR`, `fr-FR`, `it-IT`, `nl-NL`, `pl-PL`, `tr-TR`, `id`), der Ordnerstruktur von fastlane supply, die auch F-Droid liest. Quelle ist die Vorlage `store/graphics.html` mit den Texten aus `store/text/<sprache>.js` und den App-Screenshots aus `store/screens/<sprache>/`. Neu rendern mit headless Chrome, ohne Argument alle Sprachen:

```bash
node scripts/store-graphics.mjs
node scripts/store-graphics.mjs es fr
```

Einzelne Grafik im Browser ansehen: `store/graphics.html?asset=shot-3&lang=en` (oder `icon`, `feature`; ohne `lang` Deutsch).

Weitere Store-Sprachen haben nur Texte, keinen `images`-Ordner: Varianten mit Oberfläche in ihrer Sprache (`en-GB`, `en-AU`, `en-IN`, `en-CA`, `es-US`, `fr-CA`, `pt-PT`). Welche Bilder sie bekommen, steht in `store/locales.mjs`; ohne eigene Bilder zeigte Play die der Standardsprache. `scripts/store-images.mjs` kopiert sie erst beim Upload in einen eigenen Ordner (`store.yml`, `store-icon.yml`), damit die 15 MB je Bildersatz nicht mehrfach im Repo liegen. Dieselbe Zuordnung legt fest, in welcher Sprache dort „Neu in dieser Version“ steht. Eine neue Store-Sprache braucht also einen Ordner mit `title.txt`, `short_description.txt` und `full_description.txt` und einen Eintrag in `store/locales.mjs`; ob alles zusammenpasst, prüft `node scripts/store-images.mjs --check`.

Das Store-Icon zeigt das Design aus `store/season.js` (ein Schlüssel aus `lib/seasons/designs.ts` oder `null` fürs Logo) als `store/icon-<schlüssel>.svg`. Die Feature Graphic bleibt beim Logo. Den Schalter stellt die Action `.github/workflows/store-icon.yml` (siehe Play Store, vorerst nur von Hand gestartet), lokal geht es so:

```bash
node scripts/store-season.mjs --write   # season.js auf das Design von heute (Europe/Berlin) setzen
node scripts/store-graphics.mjs --icon  # nur die Store-Icons neu rendern
```

Die App-Screenshots stammen aus dem Pixel-9-Emulator mit eigenen Aufnahme-Daten: `store/sample/build.gen.ts` baut aus den eingebauten Beispieldaten je Sprache eine Sicherung mit mehr Streuung, zwei Skalen (Angst, Energie), Gesundheitsdaten, einem Wendepunkt, einem beendeten Selbstversuch und einem Eintrag am Morgen, dazu den PDF-Bericht als HTML. Heute ist dabei der Tag des Aufrufs, Aufnahmen und Daten müssen also vom selben Tag sein. Die Designs zur Jahreszeit sind in den Daten ausgeschaltet, damit die Bilder das ganze Jahr passen.

`scripts/store-screens.sh` nimmt je Sprache alles auf, was die Vorlage braucht (Heute, Benachrichtigung, Sicherung, Jahr in Pixeln hell und dunkel, Monate, Zusammenhänge, Selbstversuch, Zusammenfassung, Kalender; Kalender und das helle Jahr in Pixeln nur für den WhatsApp-Status), und rendert die erste Seite des Berichts. Vorher einmal am Emulator: 1.3.0 oder neuer als Release-APK installiert, 24-Stunden-Format, Demo-Modus der System-UI mit Uhr 20:30:

```bash
adb shell settings put system time_12_24 24
adb shell settings put global sysui_demo_allowed 1
adb shell am broadcast -a com.android.systemui.demo -e command enter
adb shell am broadcast -a com.android.systemui.demo -e command clock -e hhmm 2030
scripts/store-screens.sh de en      # ohne Argument alle zehn Sprachen, je Sprache etwa 6 Minuten
node scripts/store-graphics.mjs
```

Das Skript leert die App, setzt die Sprache, spielt die Sicherung über „Importieren“ ein (Ersetzen), stellt eine Erinnerung fünf Minuten in die Zukunft und wartet auf sie. Die Bilder landen in `store/screens/<sprache>/`. Mit `ANDROID_SERIAL` läuft es auf einem bestimmten Emulator. Parallel auf frisch angelegten AVDs war es am 2026-12-02 nicht zuverlässig (dunkles Design griff nicht, Importe brachen ab) und vier Emulatoren überlasteten den Mac; verlässlich ist ein Lauf auf dem eingerichteten Pixel-9-Emulator, gut sechs Minuten je Sprache. Danach alle Bilder ansehen: Daten und Auswertungen sind echt gerechnet, ein Hinweis oder Stern der App kann im Bild stehen.

## Release

Der ganze Ablauf steckt im Skill `deploy` (`.claude/skills/deploy/SKILL.md`): er hebt `version` und `versionCode`, schreibt einen kurzen Eintrag in allen Sprachen der App in `lib/changelog/index.ts`, committet, pusht und startet die GitHub-Action `.github/workflows/release.yml` auf `main`. Die baut die APK (nur `arm64-v8a`) und das App Bundle für den Play Store (`arm64-v8a` und `armeabi-v7a`), prüft das Manifest der APK und des App Bundles (`.github/scripts/check-manifest.mjs`, für das Bundle über eine mit `bundletool` gebaute Universal-APK: kein `INTERNET` und kein `ACCESS_NETWORK_STATE`, `allowBackup=false`, keine Übertragung von Gerät zu Gerät, Health Connect nur lesend, weder Firebase noch Play Services im Code, auch nicht unter gekürztem Namen laut R8-Zuordnung), prüft die Signatur beider Dateien, legt sie zusammen mit der R8-Zuordnung `daylight-X.Y.Z-mapping.txt` mit den Stichpunkten aus der Updatehistorie (Deutsch, darunter Englisch) als GitHub-Release ab und setzt dabei den Tag `vX.Y.Z`. Nur bei einem Store-Release (`-f store=true`, auf ausdrückliche Anweisung, Eintrag mit `store: true`) lädt zuletzt `.github/workflows/play.yml` die `.aab` aus dem Release in den Play Store (siehe unten) und setzt danach den Tag `store-vX.Y.Z`, auf den allein F-Droid hört; Standard sind reine GitHub-Releases, siehe `docs/decisions/github-und-store-releases.md`. Aufs Handy kommt die APK direkt aus dem GitHub-Release. Release-Builds laufen durch R8 (`enableMinifyInReleaseBuilds` und `enableShrinkResourcesInReleaseBuilds` in `app.json`), das verlangt Play. Fehlt nach einer neuen Abhängigkeit im Release etwas, das in der Entwicklung lief, fehlt meist eine Keep-Regel, die über `extraProguardRules` derselben Plugin-Einstellung dazukommt. Der Daylight-Schlüssel ist dort als App-Signaturschlüssel hinterlegt, Play-Version und APK lassen sich also übereinander installieren.

Für F-Droid baut Daylight alle Expo-Module aus dem Quellcode statt aus den vorkompilierten AARs in `node_modules` (`expo.autolinking.android.buildFromSource` in `package.json`) und lässt das Baseline-Profil weg (`plugins/withoutBaselineProfile.js`). Beides hält die APK aus dem GitHub-Release byte-gleich mit dem Build, den F-Droid selbst macht. Hintergrund und Rezept in [`docs/decisions/f-droid.md`](decisions/f-droid.md). Die Stichpunkte der Updatehistorie landen je Store-Sprache in `fastlane/metadata/android/<sprache>/changelogs/<versionCode>.txt` (`release-notes.mjs --changelogs`, im Deploy-Skill).

### Play Store

`.github/workflows/play.yml` lädt das App Bundle einer Version aus ihrem GitHub-Release in den Play Store, mit den Stichpunkten aus der Updatehistorie als „Neu in dieser Version". Play nimmt je Sprache höchstens 500 Zeichen, das prüft `release-notes.mjs` schon vor dem Build. Store-Sprachen ohne Oberfläche in ihrer Sprache bekommen die Stichpunkte der Sprache ihrer Bilder aus `store/locales.mjs`. Der Workflow läuft am Ende von `release.yml` und lässt sich für ein schon veröffentlichtes Release von Hand starten, etwa wenn nur der Upload scheiterte:

```bash
GH_TOKEN=$(gh auth token --user Jurgler95) gh workflow run play.yml --repo Jurgler95/daylight --ref main -f version=1.0.24
```

Der Zugang ist ein Dienstkonto aus Google Cloud (Projekt mit der „Google Play Android Developer API", ohne Rollen in Cloud), das in der Play Console unter „Nutzer und Berechtigungen" nur für Daylight freigegeben ist: Releases in Test-Tracks und in Produktion. Sein JSON-Schlüssel liegt im Repo-Secret `PLAY_SERVICE_ACCOUNT_JSON`. Fehlt es, scheitert nur dieser Workflow, das GitHub-Release steht dann schon und die `.aab` geht von Hand hoch. Die Action ist auf einen Commit festgenagelt, weil sie den Schlüssel sieht; beim Aktualisieren den Commit des neuen Release-Tags von `r0adkll/upload-google-play` eintragen.

Jede Version geht direkt in Produktion. Die Repo-Variable `PLAY_TRACK` lenkt sie stattdessen in eine andere Spur, etwa vorübergehend in den geschlossenen Test:

```bash
GH_TOKEN=$(gh auth token --user Jurgler95) gh variable set PLAY_TRACK --body alpha --repo Jurgler95/daylight
GH_TOKEN=$(gh auth token --user Jurgler95) gh variable delete PLAY_TRACK --repo Jurgler95/daylight
```

Eine Version, die schon in einer Test-Spur liegt, hebt `.github/workflows/promote.yml` in eine andere, ohne das App Bundle neu hochzuladen, mit ihrem Namen und „Neu in dieser Version". Standard ist vom geschlossenen Test in Produktion:

```bash
GH_TOKEN=$(gh auth token --user Jurgler95) gh workflow run promote.yml --repo Jurgler95/daylight --ref main -f version=1.0.29
```

Lehnt Play eine Version ab, weil ihr `versionCode` schon vergeben ist, lag sie bereits dort; in eine andere Spur kommt sie dann über `promote.yml`.

Das Store-Icon wechselt `.github/workflows/store-icon.yml` mit dem Design zur Jahreszeit. Vorerst läuft sie nur von Hand; der Zeitplan (jeden Morgen um 03:17 UTC) steht auskommentiert in der Datei. Sie rechnet das Design des Tages nach `lib/seasons/calendar.ts` aus, und nur wenn es von `store/season.js` abweicht, setzt es die Datei, rendert die Store-Icons in headless Chrome, lädt über fastlane supply nur `icon.png` je Sprache hoch (aus einem eigenen Ordner ohne Texte und Screenshots, dazu mit `skip_upload_metadata` und `skip_upload_screenshots`) und committet danach `season.js` und die Icons auf `main`. Zugang und Spur sind dieselben wie bei `store.yml`. Von Hand ist es ohne `live` ein Trockenlauf, der nur prüft; `date` rechnet für einen anderen Tag:

```bash
GH_TOKEN=$(gh auth token --user Jurgler95) gh workflow run store-icon.yml --repo Jurgler95/daylight --ref main -f date=2026-10-31
GH_TOKEN=$(gh auth token --user Jurgler95) gh workflow run store-icon.yml --repo Jurgler95/daylight --ref main -f live=true
```

Den Store-Eintrag (Texte, Icon, Feature Graphic und Screenshots aus `fastlane/metadata/android/`, ergänzt um die geliehenen Bilder aus `store/locales.mjs`) lädt `.github/workflows/store.yml` über fastlane supply hoch, nur von Hand. Ohne `live` prüft er nur und ändert nichts, das Dienstkonto braucht dafür zusätzlich „Store-Präsenz verwalten". Fehlt eine Textdatei, bleibt der Wert in Play unverändert. Der Store-Titel steht je Sprache in `title.txt` (höchstens 30 Zeichen) und ist unabhängig vom Namen unter dem Icon, den `name` in `app.json` festlegt.

```bash
GH_TOKEN=$(gh auth token --user Jurgler95) gh workflow run store.yml --repo Jurgler95/daylight --ref main
GH_TOKEN=$(gh auth token --user Jurgler95) gh workflow run store.yml --repo Jurgler95/daylight --ref main -f live=true
```

Cloud-Build über EAS, Profile in `eas.json` (braucht ein Expo-Konto, bisher nicht genutzt):

```bash
npx eas-cli build --platform android --profile preview        # APK zum Sideloaden
npx eas-cli build --platform android --profile production     # AAB für den Play Store
```

Lokal ohne Expo-Konto (Android SDK und JDK 17; JDK 26 bricht Gradle):

```bash
npx expo prebuild --platform android --clean
cd android
ANDROID_HOME=$HOME/Library/Android/sdk JAVA_HOME=$(/usr/libexec/java_home -v 17) ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a
```

Danach das Manifest der fertigen APK prüfen, nicht das im Quellbaum:

```bash
AAPT2=$(ls -d $HOME/Library/Android/sdk/build-tools/*/ | sort -V | tail -1)aapt2
$AAPT2 dump badging android/app/build/outputs/apk/release/app-release.apk | grep uses-permission
$AAPT2 dump xmltree android/app/build/outputs/apk/release/app-release.apk --file AndroidManifest.xml | grep allowBackup
```

Erwartet: kein `android.permission.INTERNET`, keine FCM- oder Badge-Rechte, `allowBackup` gleich `0x0`.

### Signatur

Release-APKs signiert das Config-Plugin `plugins/withReleaseSigning.js` mit dem eigenen Schlüssel, sobald `DAYLIGHT_KEYSTORE` gesetzt ist, sonst mit dem Debug-Keystore der Vorlage. In der Pipeline kommen Keystore und Passwort aus den Secrets `DAYLIGHT_KEYSTORE_BASE64` und `DAYLIGHT_KEYSTORE_PASSWORD`, danach prüft der Schritt "Signatur prüfen" den Fingerabdruck aus dem README. Für einen lokalen Build mit dem echten Schlüssel vor `gradlew` setzen:

```bash
export DAYLIGHT_KEYSTORE=$HOME/.keystores/daylight-release.jks DAYLIGHT_KEY_ALIAS=daylight
export DAYLIGHT_KEYSTORE_PASSWORD=$(security find-generic-password -a daylight-release -s daylight-keystore -w)
export DAYLIGHT_KEY_PASSWORD=$DAYLIGHT_KEYSTORE_PASSWORD
```

Wer einen Fork baut, erzeugt einen eigenen Schlüssel; ohne die Variablen entsteht eine debug-signierte APK, die nur zum Ausprobieren taugt.

`android/` ist generiert und in `.gitignore`, gebaute `*.apk` ebenfalls.

## Sprache

Die App gibt es auf Deutsch, Englisch, Spanisch, Portugiesisch (Brasilien), Französisch, Italienisch, Niederländisch, Polnisch, Türkisch und Indonesisch. Die Texte liegen in `lib/i18n/locales/<sprache>.json`, alle mit denselben Schlüsseln; `lib/i18n/__tests__/locales.test.ts` prüft das, dazu die Platzhalter und die Pluralformen, die jede Sprache braucht (Spanisch, Portugiesisch, Französisch und Italienisch haben neben `_one` und `_other` auch `_many`, Polnisch `_one`, `_few`, `_many` und `_other`, Indonesisch braucht nur `_other`). Gewechselt wird unter „Mehr“ › „Sprache“. Solange dort nichts gewählt ist, folgt die App dem Gerät, in jeder regionalen Variante (`es-MX`, `pt-PT`, `fr-CH`, `nl-BE`, auch das alte `in-ID` für Indonesisch), sonst Englisch. Eine neue Sprache kommt in `Language` und `LANGUAGES` in `lib/i18n/language.ts` dazu, den Rest zeigt die Typprüfung.

- Die Sprache steht in `settings.language` und gehört wie der Health-Connect-Stand zum Gerät, nicht in die Sicherung.
- Datumsangaben und Zahlen (`lib/dates`, `lib/insights/format`, `lib/health/format`) lesen die Sprache über `currentLanguage()`, auch die Spalten `date` und `weekday` im Daylio-CSV-Export. Muster je Sprache stehen in `PATTERNS` in `lib/dates`, Trennzeichen in `numberStyle()`. Türkisch setzt das Prozentzeichen vor die Zahl („%74“) und schließt Zeiträume mit „arası“.
- Was eine Sprache über die Oberfläche hinaus braucht (Namen der Standardstimmungen, -gruppen und -aktivitäten, Beispieldaten), steht für alle Sprachen außer Deutsch und Englisch je Sprache in `lib/i18n/content/<sprache>.ts`, nach dem deutschen Namen geordnet. Deutsch und Englisch stehen weiter in `lib/daylio/known.ts` und `lib/dev/english.ts`.
- Die Namen der Gruppenvorlagen stehen für alle zehn Sprachen in `lib/templates/names/<sprache>.ts`. Keiner darf ein Name sein, den die App schon kennt, das prüft `lib/templates/__tests__/names.test.ts`. Übernommene Gruppen behalten beim Sprachwechsel ihre Namen, die Vorlage erkennt sie trotzdem.
- Standardstimmungen und -gruppen entstehen beim ersten Start in der Sprache der App, mit eigenen Namen (Super, Gut, Ok, Schlecht, Mies und Great, Good, Okay, Bad, Awful). Daylios Namen wie „rad“, „meh“ oder „Lausig“ erkennt der Import weiter über die Stufe. „Alle Daten löschen“ behält die gewählte Sprache.
- Der Import versteht Daylios deutsche und englische Namen und Daylights eigene Namen in jeder Sprache der App. Gruppen haben in `lib/daylio/known.ts` einen festen Schlüssel mit Namen in jeder Sprache; eine bekannte Aktivität landet in der vorhandenen Gruppe, egal in welcher Sprache sie heißt („happy“ in „Gefühle“ oder „Emotions“).
- Der Hinweis „Reden hilft“ auf „Heute“ nennt die Krisenhotline der Region des Geräts, nicht der Sprache (`lib/support/helplines.ts`, nur landesweite kostenlose Nummern). Die Türkei hat keine landesweite Krisenhotline und bekommt deshalb keine Nummer. Für eine Region ohne Eintrag zeigt er keine Nummer, nur den Rat, sich an eine Hotline im eigenen Land oder einen vertrauten Menschen zu wenden.
- Die Tests prüfen deutsche Texte; `jest.setup.ts` hält die Gerätesprache dafür auf Deutsch.
