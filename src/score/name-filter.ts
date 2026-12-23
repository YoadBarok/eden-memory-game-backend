import {
  RegExpMatcher,
  englishDataset,
  englishRecommendedTransformers,
} from 'obscenity';

/**
 * English profanity, including obfuscations like "sh1t" or "fuuuck",
 * handled by the `obscenity` library.
 */
const englishMatcher = new RegExpMatcher({
  ...englishDataset.build(),
  ...englishRecommendedTransformers,
});

/**
 * Extra words in the languages the family uses. Written as they look after
 * normalize() (lowercase, no accents or Hebrew vowel marks, final letters
 * replaced, repeated letters collapsed). Extend freely.
 */
const BLOCKED_WORDS = [
  // Hebrew
  'זונה',
  'בנזונה',
  'שרמוטה',
  'שרמוטות',
  'מניאק',
  'כוס',
  'כוסית',
  'כוסאמק',
  'זינ',
  'זיונ',
  'מזדיינ',
  'תזדיינ',
  'חרא',
  'מטומטמ',
  'אידיוט',
  'דביל',
  'קוקסינל',
  // Hebrew slang in Latin letters
  'zona',
  'sharmuta',
  'sharmouta',
  'manyak',
  'maniak',
  'kus',
  'kusit',
  'kusemek',
  'kusamak',
  // Czech
  'kurva',
  'kurvo',
  'pica',
  'picus',
  'curak',
  'kokot',
  'hovno',
  'prdel',
  'zmrd',
  'mrdat',
  'mrdka',
  'sukat',
  'debil',
  'kreten',
  'buzna',
  'buzerant',
  'cigos',
  // Other
  'idiot',
  'hitler',
  'nazi',
];

const LEET: Record<string, string> = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '7': 't',
  '@': 'a',
  $: 's',
};

const HEBREW_FINAL_LETTERS: Record<string, string> = {
  ך: 'כ',
  ם: 'מ',
  ן: 'נ',
  ף: 'פ',
  ץ: 'צ',
};

const normalize = (text: string) =>
  text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '') // accents and Hebrew vowel marks
    .toLowerCase()
    .replace(/[013457@$]/g, (c) => LEET[c])
    .replace(/[ךםןףץ]/g, (c) => HEBREW_FINAL_LETTERS[c])
    .replace(/(.)\1+/gu, '$1'); // "kurrrva" -> "kurva"

const BLOCKED = BLOCKED_WORDS.map(normalize);
/**
 * Short words are only matched as whole words, so harmless names that
 * happen to contain them (e.g. "Markus" containing "kus") stay allowed.
 */
const MIN_SUBSTRING_LENGTH = 5;

export const isNameAllowed = (name: string) => {
  if (englishMatcher.hasMatch(name)) return false;

  const normalized = normalize(name);
  if (englishMatcher.hasMatch(normalized)) return false;

  const words = normalized.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  // Also catch words split up with spaces or dots, like "k.u.r.v.a".
  const compact = words.join('');
  if (englishMatcher.hasMatch(compact)) return false;
  return !BLOCKED.some(
    (blocked) =>
      words.includes(blocked) ||
      (blocked.length >= MIN_SUBSTRING_LENGTH && compact.includes(blocked)),
  );
};

/** Max characters (code points, as Postgres counts them). */
export const MAX_NAME_LENGTH = 15;

/** Trims and collapses whitespace; returns an error message or the name. */
export const cleanName = (
  raw: string,
): { ok: true; name: string } | { ok: false; reason: string } => {
  const name = raw.replace(/\s+/g, ' ').trim();
  if (!name) return { ok: false, reason: 'Name cannot be empty' };
  if ([...name].length > MAX_NAME_LENGTH) {
    return {
      ok: false,
      reason: `Name can be at most ${MAX_NAME_LENGTH} characters`,
    };
  }
  // Control characters and text-direction overrides.
  if (/[\p{Cc}\u202A-\u202E\u2066-\u2069]/u.test(name)) {
    return { ok: false, reason: 'Name contains invalid characters' };
  }
  if (!isNameAllowed(name)) {
    return { ok: false, reason: 'Please choose a friendlier name 🙂' };
  }
  return { ok: true, name };
};
