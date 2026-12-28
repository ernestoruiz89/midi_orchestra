import * as THREE from 'three';
import gsap from 'gsap';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Tambourine3D: Professional Concert Studio Tambourine
 * - Steam-bent multi-ply maple hoop with carved ergonomic grip
 * - Dual row of 8 pairs of hammered chrome jingles (zils) on steel pins
 * - Natural translucent calfskin head with low-profile chrome counterhoop
 * - Floating beside the drum kit (hi-hat / left wing)
 * - Dynamic physical strike/shake animation, jingle oscillation, and sparkle bursts
 */
export class Tambourine3D {
  constructor(scene, { jingleBells = false } = {}) {
    this.scene = scene;
    this.group = new THREE.Group();

    // Floating left wing alongside drum kit
    this.group.position.set(-1.15, 1.08, 0.10);
    this.group.rotation.set(jingleBells ? 1.08 : 0.88, 0.22, -0.18);

    this.radius = jingleBells ? 0.128 : 0.16;
    this.tambourineModel = new THREE.Group();
    this.group.add(this.tambourineModel);
    this.jingles = [];
    this.sparkleParticles = [];

    if (jingleBells) {
      this._buildJingleBells();
    } else {
      this._buildMaterials();
      this._buildTambourine();
    }
    this._buildParticles();

    this.scene.add(this.group);
  }

  _buildMaterials() {
    // 1. Steam-bent polished blonde maple hardwood
    this.woodMaterial = new THREE.MeshPhysicalMaterial({
      color: 0xb36534,
      roughness: 0.26,
      metalness: 0.04,
      clearcoat: 0.70,
      clearcoatRoughness: 0.08
    });

    // 2. Mirror-polished hammered chrome jingles (zils)
    this.jingleMaterial = new THREE.MeshPhysicalMaterial({
      color: 0xf0f4f8,
      roughness: 0.26,
      metalness: 0.64,
      side: THREE.DoubleSide,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02
    });

    // 3. Steel pins & tension hardware
    this.steelMaterial = new THREE.MeshStandardMaterial({
      color: 0xd0d4dc,
      roughness: 0.20,
      metalness: 0.90
    });

    // 4. Natural translucent calfskin head
    this.headMaterial = new THREE.MeshPhysicalMaterial({
      color: 0xf4eee4,
      roughness: 0.45,
      metalness: 0.02,
      transmission: 0.35,
      opacity: 0.92,
      transparent: true
    });
  }

  _buildTambourine() {
    const root = this.tambourineModel;
    const radius = this.radius;
    const hoopHeight = 0.062;
    const hoopThickness = 0.009;
    const jingleSlots = 8;
    const step = Math.PI * 2 / (jingleSlots + 1);
    const angles = Array.from({ length: jingleSlots }, (_, i) => Math.PI / 2 + (i + 1) * step);

    // The rim has a real opening for each pair of discs. Join the rigid
    // segments in one mesh, leaving the discs free to move on their pins.
    const slotHeight = 0.036;
    const halfSlot = 0.20;
    const arc = (start, end, height, y) => {
      const shape = new THREE.Shape();
      shape.absarc(0, 0, radius, start, end, false);
      shape.absarc(0, 0, radius - hoopThickness, end, start, true);
      shape.closePath();
      return new THREE.ExtrudeGeometry(shape, {
        depth: height, bevelEnabled: false, curveSegments: Math.ceil((end - start) * 5)
      }).rotateX(-Math.PI / 2).translate(0, y, 0);
    };
    const rail = (hoopHeight - slotHeight) / 2;
    const frame = [
      arc(0, Math.PI * 2, rail, -hoopHeight / 2),
      arc(0, Math.PI * 2, rail, slotHeight / 2)
    ];
    for (const [i, angle] of angles.entries()) {
      const next = angles[i + 1] ?? angles[0] + Math.PI * 2;
      frame.push(arc(angle + halfSlot, next - halfSlot, slotHeight, -slotHeight / 2));
    }
    const hoop = new THREE.Mesh(mergeGeometries(frame), this.woodMaterial);
    hoop.castShadow = hoop.receiveShadow = true;
    root.add(hoop);

    // B. Natural calfskin head over top
    const headGeom = new THREE.CircleGeometry(radius - 0.002, 36);
    const head = new THREE.Mesh(headGeom, this.headMaterial);
    this.head = head;
    this.headCenter = new THREE.Vector3();
    head.rotation.x = -Math.PI / 2;
    head.position.y = hoopHeight / 2;
    head.receiveShadow = true;
    root.add(head);

    // Head counterhoop rim (chrome band)
    const rimGeom = new THREE.TorusGeometry(radius + 0.002, 0.0035, 8, 48);
    const rim = new THREE.Mesh(rimGeom, this.steelMaterial);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = hoopHeight / 2;
    rim.castShadow = true;
    root.add(rim);

    // C. 8 Jingles Slots around perimeter (leaving grip area at bottom/rear)
    const pinGeom = new THREE.CylinderGeometry(0.0018, 0.0018, slotHeight, 8);
    const zilGeom = new THREE.LatheGeometry([
      new THREE.Vector2(0.002, 0.0035), new THREE.Vector2(0.009, 0.0035),
      new THREE.Vector2(0.015, 0), new THREE.Vector2(0.025, -0.001),
      new THREE.Vector2(0.026, 0)
    ], 24);

    for (const angle of angles) {
      const slotGroup = new THREE.Group();
      slotGroup.rotation.y = angle;

      // Vertical steel pin
      const pin = new THREE.Mesh(pinGeom, this.steelMaterial);
      pin.position.set(radius - hoopThickness / 2, 0, 0);
      slotGroup.add(pin);

      // Pair of jingles (top and bottom zil)
      [-0.005, 0.005].forEach(yOff => {
        const zil = new THREE.Mesh(zilGeom, this.jingleMaterial);
        zil.scale.y = Math.sign(yOff);
        zil.position.set(radius - hoopThickness / 2, yOff, 0);
        zil.castShadow = true;
        slotGroup.add(zil);
        this.jingles.push({ mesh: zil, baseY: yOff, baseRot: 0 });
      });

      root.add(slotGroup);
    }

    // D. Ergonomic carved hand grip section at the open arc
    const gripRadius = radius - hoopThickness / 2;
    const gripGeom = new THREE.CylinderGeometry(0.012, 0.012, 0.065, 12);
    const grip = new THREE.Mesh(gripGeom, this.woodMaterial);
    grip.rotation.z = Math.PI / 2;
    grip.position.set(0, -0.005, -gripRadius);
    root.add(grip);
  }

  // MIDI 83: open leather-covered bow with a turned handle and slotted bells.
  _buildJingleBells() {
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

  _buildParticles() {
    const pCount = 14;
    const pGeom = new THREE.SphereGeometry(0.004, 6, 6);
    const pMat = new THREE.MeshBasicMaterial({
      color: 0xfff2aa,
      transparent: true,
      opacity: 0
    });

    for (let i = 0; i < pCount; i++) {
      const p = new THREE.Mesh(pGeom, pMat.clone());
      p.visible = false;
      this.group.add(p);
      this.sparkleParticles.push({
        mesh: p,
        vel: new THREE.Vector3()
      });
    }
  }

  onNoteOn(midiPitch = 54, velocity = 0.8) {
    const vel = Math.max(0.2, Math.min(1.0, velocity));

    if (this.tambourineModel) {
      gsap.killTweensOf(this.tambourineModel.position);
      gsap.killTweensOf(this.tambourineModel.rotation);

      // Dynamic strike tilt & wrist shake
      const shakeAngle = 0.28 * vel;
      const strikeDip = 0.035 * vel;

      gsap.timeline()
        .to(this.tambourineModel.position, {
          y: -strikeDip,
          z: -strikeDip * 0.5,
          duration: 0.045,
          ease: 'power4.in'
        })
        .to(this.tambourineModel.rotation, {
          x: -shakeAngle * 0.8,
          z: shakeAngle,
          duration: 0.045,
          ease: 'power4.in'
        }, '<')
        .to(this.tambourineModel.position, {
          y: strikeDip * 0.7,
          z: strikeDip * 0.3,
          duration: 0.09,
          ease: 'power2.out'
        })
        .to(this.tambourineModel.rotation, {
          x: shakeAngle * 0.5,
          z: -shakeAngle * 0.6,
          duration: 0.09,
          ease: 'power2.out'
        }, '<')
        .to(this.tambourineModel.position, {
          y: 0,
          z: 0,
          duration: 0.22,
          ease: 'elastic.out(1.2, 0.4)'
        })
        .to(this.tambourineModel.rotation, {
          x: 0,
          z: 0,
          duration: 0.22,
          ease: 'elastic.out(1.2, 0.4)'
        }, '<');
    }

    // Jingles rattle animation
    this.jingles.forEach((j, idx) => {
      gsap.killTweensOf(j.mesh.position);
      gsap.killTweensOf(j.mesh.rotation);

      const offset = (Math.random() - 0.5) * 0.005 * vel;
      const rot = (Math.random() - 0.5) * 0.45 * vel * (j.rotationScale ?? 1);

      gsap.to(j.mesh.position, {
        y: j.baseY + offset,
        duration: 0.06,
        yoyo: true,
        repeat: 3,
        ease: 'power1.inOut'
      });
      gsap.to(j.mesh.rotation, {
        x: rot,
        y: rot,
        duration: 0.06,
        yoyo: true,
        repeat: 3,
        ease: 'power1.inOut'
      });
    });

    // Trigger bright sparkle burst from jingles
    this._triggerSparkles(vel);
  }

  updateDetail(camera, height, focused) {
    if (!this.head) return;
    // Three renders the entire opaque scene a second time for transmission.
    // For a small, zero-thickness drumhead, composite the transmitted light
    // directly over the stage. Keep full optical transmission in close-ups.
    this.headCenter.setFromMatrixPosition(this.head.matrixWorld);
    const distance = Math.max(0.01, camera.position.distanceTo(this.headCenter));
    const pixels = this.head.geometry.parameters.radius * height /
      (distance * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    const optical = this.headMaterial.transmission > 0;
    const close = focused || pixels > (optical ? 64 : 80);
    if (close === optical) return;
    this.headMaterial.transmission = close ? 0.35 : 0;
    this.headMaterial.opacity = close ? 0.92 : 0.92 * (1 - 0.35);
  }

  onNoteOff() {
    // Staccato auxiliary instrument
  }

  _triggerSparkles(vel) {
    this.sparkleParticles.forEach((p, idx) => {
      const angle = (idx / this.sparkleParticles.length) * Math.PI * 2 + Math.random() * 0.3;
      const r = this.radius + Math.random() * 0.04;
      p.mesh.position.set(
        Math.cos(angle) * r,
        (Math.random() - 0.5) * 0.03,
        Math.sin(angle) * r
      );
      p.mesh.material.opacity = 0.85 * vel;
      p.mesh.visible = true;

      p.vel.set(
        Math.cos(angle) * (0.04 + Math.random() * 0.06),
        0.04 + Math.random() * 0.06,
        Math.sin(angle) * (0.04 + Math.random() * 0.06)
      );

      gsap.killTweensOf(p.mesh.material);
      gsap.to(p.mesh.material, {
        opacity: 0,
        duration: 0.35 + Math.random() * 0.15,
        ease: 'power2.out',
        onComplete: () => {
          p.mesh.visible = false;
        }
      });
    });
  }

  update(delta) {
    this.sparkleParticles.forEach(p => {
      if (p.mesh.visible) {
        p.mesh.position.addScaledVector(p.vel, delta * 2.0);
      }
    });
  }
}
