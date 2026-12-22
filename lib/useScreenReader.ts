import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/** Whether TalkBack or VoiceOver is on, kept up to date while the screen is open. */
export function useScreenReader(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let gone = false;
    AccessibilityInfo.isScreenReaderEnabled()
      .then((value) => {
        if (!gone) setOn(value);
      })
      .catch(() => undefined);
    const subscription = AccessibilityInfo.addEventListener('screenReaderChanged', setOn);
    return () => {
      gone = true;
      subscription?.remove();
    };
  }, []);
  return on;
}
