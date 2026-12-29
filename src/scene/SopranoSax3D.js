import * as THREE from 'three';
import { Saxophone3D, hoop } from './Saxophone3D.js';

export class SopranoSax3D extends Saxophone3D {
  constructor(scene, finish = 'gold') {
    super(scene, finish, {
      id: 'sopranoSax', transpose: 2, scale: 0.94, elevation: 1.34,
      tilt: -0.29, yaw: -1.03, roll: -0.06,
      bellLength: 0.20, rim: 0.084, bend: 0, travel: 0.23,
      neck: [[0, 0.354, 0], [0, 0.405, 0], [0, 0.455, -0.008]]
    });
  }

  _buildBell(sax, bodyHeight) {
    const bell = new THREE.Group();
    bell.position.y = -bodyHeight / 2;
    bell.rotation.x = Math.PI;
    sax.add(bell);
    this._bellShell(bell, 0.042);
    hoop(bell, 0.043, 0.003, 0, this.brassMaterial);
    hoop(bell, 0.044, 0.0013, 0.011, this.nickelRodsMaterial);
    this._bellPad(bell, { id: 'lowB', x: 0.056, y: 0.042, z: 0, radius: 0.014 });
    this._bellPad(bell, { id: 'lowBb', x: 0.061, y: 0.096, z: 0, radius: 0.016 });
    for (const side of [-1, 1]) {
      const guard = new THREE.CatmullRomCurve3([
        [0.041, 0.012, 0], [0.067, 0.042, side * 0.016], [0.068, 0.068, side * 0.008],
        [0.072, 0.096, side * 0.018], [0.054, 0.135, 0]
      ].map(p => new THREE.Vector3(...p)));
      bell.add(new THREE.Mesh(new THREE.TubeGeometry(guard, 24, 0.0023, 10), this.brassMaterial));
    }
  }
}
