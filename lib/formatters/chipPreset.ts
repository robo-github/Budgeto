/**
 * Resolves the suggested name/note input when a user taps a category/type chip:
 * - If the current field is empty or still holds another chip's preset text, fills in the newly tapped chip's label (or clears it when `other` / custom is selected).
 * - If the user already entered custom text, preserves what they typed.
 */
export function resolveChipPresetText<T extends string>(params: {
  currentText: string;
  selectedKey: T;
  presetLabels: Partial<Record<T, string>>;
}): string {
  const { currentText, selectedKey, presetLabels } = params;
  const trimmed = currentText.trim();
  const nextPreset = presetLabels[selectedKey] ?? '';
  const knownPresets = new Set(
    Object.values(presetLabels)
      .filter((v): v is string => Boolean(v))
      .map((v) => v.toLowerCase())
  );

  if (!trimmed || knownPresets.has(trimmed.toLowerCase())) {
    return nextPreset;
  }
  return currentText;
}
