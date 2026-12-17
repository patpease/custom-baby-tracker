// The baby's age, the way parents say it: days for the first two weeks, then
// weeks until three months, then months, then years and months.

const DAY = 86_400_000;

/** Whole days between two YYYY-MM-DD dates (calendar days, not 24 h blocks). */
export function daysBetween(from: string, to: string): number {
  const [a, b] = [from, to].map((s) => {
    const [y, m, d] = s.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  });
  return Math.round((b - a) / DAY);
}

/** Whole calendar months from `from` to `to`, counting a month only once its day is reached. */
export function monthsBetween(from: string, to: string): number {
  const [fy, fm, fd] = from.split('-').map(Number);
  const [ty, tm, td] = to.split('-').map(Number);
  let months = (ty - fy) * 12 + (tm - fm);
  if (td < fd) months -= 1;
  return Math.max(0, months);
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** "Born today", "5 days", "3 weeks, 2 days", "4 months", "1 year, 2 months". Null before birth. */
export function ageText(birthDate: string, today: string): string | null {
  const days = daysBetween(birthDate, today);
  if (days < 0) return null;
  if (days === 0) return 'Born today';
  if (days < 14) return plural(days, 'day');
  const months = monthsBetween(birthDate, today);
  if (months < 3) {
    const weeks = Math.floor(days / 7);
    const rest = days % 7;
    return rest ? `${plural(weeks, 'week')}, ${plural(rest, 'day')}` : plural(weeks, 'week');
  }
  if (months < 24) return plural(months, 'month');
  const years = Math.floor(months / 12);
  const rest = months % 12;
  return rest ? `${plural(years, 'year')}, ${plural(rest, 'month')}` : plural(years, 'year');
}
