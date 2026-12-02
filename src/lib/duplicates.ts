import type { ExpenseRow } from '../types';

/**
 * Sort rows descending by usedAt (matching the original Excel template),
 * keeping rows without usedAt at the top so newly uploading/incomplete rows stay visible.
 */
export function sortExpenseRows(rows: ExpenseRow[]): ExpenseRow[] {
  return [...rows].sort((a, b) => {
    const aHasDate = Boolean(a.usedAt.trim());
    const bHasDate = Boolean(b.usedAt.trim());
    if (aHasDate && bHasDate) {
      const cmp = b.usedAt.localeCompare(a.usedAt);
      if (cmp !== 0) return cmp;
    } else if (!aHasDate && bHasDate) {
      return -1;
    } else if (aHasDate && !bHasDate) {
      return 1;
    }
    return b.createdAt - a.createdAt;
  });
}

/**
 * Auto-detect potential duplicate expenses:
 * - Same merchant + same positive amount appearing more than once -> earliest entry is '중복아님', newer duplicates are '중복의심'
 * - Respects rows where user explicitly toggled duplicate status manually (`duplicateManual === true`)
 */
export function recomputeDuplicates(rows: ExpenseRow[]): ExpenseRow[] {
  // Sort ascending by date to find earliest occurrence of each (merchant, amount)
  const ascending = [...rows].sort((a, b) => {
    if (a.usedAt && b.usedAt) return a.usedAt.localeCompare(b.usedAt);
    return a.createdAt - b.createdAt;
  });

  const seenKeys = new Set<string>();
  const duplicateIds = new Set<string>();

  for (const row of ascending) {
    const merchantKey = row.merchant.trim().toLowerCase();
    if (!merchantKey || row.amount <= 0) continue;
    const key = `${merchantKey}::${row.amount}`;
    if (seenKeys.has(key)) {
      duplicateIds.add(row.id);
    } else {
      seenKeys.add(key);
    }
  }

  return rows.map((row) => {
    if (row.duplicateManual) return row;
    return {
      ...row,
      duplicateStatus: duplicateIds.has(row.id) ? '중복의심' : '중복아님',
    };
  });
}
