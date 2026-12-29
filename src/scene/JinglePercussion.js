import * as THREE from 'three';
import gsap from 'gsap';

export class JinglePercussion {
  constructor(scene, tilt, radius) {
    this.scene = scene;
    this.group = new THREE.Group();

    // Floating left wing alongside drum kit
    this.group.position.set(-1.15, 1.08, 0.10);
    this.group.rotation.set(tilt, 0.22, -0.18);

    this.radius = radius;
    this.tambourineModel = new THREE.Group();
    this.group.add(this.tambourineModel);
    this.jingles = [];
    this.sparkleParticles = [];

    this.buildBody();
    this._buildParticles();

    this.scene.add(this.group);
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
