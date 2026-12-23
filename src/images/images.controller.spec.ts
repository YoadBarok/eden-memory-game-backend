import { ImagesController } from './images.controller';

describe('ImagesController', () => {
  it('returns enough distinct images for a 6x6 board', () => {
    const images = new ImagesController().findAll();
    expect(new Set(images).size).toBeGreaterThanOrEqual(18);
  });
});
