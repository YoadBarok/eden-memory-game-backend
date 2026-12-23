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
 * Also catches words split up with spaces or dots ("f.u.c.k", "s h i t").
 * Accents are removed first so "fúck" is caught too.
 */
const joinedUp = (name: string) =>
  name
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, '');

/** English profanity check. */
export const isNameAllowed = (name: string) =>
  !englishMatcher.hasMatch(name) && !englishMatcher.hasMatch(joinedUp(name));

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
