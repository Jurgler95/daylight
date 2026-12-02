#!/bin/zsh
# App-Aufnahmen für die Store-Grafiken, je Sprache nach store/screens/<sprache>/. Ablauf und Vorbereitung des
# Emulators in docs/development.md (Store-Grafiken). Ohne Argument alle zehn Sprachen:
#
#   scripts/store-screens.sh de en
set -u
R=${0:A:h:h}; UI=$R/scripts/store-ui.py
WORK=$(mktemp -d -t daylight-store)
CHROME=${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}
typeset -A LOCALES=(de de-DE en en-US es es-ES pt pt-BR fr fr-FR it it-IT nl nl-NL pl pl-PL tr tr-TR id id-ID)
LANGS=(de en es pt fr it nl pl tr id)
(( $# )) && LANGS=($@)

U() { python3 $UI "$@"; }
# Startet die App über die gerade aktive Launcher-Activity (Aliasse je Design), ein anderes Fenster im Vordergrund wird geschlossen
restart() {
  adb shell am force-stop de.behla.daylight
  adb shell am start -n "$(adb shell cmd package resolve-activity --brief -c android.intent.category.LAUNCHER de.behla.daylight | tail -1 | tr -d '\r')" >/dev/null
  sleep ${1:-6}
}

for L in $LANGS; do
  O=$R/store/screens/$L; mkdir -p $O
  t() { python3 -c "import json,sys;d=json.load(open('$R/lib/i18n/locales/$L.json'));k=sys.argv[1].split('.');[d:=d[x] for x in k];print(d)" $1; }
  T=$(date -v+5M +%H:%M)
  echo "$L: Daten, Erinnerung um $T"
  (cd $R && STORE_SAMPLE_OUT=$WORK STORE_SAMPLE_LANGS=$L STORE_SAMPLE_REMINDER=$T npx jest --testMatch '<rootDir>/store/sample/build.gen.ts' --watchman=false >/dev/null 2>&1) || { echo "Daten für $L fehlgeschlagen"; exit 1; }
  "$CHROME" --headless=new --hide-scrollbars --force-device-scale-factor=2 --window-size=595,842 --screenshot=$O/report.png file://$WORK/report-$L.html 2>/dev/null
  magick $O/report.png -bordercolor white -border 64 $O/report.png
  adb push $WORK/daylight-$L.json /sdcard/Download/ >/dev/null

  # Leeren, Sprache setzen, Sicherung über „Importieren“ einspielen (Ersetzen), neu starten
  adb shell pm clear de.behla.daylight >/dev/null
  adb shell pm grant de.behla.daylight android.permission.POST_NOTIFICATIONS
  adb shell cmd locale set-app-locales de.behla.daylight --locales ${LOCALES[$L]}
  adb shell cmd uimode night no >/dev/null
  # Das App-Symbol folgt dem Design und wechselt, wenn die App in den Hintergrund geht; Android beendet sie dabei.
  # Deshalb vor dem Import und nach dem Import einmal in den Hintergrund, sonst träfe es die Dateiauswahl.
  restart 5; adb shell input keyevent HOME; sleep 4
  restart 5
  U tapx "$(t reminderPrompt.later)"
  U tapx "$(t importOffer.action)" 0 2.5
  U tapx Search; adb shell input text "daylight-$L"; adb shell input keyevent 66; sleep 2
  U tapx "daylight-$L.json" 0 3
  U tapx "$(t import.replace)"
  U tapx "$(t import.run)" -1 2
  U tapi "$(t import.replace)" 0 4
  U tapi "$(t importUndo.ok)"
  restart 8; adb shell input keyevent HOME; sleep 4
  restart 10
  # Hinweis auf neue Sterne nach dem Import schließen, er läge sonst über „Heute“
  STORE_UI_WAIT=3 python3 $UI tapx "$(t achievements.toast.close)" 0 2 2>/dev/null

  U shot $O/heute.png
  U tapx "$(t tabs.calendar)" 0 3; U shot $O/kalender.png
  U tapx "$(t tabs.insights)" 0 3; U tapx "$(t insights.tabs.patterns)" 0 2.5
  U scrollto "$(t insights.months.title)" 790 x; sleep 1; U shot $O/muster.png
  # Die Tab-Leiste scrollt je nach Länge der Namen unterschiedlich weit, deshalb notfalls weiter wischen
  for i in 1 2 3; do
    U swipe 900 357 300 357
    STORE_UI_WAIT=3 python3 $UI tapx "$(t insights.tabs.links)" 0 3 && break
  done
  U shot $O/zusammenhaenge.png
  U link experiments/1 4; U shot $O/experiment.png
  restart; U link summary/$(date -v-1m +%Y-%m) 5; U shot $O/summary.png
  # Automatische Sicherung in Documents/Daylight
  adb shell rm -rf /sdcard/Documents/Daylight; adb shell mkdir -p /sdcard/Documents/Daylight
  restart; U link more/backup 3; U tapx "$(t autoBackup.choose)" 0 3
  U tapx Documents 0 2; U tapx Daylight 0 2; U tapx "USE THIS FOLDER" 0 2; U tapx ALLOW 0 5
  U tapi OK 0 2
  U shot $O/backup.png
  restart; U tapx "$(t tabs.insights)" 0 3; U tapx "$(t insights.tabs.mood)" 0 2
  U scrollto "$(t insights.pixels.title)" 1610 x; sleep 1; U shot $O/pixel.png
  # Auf die Erinnerung warten und die Benachrichtigung aufgeklappt aufnehmen
  adb shell input keyevent HOME
  # Im Verlauf von dumpsys stehen auch alte Benachrichtigungen, deshalb in der aufgeklappten Leiste nachsehen
  for i in $(seq 1 60); do
    adb shell cmd statusbar expand-notifications; sleep 2
    U has Daylight && break
    adb shell cmd statusbar collapse; sleep 8
  done
  U shot $O/notification.png; adb shell cmd statusbar collapse
  # Jahr in Pixeln groß im dunklen Design
  adb shell cmd uimode night yes >/dev/null; sleep 2
  restart 8; U tapx "$(t tabs.insights)" 0 3; U tapx "$(t insights.tabs.mood)" 0 2
  U scrollto "$(t insights.pixels.title)" 900 x; sleep 1; U tapat "$(t insights.pixels.title)" 933; U shot $O/pixel-dark.png
  adb shell cmd uimode night no >/dev/null
  echo "$L fertig"
done
rm -rf $WORK
