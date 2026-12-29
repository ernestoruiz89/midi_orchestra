import * as THREE from 'three';
import { CurvedSaxophone } from './CurvedSaxophone.js';
import { hoop } from './Saxophone3D.js';

export class BaritoneSax3D extends CurvedSaxophone {
  constructor(scene, finish = 'gold') {
    super(scene, finish, {
      id: 'baritoneSax', transpose: 21, lowA: true, scale: 1.72, elevation: 1.30,
      tilt: -0.15, yaw: -1.13, roll: -0.038,
      bellLength: 0.515, rim: 0.14, bend: 0.48, travel: 0.48,
      // The return leg passes beside the vertical tube on its way to the reed.
      neck: [
        [0, 0.354, 0], [0, 0.514, 0], [0, 0.579, 0.076], [0.004, 0.514, 0.147],
        [0.014, 0.387, 0.151], [0.048, 0.337, 0.107], [0.057, 0.357, 0.040],
        [0.054, 0.434, -0.053], [0.009, 0.452, -0.141], [0, 0.450, -0.220]
      ]
    });
  }

  _buildNeck(sax) {
    super._buildNeck(sax);
    const brace = new THREE.Mesh(new THREE.TorusGeometry(0.049, 0.0038, 10, 36), this.brassMaterial);
    brace.rotation.y = Math.PI / 2;
    brace.position.set(0.005, 0.445, 0.074);
    sax.add(brace);
    for (const [x, z] of [[0, 0.018], [0.009, 0.13]]) {
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.03, 12), this.nickelRodsMaterial);
      foot.rotation.x = Math.PI / 2;
      foot.position.set(x, 0.445, z);
      sax.add(foot);
    }
    for (const y of [0.38, 0.49]) {
      hoop(sax, 0.019, 0.0023, y, this.nickelRodsMaterial);
    }
  }
}
