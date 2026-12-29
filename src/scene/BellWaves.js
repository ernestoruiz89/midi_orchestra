import * as THREE from 'three';

// Pooled, local to the mouth of the bell. The axis is that of the bore
// before the player's pose or the tilt of the instrument is applied.
export class BellWaves {
  constructor(bell, wave, horizontal = false) {
    this.wave = wave;
    this.waveAxis = horizontal ? 'x' : 'y';
    // A tubular wave stays visible even when a bell points almost across the screen.
    const tubular = horizontal || wave.tubular;
    const geometry = tubular
      ? new THREE.TorusGeometry(wave.radius, wave.thickness, 8, 48)
      : new THREE.RingGeometry(wave.radius - wave.thickness, wave.radius, 48);
    if (horizontal) geometry.rotateY(Math.PI / 2);
    else geometry.rotateX(-Math.PI / 2);
    this.rings = Array.from({ length: 4 }, () => {
      const ring = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
        color: wave.color, transparent: true, opacity: 0, depthWrite: false,
        side: tubular ? THREE.FrontSide : THREE.DoubleSide
      }));
      ring.visible = false;
      bell.add(ring);
      return ring;
    });
  }

  emit(velocity) {
    const ring = this.rings.find(r => !r.visible);
    if (!ring) return;
    ring.visible = true;
    ring.userData.age = 0;
    ring.userData.strength = 0.85 * velocity;
    ring.material.opacity = ring.userData.strength;
  }

  reset() {
    for (const ring of this.rings) this._hideWave(ring);
  }

  _hideWave(ring) {
    ring.visible = false;
    ring.material.opacity = 0;
    ring.position.set(0, 0, 0);
    ring.scale.setScalar(1);
  }

  update(dt) {
    for (const ring of this.rings) {
      if (!ring.visible) continue;
      ring.userData.age += dt;
      const t = ring.userData.age / this.wave.duration;
      if (t >= 1) {
        this._hideWave(ring);
        continue;
      }
      ring.position[this.waveAxis] = this.wave.travel * t;
      ring.scale.setScalar(1 + this.wave.growth * t);
      ring.material.opacity = ring.userData.strength * (1 - t) ** 2;
    }
  }
}
