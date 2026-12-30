export interface GroupCounts {
  group: string;
  total: number;
  /** elementId → optionId → count */
  counts: Map<string, Map<string, number>>;
}

export type GroupView =
  | {
      group: string;
      total: number;
      elements: {
        elementId: string;
        options: { optionId: string; count: number }[];
      }[];
    }
  | { group: 'other'; hidden: true };

/**
 * Groups with fewer than `k` ballots are merged into "other", so a small
 * faculty or year can't be read off individually. While "other" is itself
 * smaller than k, the smallest shown group joins it: the poll's totals are
 * public to the reader, so totals minus the shown groups would give away
 * whatever "other" leaves out. With nothing left to join, "other" is reported
 * as hidden with no numbers at all.
 */
export function applyKAnonymity(groups: GroupCounts[], k: number): GroupView[] {
  const other: GroupCounts = { group: 'other', total: 0, counts: new Map() };
  const merge = (g: GroupCounts) => {
    other.total += g.total;
    for (const [elementId, options] of g.counts) {
      const into = other.counts.get(elementId) ?? new Map<string, number>();
      for (const [optionId, n] of options) {
        into.set(optionId, (into.get(optionId) ?? 0) + n);
      }
      other.counts.set(elementId, into);
    }
  };

  const big: GroupCounts[] = [];
  for (const g of groups) {
    if (g.total >= k && g.group !== 'other') big.push(g);
    else merge(g);
  }
  // One is always enough: every group in `big` has at least k ballots.
  if (other.total > 0 && other.total < k && big.length > 0) {
    const smallest = big.reduce((a, b) => (b.total <= a.total ? b : a));
    big.splice(big.indexOf(smallest), 1);
    merge(smallest);
  }

  const shown: GroupView[] = big.map(toView);
  if (other.total > 0) {
    shown.push(
      other.total >= k ? toView(other) : { group: 'other', hidden: true },
    );
  }
  return shown;
}

function toView(g: GroupCounts): GroupView {
  return {
    group: g.group,
    total: g.total,
    elements: [...g.counts].map(([elementId, options]) => ({
      elementId,
      options: [...options].map(([optionId, count]) => ({ optionId, count })),
    })),
  };
}
