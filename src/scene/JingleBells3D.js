import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { JinglePercussion } from './JinglePercussion.js';

export class JingleBells3D extends JinglePercussion {
  constructor(scene) {
    super(scene, 1.08, 0.128);
  }

  // MIDI 83: open leather-covered bow with a turned handle and slotted bells.
  buildBody() {
    const root = this.tambourineModel;
    const radius = this.radius;
    const end = radius / Math.SQRT2;
    const brass = new THREE.MeshStandardMaterial({ color: 0xffc958, roughness: 0.24, metalness: 0.68 });
    const leather = new THREE.MeshStandardMaterial({ color: 0x9c251b, roughness: 0.56 });
    const wood = new THREE.MeshStandardMaterial({ color: 0xaa592d, roughness: 0.38 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x231006, roughness: 0.8 });
    const bow = new THREE.Mesh(
      new THREE.TorusGeometry(radius, 0.012, 10, 48, Math.PI * 1.5)
        .rotateZ(-Math.PI / 4).rotateX(-Math.PI / 2),
      leather
    );
    const grip = [
      [0.016, -end], [0.017, -0.075], [0.014, -0.065], [0.016, -0.045], [0.018, 0],
      [0.016, 0.045], [0.014, 0.065], [0.017, 0.075], [0.016, end]
    ].map(([r, y]) => new THREE.Vector2(r, y));
    const handle = new THREE.Mesh(new THREE.LatheGeometry(grip, 20), wood);
    handle.rotation.z = Math.PI / 2;
    handle.position.z = end;
    bow.castShadow = handle.castShadow = true;
    root.add(bow, handle);

    const mounts = [-end, end].map(x => new THREE.CylinderGeometry(0.019, 0.019, 0.016, 20)
      .rotateZ(Math.PI / 2).translate(x, 0, end));
    const shells = [];
    const slots = [];
    const r = 0.027;
    for (let i = 0; i < 9; i++) {
      const angle = (i - 1) * Math.PI / 6;
      const place = geometry => geometry.translate(radius, 0, 0).rotateY(angle);
      mounts.push(place(new THREE.CylinderGeometry(0.005, 0.006, 0.017, 10).translate(0, 0.012, 0)));
      shells.push(
        place(new THREE.SphereGeometry(r, 24, 16)),
        place(new THREE.TorusGeometry(r, 0.0015, 6, 24).rotateX(Math.PI / 2))
      );
      // Follow the curved face with a dark slit terminating in round vents.
      slots.push(place(new THREE.TorusGeometry(r, 0.0013, 6, 16, 1.8).rotateZ(Math.PI / 2 - 0.9)));
      for (const side of [-1, 1]) {
        slots.push(place(new THREE.CircleGeometry(0.004, 12)
          .rotateX(-Math.PI / 2).translate(0, r + 0.0002, 0).rotateZ(side * 0.9)));
      }
    }

    // Batch the row so the bells stay visible even at the stage's lowest detail.
    const row = new THREE.Group();
    const bells = new THREE.Mesh(mergeGeometries(shells), brass);
    bells.castShadow = true;
    row.add(bells, new THREE.Mesh(mergeGeometries(slots), dark));
    row.position.y = 0.038;
    root.add(new THREE.Mesh(mergeGeometries(mounts), brass), row);
    this.jingles.push({ mesh: row, baseY: row.position.y, rotationScale: 0.08 });
  }
}
