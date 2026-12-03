---
name: deploy
description: Neue Daylight-Version veröffentlichen: hebt die Versionsnummer, schreibt einen kurzen Eintrag in die Updatehistorie der App, committet, pusht und startet die GitHub-Action, die die APK baut, ihr Manifest prüft (kein INTERNET, keine Cloud-Sicherung, Health Connect nur lesend) und sie als GitHub-Release mit Versions-Tag ablegt. Standard ist ein reines GitHub-Release (Patch, store=false); in Play Store und F-Droid (immer beide zusammen) nur, wenn Paul es ausdrücklich sagt (Minor-Version oder kritischer Patch, gebündelte Stichpunkte, store: true). Meldet am Ende den Link zum Release, von dem das Handy die APK lädt. Nutzen, wenn nach einem Deploy, Release, einer neuen Version, einem APK-Build oder "/deploy" bzw. "/apk-release" gefragt wird.
---

# Deploy

Ein Durchlauf bringt eine neue sideloadbare Version heraus: Versionsnummer hoch, Updatehistorie
ergänzt, Commit gepusht, dann `.github/workflows/release.yml` auf dem Branch gestartet. Die
Pipeline baut die APK und das App Bundle für den Play Store, prüft Manifest und Signatur, legt
beides mit den Stichpunkten als GitHub-Release ab,
setzt dabei den Tag `vX.Y.Z` und lädt nur bei einem Store-Release das App Bundle in den Play Store und gibt die Version mit dem Tag `store-vX.Y.Z` für F-Droid frei. Gebaut wird nicht mehr lokal. Den Tag nie selbst setzen oder pushen:
der Workflow bricht ab, wenn er schon existiert. Die Schritte laufen in dieser Reihenfolge, nichts
überspringen. Übernommen aus der Zyklus-App (`../menstruation-cycle/.claude/skills/deploy/`),
ergänzt um die Manifestprüfung.

Argument (optional): `patch` (Standard), `minor` oder `major` für die Art des Versionssprungs.

## Zwei Arten von Releases

Hintergrund: `docs/decisions/github-und-store-releases.md`.

| | GitHub-Release (Standard) | Store-Release |
|---|---|---|
| Wann | Jeder Deploy, auch „neue Version", „APK", „File drop", „Release" | Nur wenn Paul im Gespräch ausdrücklich Play Store, F-Droid oder die Stores nennt |
| Versionssprung | `patch` | meist `minor`, bei einem kritischen Fehler auch `patch` |
| Eintrag in der Updatehistorie | Stichpunkte nur zu dieser Version, ohne `store` | `store: true`, Stichpunkte fassen alles seit dem letzten Eintrag mit `store: true` zusammen |
| Pipeline | `-f store=false` | `-f store=true` |
| Ziel | GitHub-Release | GitHub-Release, Play Store und F-Droid |

Im Zweifel ist es ein GitHub-Release; ist unklar, ob der Play Store gemeint ist, vor dem Start der
Pipeline fragen. Play Store und F-Droid gibt es nur zusammen, damit beide immer dieselbe Version
zeigen: F-Droid übernimmt nur Versionen mit dem Tag `store-vX.Y.Z`, und den setzt `play.yml` erst nach
einem Upload in die Produktion. Die Pipeline prüft, dass `store` und `store: true` zusammenpassen, und bricht sonst
vor dem Build ab. Der Eingang `store` steht in `release.yml` auf `false`, trotzdem immer ausdrücklich
mitgeben.

In jedem Eintrag steht der wichtigste Punkt zuerst: Nach einem Update zeigt die App ein Blatt „Neu in
Version X" mit höchstens drei Punkten, dem ersten Punkt jeder neuen Version, dann dem zweiten und so
weiter. Liegt ein Store-Release im übersprungenen Bereich, ersetzt sein Eintrag die älteren
(`lib/changelog/whatsNew.ts`). Die Updatehistorie klappt die GitHub-Versionen unter dem
Store-Release zusammen, das sie zusammenfasst.

Das Repo gehört dem GitHub-Konto `Jurgler95`, das aktive `gh`-Konto sieht es nicht. Deshalb jeden
`gh`-Aufruf so starten:

```bash
GH_TOKEN=$(gh auth token --user Jurgler95) gh ... --repo Jurgler95/daylight
```

## 1. Arbeitsverzeichnis und Branch prüfen

```bash
git status --short
git branch --show-current
git log --oneline -20
```

Uncommittete Änderungen sind in Ordnung, sie gehören meistens genau zu diesem Release und werden in
Schritt 6 mitcommittet. Kurz melden, was offen ist.

Der Aufruf des Skills ist die Zusage, zu committen, zu taggen und zu pushen. Nur wenn der Branch
nicht `main` ist: fragen, ob wirklich von diesem Branch veröffentlicht werden soll, und die Antwort
abwarten. Der Workflow läuft dann auf diesem Branch, und der Tag zeigt auf einen Commit außerhalb
von `main`. Der Gradle-Cache wird nur auf `main` geschrieben, der Build dauert dann länger.

## 2. Was hat sich in der App geändert

Quelle sind die Commits seit dem letzten Versions-Tag und die offenen Änderungen im
Arbeitsverzeichnis:

```bash
sed -n 's/.*"version": "\(.*\)".*/\1/p' app.json | head -1
sed -n '1,40p' lib/changelog/index.ts
git describe --tags --abbrev=0 --match 'v*' 2>/dev/null
git log --oneline <letzter-tag>..HEAD
git diff --stat
```

Gibt es noch keinen Tag, ist der erste Eintrag in `lib/changelog/index.ts` der Anker: alles, was
danach kam, wird zum neuen Eintrag verdichtet.

Bei einem Store-Release ist der Anker stattdessen der jüngste Eintrag mit `store: true` (dessen Tag
für `git log`). Die neuen Stichpunkte fassen die Einträge aller GitHub-Versionen seitdem und die
neuen Commits zusammen, verdichtet auf höchstens fünf Punkte und höchstens 500 Zeichen je Sprache im
Play Store. Einfach aneinanderhängen geht nicht. Der Eintrag bekommt `store: true`.

Regeln für die Stichpunkte, die in der App und im GitHub-Release landen:

- Nur Verhalten, das man in der App sieht oder merkt. Refactorings, Tests, Abhängigkeiten,
  Build-Änderungen und interne Umbauten kommen nicht vor.
- Höchstens fünf Punkte. Weniger ist besser, verwandte Punkte zusammenfassen.
- Der wichtigste Punkt zuerst, die ersten drei zeigt die App nach dem Update im Blatt „Neu in Version X".
- Ein kurzer Satz pro Punkt, aktiv formuliert, kein Punkt am Ende, keine Gedankenstriche.
- In allen Sprachen der App (`LANGUAGES` in `lib/i18n/language.ts`: Deutsch, Englisch, Spanisch,
  Portugiesisch (Brasilien), Französisch, Italienisch, Niederländisch, Polnisch, Türkisch,
  Indonesisch), mit gleich vielen Punkten in derselben
  Reihenfolge. Jede Übersetzung ist eine natürliche, keine wörtliche, mit den Begriffen der
  Oberfläche in dieser Sprache (`lib/i18n/locales/<sprache>.json`, etwa „Today“, „More“, „Insights“). Keine Dateinamen, keine Funktionsnamen, keine
  Commit-Hashes.
- Wenn sich in der App nichts geändert hat: das sagen und nachfragen, ob das Release trotzdem raus
  soll. Dann reicht ein Punkt wie „Kleinere Korrekturen im Hintergrund" bzw. „Minor fixes in the
  background" und entsprechend in den übrigen Sprachen.

Gut: „Der Kalender zeigt geplante Aktivitäten an künftigen Tagen" / „The calendar shows planned
activities on future days"
Schlecht: „AheadMarker in useCalendarMarkers eingeführt"

## 3. Version heben

Die neue Nummer folgt aus `version` in `app.json` und der Art des Sprungs (Standard: Patch, also
`1.0.1` → `1.0.2`; bei einem Store-Release meist Minor, also `1.1.3` → `1.2.0`). `versionCode` unter `android` wird immer um eins erhöht, sonst nimmt Android
das Update nicht an. `npm version` zieht `package.json` und `package-lock.json` mit.

```bash
VERSION=$(node -e "
const fs = require('fs');
const bump = process.argv[1] || 'patch';
const app = JSON.parse(fs.readFileSync('app.json', 'utf8'));
const [ma, mi, pa] = app.expo.version.split('.').map(Number);
const next = bump === 'major' ? [ma + 1, 0, 0] : bump === 'minor' ? [ma, mi + 1, 0] : [ma, mi, pa + 1];
app.expo.version = next.join('.');
app.expo.android.versionCode += 1;
fs.writeFileSync('app.json', JSON.stringify(app, null, 2) + '\\n');
console.log(app.expo.version);
" patch)
npm version "$VERSION" --no-git-tag-version
```

Shell-Variablen überleben den einzelnen Aufruf nicht. In jedem späteren Befehl, der `$VERSION`
braucht, die Version neu lesen oder direkt einsetzen:

```bash
VERSION=$(node -p "require('./app.json').expo.version")
```

## 4. Updatehistorie ergänzen

Neuen Eintrag als erstes Element in `RELEASES` in `lib/changelog/index.ts` einfügen: `version` wie
eben gesetzt, `date` das heutige Datum als `YYYY-MM-DD`, `changes` die Stichpunkte aus Schritt 2 als
`{ de: [...], en: [...], es: [...], pt: [...], fr: [...], it: [...], nl: [...], pl: [...], tr: [...], id: [...] }`.
Bestehende Einträge bleiben unverändert stehen. Ausnahme: Ist die vorige Version nie erschienen,
weil ihr Lauf an einem Codefehler oder an der Manifestprüfung scheiterte (kein Tag `v<vorige>` auf
GitHub), wird ihr Eintrag auf die neue Version umbenannt und ergänzt statt ein zweiter angelegt.

Die App zeigt die Liste unter „Mehr" → „Updatehistorie" ([app/more/changelog.tsx](app/more/changelog.tsx)),
der Eintrag zur laufenden Version ist dort hervorgehoben, in der eingestellten Sprache. Deutsch und
Englisch landen in der Beschreibung des GitHub-Releases, alle Sprachen in Play unter „Neu in dieser
Version“ (Spanisch für `es-ES`, `es-419` und `es-US`; die Store-Sprachen aus `store/locales.mjs`
bekommen die Sprache ihrer Bilder, etwa `en-GB` Englisch und `pt-PT` Portugiesisch).

## 5. Lokal prüfen

```bash
npm run typecheck && npm test
STORE=false node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON .github/scripts/release-notes.mjs "$VERSION"   # Store-Release: STORE=true
node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON .github/scripts/release-notes.mjs "$VERSION" --changelogs
```

`STORE` muss zur Art des Releases passen: `true` verlangt `store: true` am Eintrag, `false` verbietet es.

Der zweite Aufruf schreibt die Stichpunkte je Store-Sprache nach
`fastlane/metadata/android/<sprache>/changelogs/<versionCode>.txt`. Die Dateien gehören in den
Release-Commit, F-Droid liest sie aus dem Stand des Tags.

Die Pipeline prüft dasselbe noch einmal, aber lokal fällt ein Fehler in Sekunden auf statt nach
Minuten. Das Skript gibt die Release-Notes aus und bricht ab, wenn `app.json`, `package.json`,
`package-lock.json` und der oberste Eintrag der Updatehistorie nicht dieselbe Version tragen, wenn
eine Sprache der App leer ist, wenn die Sprachen verschieden viele Punkte haben oder wenn `versionCode` nicht über dem des letzten Versions-Tags liegt. Für
den letzten Vergleich vorher `git fetch --tags origin`. Schlägt etwas fehl:
abbrechen, melden, nichts committen.

Kam seit dem letzten Release eine neue native Abhängigkeit dazu, lohnt ein Blick, ob sie eine
Berechtigung mitbringt. Die trägt man in `app.json` unter `android.blockedPermissions` ein, sonst
scheitert die Manifestprüfung in der Pipeline erst nach dem Build.

## 6. Committen, pushen, Pipeline starten

Alles committen, was zum Release gehört. Die Commit-Message beschreibt auf Deutsch, was sich
geändert hat, und nennt die neue Version, wie bisher etwa „Version 1.0.11: ...". `builds/` und
`android/` stehen in `.gitignore` und bleiben außen vor.

```bash
git add -A
git commit -m "Version $VERSION: ..."
git push origin HEAD
# GitHub-Release (Standard):
GH_TOKEN=$(gh auth token --user Jurgler95) gh workflow run release.yml --repo Jurgler95/daylight --ref "$(git branch --show-current)" -f version="$VERSION" -f store=false
# Store-Release (Play Store und F-Droid), nur auf ausdrückliche Anweisung: dasselbe mit -f store=true
```

Wird der Push abgelehnt, weil `origin` voraus ist: holen, neu aufsetzen, lokal erneut prüfen
(Schritt 5), dann pushen und erst danach die Pipeline starten. Der Workflow baut den Stand, der zum
Startzeitpunkt auf dem Branch liegt.

## 7. Pipeline beobachten

```bash
GH_TOKEN=$(gh auth token --user Jurgler95) gh run list --repo Jurgler95/daylight --workflow release.yml --event workflow_dispatch --limit 5 --json databaseId,displayTitle,status,url --jq ".[] | select(.displayTitle == \"Daylight $VERSION\")"
GH_TOKEN=$(gh auth token --user Jurgler95) gh run watch <id> --repo Jurgler95/daylight --exit-status --interval 30
```

Der Lauf trägt den Titel „Daylight X.Y.Z" und kann ein paar Sekunden brauchen, bis er in der Liste
auftaucht. Der Build dauert etwa 20 bis 30 Minuten, weil erst der F-Droid-Build die APK baut und danach der
Job `apk` sie signiert und das App Bundle baut: `gh run watch` im Hintergrund laufen lassen
(`run_in_background`), den Link zum Lauf gleich melden und auf die Benachrichtigung warten.

Schlägt der Lauf fehl:

```bash
GH_TOKEN=$(gh auth token --user Jurgler95) gh run view <id> --repo Jurgler95/daylight --log-failed | tail -80
```

Ursache melden. Lag es an der Pipeline selbst und nicht am Code (Runner, Netz, Cache, Upload),
lässt sich der Lauf mit `gh run rerun <id> --failed` wiederholen. Ein halb angelegter
Release-Entwurf wird dabei weiterverwendet. Ein Codefehler wird behoben und als neue
Patch-Version veröffentlicht, siehe die Ausnahme in Schritt 4.

Scheitert `fdroid / build` schon beim Start des Containers mit „Docker pull failed“ und „not found“,
hat F-Droid das festgelegte Image aus der Registry genommen. Den aktuellen Digest des Tags
`buildserver` holen, in `.github/workflows/fdroid-build.yml` eintragen, committen, pushen und die
Pipeline für dieselbe Version neu starten (nicht `rerun`, der nähme die alte Datei):

```bash
TOKEN=$(curl -s "https://gitlab.com/jwt/auth?service=container_registry&scope=repository:fdroid/fdroidserver:pull" | python3 -c "import json,sys;print(json.load(sys.stdin)['token'])")
curl -sI -H "Authorization: Bearer $TOKEN" -H "Accept: application/vnd.oci.image.index.v1+json, application/vnd.docker.distribution.manifest.list.v2+json, application/vnd.docker.distribution.manifest.v2+json" https://registry.gitlab.com/v2/fdroid/fdroidserver/manifests/buildserver | grep -i docker-content-digest
```

Scheitert der Schritt „Signaturschlüssel bereitstellen" oder „Signatur prüfen": nicht ausliefern.
Fehlen die Secrets `DAYLIGHT_KEYSTORE_BASE64` und `DAYLIGHT_KEYSTORE_PASSWORD` im Repo, das
melden; sie kommen aus `~/.keystores/daylight-release.jks` und dem Schlüsselbund-Eintrag
`daylight-keystore` (siehe `docs/development.md`, Signatur). Nie einen neuen Schlüssel erzeugen: Updates über
die installierte App gehen nur mit demselben.

Scheitert der Schritt „Manifest prüfen": nicht ausliefern, nicht wiederholen. Das Log nennt die
Berechtigung oder Einstellung, die nicht passt. Eine neue Abhängigkeit, die eine Berechtigung
mitbringt, kommt in `app.json` unter `android.blockedPermissions`, dann als neue Patch-Version
veröffentlichen. Was erwartet wird, steht in `.github/scripts/check-manifest.mjs`: kein
`android.permission.INTERNET`, kein `c2dm`, keine Launcher-Badges, `android:allowBackup` aus und
von Health Connect genau die fünf lesenden Berechtigungen, kein `health.WRITE_*` und kein
`health.READ_HEALTH_DATA_IN_BACKGROUND` (`docs/decisions/gesundheitsdaten-health-connect.md`).

## 8. Release prüfen

```bash
GH_TOKEN=$(gh auth token --user Jurgler95) gh release view "v$VERSION" --repo Jurgler95/daylight --json url,assets --jq '{url, assets: [.assets[] | {name, size}]}'
```

```bash
git fetch --tags origin
```

Das Release muss genau eine `daylight-$VERSION.apk`, eine `daylight-$VERSION.aab` und die R8-Zuordnung `daylight-$VERSION-mapping.txt` tragen, der
Fetch holt den Tag, den der Workflow gesetzt hat. Bei einem GitHub-Release ist der Job `play`
übersprungen, das ist richtig so. Bei einem Store-Release lädt der Job `play` (`play.yml`) die
`.aab` in den Play Store, in Produktion (oder in die Spur aus der Repo-Variable `PLAY_TRACK`, falls gesetzt), und setzt nach einem Upload in Produktion den Tag `store-v$VERSION` für F-Droid (`git ls-remote --tags origin "store-v$VERSION"` zeigt ihn). Scheitert nur dieser Job, ist das GitHub-Release trotzdem vollständig: Ursache aus dem Log
melden (`--log-failed`). Fehlt das Secret `PLAY_SERVICE_ACCOUNT_JSON`, geht die `.aab` von Hand
hoch und `store-v$VERSION` fehlt, F-Droid bekommt die Version dann nicht; sonst lässt sich der Upload samt Tag mit `gh workflow run play.yml --ref main -f
version="$VERSION"` wiederholen. Aufs Handy kommt die APK direkt aus dem GitHub-Release, der Link reicht. Lehnt
das Handy die Installation ab: unter Android muss dem Browser einmalig erlaubt werden, Apps aus
unbekannten Quellen zu installieren. Meldet es einen Signaturkonflikt, stammt die installierte
Version aus einem Build mit anderem Schlüssel und muss einmal deinstalliert werden (vorher unter
„Mehr" eine Sicherung teilen).

## 9. F-Droid

F-Droid baut Daylight selbst aus dem Tag `store-vX.Y.Z` auf GitHub, nur Store-Releases (`docs/decisions/f-droid.md`). Bei einem reinen
GitHub-Release diesen Schritt überspringen und nur melden, dass F-Droid die Version nicht bekommt. Was nach einem
Store-Release zu tun ist, hängt am Merge Request
[fdroiddata!60046](https://gitlab.com/fdroid/fdroiddata/-/merge_requests/60046). Zuerst den Stand
abfragen, ohne Anmeldung:

```bash
curl -s https://gitlab.com/api/v4/projects/fdroid%2Ffdroiddata/merge_requests/60046 | python3 -c "import json,sys; print(json.load(sys.stdin)['state'])"
```

- **`merged`:** nichts tun. Der Update-Bot von F-Droid findet den Tag `store-v…` selbst (`AutoUpdateMode`),
  baut und vergleicht mit der APK aus dem Release; das dauert meist einige Tage. Melden, welche
  Version F-Droid gerade zeigt:
  `curl -s https://f-droid.org/api/v1/packages/de.behla.daylight` (`suggestedVersionName`; vor dem
  ersten Erscheinen eine Fehlerseite). Diesen Schritt dann aus dem Skill streichen, wenn Paul es
  möchte.
- **`closed`:** nichts tun und Paul melden, dass der Merge Request geschlossen ist.
- **`opened`:** Die Prüfer verlangen, dass der Merge Request bei jedem Release nachzieht, für F-Droid zählen
  seit 2026-12-03 nur die Store-Releases. Steht im Rezept des Forks noch `UpdateCheckMode: Tags ^v…`, gehört die
  Zeile mit `^store-v\d+\.\d+\.\d+$` aus `fdroid/de.behla.daylight.yml` dazu. Im Fork
  `paul.behla1/fdroiddata`, Branch `daylight`, in `metadata/de.behla.daylight.yml` die fünf Felder
  auf das neue Release setzen, nur die neueste Version bleibt im Rezept. Der Push geht nach außen,
  vorher Paul die Werte zeigen und fragen:

  ```bash
  CODE=$(node -p "require('./app.json').expo.android.versionCode")
  COMMIT=$(git rev-parse "v$VERSION^{commit}")
  W=$(mktemp -d) && git clone --depth 1 --branch daylight https://gitlab.com/paul.behla1/fdroiddata.git "$W"
  sed -i '' -e "s|^  - versionName: .*|  - versionName: $VERSION|" \
    -e "s|^    versionCode: .*|    versionCode: $CODE|" \
    -e "s|^    commit: .*|    commit: $COMMIT|" \
    -e "s|^CurrentVersion: .*|CurrentVersion: $VERSION|" \
    -e "s|^CurrentVersionCode: .*|CurrentVersionCode: $CODE|" "$W/metadata/de.behla.daylight.yml"
  git -C "$W" diff
  ```

  Der Diff darf nur diese fünf Zeilen zeigen (beim ersten Mal dazu die Zeile `UpdateCheckMode`). Ändert sich am Bauen etwas (React Native hebt das
  NDK, neue native Bibliothek), gehört das zusätzlich ins Rezept; dann vorher mit
  `fdroid/de.behla.daylight.yml` im Repo abgleichen, das bis auf die Versionsfelder gleich sein
  muss. Danach `git -C "$W" commit -am "Daylight $VERSION" && git -C "$W" push`. Scheitert der
  Push an der Anmeldung (Zugang ist ein Personal Access Token mit `write_repository`, seit
  2026-12-02 im Git Credential Manager für `gitlab.com`, Nutzer `paul.behla1`; meist ist er
  abgelaufen), Paul die fünf Werte nennen und den Web-Editor verlinken:
  `https://gitlab.com/paul.behla1/fdroiddata/-/edit/daylight/metadata/de.behla.daylight.yml`.
  Der Merge Request übernimmt den Commit, im Fork startet eine Pipeline. Ihr Ergebnis abwarten
  (etwa 30 Minuten), wichtig ist der Build mit dem Vergleich gegen die APK aus dem Release:

  ```bash
  curl -s "https://gitlab.com/api/v4/projects/paul.behla1%2Ffdroiddata/pipelines?ref=daylight&per_page=1" | python3 -c "import json,sys; p=json.load(sys.stdin)[0]; print(p['status'], p['web_url'])"
  ```

## 10. Melden

Kurz zusammenfassen: neue Versionsnummer und `versionCode`, die Stichpunkte, die in der App
stehen, Link zum GitHub-Release, Größe von APK und App Bundle und dass Manifest- und
Signaturprüfung durchliefen. Dazu der Stand bei F-Droid aus Schritt 9. Beide sind mit dem eigenen Release-Schlüssel signiert (Fingerabdruck
im README), der zugleich der App-Signaturschlüssel in der Play Console ist. Melden, ob es ein GitHub- oder
ein Store-Release war, und beim Store-Release, ob der Play-Upload durchlief und in welche Spur die
Version ging.

## Notfall: lokal bauen

Nur wenn GitHub Actions nicht verfügbar ist oder die Minuten aufgebraucht sind. Eine so gebaute APK
ist nicht die, die F-Droid nachbaut; F-Droid übernimmt diese Version dann nicht. JDK 17, nicht
neuer, und `ANDROID_HOME` mitgeben, weil `prebuild --clean` die `local.properties` löscht:

```bash
export DAYLIGHT_KEYSTORE=$HOME/.keystores/daylight-release.jks DAYLIGHT_KEY_ALIAS=daylight
export DAYLIGHT_KEYSTORE_PASSWORD=$(security find-generic-password -a daylight-release -s daylight-keystore -w)
export DAYLIGHT_KEY_PASSWORD=$DAYLIGHT_KEYSTORE_PASSWORD
npx expo prebuild --platform android --clean
cd android && ANDROID_HOME=$HOME/Library/Android/sdk JAVA_HOME=$(/usr/libexec/java_home -v 17) ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a
mkdir -p builds && cp android/app/build/outputs/apk/release/app-release.apk "builds/daylight-$VERSION.apk"
node .github/scripts/check-manifest.mjs "builds/daylight-$VERSION.apk"
```

Dauert mehrere Minuten, im Hintergrund mit großzügigem Timeout (600000 ms) laufen lassen. Die
Manifestprüfung ist auch hier Pflicht, schlägt sie fehl, wird nicht ausgeliefert.
