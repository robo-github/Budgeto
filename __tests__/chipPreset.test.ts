import { resolveChipPresetText } from '../lib/formatters/chipPreset';

const LOAN_PRESETS = {
  home: 'Home Loan',
  mobile_emi: 'Mobile EMI',
  car: 'Car / Bike Loan',
  other: '',
} as const;

describe('resolveChipPresetText', () => {
  it('fills an empty field with the selected preset label', () => {
    expect(
      resolveChipPresetText({
        currentText: '',
        selectedKey: 'home',
        presetLabels: LOAN_PRESETS,
      })
    ).toBe('Home Loan');
  });

  it('replaces one auto-filled preset label when switching to another preset', () => {
    expect(
      resolveChipPresetText({
        currentText: 'Home Loan',
        selectedKey: 'mobile_emi',
        presetLabels: LOAN_PRESETS,
      })
    ).toBe('Mobile EMI');
  });

  it('clears an auto-filled preset label when Other is selected', () => {
    expect(
      resolveChipPresetText({
        currentText: 'Home Loan',
        selectedKey: 'other',
        presetLabels: LOAN_PRESETS,
      })
    ).toBe('');
  });

  it('matches preset labels case-insensitively and ignores outer whitespace', () => {
    expect(
      resolveChipPresetText({
        currentText: '  home loan ',
        selectedKey: 'car',
        presetLabels: LOAN_PRESETS,
      })
    ).toBe('Car / Bike Loan');
  });

  it('preserves custom user text across preset or Other selections', () => {
    expect(
      resolveChipPresetText({
        currentText: 'iPhone 16 Pro No-Cost EMI',
        selectedKey: 'mobile_emi',
        presetLabels: LOAN_PRESETS,
      })
    ).toBe('iPhone 16 Pro No-Cost EMI');

    expect(
      resolveChipPresetText({
        currentText: 'iPhone 16 Pro No-Cost EMI',
        selectedKey: 'other',
        presetLabels: LOAN_PRESETS,
      })
    ).toBe('iPhone 16 Pro No-Cost EMI');
  });
});
