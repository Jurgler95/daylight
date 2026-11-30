# Pixels-Import und neuere Exportformate

Stand: 30.11.2026. Pixels kommt als zweite Quelle dazu. Der Import aus der bekanntesten Stimmungstagebuch-App liest jetzt auch, was deren neuere Exporte schreiben. Die Formate stammen aus öffentlichen Parsern und Beispieldateien auf GitHub. Eine echte Pixels-Datei und eine echte Sicherung mit Skalen lagen nicht vor.

## Pixels

1. **Gleicher Weg wie die anderen Importe.** `lib/pixels/parse.ts` liest die JSON-Sicherung in dieselben Datensätze wie CSV und Sicherung. Vorschau, Zuordnung, Duplikatprüfung, Rückgängig und Ersetzen gelten unverändert. Erkannt wird die Datei an ihrer Form (eine Liste von Tagen mit `date` und `scores` oder `entries`), nicht am Namen.
2. **Zwei Formen.** Aktuell ist es ein Objekt je Tag mit `scores`, `notes` und `tags: [{type, entries}]`. Die ältere Form (etwa 2021 bis 2022) steckt die Stimmung in `entries[].value`. Daten kommen ungepolstert (`2025-1-1`) oder gepolstert.
3. **Stufen 1 bis 5** entsprechen Daylights Stufen, 5 ist die beste. Andere Werte sind Fehler mit Zeilennummer und werden nicht geraten.
4. **Keine Uhrzeit in der Datei.** Ein Eintrag bekommt 20:00. Mehrere Stimmungen an einem Tag (Unterpixel seit Oktober 2023) werden zu je einem Eintrag, eine Minute auseinander. Notiz und Tags hängen am ersten. So erkennt ein zweiter Import alles wieder.
5. **Tage mit Notiz, aber ohne Stimmung** fallen weg, weil jeder Eintrag eine Stimmung braucht. Die Vorschau sagt es mit dem Hinweis „Notiz ohne Stimmung“. Fehler zählen bei Pixels Tage, nicht Zeilen („Tag 5: Stimmung „9“ ungültig“).
6. **Quell-Apps beim Namen:** Die Erklärung unter „Importieren“ und die Meldung bei unbekannten Dateien nennen beide Quell-Apps, damit man weiß, was geht. Erlaubt als Hinweis auf Kompatibilität (§ 23 MarkenG): nur der Name als Text, kein Logo, kein Anschein einer Verbindung. Entschieden mit Paul am 30.11.2026. Store-Texte, Updatehistorie und Commits bleiben ohne Namen.

## Gruppen aus der Datei

7. **Die Gruppe einer Aktivität kommt als Hinweis mit** (`RawEntry.activityGroups`), aus Pixels-Tags und aus den Gruppennamen der Sicherung. Reihenfolge: Wahl in der Vorschau, dann eine vorhandene Gruppe gleichen Namens oder die Standardgruppe, für die der Name steht („Emotions“ ist „Gefühle“), dann die Standardgruppe einer bekannten Aktivität, dann eine neue Gruppe mit dem Namen aus der Datei, zuletzt „Importiert“. Eine bekannte Aktivität bleibt so in ihrer Standardgruppe, außer die Datei nennt eine vorhandene oder eine Standardgruppe; dann zählt die. Mit der echten Sicherung entstehen dieselben 6 Gruppen wie mit der CSV. Nur unbekannte Aktivitäten landen statt in „Importiert“ in der Gruppe, die sie dort hatten.

## Neuere Exporte der bekanntesten Stimmungstagebuch-App

8. **Skalen in der CSV** (Spalte `scales`, seit etwa 2025): „Sleep Quality: 8/10 points“ wird eine Bewertung von 1 bis 10. „Stress: High 4/5“ ist eine Textskala, gelesen als Stufe 4 von 5. „Sleep Time: 7:30“ wird eine Dauer in Minuten. Reine Zahlen wie bisher. Damit ist Entscheidung 14 aus Phase 1 überholt.
9. **Skalen in der Sicherung:** Die Definitionen stehen in `scales` mit `number_scale.max` oder `text_scale.values`, die Werte im Eintrag in `scaleValues` mit `id_scale` und `number_value`, `id_text_scale_value` oder `time_value`. Eine Textskala wird eine Bewertung von 1 bis zur Zahl ihrer Stufen. Ältere Feldnamen (`scale_id`, `value`, `max_value`) werden auch gelesen. `time_value` gilt als Minuten; das ist nicht an einer echten Datei geprüft, deshalb zählt ein Wert über einem Tag als unlesbar statt als absurde Dauer. Was nicht lesbar ist, meldet die Vorschau als Hinweis, wie zuvor.
9a. **Werte müssen zur vorhandenen Skala passen** (`scaleFits`). Gibt es schon eine Skala des Namens, kommt eine Dauer nur in eine Dauer, eine Stufe nur in eine Bewertung oder Zahl, und bei einer Bewertung muss der Wert im Bereich liegen und eine genannte Obergrenze stimmen („4/10“ ist keine 4 von 5). Sonst bleibt der Wert weg, und die Vorschau sagt es je Zeile. Neue Skalen werden so angelegt, dass ihre Werte passen.
10. **Sprachnotizen** (Anhang Typ 2) kann Daylight nicht aufnehmen. Die Vorschau sagt es je Eintrag.
11. **Uhrzeit** auch als „8:30 p.m.“ und „21.00“, weil der Export dem Gebietsschema des Handys folgt.
12. **Formatierte Notizen:** Fett, kursiv, Absätze und Listen kommen als HTML. Der Text bleibt, die Formatierung fällt weg, und ein Absatz- oder Listenende wird ein Zeilenumbruch. Andere spitze Klammern („<3“, „<Kuchen>“) bleiben stehen.

## Offene Punkte

- **Echte Dateien:** Eine echte Pixels-Sicherung und eine echte Sicherung mit Skalen fehlen. Mit der ersten Datei die Tests ergänzen. Ob Pixels Fotos oder formatierte Notizen inzwischen mit exportiert, ist unbekannt.
- **Pixels und Passwortschutz:** Ob die App-Sperre von Pixels den Export verschlüsselt, ist nicht belegt. Alle bekannten Parser lesen ihn als JSON.
