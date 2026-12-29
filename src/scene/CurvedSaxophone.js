import * as THREE from 'three';
import { Saxophone3D, hoop } from './Saxophone3D.js';

/**
 * Custom continuous C1 curve for the Saxophone U-bow (Codo).
 * Generates a straight vertical segment inside the body tube,
 * a mathematically perfect 180-degree circular arc with uniform radius,
 * and a straight vertical segment ascending into the bell tube.
 */
class SaxBowCurve extends THREE.Curve {
  constructor(yJoint = -0.33, zBody = 0.0, zBell = 0.176, extension = 0.035) {
    super();
    this.yJoint = yJoint;
    this.zBody = zBody;
    this.zBell = zBell;
    this.radius = (zBell - zBody) / 2; // 0.088m uniform bend radius
    this.zCenter = (zBody + zBell) / 2; // 0.088m
    this.ext = extension;
    this.l1 = this.ext;
    this.l2 = Math.PI * this.radius;
    this.l3 = this.ext;
    this.total = this.l1 + this.l2 + this.l3;
  }

  getPoint(t, optionalTarget = new THREE.Vector3()) {
    const s = t * this.total;
    if (s < this.l1) {
      // Straight vertical descent inside body cylinder (guarantees (0, -1, 0) tangent at joint)
      const fraction = s / this.l1;
      const y = (this.yJoint + this.ext) - fraction * this.ext;
      return optionalTarget.set(0, y, this.zBody);
    } else if (s < this.l1 + this.l2) {
      // Perfectly circular 180° U-arc (no pinch, no kinks, uniform curvature)
      const theta = ((s - this.l1) / this.l2) * Math.PI;
      const y = this.yJoint - this.radius * Math.sin(theta);
      const z = this.zCenter - this.radius * Math.cos(theta);
      return optionalTarget.set(0, y, z);
    } else {
      // Straight vertical ascent inside bell cylinder (guarantees (0, 1, 0) tangent at joint)
      const fraction = (s - this.l1 - this.l2) / this.l3;
      const y = this.yJoint + fraction * this.ext;
      return optionalTarget.set(0, y, this.zBell);
    }
  }
}

export class CurvedSaxophone extends Saxophone3D {
  _buildBell(sax, bodyHeight) {
    // ==========================================
    // 3. CIRCULAR BOW
    // ==========================================
    // Mathematical 180° circular bend with uniform R=0.088m, perfectly tangential (0,-1,0) at body
    // and (0,1,0) at bell, with seamless vertical extensions inside both cylinders.
    const bowZ_end = 0.176;
    const bowCurve = new SaxBowCurve(-bodyHeight / 2, 0.0, bowZ_end, 0.035);

    const bowTubularSegments = 48;
    const bowRadialSegments = 32;
    const bowBaseRadius = 0.042;
    const bowGeometry = new THREE.TubeGeometry(bowCurve, bowTubularSegments, bowBaseRadius, bowRadialSegments, false);
    const bowPos = bowGeometry.attributes.position;
    const bCenter = new THREE.Vector3();
    const bVert = new THREE.Vector3();

    for (let ring = 0; ring <= bowTubularSegments; ring++) {
      const t = ring / bowTubularSegments;
      bowCurve.getPointAt(t, bCenter);
      // Smooth continuous cone expansion from body (0.042) to bell (0.045)
      const taper = THREE.MathUtils.lerp(1.0, 1.072, t);
      for (let side = 0; side <= bowRadialSegments; side++) {
        const idx = ring * (bowRadialSegments + 1) + side;
        bVert.fromBufferAttribute(bowPos, idx).sub(bCenter).multiplyScalar(taper).add(bCenter);
        bowPos.setXYZ(idx, bVert.x, bVert.y, bVert.z);
      }
    }
    bowGeometry.computeVertexNormals();

    const bowMesh = new THREE.Mesh(bowGeometry, this.brassMaterial);
    bowMesh.castShadow = true;
    bowMesh.receiveShadow = true;
    sax.add(bowMesh);

    // --- Body-to-Bow Joining Ferrule (Clamping Collar) ---
    // Wraps cleanly over the joint plane (y = -0.33, z = 0) with zero gap
    const bodyBowFerrule = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0442, 0.0442, 0.024, 32),
      this.brassMaterial
    );
    bodyBowFerrule.position.set(0, -bodyHeight / 2, 0);
    sax.add(bodyBowFerrule);

    const bodyBowBead = new THREE.Mesh(
      new THREE.TorusGeometry(0.0448, 0.0022, 10, 32).rotateX(Math.PI / 2),
      this.brassMaterial
    );
    bodyBowBead.position.set(0, -bodyHeight / 2, 0);
    sax.add(bodyBowBead);

    // Clamping lug on the side
    const bodyBowLug = new THREE.Mesh(
      new THREE.BoxGeometry(0.008, 0.016, 0.006),
      this.brassMaterial
    );
    bodyBowLug.position.set(0.045, -bodyHeight / 2, 0);
    sax.add(bodyBowLug);

    // --- Polished Gold Brass Protective Bow Skid Guard ---
    // Beautiful curved brass strip following the bottom outer arc of the U-bow
    const skidPoints = [];
    const skidR = 0.088 + bowBaseRadius + 0.002; // R = 0.132m
    for (let k = 0; k <= 16; k++) {
      const theta = 0.40 + (k / 16) * (Math.PI - 0.80);
      const sy = -bodyHeight / 2 - skidR * Math.sin(theta);
      const sz = 0.088 - skidR * Math.cos(theta);
      skidPoints.push(new THREE.Vector3(0, sy, sz));
    }
    const bowSkidCurve = new THREE.CatmullRomCurve3(skidPoints);
    const bowSkid = new THREE.Mesh(
      new THREE.TubeGeometry(bowSkidCurve, 20, 0.0038, 12, false),
      this.brassMaterial
    );
    sax.add(bowSkid);

    // Skid guard solder mounting tabs
    [0.55, Math.PI - 0.55].forEach(theta => {
      const tabY = -bodyHeight / 2 - skidR * Math.sin(theta) + 0.002;
      const tabZ = 0.088 - skidR * Math.cos(theta);
      const tab = new THREE.Mesh(
        new THREE.CylinderGeometry(0.003, 0.003, 0.008, 10).rotateZ(Math.PI / 2),
        this.brassMaterial
      );
      tab.position.set(0, tabY, tabZ);
      sax.add(tab);
    });

    // ==========================================
    // 4. FLARED BELL WITH ENGRAVING, KEY GUARD & LOW KEYS
    // ==========================================
    const bellGroup = new THREE.Group();
    // Centered at bow-to-bell junction plane
    bellGroup.position.set(0, -bodyHeight / 2, bowZ_end);
    // Forward tilt (~6.5°) for acoustic projection
    bellGroup.rotation.x = 0.11;

    // --- Bow-to-Bell Joining Ferrule (Decorative Clamping Collar) ---
    const bowBellFerrule = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0482, 0.0482, 0.024, 32),
      this.brassMaterial
    );
    bowBellFerrule.position.set(0, 0.008, 0);
    bellGroup.add(bowBellFerrule);

    const bowBellBead = new THREE.Mesh(
      new THREE.TorusGeometry(0.0488, 0.0022, 10, 32).rotateX(Math.PI / 2),
      this.brassMaterial
    );
    bowBellBead.position.set(0, 0.008, 0);
    bellGroup.add(bowBellBead);

    this._bellShell(bellGroup, 0.046);
    for (const dy of [-1, 1]) {
      hoop(bellGroup, 0.0482, 0.0014, 0.008 + dy * 0.011, this.nickelRodsMaterial);
      hoop(sax, 0.0446, 0.0015, -bodyHeight / 2 + dy * 0.010, this.nickelRodsMaterial);
    }

    // Open circular brace, soldered between the body and the bell.
    const brace = new THREE.Mesh(new THREE.TorusGeometry(0.041, 0.004, 10, 40), this.brassMaterial);
    brace.rotation.y = Math.PI / 2;
    brace.position.set(0, -0.094, 0.125);
    sax.add(brace);
    for (const z of [0.062, 0.176]) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, z < 0.1 ? 0.06 : 0.028, 16).rotateX(Math.PI / 2), this.nickelRodsMaterial);
      bar.position.set(0, -0.094, z);
      sax.add(bar);
    }

    const lowA = this.design.lowA;
    const bellKeys = [
      { id: lowA ? 'lowA' : 'lowBb', x: 0.057, y: 0.09, z: 0.012, radius: 0.019 },
      { id: lowA ? 'lowBb' : 'lowB', x: 0.061, y: 0.16, z: 0.015, radius: 0.017 }
    ];
    if (lowA) bellKeys.push({ id: 'lowB', x: 0.063, y: 0.23, z: 0.014, radius: 0.016 });
    for (const key of bellKeys) this._bellPad(bellGroup, key);

    // Raised guards leave clearance for the low keys and their leather pads.
    const keyGuard = new THREE.Group();
    for (const side of [-1, 1]) {
      const points = [[0.048, 0.035, 0.014], [0.072, 0.060, 0.014 + side * 0.016]];
      for (const { y } of bellKeys) {
        points.push([0.076, y, 0.014 + side * 0.022], [0.076, y + 0.035, 0.014 + side * 0.009]);
      }
      points.push([0.054, bellKeys.at(-1).y + 0.05, 0.014]);
      const spine = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
      keyGuard.add(new THREE.Mesh(new THREE.TubeGeometry(spine, 36, 0.0026, 10), this.brassMaterial));
    }
    for (const { y } of bellKeys) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.0026, 0.0026, 0.044, 12).rotateX(Math.PI / 2), this.nickelRodsMaterial);
      bar.position.set(0.075, y, 0.014);
      keyGuard.add(bar);
    }

    // One support between each pair of cups and at both ends.
    for (let i = 0; i <= bellKeys.length; i++) {
      const sy = 0.05 + 0.07 * i;
      const strut = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0018, 0.0018, 0.024, 8).rotateZ(Math.PI / 2),
        this.brassMaterial
      );
      strut.position.set(0.062, sy, 0.014);
      keyGuard.add(strut);

      const foot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.004, 0.004, 0.003, 12).rotateZ(Math.PI / 2),
        this.brassMaterial
      );
      foot.position.set(0.050, sy, 0.014);
      keyGuard.add(foot);
    }

    // Emerald Green Felt Adjustment Bumpers
    bellKeys.forEach(({ y: by }) => {
      const feltBumper = new THREE.Mesh(
        new THREE.CylinderGeometry(0.005, 0.005, 0.006, 12).rotateZ(Math.PI / 2),
        this.feltGreenMaterial
      );
      feltBumper.position.set(0.070, by, 0.014);
      keyGuard.add(feltBumper);
    });
    bellGroup.add(keyGuard);

    sax.add(bellGroup);
  }
}
