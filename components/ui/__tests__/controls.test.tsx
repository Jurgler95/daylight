import { fireEvent, render, screen } from '@testing-library/react-native';

import '@/lib/i18n';

import { Chip } from '../Chip';
import { StepperRow } from '../StepperRow';
import { ToggleRow } from '../ToggleRow';

jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('@expo/vector-icons/MaterialCommunityIcons', () => () => null);

describe('ToggleRow', () => {
  it('flips the switch from a tap on its label, not only on the switch', async () => {
    const onChange = jest.fn();
    await render(<ToggleRow label="Erinnerung" hint="Jeden Abend" value={false} onChange={onChange} />);
    await fireEvent.press(screen.getByText('Erinnerung'));
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it('ignores a tap on the label while disabled', async () => {
    const onChange = jest.fn();
    await render(<ToggleRow label="Erinnerung" value disabled onChange={onChange} />);
    await fireEvent.press(screen.getByText('Erinnerung'));
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('StepperRow', () => {
  it('cannot step past its bounds without an empty label', async () => {
    const onChange = jest.fn();
    await render(<StepperRow label="Tage" value={7} min={1} max={7} onChange={onChange} />);
    const up = screen.getByRole('button', { name: 'Tage erhöhen' });
    expect(up).toBeDisabled();
    await fireEvent.press(up);
    expect(onChange).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Tage verringern' }));
    expect(onChange).toHaveBeenCalledWith(6);
  });

  it('clears the value below the bounds when an empty label is given', async () => {
    const onChange = jest.fn();
    await render(<StepperRow label="Tage" value={1} emptyLabel="Automatisch" min={1} max={7} onChange={onChange} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Tage verringern' }));
    expect(onChange).toHaveBeenCalledWith(null);
  });

  it('is one adjustable element for a screen reader, with the value read out', async () => {
    const onChange = jest.fn();
    await render(<StepperRow label="Tage" value={3} unit="Tage" min={1} max={7} onChange={onChange} />);
    const row = screen.getByRole('adjustable', { name: 'Tage' });
    expect(row).toHaveAccessibilityValue({ text: '3 Tage' });
    await fireEvent(row, 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
    expect(onChange).toHaveBeenCalledWith(4);
    await fireEvent(row, 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
    expect(onChange).toHaveBeenCalledWith(2);
  });
});

describe('Chip', () => {
  it('keeps a long name on one line inside the screen', async () => {
    const long = 'Spaziergang mit dem Hund durch den ganzen Stadtpark und zurück';
    await render(<Chip label={long} onPress={() => {}} />);
    expect(screen.getByText(long).props.numberOfLines).toBe(1);
  });
});
