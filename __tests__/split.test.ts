import {
  calculateNeedsPercentage,
  calculateSmartSplit,
  calculateSplit,
  getEmiFundingStatus,
  isValidSplitRatio,
  rebalanceCustomRatio,
  suggestSmartRatio,
} from '@/lib/calculations/split';

describe('Income split, smart split order, and EMI funding status', () => {
  test('splits ₹15,000 cleanly at 50/30/20', () => {
    const split = calculateSplit(1_500_000, { needs: 50, wants: 30, savings: 20 });
    expect(split.needsPaise).toBe(750_000);
    expect(split.wantsPaise).toBe(450_000);
    expect(split.savingsPaise).toBe(300_000);
    expect(split.needsPaise + split.wantsPaise + split.savingsPaise).toBe(1_500_000);
  });

  test('gives rounding remainder to Savings so total always equals income', () => {
    const amounts = [1, 3, 7, 101, 999, 123_457];
    const ratio = { needs: 51, wants: 29, savings: 20 };

    for (const amount of amounts) {
      const split = calculateSplit(amount, ratio);
      expect(
        split.emisPaise +
          split.needsPaise +
          split.wantsPaise +
          split.savingsPaise +
          split.taxReservePaise
      ).toBe(amount);
    }
  });

  test('smart split reserves EMIs -> Needs -> Emergency Fund -> ratio remainder', () => {
    const split = calculateSmartSplit({
      amountPaise: 2_000_000, // ₹20,000
      ratio: { needs: 50, wants: 30, savings: 20 },
      emisDueRemainingPaise: 400_000, // ₹4,000
      needsTargetRemainingPaise: 600_000, // ₹6,000
      emergencyFundRemainingPaise: 200_000, // ₹2,000
    });

    expect(split.emisPaise).toBe(400_000);
    expect(split.needsPaise).toBe(600_000);
    expect(split.emergencyFundPaise).toBe(200_000);
    // Remaining ₹8,000 split by Wants 30 : Savings 20 (60% / 40% of remaining)
    expect(split.wantsPaise).toBe(480_000);
    expect(split.savingsPaise).toBe(200_000 + 320_000);
    expect(
      split.emisPaise +
        split.needsPaise +
        split.wantsPaise +
        split.savingsPaise +
        split.taxReservePaise
    ).toBe(2_000_000);
  });

  test('smart split prioritizes EMIs when income is smaller than obligations', () => {
    const split = calculateSmartSplit({
      amountPaise: 500_000, // ₹5,000
      ratio: { needs: 50, wants: 30, savings: 20 },
      emisDueRemainingPaise: 300_000, // ₹3,000
      needsTargetRemainingPaise: 400_000, // ₹4,000
      emergencyFundRemainingPaise: 100_000,
    });

    expect(split.emisPaise).toBe(300_000);
    expect(split.needsPaise).toBe(200_000);
    expect(split.wantsPaise).toBe(0);
    expect(split.savingsPaise).toBe(0);
    expect(split.emisPaise + split.needsPaise).toBe(500_000);
  });

  test('smart split sets aside tax on variable income and preserves exact total', () => {
    const split = calculateSmartSplit({
      amountPaise: 123_457,
      ratio: { needs: 50, wants: 30, savings: 20 },
      isVariableIncome: true,
      taxSetAsidePercent: 10,
      emisDueRemainingPaise: 10_000,
    });

    expect(split.taxReservePaise).toBe(12_346);
    expect(split.emisPaise).toBe(10_000);
    expect(
      split.emisPaise +
        split.needsPaise +
        split.wantsPaise +
        split.savingsPaise +
        split.taxReservePaise
    ).toBe(123_457);
  });

  test('calculates EMI funding status and high debt load > 40%', () => {
    const status = getEmiFundingStatus({
      totalEmiDuePaise: 700_000,
      emiFundedPaise: 560_000,
      stableIncomePaise: 1_500_000,
      nextDueDateLabel: '5 Dec',
    });

    expect(status.fundedPercent).toBe(80);
    expect(status.neededPaise).toBe(140_000);
    expect(status.highDebtLoad).toBe(true);
    expect(status.message).toBe('EMIs funded 80%: ₹1,400 still needed before 5 Dec');
  });

  test('rejects invalid ratios and negative amounts', () => {
    expect(isValidSplitRatio({ needs: 50, wants: 30, savings: 19 })).toBe(false);
    expect(() =>
      calculateSplit(1000, { needs: 60, wants: 30, savings: 20 })
    ).toThrow();
    expect(() =>
      calculateSplit(-100, { needs: 50, wants: 30, savings: 20 })
    ).toThrow();
  });

  test('rebalances custom ratio sliders to always total 100', () => {
    const start = { needs: 50, wants: 30, savings: 20 };
    const updated = rebalanceCustomRatio(start, 'needs', 65);
    expect(updated.needs).toBe(65);
    expect(updated.needs + updated.wants + updated.savings).toBe(100);
  });

  test('computes fixed needs percentage and smart suggestion when > 50%', () => {
    expect(calculateNeedsPercentage(1_500_000, 900_000)).toBe(60);
    expect(suggestSmartRatio(1_500_000, 700_000)).toBeNull();

    const suggestion = suggestSmartRatio(1_500_000, 950_000);
    expect(suggestion).not.toBeNull();
    expect(suggestion!.needsPercent).toBe(63);
    expect(suggestion!.ratio.needs).toBe(65);

    // When EMIs (₹18k) > monthly income (₹15k) but cash/savings on hand (₹10k) bridges it -> 72% of ₹25k -> 75/15/10 or 75/15/10
    const combinedSuggestion = suggestSmartRatio(1_500_000, 1_800_000, 1_000_000);
    expect(combinedSuggestion).not.toBeNull();
    expect(combinedSuggestion!.needsPercent).toBe(72);
    expect(combinedSuggestion!.ratio.needs).toBe(75);
    expect(combinedSuggestion!.reason).toContain('starting savings');
  });
});
