import { buildRecorder, recorderFingering } from './RecorderModel.js';
import { Woodwind3D, reedWave } from './Woodwind3D.js';

export class Recorder3D extends Woodwind3D {
  constructor(scene) {
    super(scene, 'recorder', {
      build: buildRecorder, chart: recorderFingering, intake: { distance: 0.049, count: 8 },
      wave: { ...reedWave(0.017), thickness: 0.00117, travel: -0.057 }
    });
  }
}
