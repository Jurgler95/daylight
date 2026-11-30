// Macht die Reihenfolge der Glide-Module von expo-image fest. expo-image meldet seine
// LibraryGlideModules (Blurhash, Thumbhash, SVG, ...) per @GlideModule an, und der KSP-Prozessor von
// Glide schreibt sie in der Reihenfolge in den generierten Code, in der er die Quelldateien findet.
// Die hängt an der Verzeichnisreihenfolge des Dateisystems und war auf dem GitHub-Runner eine andere
// als im lokalen Build: classes2.dex wich ab, und F-Droid hätte die APK von GitHub nicht übernommen.
//
// Deshalb nimmt das Plugin beim Prebuild die @GlideModule-Annotation von den Bibliotheksmodulen und
// ruft sie stattdessen aus ExpoImageAppGlideModule auf, sortiert nach Dateipfad. Die Module melden
// Loader für verschiedene Typen an, die Reihenfolge ändert am Verhalten nichts. Läuft bei jedem
// Prebuild, ändert node_modules/expo-image an Ort und Stelle und ist wiederholbar. Passt eine neue
// Version von expo-image nicht mehr zum Muster, bricht der Prebuild ab, statt still anders zu bauen.
// Siehe docs/decisions/f-droid.md.
const { withDangerousMod } = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

const MARKER = '// Daylight: feste Reihenfolge der Glide-Module';
const LIBRARY = /@GlideModule\n(class (\w+) : LibraryGlideModule\(\))/;

function kotlinFiles(dir) {
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .flatMap((entry) => {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) return kotlinFiles(full);
      return entry.name.endsWith('.kt') ? [full] : [];
    })
    .sort();
}

function patchExpoImage(projectRoot) {
  const pkg = require.resolve('expo-image/package.json', { paths: [projectRoot] });
  const src = path.join(path.dirname(pkg), 'android/src/main/java/expo/modules/image');
  const appModulePath = path.join(src, 'ExpoImageAppGlideModule.kt');
  const appModule = fs.readFileSync(appModulePath, 'utf8');
  if (appModule.includes(MARKER)) return;

  const modules = [];
  for (const file of kotlinFiles(src)) {
    const text = fs.readFileSync(file, 'utf8');
    const match = text.match(LIBRARY);
    if (!match) continue;
    const pkgName = text.match(/^package ([\w.]+)$/m)[1];
    modules.push(`${pkgName}.${match[2]}`);
    fs.writeFileSync(file, text.replace(LIBRARY, '$1'));
  }
  if (modules.length === 0) throw new Error('withDeterministicGlideModules: keine LibraryGlideModules in expo-image gefunden');

  const anchor = 'class ExpoImageAppGlideModule : AppGlideModule() {\n';
  if (!appModule.includes(anchor)) throw new Error('withDeterministicGlideModules: ExpoImageAppGlideModule hat eine unerwartete Form');
  const calls = modules.map((name) => `    ${name}().registerComponents(context, glide, registry)`).join('\n');
  const method = `${anchor}  ${MARKER}, siehe plugins/withDeterministicGlideModules.js
  override fun registerComponents(context: Context, glide: com.bumptech.glide.Glide, registry: com.bumptech.glide.Registry) {
    super.registerComponents(context, glide, registry)
${calls}
  }

`;
  fs.writeFileSync(appModulePath, appModule.replace(anchor, method));
}

function withDeterministicGlideModules(config) {
  return withDangerousMod(config, [
    'android',
    (mod) => {
      patchExpoImage(mod.modRequest.projectRoot);
      return mod;
    },
  ]);
}

module.exports = withDeterministicGlideModules;
