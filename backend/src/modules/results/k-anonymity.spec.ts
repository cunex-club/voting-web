import { applyKAnonymity, type GroupCounts } from './k-anonymity.js';

const g = (group: string, total: number, aCount = total): GroupCounts => ({
  group,
  total,
  counts: new Map([['q', new Map([['a', aCount]])]]),
});

describe('applyKAnonymity', () => {
  it('shows groups at or above k as they are', () => {
    expect(applyKAnonymity([g('21', 5), g('30', 9)], 5)).toEqual([
      {
        group: '21',
        total: 5,
        elements: [{ elementId: 'q', options: [{ optionId: 'a', count: 5 }] }],
      },
      {
        group: '30',
        total: 9,
        elements: [{ elementId: 'q', options: [{ optionId: 'a', count: 9 }] }],
      },
    ]);
  });

  it('merges small groups into "other" when the merge reaches k', () => {
    const out = applyKAnonymity([g('21', 10), g('22', 3), g('23', 2)], 5);
    expect(out[1]).toEqual({
      group: 'other',
      total: 5,
      elements: [{ elementId: 'q', options: [{ optionId: 'a', count: 5 }] }],
    });
  });

  it('adds the smallest shown group when the merge is still below k', () => {
    const groups = [g('21', 10), g('30', 6), g('22', 1), g('23', 2)];
    const out = applyKAnonymity(groups, 5);
    expect(out.map((o) => o.group)).toEqual(['21', 'other']);
    expect(out[1]).toMatchObject({ total: 9 });
  });

  it('never lets totals minus the shown groups isolate fewer than k', () => {
    for (const sizes of [
      [10, 1],
      [5, 4],
      [9, 5, 5, 2, 1],
      [6, 3],
      [20, 4],
    ]) {
      const all = sizes.reduce((a, b) => a + b, 0);
      const out = applyKAnonymity(
        sizes.map((n, i) => g(String(i), n)),
        5,
      );
      const shown = out.reduce(
        (sum, o) =>
          'hidden' in o || o.group === 'other' ? sum : sum + o.total,
        0,
      );
      expect(all - shown === 0 || all - shown >= 5).toBe(true);
    }
  });

  it('hides "other" when the whole poll is below k', () => {
    expect(applyKAnonymity([g('22', 1), g('23', 2)], 5)).toEqual([
      { group: 'other', hidden: true },
    ]);
  });
});
