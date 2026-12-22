/**
 * Colours of the turning point screen, which leaves the daylight palette: a night sky that warms into
 * dawn. Its counterpart is the bright sky in which a letter to oneself is sealed and opened
 * (`components/capsules/sky.ts`), the only other place with colours of its own. Fixed, not themed.
 * White text on `sky` and `skyLow` clears 7:1, `textSoft` on both clears 4.5:1.
 */
export const DAWN = {
  sky: '#0B1433',
  skyMid: '#1C2A5E',
  skyLow: '#3B2F63',
  warm: '#C75B4A',
  sun: '#FFC15E',
  horizon: 'rgba(255, 214, 160, 0.55)',
  text: '#FFFFFF',
  textSoft: '#C9D2F2',
  field: 'rgba(255, 255, 255, 0.08)',
  fieldLine: 'rgba(255, 255, 255, 0.35)',
  star: '#FFFFFF',
} as const;
