// The parts of the app that the change log tracks. A phone that sees a change
// in an area refetches only that area. Later phases add log, stash, growth and
// milestones.
export const AREAS = ['log', 'stash', 'growth', 'milestones', 'health', 'baby', 'settings', 'notes'] as const;
export type Area = (typeof AREAS)[number];

export const isArea = (v: unknown): v is Area => (AREAS as readonly string[]).includes(String(v));

/** Collapse change rows into the set of areas that need refetching. */
export function changedAreas(rows: { area: string }[]): Area[] {
  const seen = new Set<Area>();
  for (const r of rows) if (isArea(r.area)) seen.add(r.area);
  return AREAS.filter((a) => seen.has(a));
}
