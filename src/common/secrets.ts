import { timingSafeEqual } from 'crypto';

/** Constant-time comparison of a request header with a configured secret. */
export const matchesSecret = (given: string | undefined, expected: string) => {
  const a = Buffer.from(given ?? '');
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
};
