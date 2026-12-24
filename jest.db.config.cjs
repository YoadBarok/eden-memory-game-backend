/**
 * Database tests (`npm run test:db`). They run as ES modules, because
 * Prisma 8 ships only as ES modules and the regular CommonJS test setup
 * can't load it.
 */
module.exports = {
  rootDir: 'src',
  testRegex: 'db-spec[.]ts$',
  testEnvironment: 'node',
  extensionsToTreatAsEsm: ['.ts'],
  transform: { '^.+\\.ts$': ['ts-jest', { useESM: true }] },
};
