import { cleanName, isNameAllowed } from './name-filter';

describe('isNameAllowed', () => {
  it.each([
    'Eden',
    'Yoad',
    'Matt',
    'Eden 👗',
    'Eden🦄🐇🧜🏻‍♀️',
    'עדן',
    'יועד',
    'Markus',
    'Kuskus',
    'Zuzana',
    'Picasso',
    'Zain',
    'Ondřej',
    'Anička',
    'Scunthorpe',
    'Cassandra',
  ])('allows %s', (name) => {
    expect(isNameAllowed(name)).toBe(true);
  });

  it.each([
    // English, including obfuscations
    'fuck',
    'FuCk you',
    'fuuuuck',
    'sh1t',
    'b1tch',
    'f.u.c.k',
    // Czech
    'kurva',
    'KURVAAA',
    'k u r v a',
    'píča',
    'čurák',
    'ty kokote',
    'zmrd',
    // Hebrew
    'זונה',
    'בן זונה',
    'בןזונה',
    'שַׁרְמוּטָה',
    'כוס',
    'מניאק',
    'zona',
    'sharmuta',
    // Other
    'hitler',
    'Hitler123',
  ])('blocks %s', (name) => {
    expect(isNameAllowed(name)).toBe(false);
  });
});

describe('cleanName', () => {
  it('trims and collapses whitespace', () => {
    expect(cleanName('  Eden   B  ')).toEqual({ ok: true, name: 'Eden B' });
  });

  it('counts emoji as single characters, like the database', () => {
    expect(cleanName('🦄'.repeat(15))).toMatchObject({ ok: true });
    expect(cleanName('🦄'.repeat(16))).toMatchObject({ ok: false });
  });

  it('rejects empty names, control characters and rude words', () => {
    expect(cleanName('   ')).toMatchObject({ ok: false });
    expect(cleanName('Eden\u0000')).toMatchObject({ ok: false });
    expect(cleanName('\u202Eneded')).toMatchObject({ ok: false });
    expect(cleanName('kurva')).toEqual({
      ok: false,
      reason: 'Please choose a friendlier name 🙂',
    });
  });
});
