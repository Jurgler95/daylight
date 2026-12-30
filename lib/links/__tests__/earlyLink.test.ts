import { linkArrived, linkPath, navigatorGone, navigatorReady } from '../earlyLink';

const YESTERDAY = 'daylight://entry/new?date=2026-12-29';
const TODAY = 'daylight://entry/new?date=2026-12-30';

afterEach(() => navigatorGone(navigatorReady().token));

describe('links while the app loads', () => {
  it('keeps a link that comes before the navigator, and hands it over once', () => {
    expect(linkArrived(YESTERDAY, true)).toBe(YESTERDAY);
    expect(linkArrived(TODAY, false)).toBeNull();
    expect(navigatorReady().link).toBe(TODAY);
    expect(navigatorReady().link).toBeNull();
  });

  it('keeps only the newest', () => {
    linkArrived(YESTERDAY, false);
    linkArrived(TODAY, false);
    expect(navigatorReady().link).toBe(TODAY);
  });

  it('does not open the link the app starts with a second time, whichever way it comes first', () => {
    linkArrived(TODAY, true);
    linkArrived(TODAY, false);
    const { link, token } = navigatorReady();
    expect(link).toBeNull();
    navigatorGone(token);
    linkArrived(TODAY, false);
    expect(linkArrived(TODAY, true)).toBe(TODAY);
    expect(navigatorReady().link).toBeNull();
  });

  it('leaves links to the router once the navigator stands, and waits again when it is gone', () => {
    const { token } = navigatorReady();
    expect(linkArrived(TODAY, false)).toBe(TODAY);
    navigatorGone(token);
    expect(linkArrived(TODAY, false)).toBeNull();
    expect(navigatorReady().link).toBe(TODAY);
  });

  it('keeps opening links when the old navigator goes only after the new one stands', () => {
    const old = navigatorReady();
    const next = navigatorReady();
    navigatorGone(old.token);
    expect(linkArrived(TODAY, false)).toBe(TODAY);
    navigatorGone(next.token);
    expect(linkArrived(TODAY, false)).toBeNull();
  });

  it('turns a link into a path of the app', () => {
    expect(linkPath(`${TODAY}&mood=3`)).toBe('/entry/new?date=2026-12-30&mood=3');
    expect(linkPath('daylight:///today')).toBe('/today');
    expect(linkPath('daylight://')).toBe('/');
  });
});
