// Ellie's milestone stickers: one for the cord falling off (Newborn)
// and one for each of 30 milestones from the CDC's "Learn the Signs. Act
// Early." checklists (2022 edition), four per age from 2 to 24 months (two at
// 2 months). Phase 5 uses the full checklist; these are
// the moments that get a sticker in the month view. Art: src/icons/stickers/.

export interface Sticker { key: string; months: number; label: string }

export const STICKER_AGES = [0, 2, 4, 6, 9, 12, 15, 18, 24] as const;

export const STICKERS: readonly Sticker[] = [
  { key: 'cord', months: 0, label: 'Cord falls off' },
  { key: 'smiles', months: 2, label: 'Smiles at you' },
  { key: 'head-up', months: 2, label: 'Holds head up on tummy' },
  { key: 'coos', months: 4, label: 'Coos and makes sounds back' },
  { key: 'holds-toy', months: 4, label: 'Holds a toy' },
  { key: 'pushes-up', months: 4, label: 'Pushes up on elbows' },
  { key: 'hands-to-mouth', months: 4, label: 'Brings hands to mouth' },
  { key: 'laughs', months: 6, label: 'Laughs' },
  { key: 'raspberries', months: 6, label: 'Blows raspberries' },
  { key: 'rolls-over', months: 6, label: 'Rolls from tummy to back' },
  { key: 'mirror', months: 6, label: 'Likes the mirror' },
  { key: 'sits', months: 9, label: 'Sits without support' },
  { key: 'peekaboo', months: 9, label: 'Plays peek-a-boo' },
  { key: 'babbles', months: 9, label: 'Babbles “mamama”, “bababa”' },
  { key: 'arms-up', months: 9, label: 'Lifts arms to be picked up' },
  { key: 'waves', months: 12, label: 'Waves bye-bye' },
  { key: 'mama-dada', months: 12, label: 'Calls you “mama” or “dada”' },
  { key: 'pulls-up', months: 12, label: 'Pulls up to stand' },
  { key: 'pincer', months: 12, label: 'Picks up with thumb and finger' },
  { key: 'first-steps', months: 15, label: 'Takes a few steps' },
  { key: 'claps', months: 15, label: 'Claps when excited' },
  { key: 'points', months: 15, label: 'Points to ask or show' },
  { key: 'stacks', months: 15, label: 'Stacks two blocks' },
  { key: 'scribbles', months: 18, label: 'Scribbles' },
  { key: 'books', months: 18, label: 'Looks at a book with you' },
  { key: 'spoon', months: 18, label: 'Tries to use a spoon' },
  { key: 'climbs', months: 18, label: 'Climbs on the couch' },
  { key: 'kicks-ball', months: 24, label: 'Kicks a ball' },
  { key: 'runs', months: 24, label: 'Runs' },
  { key: 'two-words', months: 24, label: 'Says two words together' },
  { key: 'stairs', months: 24, label: 'Walks up a few stairs' },
];

export const ageLabel = (months: number) => (months === 0 ? 'Newborn' : months === 24 ? '2 years' : `${months} months`);
