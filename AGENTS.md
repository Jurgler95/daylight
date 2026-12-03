# Expo HAS CHANGED

Read the exact versioned docs at https://docs.expo.dev/versions/v57.0.0/ before writing any code.

# Auswertungen: nie nur der Schnitt

Wer Zeiträume vergleicht (Monate, Jahre, vorher und nachher, Selbstversuche, Zusammenfassungen), zeigt nie nur den Schnitt, sondern immer auch die Ausreißer gegenüber der eigenen Norm: Tage über und unter dem üblichen Bereich (`lib/insights/usual.ts`, `usualRanges`, `usualPosition`). Ein gleicher Schnitt kann sehr verschiedene Zeiträume verbergen. Ausnahme: Schlafenszeiten und Schlafphasen im Tab Gesundheit zeigen nur Schnitte (siehe `docs/decisions/gesundheitsdaten-health-connect.md`, Punkt 17).
