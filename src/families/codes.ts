import { createHash, randomBytes, randomInt } from 'crypto';

// Easy to read aloud and type on a phone.
const WORDS = (
  'apple bear berry bird bloom brave breeze bubble bunny butter candy cherry ' +
  'cloud clover cocoa comet cookie coral cosmo cozy daisy dolphin dream ' +
  'dragon ember fairy feather fern fluffy forest frost galaxy giggle ginger ' +
  'glitter happy harbor hazel honey jelly jolly kitten koala lemon lily ' +
  'lucky magic maple meadow melon mermaid minty misty moon muffin nectar ' +
  'ocean olive otter owl panda peach pearl pebble pepper pickle pine ' +
  'pixie planet plum pony poppy puddle pumpkin puppy quartz rabbit rain ' +
  'rainbow river robin rocket rose ruby sandy shell silver sky snow ' +
  'sparkle spring star sugar sunny sunset swan teddy tiger toffee tulip ' +
  'turtle unicorn velvet violet waffle whale willow wish wonder zebra'
).split(' ');

/** A viewing code like "honey-otter-rainbow-42" (~29 bits). */
export const generateViewCode = () => {
  const words = Array.from({ length: 3 }, () => WORDS[randomInt(WORDS.length)]);
  return `${words.join('-')}-${randomInt(10, 100)}`;
};

/** A photo-manager code: 20 random letters and digits. */
export const generateAdminCode = () => {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  return Array.from(randomBytes(20), (b) => alphabet[b % alphabet.length]).join(
    '',
  );
};

/** Codes are stored hashed and matched without caring about case or spaces. */
export const hashCode = (code: string) =>
  createHash('sha256').update(code.trim().toLowerCase()).digest('hex');
