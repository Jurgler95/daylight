// The config plugin that opens a link only once and always the newest (plugins/withFreshLinks.js).
// Runs it on the template's MainActivity, alone and together with withSyncHostDestroy.
jest.mock('expo/config-plugins', () => ({
  withMainActivity: (config: unknown, run: (mod: unknown) => unknown) => run(config),
}));

type Mod = { modResults: { language: string; contents: string } };
type Plugin = (mod: Mod) => Mod;
const withFreshLinks = require('../../../plugins/withFreshLinks') as Plugin;
const withSyncHostDestroy = require('../../../plugins/withSyncHostDestroy') as Plugin;

const TEMPLATE = `package de.behla.daylight

import android.os.Build
import android.os.Bundle

import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate

class MainActivity : ReactActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(null)
  }
}
`;

const run = (contents: string, ...plugins: Plugin[]) =>
  plugins.reduce((mod, plugin) => plugin(mod), { modResults: { language: 'kt', contents } } as Mod).modResults.contents;
const count = (text: string, part: string) => text.split(part).length - 1;

describe('withFreshLinks', () => {
  it.each([
    ['alone', [withFreshLinks]],
    ['before withSyncHostDestroy', [withFreshLinks, withSyncHostDestroy]],
    ['after withSyncHostDestroy', [withSyncHostDestroy, withFreshLinks]],
  ] as [string, Plugin[]][])('drops a used link and keeps a new one, %s', (_, plugins) => {
    const out = run(TEMPLATE, ...plugins);
    expect(count(out, 'import android.content.Intent\n')).toBe(1);
    const onCreate = out.slice(out.indexOf('override fun onCreate('));
    const clear = onCreate.indexOf('setIntent(Intent(intent).setAction(Intent.ACTION_MAIN).setData(null))');
    expect(clear).toBeGreaterThan(-1);
    expect(clear).toBeLessThan(onCreate.indexOf('super.onCreate'));
    expect(onCreate).toContain('savedInstanceState != null || fromHistory');
    // The new intent is set before React Native sees it.
    expect(out).toMatch(/override fun onNewIntent\(intent: Intent\) \{\n\s+setIntent\(intent\)\n\s+super\.onNewIntent\(intent\)\n/);
    if (plugins.length > 1) {
      expect(count(out, 'override fun onDestroy(')).toBe(1);
      expect(onCreate.indexOf('onHostDestroy(previous)')).toBeLessThan(onCreate.indexOf('super.onCreate'));
      expect(onCreate).toContain('onHostDestroy(previous)');
    }
    // A second prebuild changes nothing.
    expect(run(out, ...plugins)).toBe(out);
  });

  it('stops the build when MainActivity no longer has the expected shape', () => {
    expect(() => run(TEMPLATE.replace('override fun onCreate(savedInstanceState: Bundle?) {', 'fun start() {'), withFreshLinks)).toThrow(/onCreate/);
    expect(() => run(TEMPLATE.replace('ReactActivity() {\n', 'ReactActivity() {\n  override fun onNewIntent(intent: Intent) {}\n'), withFreshLinks)).toThrow(/onNewIntent/);
  });
});
