/**
 * Returns YYYY-MM-DD for a Date in local time.
 */
export function toISODateString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Extracts YYYY-MM month key from an ISO date string.
 */
export function toMonthKey(isoDate: string): string {
  return isoDate.slice(0, 7);
}

/**
 * Returns a human-friendly label for a YYYY-MM-DD date string (Today, Yesterday, or DD MMM YYYY).
 */
export function formatDisplayDate(isoDate: string, now: Date = new Date()): string {
  const today = toISODateString(now);
  if (isoDate === today) {
    return 'Today';
  }
  const yesterdayDate = new Date(now);
  yesterdayDate.setDate(now.getDate() - 1);
  if (isoDate === toISODateString(yesterdayDate)) {
    return 'Yesterday';
  }

  const parsed = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) {
    return isoDate;
  }
  return parsed.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/**
 * Returns Month Year label (e.g. "December 2026") for a YYYY-MM key.
 */
export function formatMonthLabel(monthKey: string): string {
  const [yearStr, monthStr] = monthKey.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  if (!year || !month) {
    return monthKey;
  }
  const date = new Date(year, month - 1, 1);
  return date.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
}

