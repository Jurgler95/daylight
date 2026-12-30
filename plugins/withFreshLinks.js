// Öffnet jeden Link nur einmal und immer den neuesten.
//
// React Native liest den Link zum Start aus dem Intent der Activity. Ohne dieses Plugin gibt es zwei Fehler:
//
// 1. Beendet Android den Prozess im Hintergrund, stellt es MainActivity später mit dem ursprünglichen
//    Intent wieder her, auch beim Öffnen über das Icon oder „Letzte Apps“. Die Erinnerung von gestern
//    öffnet dann noch einmal den Editor für gestern. Dasselbe droht, wenn Android die Activity neu
//    aufbaut (Falten, Schriftgröße). Deshalb leert onCreate den Link, wenn es einen gespeicherten
//    Zustand gibt oder der Start aus „Letzte Apps“ kommt.
// 2. Ein neuer Link kommt über onNewIntent. Läuft JavaScript noch nicht, verwirft React Native ihn, und
//    der alte Intent bleibt stehen. Deshalb setzt onNewIntent ihn zuerst als Intent der Activity.
//
// Links, die kommen, während JavaScript schon läuft, der Navigator aber noch nicht steht, fängt
// app/+native-intent.ts auf.
const { withMainActivity } = require('expo/config-plugins');

const MARKER = '// withFreshLinks';
const IMPORT = 'import android.content.Intent';
const CLASS_START = /class MainActivity\s*:\s*ReactActivity\(\)\s*\{\n/;
const ON_CREATE_HEAD = /override fun onCreate\(savedInstanceState: Bundle\?\) \{\n/;
const ON_NEW_INTENT = `
  ${MARKER}: Den neuen Link merken, bevor React Native ihn ohne Kontext verwirft, siehe plugins/withFreshLinks.js.
  override fun onNewIntent(intent: Intent) {
    setIntent(intent)
    super.onNewIntent(intent)
  }
`;
const ON_CREATE_BODY = `    ${MARKER}: Einen schon verarbeiteten Link nicht noch einmal öffnen, siehe plugins/withFreshLinks.js.
    val fromHistory = (intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0
    if (intent.data != null && (savedInstanceState != null || fromHistory)) {
      setIntent(Intent(intent).setAction(Intent.ACTION_MAIN).setData(null))
    }
`;

function withFreshLinks(config) {
  return withMainActivity(config, (mod) => {
    if (mod.modResults.language !== 'kt') throw new Error('withFreshLinks: MainActivity ist nicht in Kotlin');
    let src = mod.modResults.contents;
    if (src.includes(MARKER)) return mod;
    if (/override fun onNewIntent\(/.test(src)) throw new Error('withFreshLinks: MainActivity hat schon ein onNewIntent, bitte das Plugin anpassen');
    if (!CLASS_START.test(src)) throw new Error('withFreshLinks: MainActivity hat nicht die erwartete Form');
    if (!ON_CREATE_HEAD.test(src)) throw new Error('withFreshLinks: MainActivity hat kein onCreate in der erwarteten Form');
    if (!src.includes(IMPORT)) src = src.replace(/(import android\.os\.Bundle\n)/, `${IMPORT}\n$1`);
    if (!src.includes(IMPORT)) throw new Error('withFreshLinks: Import ließ sich nicht einfügen');
    src = src.replace(CLASS_START, (head) => head + ON_NEW_INTENT);
    src = src.replace(ON_CREATE_HEAD, (head) => head + ON_CREATE_BODY);
    mod.modResults.contents = src;
    return mod;
  });
}

module.exports = withFreshLinks;
