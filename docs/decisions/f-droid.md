# F-Droid

## Status

Eingereicht am 2026-12-01 als Merge Request [fdroiddata!60046](https://gitlab.com/fdroid/fdroiddata/-/merge_requests/60046) (Fork `paul.behla1/fdroiddata`, Branch `daylight`), mit Version 1.2.1. Die Inclusion Policy verlangt drei Monate aktive Entwicklung, außer die App hat nachweislich Nutzer (Quality Control, Punkt 6). Das Repo ist vom 2026-09-30; im Merge Request deshalb mit den Nutzerzahlen begründet (Play: 43 monatlich aktive Geräte, 50 Installationen in 28 Tagen; rund 160 APK-Downloads auf GitHub). Die Pipeline im Fork startet nicht, weil GitLab das neue Konto verifizieren will; laut Vorlage nichts verifizieren, sondern im Merge Request um das Anstoßen der CI bitten (getan). IzzyOnDroid kommt nicht in Frage, weil es mit generativer KI geschriebene Apps ablehnt. F-Droid selbst hat dazu keine Regel (Stand 2026-11, Diskussion in gitlab.com/fdroid/admin#641 offen), Apps mit offen angegebener KI-Nutzung wurden aufgenommen. Im Merge Request die KI-Nutzung offen nennen, wie im README.

## Entscheidung

- **Reproduzierbarer Build mit dem Daylight-Schlüssel**, nicht die F-Droid-Signatur. F-Droid baut selbst, vergleicht mit der signierten APK aus dem GitHub-Release (`Binaries:`) und veröffentlicht diese nur, wenn alles außer der Signatur gleich ist (`AllowedAPKSigningKeys: 9d5eff541970f609857fb6f8431ce86274b46efb2e1b56a59b63cc87041fc98a`). So lassen sich Play, GitHub und F-Droid übereinander aktualisieren. Später umstellen geht nicht. Nachteil: Weicht ein Build ab, erscheint auf F-Droid kein Update, bis der Unterschied behoben ist.
- **Expo-Module aus dem Quellcode** (`"expo": {"autolinking": {"android": {"buildFromSource": [".*"]}}}` in `package.json`). Seit SDK 53 nimmt Expo auf Android vorkompilierte AARs aus `node_modules/*/local-maven-repo` (bei Daylight 22 Module), die F-Droid nicht zulässt. Damit GitHub- und F-Droid-Build gleich sind, baut auch die Pipeline aus dem Quellcode. React Native und Hermes aus Maven Central erlaubt die Policy ausdrücklich.
- **Kein Baseline-Profil** (`plugins/withoutBaselineProfile.js`), weil `baseline.prof` nicht deterministisch ist.
- **NDK nicht eigens festgelegt.** Es gilt die Version von React Native (0.86: `27.1.12297006`, F-Droid `ndk: r27b`). Hebt ein Update von React Native sie, muss nur das Feld `ndk` im Rezept mitziehen.
- **Anti-Feature `NonFreeDep`** selbst angeben: Health Connect ist bis Android 13 die App von Google, ab Android 14 Teil des Systems, und in Daylight optional.
- **Die GitHub-APK baut der F-Droid-Weg** (seit 2026-11-30, erstes Release damit 1.2.1 am 2026-12-01, Bilder am Gerät geprüft). `fdroid/build.sh` baut mit fdroidserver und dem Rezept im Image des Buildservers, unter `/home/vagrant/build/de.behla.daylight` und mit `HOME=/home/vagrant`, so wie der Buildserver. Die Release-Pipeline ruft das in `.github/workflows/fdroid-build.yml` auf (ohne Secrets) und signiert die unsignierte APK danach nur mit `apksigner`. Vorher baute die Pipeline mit Gradle direkt auf dem Runner; das ergab eine andere APK (siehe Geprüft 2026-11-30). Das App Bundle für Play baut weiter Gradle auf dem Runner, es muss nicht reproduzierbar sein.
- **Entwicklungsserver fest auf localhost** (`plugins/withFixedDevServerIp.js`, Gradle-Eigenschaft `reactNativeDevServerIp`). Sonst schreibt React Native die IP des Build-Rechners als Ressource in jede APK.
- **Feste Reihenfolge der Glide-Module von expo-image** (`plugins/withDeterministicGlideModules.js`). Der KSP-Prozessor von Glide schreibt die per `@GlideModule` angemeldeten Module in Dateisystem-Reihenfolge in den generierten Code; auf dem GitHub-Runner und lokal kam eine andere heraus, `classes2.dex` wich ab. Das Plugin ruft die Module beim Prebuild stattdessen sortiert aus `ExpoImageAppGlideModule` auf und bricht ab, wenn eine neue expo-image-Version nicht mehr zum Muster passt.
- **JDK 17 aus Debian bookworm** (seit 2026-12-01). Die CI von fdroiddata und der Buildserver (Debian trixie) haben nur JDK 21 und laden keine Toolchain nach. React Native (`JdkConfiguratorUtils.kt`, `@react-native/gradle-plugin`) und `expo-modules-core` verlangen aber `jvmToolchain(17)`. Unser Build hatte sich JDK 17 bis 1.2.1 still über den foojay-Resolver von React Native geholt, deshalb fiel es erst in der CI des Merge Requests auf (Pipeline 3137020422). Das Rezept installiert deshalb im `sudo`-Schritt `openjdk-17-jdk-headless` aus bookworm; Java 21 bleibt Standard, Gradle findet JDK 17 unter `/usr/lib/jvm`. Verworfen: Toolchain per sed auf 21 umstellen wie `com.evb.folderplayer`. Dann passen Java- und Kotlin-Ziel nicht mehr zusammen, und Module mit festem `jvmTarget = 17` (datetimepicker, reanimated, worklets) brechen ab, lokal zweimal ausprobiert. `build.sh` setzt `org.gradle.java.installations.auto-download=false`, damit nichts mehr unbemerkt nachgeladen wird. Die APKs bis 1.2.1 sind nicht von F-Droid nachbaubar (Temurin statt Debian-JDK), im Rezept steht erst die Version danach.
- **`UpdateCheckData` aus `app.json`**: Bei Expo steht die Version nicht in einer `build.gradle`, ohne die Zeile scheitert `checkupdates` mit „Couldn't find any version information“.
- **fdroidserver und Image festgelegt:** in `build.sh` ein Commit vom master (das Release 2.4.6 scheitert beim Setzen von `SOURCE_DATE_EPOCH`), in `fdroid-build.yml` der Digest des Images. F-Droid baut mit dem jeweils aktuellen Stand; weicht ein F-Droid-Build ab, beides nachziehen.

## Geprüft (2026-11-25)

- Abhängigkeiten (`releaseRuntimeClasspath`): nur Google Maven und Maven Central, kein Firebase, keine Play Services.
- fdroidserver-Scanner auf frischem Clone nach `npm ci` und `expo prebuild`: alle 170 Meldungen in `node_modules` (vorkompilierte AARs, iOS-Binärdateien, hermesc, ungenutzte libsql/sqlite-vec-Bibliotheken von expo-sqlite, lokale Maven-Pfade in build.gradle von Bibliotheken). Die übliche Lösung aller Expo-Apps auf F-Droid: `scandelete: node_modules` plus `scanignore`. Außerhalb von `node_modules` keine Meldung.
- Release-Build mit `buildFromSource` läuft, Manifestprüfung sauber. Gegen die GitHub-APK 1.0.40 (noch mit vorkompilierten Modulen, auf Linux gebaut) gleich: JS-Bundle, `classes.dex`, Ressourcen, alle `.so` aus Maven. Verschieden: `classes2.dex` und `resources.arsc` (vorkompiliert gegen selbst gebaut), 11 selbst kompilierte `.so` (macOS gegen Linux), `baseline.prof`.

## Geprüft (2026-11-30)

- Rezept mit 1.2.0 im Image des Buildservers gebaut (lokal, x86 emuliert, ca. 30 Minuten und rund 16 GB Speicher). Der Build läuft durch, 1644 Gradle-Tasks. Gegen `daylight-1.2.0.apk` von GitHub (Gradle auf dem Runner, Temurin 17) aber 15 Dateien verschieden: `resources.arsc` (IP des Build-Rechners), 12 `.so` nur in der Build-ID (hängt an den Pfaden), `classes*.dex` (Bytecode und R8-Map-ID, JDK 17 gegen 21), dazu die Reihenfolge der Einträge. Daraus die Entscheidungen oben.
- Danach `fdroid/build.sh` zweimal unabhängig gebaut, auf dem GitHub-Runner (`fdroid-build.yml`) und lokal im selben Image: zuerst nur `classes2.dex` verschieden (Reihenfolge der Glide-Module), nach `withDeterministicGlideModules.js` beide APKs Byte für Byte gleich (SHA-256 `af0e368d…`). Die Runner-APK mit einem Testschlüssel per `apksigner` signiert, `apksigcopier compare` gegen den lokalen Build: gleich. Das ist die Prüfung, die F-Droid mit `Binaries:` macht.

## Geprüft (2026-12-01)

- Pipeline 3137020422 im Merge Request (linsui hat sie angestoßen): `fdroid build` scheiterte, weil kein JDK 17 da war, `checkupdates` an der fehlenden Version (kein `UpdateCheckData`). Alle anderen Jobs grün, die Code-Quality-Meldungen zu den Fastlane-Texten sind nur Info.
- Lokal im Image `fdroidserver:buildserver` (gleicher Digest wie `buildserver-trixie` der CI) mit Nachladen aus: Toolchain per sed auf 21 scheitert zweimal (Java 17 gegen Kotlin 21, dann `jvmTarget = '17'` in datetimepicker). Mit JDK 17 aus bookworm läuft der Build durch. Den Commit von 1.2.1 damit gebaut: `apksigcopier compare` gegen `daylight-1.2.1.apk` von GitHub gleich. Kein neues Release nötig, im Merge Request reicht das neue Rezept.

## Offen

1. Merge Request !60046 begleiten: Pipeline-Ergebnis und Rückfragen der Prüfer. Kommt vor dem Merge ein neues Release, im Merge Request `versionName`, `versionCode`, `commit`, `CurrentVersion` und `CurrentVersionCode` nachziehen, nur die neueste Version im Rezept.
2. Nach der Aufnahme: Kuketz-Empfehlungsecke vorschlagen (listet nur F-Droid-Apps), F-Droid-Badge ins README.

## Rezept

Das Rezept liegt in `fdroid/de.behla.daylight.yml`, angelehnt an andere reproduzierbare Expo-Apps in fdroiddata (`xyz.hub13.remindiary`, `com.evb.folderplayer`). Für den Merge Request `versionName`, `versionCode`, `commit`, `CurrentVersion` und `CurrentVersionCode` auf das aktuelle Release setzen; `fdroid/build.sh` macht das für jeden Build genauso.

Der Scanner löscht `gradlew` und `gradle-wrapper.jar`, deshalb `gradle` statt `./gradlew`. Ohne `DAYLIGHT_KEYSTORE` signiert `withReleaseSigning.js` mit dem Debug-Schlüssel; die `sed`-Zeile entfernt das, F-Droid braucht eine unsignierte APK.
