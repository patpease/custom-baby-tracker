// How the app talks about the baby: she, he or they, set on the profile (or,
// if not set, from sex: girl → she, boy → he, otherwise they).
//
// Text that mentions the baby is written in the "they" form with tokens, and
// `say` fills them in:
//   {they} {them} {their} {theirs} {themself}   pronouns
//   {they VERB}   subject and verb, e.g. {they are}, {they seem}, {they're}
//   {name}        the baby's name ("your baby" if not set yet)
//   {name's}      possessive name ("your baby's")
// A capital first letter ({They}, {They are}, {Their}, {Name}) capitalizes the result.

export type Pronouns = 'she' | 'he' | 'they';
export const PRONOUNS: readonly Pronouns[] = ['she', 'he', 'they'];
export const isPronouns = (v: unknown): v is Pronouns => v === 'she' || v === 'he' || v === 'they';

/** The pronouns to use for a profile: the chosen ones, else from sex. */
export function pronounsOf(b: { pronouns?: Pronouns | null; sex?: 'girl' | 'boy' | null } | null | undefined): Pronouns {
  if (b?.pronouns && isPronouns(b.pronouns)) return b.pronouns;
  return b?.sex === 'girl' ? 'she' : b?.sex === 'boy' ? 'he' : 'they';
}

const WORDS: Record<Pronouns, Record<string, string>> = {
  she: { they: 'she', them: 'her', their: 'her', theirs: 'hers', themself: 'herself' },
  he: { they: 'he', them: 'him', their: 'his', theirs: 'his', themself: 'himself' },
  they: { they: 'they', them: 'them', their: 'their', theirs: 'theirs', themself: 'themself' },
};

const IRREGULAR: Record<string, string> = { are: 'is', were: 'was', have: 'has', do: 'does', 'don’t': 'doesn’t', "don't": "doesn't", 'aren’t': 'isn’t', 'weren’t': 'wasn’t' };

/** A "they" verb as she/he would take it: are → is, seem → seems, go → goes. */
export function singular(verb: string): string {
  if (IRREGULAR[verb]) return IRREGULAR[verb];
  if (/(s|sh|ch|x|z|o)$/.test(verb)) return `${verb}es`;
  if (/[^aeiou]y$/.test(verb)) return `${verb.slice(0, -1)}ies`;
  return `${verb}s`;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Fills the pronoun and name tokens in `text`. */
export function say(text: string, p: Pronouns, name?: string | null): string {
  const nm = name?.trim() || 'your baby';
  return text.replace(/\{([A-Za-z]+)((?:’|')(?:re|s))?(?: ([a-z’']+))?\}/g, (whole, word: string, contraction: string | undefined, verb: string | undefined) => {
    const lower = word.toLowerCase();
    const upper = word !== lower;
    let out: string;
    if (lower === 'name') {
      out = contraction ? `${nm}${contraction.charAt(0)}s` : nm;
    } else if (WORDS[p][lower] !== undefined) {
      out = WORDS[p][lower];
      if (lower === 'they' && contraction) out += p === 'they' ? `${contraction.charAt(0)}re` : `${contraction.charAt(0)}s`;
      if (lower === 'they' && verb) out += ` ${p === 'they' ? verb : singular(verb)}`;
    } else return whole;
    return upper ? cap(out) : out;
  });
}
