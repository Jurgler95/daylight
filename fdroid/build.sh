#!/usr/bin/env bash
# Baut Daylight genau so, wie es der F-Droid-Buildserver tut: mit fdroidserver, dem Rezept
# fdroid/de.behla.daylight.yml und im Verzeichnis /home/vagrant/build/de.behla.daylight. Läuft im
# Image registry.gitlab.com/fdroid/fdroidserver:buildserver als root, in der Release-Pipeline
# (.github/workflows/fdroid-build.yml) wie lokal zum Prüfen. Ergebnis ist die unsignierte APK in
# /home/vagrant/unsigned/de.behla.daylight_<versionCode>.apk, die die Pipeline danach mit dem
# Daylight-Schlüssel signiert. F-Droid baut dieselbe APK nach und veröffentlicht die signierte von
# GitHub nur, wenn beide bis auf die Signatur gleich sind. Siehe docs/decisions/f-droid.md.
#
#   fdroid/build.sh <versionName> <versionCode> <commit> [repo]
#
# repo ist sonst das GitHub-Repo; lokal geht auch ein Pfad zu einem Clone mit dem Commit.
set -euo pipefail

VERSION_NAME=$1
VERSION_CODE=$2
COMMIT=$3
REPO=${4:-https://github.com/Jurgler95/daylight.git}

# Festgelegte Versionen der Werkzeuge, damit jeder Lauf gleich baut
# fdroidserver vom master wie auf dem Buildserver; das Release 2.4.6 scheitert an SOURCE_DATE_EPOCH
FDROIDSERVER_COMMIT=fa7b54e637963337877cd31645d364a467f490f7
APK_TOOLS_TAG=v0.3.0

HERE=$(cd "$(dirname "$0")" && pwd)
HOME_DIR=/home/vagrant
APP=de.behla.daylight

# Auch das Home wie auf dem Buildserver: Pfade unter ~/.gradle (etwa Header aus AARs) landen in den
# Build-IDs der nativen Bibliotheken
export HOME=$HOME_DIR
# Gradle nimmt sein Home aus user.home der JVM, also aus /etc/passwd (für root /root), nicht aus
# $HOME. Ohne diese Zeile landet /root/.gradle/caches/... in den .so (Prefab-Header von React Native),
# F-Droid baut als vagrant mit /home/vagrant/.gradle, und die APKs weichen ab (MR-Pipeline 3137909461)
export GRADLE_USER_HOME=$HOME_DIR/.gradle

# Wie in der CI von fdroiddata: Gradle darf kein JDK nachladen. Sonst holt es sich still das JDK 17,
# das React Native als Toolchain verlangt, und baut anders als F-Droid, wo nur JDK 21 da ist
mkdir -p "$HOME_DIR/.gradle"
printf 'org.gradle.java.installations.auto-download=false\n' >> "$HOME_DIR/.gradle/gradle.properties"

apt-get update -qq
apt-get install -y -qq git >/dev/null

git clone -q https://gitlab.com/fdroid/fdroidserver.git /opt/fdroidserver
git -C /opt/fdroidserver checkout -q "$FDROIDSERVER_COMMIT"
export PATH=/opt/fdroidserver:$PATH

mkdir -p "$HOME_DIR/metadata" "$HOME_DIR/srclibs" "$HOME_DIR/build/srclib"
cd "$HOME_DIR"
printf 'sdk_path: /opt/android-sdk\n' > config.yml

# Das Rezept mit Version und Commit dieses Builds. Repo nur für einen lokalen Clone ersetzen. Ohne
# Binaries: Dieser Build erzeugt die APK für GitHub erst, es gibt noch keine zum Vergleichen.
sed -e "s|^  - versionName: .*|  - versionName: $VERSION_NAME|" \
    -e "s|^    versionCode: .*|    versionCode: $VERSION_CODE|" \
    -e "s|^    commit: .*|    commit: $COMMIT|" \
    -e "s|^CurrentVersion: .*|CurrentVersion: $VERSION_NAME|" \
    -e "s|^CurrentVersionCode: .*|CurrentVersionCode: $VERSION_CODE|" \
    -e "s|^Repo: .*|Repo: $REPO|" \
    -e "/^Binaries: /d" \
    "$HERE/de.behla.daylight.yml" > "metadata/$APP.yml"

# Auf dem Buildserver legt F-Droid die Quellbibliotheken vorher in build/srclib ab
printf 'RepoType: git\nRepo: https://gitlab.com/fdroid/reproducible-apk-tools.git\n' > srclibs/reproducible-apk-tools.yml
git clone -q --branch "$APK_TOOLS_TAG" https://gitlab.com/fdroid/reproducible-apk-tools.git build/srclib/reproducible-apk-tools

fdroid build --verbose --on-server --no-tarball "$APP:$VERSION_CODE"

ls -la "unsigned/${APP}_$VERSION_CODE.apk"
