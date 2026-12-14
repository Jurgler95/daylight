// The config plugin that keeps the photo picker and the folder picker registered when Android
// replaces MainActivity (plugins/withSyncHostDestroy.js). Runs it on the template's MainActivity.
jest.mock('expo/config-plugins', () => ({
  withMainActivity: (config: unknown, run: (mod: unknown) => unknown) => run(config),
}));

const withSyncHostDestroy = require('../../../plugins/withSyncHostDestroy') as (mod: {
  modResults: { language: string; contents: string };
}) => { modResults: { contents: string } };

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

function run(contents: string): string {
  return withSyncHostDestroy({ modResults: { language: 'kt', contents } }).modResults.contents;
}

describe('withSyncHostDestroy', () => {
  it('reports the end of the old activity, and a predecessor still alive when a new one starts', () => {
    const out = run(TEMPLATE);
    expect(out).toContain('import com.facebook.react.ReactApplication\nimport java.lang.ref.WeakReference\n');
    expect(out).toMatch(/override fun onDestroy\(\) \{\n\s+\(application as ReactApplication\)\.reactHost\?\.onHostDestroy\(this\)\n\s+super\.onDestroy\(\)/);
    // The predecessor goes before super.onCreate, while it is still the current activity.
    const onCreate = out.slice(out.indexOf('override fun onCreate'));
    const release = onCreate.indexOf('reactHost?.onHostDestroy(previous)');
    expect(release).toBeGreaterThan(-1);
    expect(release).toBeLessThan(onCreate.indexOf('super.onCreate'));
    expect(onCreate).toContain('!previous.isDestroyed');
    expect(out).toContain('private var latest: WeakReference<MainActivity>? = null');
  });

  it('changes nothing on a second run', () => {
    const once = run(TEMPLATE);
    expect(run(once)).toBe(once);
  });

  it('stops the build when the template no longer has the expected shape', () => {
    expect(() => run(TEMPLATE.replace('override fun onCreate(savedInstanceState: Bundle?) {', 'fun start() {'))).toThrow(/onCreate/);
    expect(() => run(TEMPLATE.replace('class MainActivity : ReactActivity() {\n', 'class MainActivity : ReactActivity() {\n  companion object {}\n'))).toThrow(/companion/);
  });
});
