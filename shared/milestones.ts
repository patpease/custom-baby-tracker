// The CDC's "Learn the Signs. Act Early." milestone checklists (2022
// edition), 2 to 24 months, in the CDC's four areas. Milestones with an Ellie
// sticker use the sticker's key (shared/stickers.ts), so a reached milestone
// shows its sticker. Wording follows the CDC's, written with {they}/{them} tokens that `say` fills in (shared/pronouns.ts).
// Source: https://www.cdc.gov/act-early/milestones/
//
// Before the CDC's lists there's a short Newborn group (months 0) for the
// firsts parents mark that aren't on any checklist, like the cord stump
// falling off.

export type Domain = 'firsts' | 'social' | 'language' | 'cognitive' | 'movement';
export const DOMAIN_LABEL: Record<Domain, string> = {
  firsts: 'Newborn firsts',
  social: 'Social and emotional',
  language: 'Language and communication',
  cognitive: 'Learning, thinking, problem-solving',
  movement: 'Movement and physical development',
};

export interface Milestone { key: string; months: number; domain: Domain; text: string }

const m = (months: number, domain: Domain, key: string, text: string): Milestone => ({ key, months, domain, text });

export const MILESTONES: readonly Milestone[] = [
  // Newborn (not a CDC checklist). The AAP: the stump usually falls off in 1 to 3 weeks.
  m(0, 'firsts', 'cord', 'Umbilical cord stump falls off'),
  // 2 months
  m(2, 'social', '2m-calms', 'Calms down when spoken to or picked up'),
  m(2, 'social', '2m-looks-face', 'Looks at your face'),
  m(2, 'social', '2m-happy-to-see', 'Seems happy to see you when you walk up to {them}'),
  m(2, 'social', 'smiles', 'Smiles when you talk to or smile at {them}'),
  m(2, 'language', '2m-sounds', 'Makes sounds other than crying'),
  m(2, 'language', '2m-loud-sounds', 'Reacts to loud sounds'),
  m(2, 'cognitive', '2m-watches', 'Watches you as you move'),
  m(2, 'cognitive', '2m-looks-toy', 'Looks at a toy for several seconds'),
  m(2, 'movement', 'head-up', 'Holds head up when on tummy'),
  m(2, 'movement', '2m-arms-legs', 'Moves both arms and both legs'),
  m(2, 'movement', '2m-opens-hands', 'Opens hands briefly'),
  // 4 months
  m(4, 'social', '4m-smiles-attention', 'Smiles on {their} own to get your attention'),
  m(4, 'social', '4m-chuckles', 'Chuckles (not yet a full laugh) when you try to make {them} laugh'),
  m(4, 'social', '4m-gets-attention', 'Looks at you, moves, or makes sounds to get or keep your attention'),
  m(4, 'language', 'coos', 'Makes sounds like “oooo” and “aahh” (cooing)'),
  m(4, 'language', '4m-sounds-back', 'Makes sounds back when you talk to {them}'),
  m(4, 'language', '4m-turns-head', 'Turns head towards the sound of your voice'),
  m(4, 'cognitive', '4m-opens-mouth', 'If hungry, opens mouth when {they see} breast or bottle'),
  m(4, 'cognitive', '4m-looks-hands', 'Looks at {their} hands with interest'),
  m(4, 'movement', '4m-head-steady', 'Holds head steady without support when you are holding {them}'),
  m(4, 'movement', 'holds-toy', 'Holds a toy when you put it in {their} hand'),
  m(4, 'movement', '4m-swings', 'Uses {their} arm to swing at toys'),
  m(4, 'movement', 'hands-to-mouth', 'Brings hands to mouth'),
  m(4, 'movement', 'pushes-up', 'Pushes up onto elbows or forearms when on tummy'),
  // 6 months
  m(6, 'social', '6m-familiar', 'Knows familiar people'),
  m(6, 'social', 'mirror', 'Likes to look at {themself} in a mirror'),
  m(6, 'social', 'laughs', 'Laughs'),
  m(6, 'language', '6m-turns', 'Takes turns making sounds with you'),
  m(6, 'language', 'raspberries', 'Blows “raspberries” (sticks tongue out and blows)'),
  m(6, 'language', '6m-squeals', 'Makes squealing noises'),
  m(6, 'cognitive', '6m-mouths', 'Puts things in {their} mouth to explore them'),
  m(6, 'cognitive', '6m-reaches', 'Reaches to grab a toy {they want}'),
  m(6, 'cognitive', '6m-closes-lips', 'Closes lips to show {they don’t} want more food'),
  m(6, 'movement', 'rolls-over', 'Rolls from tummy to back'),
  m(6, 'movement', '6m-straight-arms', 'Pushes up with straight arms when on tummy'),
  m(6, 'movement', '6m-leans', 'Leans on hands to support {themself} when sitting'),
  // 9 months
  m(9, 'social', '9m-strangers', 'Is shy, clingy, or fearful around strangers'),
  m(9, 'social', '9m-faces', 'Shows several facial expressions, like happy, sad, angry, and surprised'),
  m(9, 'social', '9m-name', 'Looks when you call {their} name'),
  m(9, 'social', '9m-leave', 'Reacts when you leave (looks, reaches for you, or cries)'),
  m(9, 'social', 'peekaboo', 'Smiles or laughs when you play peek-a-boo'),
  m(9, 'language', 'babbles', 'Makes different sounds like “mamamama” and “babababa”'),
  m(9, 'language', 'arms-up', 'Lifts arms up to be picked up'),
  m(9, 'cognitive', '9m-dropped', 'Looks for objects when dropped out of sight, like {their} spoon or toy'),
  m(9, 'cognitive', '9m-bangs', 'Bangs two things together'),
  m(9, 'movement', '9m-gets-sitting', 'Gets to a sitting position by {themself}'),
  m(9, 'movement', '9m-hand-to-hand', 'Moves things from one hand to {their} other hand'),
  m(9, 'movement', '9m-rakes', 'Uses fingers to “rake” food towards {themself}'),
  m(9, 'movement', 'sits', 'Sits without support'),
  // 12 months
  m(12, 'social', '12m-games', 'Plays games with you, like pat-a-cake'),
  m(12, 'language', 'waves', 'Waves “bye-bye”'),
  m(12, 'language', 'mama-dada', 'Calls a parent “mama” or “dada” or another special name'),
  m(12, 'language', '12m-no', 'Understands “no” (pauses briefly or stops when you say it)'),
  m(12, 'cognitive', '12m-container', 'Puts something in a container, like a block in a cup'),
  m(12, 'cognitive', '12m-hidden', 'Looks for things {they see} you hide, like a toy under a blanket'),
  m(12, 'movement', 'pulls-up', 'Pulls up to stand'),
  m(12, 'movement', '12m-cruises', 'Walks, holding on to furniture'),
  m(12, 'movement', '12m-cup-held', 'Drinks from a cup without a lid, as you hold it'),
  m(12, 'movement', 'pincer', 'Picks things up between thumb and pointer finger, like small bits of food'),
  // 15 months
  m(15, 'social', '15m-copies', 'Copies other children while playing, like taking toys out of a container when another child does'),
  m(15, 'social', '15m-shows', 'Shows you an object {they like}'),
  m(15, 'social', 'claps', 'Claps when excited'),
  m(15, 'social', '15m-hugs-toy', 'Hugs a stuffed doll or other toy'),
  m(15, 'social', '15m-affection', 'Shows you affection (hugs, cuddles, or kisses you)'),
  m(15, 'language', '15m-words', 'Tries to say one or two words besides “mama” or “dada,” like “ba” for ball or “da” for dog'),
  m(15, 'language', '15m-names', 'Looks at a familiar object when you name it'),
  m(15, 'language', '15m-directions', 'Follows directions given with both a gesture and words, like giving you a toy when you hold out your hand and ask for it'),
  m(15, 'language', 'points', 'Points to ask for something or to get help'),
  m(15, 'cognitive', '15m-right-way', 'Tries to use things the right way, like a phone, cup, or book'),
  m(15, 'cognitive', 'stacks', 'Stacks at least two small objects, like blocks'),
  m(15, 'movement', 'first-steps', 'Takes a few steps on {their} own'),
  m(15, 'movement', '15m-feeds', 'Uses fingers to feed {themself} some food'),
  // 18 months
  m(18, 'social', '18m-moves-away', 'Moves away from you, but looks to make sure you are close by'),
  m(18, 'social', '18m-points-show', 'Points to show you something interesting'),
  m(18, 'social', '18m-wash', 'Puts hands out for you to wash them'),
  m(18, 'social', 'books', 'Looks at a few pages in a book with you'),
  m(18, 'social', '18m-dress', 'Helps you dress {them} by pushing an arm through a sleeve or lifting up a foot'),
  m(18, 'language', '18m-three-words', 'Tries to say three or more words besides “mama” or “dada”'),
  m(18, 'language', '18m-one-step', 'Follows one-step directions without any gestures, like giving you a toy when you say “Give it to me”'),
  m(18, 'cognitive', '18m-chores', 'Copies you doing chores, like sweeping with a broom'),
  m(18, 'cognitive', '18m-simple-play', 'Plays with toys in a simple way, like pushing a toy car'),
  m(18, 'movement', '18m-walks', 'Walks without holding on to anyone or anything'),
  m(18, 'movement', 'scribbles', 'Scribbles'),
  m(18, 'movement', '18m-cup', 'Drinks from a cup without a lid and may spill sometimes'),
  m(18, 'movement', '18m-finger-food', 'Feeds {themself} with {their} fingers'),
  m(18, 'movement', 'spoon', 'Tries to use a spoon'),
  m(18, 'movement', 'climbs', 'Climbs on and off a couch or chair without help'),
  // 24 months
  m(24, 'social', '24m-notices', 'Notices when others are hurt or upset, like pausing or looking sad when someone is crying'),
  m(24, 'social', '24m-looks-to-you', 'Looks at your face to see how to react in a new situation'),
  m(24, 'language', '24m-book-points', 'Points to things in a book when you ask, like “Where is the bear?”'),
  m(24, 'language', 'two-words', 'Says at least two words together, like “More milk”'),
  m(24, 'language', '24m-body-parts', 'Points to at least two body parts when you ask {them} to show you'),
  m(24, 'language', '24m-gestures', 'Uses more gestures than just waving and pointing, like blowing a kiss or nodding yes'),
  m(24, 'cognitive', '24m-two-hands', 'Holds something in one hand while using the other, like holding a container and taking the lid off'),
  m(24, 'cognitive', '24m-switches', 'Tries to use switches, knobs, or buttons on a toy'),
  m(24, 'cognitive', '24m-two-toys', 'Plays with more than one toy at the same time, like putting toy food on a toy plate'),
  m(24, 'movement', 'kicks-ball', 'Kicks a ball'),
  m(24, 'movement', 'runs', 'Runs'),
  m(24, 'movement', 'stairs', 'Walks (not climbs) up a few stairs, with or without help'),
  m(24, 'movement', '24m-spoon', 'Eats with a spoon'),
];

/** The Newborn group, then the CDC checklist ages. */
export const NEWBORN = 0;
export const CDC_AGES = [2, 4, 6, 9, 12, 15, 18, 24] as const;
export const MILESTONE_AGES = [NEWBORN, ...CDC_AGES] as const;
export const byKey = new Map(MILESTONES.map((x) => [x.key, x]));
export const isMilestoneKey = (k: unknown): k is string => typeof k === 'string' && byKey.has(k);

/** The checklist age they're at now: the latest one they've reached, or 2 months before then. */
export function currentAge(ageMonths: number): number {
  return [...CDC_AGES].reverse().find((a) => ageMonths >= a) ?? 2;
}

export interface MilestoneRecord { key: string; achieved_on: string | null; note: string | null; caregiver_id: number | null }
