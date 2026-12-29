import { BowedStringGroup } from './BowedStringGroup.js';

// Keep the string section's proportions, finishes and full bow travel.
// A solo has one floating player and no section backdrop or risers.
export class Violin3D extends BowedStringGroup {
  constructor(scene, second = false) {
    const place = second
      ? ['violin', 0, 0, 0, -0.14, 0.30, 0xfdb383]
      : ['violin', 0, 0, 0, 0.14, -0.30, 0xffd396];
    super(scene, 'violin', [place]);
  }
}

export class Viola3D extends BowedStringGroup {
  constructor(scene) {
    super(scene, 'viola', [['viola', 0, 0, 0, -0.15, 0.32, 0xffcb9b]]);
  }
}
