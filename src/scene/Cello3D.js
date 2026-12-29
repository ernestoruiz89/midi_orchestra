import { BowedStringGroup } from './BowedStringGroup.js';

export class Cello3D extends BowedStringGroup {
  constructor(scene, second = false) {
    const place = second
      ? ['cello', 0, 0, 0, -0.22, 0.055, 0xffdfad]
      : ['cello', 0, 0, 0, 0.22, -0.055, 0xffc893];
    super(scene, 'cello', [place]);
  }
}
