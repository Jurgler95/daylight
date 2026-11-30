// Setzt die Adresse des Entwicklungsservers fest auf localhost. Das Gradle-Plugin von React Native
// schreibt sonst die IP des Rechners, auf dem gebaut wird, als Ressource react_native_dev_server_ip
// in jede APK, auch in die Release-Version, die den Entwicklungsserver nie nutzt. Damit wäre die APK
// von GitHub (Runner-IP) nie gleich der von F-Droid (IP der Build-VM). Für den Entwicklungsbuild
// am Handy ändert sich nichts: Der Metro-Server läuft über `adb reverse` ohnehin auf localhost.
// Siehe docs/decisions/f-droid.md.
const { withGradleProperties } = require('expo/config-plugins');

const KEY = 'reactNativeDevServerIp';
const VALUE = 'localhost';

function withFixedDevServerIp(config) {
  return withGradleProperties(config, (mod) => {
    mod.modResults = mod.modResults.filter((item) => !(item.type === 'property' && item.key === KEY));
    mod.modResults.push({ type: 'property', key: KEY, value: VALUE });
    return mod;
  });
}

module.exports = withFixedDevServerIp;
