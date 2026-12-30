import { linkArrived, linkPath, navigatorGone, navigatorReady } from '../earlyLink';

const YESTERDAY = 'daylight://entry/new?date=2026-12-29';
const TODAY = 'daylight://entry/new?date=2026-12-30';

afterEach(() => {
  navigatorReady();
  navigatorGone();
});

describe('links while the app loads', () => {
  it('keeps a link that comes before the navigator, and hands it over once', () => {
    expect(linkArrived(YESTERDAY, true)).toBe(YESTERDAY);
    expect(linkArrived(TODAY, false)).toBeNull();
    expect(navigatorReady()).toBe(TODAY);
    expect(navigatorReady()).toBeNull();
  });

  it('keeps only the newest', () => {
    linkArrived(YESTERDAY, false);
    linkArrived(TODAY, false);
    expect(navigatorReady()).toBe(TODAY);
  });

  it('does not open the link the app starts with a second time, whichever way it comes first', () => {
    linkArrived(TODAY, true);
    linkArrived(TODAY, false);
    expect(navigatorReady()).toBeNull();
    navigatorGone();
    linkArrived(TODAY, false);
    expect(linkArrived(TODAY, true)).toBe(TODAY);
    expect(navigatorReady()).toBeNull();
  });

  it('leaves links to the router once the navigator stands, and waits again when it is gone', () => {
    navigatorReady();
    expect(linkArrived(TODAY, false)).toBe(TODAY);
    navigatorGone();
    expect(linkArrived(TODAY, false)).toBeNull();
    expect(navigatorReady()).toBe(TODAY);
  });

  it('turns a link into a path of the app', () => {
    expect(linkPath(`${TODAY}&mood=3`)).toBe('/entry/new?date=2026-12-30&mood=3');
    expect(linkPath('daylight:///today')).toBe('/today');
    expect(linkPath('daylight://')).toBe('/');
  });
});
