import * as THREE from 'three';
import { BellWaves } from './BellWaves.js';
import { polished } from './PolishedMetal.js';
import { mergeStaticMeshes } from './StaticMeshes.js';
import { OrchestralSection } from './OrchestralSection.js';
import { AirIntakeEffect } from './AirIntakeEffect.js';

const X_AXIS = new THREE.Vector3(1, 0, 0);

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

// Floating concert alto with independent hinges, reed and bell effects.
export class Saxophone3D extends OrchestralSection {
  constructor(scene, finish = 'gold') {
    super('sax', () => [0], pitch => this._getFingering(pitch));
    this.group = new THREE.Group();
    this.group.name = 'sax';
    this.group.position.y = 1.36;
    this.keyPads = [];
    this.auxKeys = [];
    this._buildMaterials(finish);
    this._buildSaxophone();
    this.saxBody.scale.setScalar(1.22);
    this.players = [{ seat: 0, root: this.saxBody }];
    this._batchHardware();
    this.waves = new BellWaves(this.bellOpening, {
      radius: 0.115, thickness: 0.013, color: 0xffdf79, duration: 0.58, travel: 0.46, growth: 1.55
    });
    this.shockwaveRings = this.waves.rings;
    this.reset();
    scene.add(this.group);
  }

  _buildMaterials(finish) {
    const silver = finish === 'nickel';
    this.brassMaterial = polished(silver ? 0xd3dfef : 0xffba48);
    this.innerBellMaterial = polished(silver ? 0xdfe6f6 : 0xffac35, true);
    this.nickelRodsMaterial = polished(silver ? 0xffc263 : 0xd3dfef);
    this.engravedBellMaterial = polished(silver ? 0xd3dfef : 0xffba48);
    const engraving = this._createEngravingTexture();
    if (engraving) {
      this.engravedBellMaterial.map = engraving;
      this.engravedBellMaterial.bumpMap = engraving;
      this.engravedBellMaterial.bumpScale = 0.00045;
    }

    // Mother-of-pearl finger button inlays with authentic iridescence and pearl luster
    this.pearlMaterial = new THREE.MeshPhysicalMaterial({
      color: 0xfbf8f0,
      roughness: 0.15,
      metalness: 0.04,
      clearcoat: 0.95,
      clearcoatRoughness: 0.08,
      iridescence: 0.85,
      iridescenceIOR: 1.33,
      iridescenceThicknessRange: [100, 380]
    });

    // Dark interior bore for tone hole chimneys
    this.boreMaterial = new THREE.MeshBasicMaterial({
      color: 0x0a0a0d
    });

    // Tempered blued-steel needle springs
    this.springMaterial = new THREE.MeshStandardMaterial({
      color: 0x222a3a,
      roughness: 0.30,
      metalness: 0.90
    });

    // Soft Italian leather tone hole pads
    this.padMaterial = new THREE.MeshStandardMaterial({
      color: 0xe8dfcb,
      roughness: 0.72,
      metalness: 0.06
    });

    // Black ebonite (hard vulcanized rubber) mouthpiece
    this.eboniteMaterial = new THREE.MeshStandardMaterial({
      color: 0x141416,
      roughness: 0.24,
      metalness: 0.12
    });

    // Natural Arundo Donax cane reed
    this.reedMaterial = new THREE.MeshStandardMaterial({
      color: 0xdeb887,
      roughness: 0.65,
      metalness: 0.04
    });

    // Natural neck tenon cork
    this.corkMaterial = new THREE.MeshStandardMaterial({
      color: 0xc8a165,
      roughness: 0.82,
      metalness: 0.02
    });

    // Emerald green key bumper felts
    this.feltGreenMaterial = new THREE.MeshStandardMaterial({
      color: 0x1b5e20,
      roughness: 0.85,
      metalness: 0.02
    });
  }

  _createPearlGeometry(radius, depth) {
    const points = [];
    const segments = 16;
    // Flat bottom base
    points.push(new THREE.Vector2(0, 0.0000));
    points.push(new THREE.Vector2(radius, 0.0000));
    // Outer beveled edge
    points.push(new THREE.Vector2(radius * 1.02, 0.0008));
    points.push(new THREE.Vector2(radius, depth + 0.0005));
    // Smooth concave spherical bowl dipping down to center (y = 0.0005 at center)
    for (let i = segments; i >= 0; i--) {
      const t = i / segments;
      const r = radius * t;
      const y = 0.0005 + depth * (t * t);
      points.push(new THREE.Vector2(r, y));
    }
    const geom = new THREE.LatheGeometry(points, 28);
    geom.rotateX(Math.PI / 2);
    geom.computeVertexNormals();
    return geom;
  }

  _createBarrelRollerGeometry(length = 0.0122, midRadius = 0.0019, endRadius = 0.00155) {
    const points = [];
    const halfLen = length / 2;
    const segments = 14;
    points.push(new THREE.Vector2(0, -halfLen));
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const y = -halfLen + length * t;
      const factor = 4 * t * (1 - t);
      const r = endRadius + (midRadius - endRadius) * factor;
      points.push(new THREE.Vector2(r, y));
    }
    points.push(new THREE.Vector2(0, halfLen));
    const geom = new THREE.LatheGeometry(points, 20);
    geom.computeVertexNormals();
    return geom;
  }

  _createEbSpatulaShape() {
    // Upper crescent with convex top dome, carved pocket & wrapping bracket ears for roller
    const s = new THREE.Shape();
    const rollerAngle = -0.349;
    const slope = Math.tan(rollerAngle);
    const rollerMidX = 0.0145;

    s.moveTo(0.0035, 0.0025);
    s.quadraticCurveTo(0.0060, 0.0065, 0.0125, 0.0125);
    s.quadraticCurveTo(0.0210, 0.0090, 0.0245, 0.0035);
    s.quadraticCurveTo(0.0255, -0.0020, 0.0240, -0.0055);
    s.lineTo(0.0210, -0.0055);
    s.lineTo(0.0210, (0.0210 - rollerMidX) * slope + 0.0024);
    s.lineTo(0.0080, (0.0080 - rollerMidX) * slope + 0.0024);
    s.lineTo(0.0080, 0.000);
    s.lineTo(0.0035, 0.000);
    s.closePath();
    return s;
  }

  _createCSpatulaShape() {
    // Lower crescent with convex bottom dome, carved pocket & wrapping bracket ears for roller
    const s = new THREE.Shape();
    const rollerAngle = -0.349;
    const slope = Math.tan(rollerAngle);
    const rollerMidX = 0.0145;

    s.moveTo(0.0035, 0.000);
    s.lineTo(0.0080, 0.000);
    s.lineTo(0.0080, (0.0080 - rollerMidX) * slope - 0.0024);
    s.lineTo(0.0210, (0.0210 - rollerMidX) * slope - 0.0024);
    s.lineTo(0.0210, -0.0015);
    s.lineTo(0.0240, -0.0015);
    s.quadraticCurveTo(0.0255, -0.0060, 0.0210, -0.0115);
    s.quadraticCurveTo(0.0125, -0.0150, 0.0060, -0.0080);
    s.lineTo(0.0035, -0.0025);
    s.closePath();
    return s;
  }

  _createEngravingTexture() {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = ctx.strokeStyle = '#aa8c63';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    // Two mirrored scrolls per revolution, set below the rolled rim.
    for (const sign of [-1, 1]) {
      ctx.save();
      ctx.translate(256, 203);
      ctx.scale(sign, 1);
      ctx.beginPath();
      ctx.moveTo(0, 82);
      ctx.bezierCurveTo(30, 45, 164, 42, 153, -38);
      ctx.bezierCurveTo(147, -86, 82, -69, 99, -35);
      ctx.bezierCurveTo(110, -16, 137, -34, 119, -43);
      ctx.moveTo(0, 54);
      ctx.bezierCurveTo(55, 14, 80, 35, 75, -35);
      ctx.bezierCurveTo(49, -14, 30, -23, 0, 54);
      ctx.moveTo(0, -71);
      ctx.bezierCurveTo(42, -36, 14, -19, 0, 17);
      ctx.moveTo(153, -36);
      ctx.quadraticCurveTo(216, -47, 228, -90);
      ctx.quadraticCurveTo(162, -85, 153, -36);
      ctx.stroke();
      for (const y of [-112, -106, 101, 107]) ctx.fillRect(0, y, 256, 2);
      ctx.restore();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.repeat.x = 2;
    return tex;
  }

  _buildSaxophone() {
    const sax = new THREE.Group();
    this.saxBody = sax;

    const bodyHeight = 0.66;
    const rTop = 0.021;
    const rBot = 0.042;

    // ==========================================
    // 1. CONICAL BODY TUBE WITH RIB BANDS & COLLAR
    // ==========================================
    const mainBody = new THREE.Mesh(
      new THREE.CylinderGeometry(rTop, rBot, bodyHeight, 32),
      this.brassMaterial
    );
    mainBody.position.set(0, 0, 0);
    mainBody.castShadow = true;
    mainBody.receiveShadow = true;
    sax.add(mainBody);

    // Reinforcing soldered ribs (longitudinal brass strips for key posts)
    // Follow the taper of the body so the soldered ribs stay flush.
    for (const side of [-1, 1]) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.004, bodyHeight * 0.82, 0.004), this.brassMaterial);
      rib.position.set(side * 0.031, 0, 0.006);
      rib.rotation.z = side * Math.atan((rBot - rTop) / bodyHeight);
      sax.add(rib);
    }

    const topCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0245, 0.0245, 0.024, 24),
      this.brassMaterial
    );
    topCollar.position.set(0, bodyHeight / 2 + 0.012, 0);
    sax.add(topCollar);

    // Neck receiver clamp screw with wing nut
    const clampScrew = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0035, 0.0035, 0.020, 12).rotateZ(Math.PI / 2),
      this.brassMaterial
    );
    clampScrew.position.set(0.025, bodyHeight / 2 + 0.016, -0.004);
    sax.add(clampScrew);

    const clampWing = new THREE.Mesh(
      new THREE.BoxGeometry(0.014, 0.008, 0.003),
      this.brassMaterial
    );
    clampWing.position.set(0.035, bodyHeight / 2 + 0.016, -0.004);
    sax.add(clampWing);

    // ==========================================
    // 2. ERGONOMIC NECK (TUDEL) & OCTAVE MECHANISM
    // ==========================================
    const neckY_start = bodyHeight / 2 + 0.024;
    const neckY_apex = bodyHeight / 2 + 0.150;
    const neckZ_end = -0.164;

    // Curved neck centerline
    const neckCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, neckY_start, 0.000),
      new THREE.Vector3(0, neckY_start + 0.065, -0.016),
      new THREE.Vector3(0, neckY_start + 0.110, -0.048),
      new THREE.Vector3(0, neckY_apex, -0.098),
      new THREE.Vector3(0, neckY_apex, neckZ_end)
    ]);

    const neckGeometry = new THREE.TubeGeometry(neckCurve, 28, 0.0112, 20, false);
    const neckPosition = neckGeometry.attributes.position;
    const center = new THREE.Vector3();
    const vertex = new THREE.Vector3();
    for (let ring = 0; ring <= 28; ring++) {
      const t = ring / 28;
      neckCurve.getPointAt(t, center);
      const taper = THREE.MathUtils.lerp(1.8, 1, t);
      for (let side = 0; side <= 20; side++) {
        const index = ring * 21 + side;
        vertex.fromBufferAttribute(neckPosition, index).sub(center).multiplyScalar(taper).add(center);
        neckPosition.setXYZ(index, vertex.x, vertex.y, vertex.z);
      }
    }
    neckGeometry.computeVertexNormals();

    const neckMesh = new THREE.Mesh(neckGeometry, this.brassMaterial);
    neckMesh.castShadow = true;
    sax.add(neckMesh);

    // Underslung neck reinforcing rib (crescent brace under neck arch)
    const neckBraceCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, neckY_start + 0.015, -0.008),
      new THREE.Vector3(0, neckY_start + 0.055, -0.028),
      new THREE.Vector3(0, neckY_apex - 0.018, -0.075)
    ]);
    const neckBrace = new THREE.Mesh(
      new THREE.TubeGeometry(neckBraceCurve, 16, 0.0035, 10, false),
      this.brassMaterial
    );
    sax.add(neckBrace);

    // Octave Pip (chimney on top of neck arch)
    const octavePip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.004, 0.004, 0.007, 14),
      this.brassMaterial
    );
    octavePip.position.set(0, neckY_apex + 0.012, -0.095);
    sax.add(octavePip);

    // Articulated Octave Key Lever & Pad
    const octaveKeyGroup = new THREE.Group();
    octaveKeyGroup.position.set(0, neckY_apex + 0.013, -0.095);

    const octaveCup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0065, 0.0065, 0.003, 14),
      this.brassMaterial
    );
    octaveCup.position.set(0, 0.003, 0);
    octaveKeyGroup.add(octaveCup);

    const octavePad = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0055, 0.0055, 0.002, 12),
      this.padMaterial
    );
    octavePad.position.set(0, 0.0005, 0);
    octaveKeyGroup.add(octavePad);

    const octaveBarCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.003, 0),
      new THREE.Vector3(0, 0.006, 0.035),
      new THREE.Vector3(0, -0.045, 0.075),
      new THREE.Vector3(0, -0.105, 0.092)
    ]);
    const octaveBar = new THREE.Mesh(
      new THREE.TubeGeometry(octaveBarCurve, 16, 0.0022, 10, false),
      this.nickelRodsMaterial
    );
    octaveKeyGroup.add(octaveBar);

    const octaveHoop = new THREE.Mesh(
      new THREE.TorusGeometry(0.014, 0.002, 8, 16, Math.PI).rotateX(Math.PI / 2),
      this.brassMaterial
    );
    octaveHoop.position.set(0, -0.105, 0.092);
    octaveKeyGroup.add(octaveHoop);

    // The lever rocks about the bridge on the neck. Pivoting at the cup
    // itself would move the hoop while leaving the octave vent closed.
    const bridge = new THREE.Group();
    bridge.position.copy(octaveKeyGroup.position).add(new THREE.Vector3(0, -0.045, 0.075));
    octaveKeyGroup.position.sub(bridge.position);
    bridge.add(octaveKeyGroup);
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.0028, 0.0028, 0.022, 16).rotateZ(Math.PI / 2), this.brassMaterial);
    pin.position.copy(bridge.position);
    sax.add(bridge, pin);
    this.octaveKey = bridge;

    // Natural Neck Cork: Beveled wrap along -Z
    const corkLen = 0.023;
    const corkZ = neckZ_end - corkLen / 2;
    const cork = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0102, 0.0102, corkLen, 20).rotateX(Math.PI / 2),
      this.corkMaterial
    );
    cork.position.set(0, neckY_apex, corkZ);
    sax.add(cork);

    // Flatten the reed table and taper the top of the beak towards the tip.
    const mpLen = 0.082;
    const mpZ = neckZ_end - corkLen - mpLen / 2;
    const beak = new THREE.CylinderGeometry(1, 1, mpLen, 32, 24).rotateX(-Math.PI / 2);
    const verts = beak.attributes.position;
    for (let i = 0; i < verts.count; i++) {
      const t = 0.5 - verts.getZ(i) / mpLen;
      const taper = THREE.MathUtils.smoothstep(t, 0.4, 1);
      const width = 0.014 - 0.005 * taper;
      const y = (verts.getY(i) + 1) * (0.014 - 0.011 * taper) - 0.014;
      verts.setXY(i, width * verts.getX(i), Math.max(-0.010, y));
    }
    beak.computeVertexNormals();
    const mouthpiece = new THREE.Mesh(beak, this.eboniteMaterial);
    mouthpiece.position.set(0, neckY_apex, mpZ);
    sax.add(mouthpiece);
    const reed = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.0019, mpLen * 0.93), this.reedMaterial);
    reed.position.set(0, neckY_apex - 0.0112, mpZ - 0.002);
    sax.add(reed);
    for (const dz of [0.003, 0.016]) {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.006, 28).rotateX(Math.PI / 2), this.brassMaterial);
      band.position.set(0, neckY_apex, mpZ + dz);
      sax.add(band);
    }

    // 2 knurled brass tightening screws on top of ligature
    for (let s = 0; s < 2; s++) {
      const screwZ = mpZ + 0.003 + s * 0.013;
      const screw = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0025, 0.0025, 0.008, 10),
        this.brassMaterial
      );
      screw.position.set(0, neckY_apex + 0.014, screwZ);
      sax.add(screw);

      const screwHead = new THREE.Mesh(
        new THREE.BoxGeometry(0.008, 0.003, 0.003),
        this.brassMaterial
      );
      screwHead.position.set(0, neckY_apex + 0.018, screwZ);
      sax.add(screwHead);
    }

    // AirIntakeEffect at the tip of the mouthpiece
    this.airIntake = new AirIntakeEffect(sax, {
      origin: new THREE.Vector3(0, neckY_apex - 0.009, mpZ - mpLen / 2),
      outwardDirection: new THREE.Vector3(0, 0, -1),
      distance: 0.16
    });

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

    // Bend a hollow, expanding bore. Each cross-section stays perpendicular
    // to the centreline, including the rim and the origin of the sound waves.
    const height = 0.362;
    const bend = 0.54;
    const flare = t => 0.046 + 0.016 * t + 0.057 * t ** 5;
    const arc = t => bend * t ** 2;
    const steps = 48;
    const centers = [new THREE.Vector3()];
    for (let i = 1; i <= steps; i++) {
      const a = arc((i - 0.5) / steps);
      centers.push(centers[i - 1].clone().addScaledVector(new THREE.Vector3(0, Math.cos(a), Math.sin(a)), height / steps));
    }
    const shell = thickness => {
      const profile = centers.map((_, i) => new THREE.Vector2(flare(i / steps) - thickness, height * i / steps));
      const geometry = new THREE.LatheGeometry(profile, 64);
      const { position, normal } = geometry.attributes;
      const v = new THREE.Vector3();
      for (let i = 0; i < position.count; i++) {
        const row = i % profile.length;
        const a = arc(row / steps);
        v.fromBufferAttribute(position, i);
        v.y = 0;
        v.applyAxisAngle(X_AXIS, a).add(centers[row]);
        position.setXYZ(i, v.x, v.y, v.z);
        v.fromBufferAttribute(normal, i).applyAxisAngle(X_AXIS, a);
        normal.setXYZ(i, v.x, v.y, v.z);
      }
      return geometry;
    };
    const outer = new THREE.Mesh(shell(0), this.engravedBellMaterial);
    outer.castShadow = true;
    bellGroup.add(outer, new THREE.Mesh(shell(0.0015), this.innerBellMaterial));

    const hoop = (parent, radius, wire, y, material) => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, wire, 8, 64).rotateX(Math.PI / 2), material);
      ring.position.y = y;
      parent.add(ring);
      return ring;
    };
    this.bellOpening = new THREE.Group();
    this.bellOpening.name = 'bell-opening';
    this.bellOpening.position.copy(centers[steps]);
    this.bellOpening.rotation.x = bend;
    bellGroup.add(this.bellOpening);
    hoop(this.bellOpening, flare(1), 0.0037, 0, this.brassMaterial);
    const trim = hoop(bellGroup, flare(46 / steps), 0.0012, 0, this.nickelRodsMaterial);
    trim.position.copy(centers[46]);
    trim.rotation.x = arc(46 / steps);
    for (const dy of [-1, 1]) {
      hoop(bellGroup, 0.0482, 0.0014, 0.008 + dy * 0.011, this.nickelRodsMaterial);
      hoop(sax, 0.0446, 0.0015, -bodyHeight / 2 + dy * 0.010, this.nickelRodsMaterial);
      hoop(sax, 0.024, 0.0014, bodyHeight / 2 + 0.010 + dy * 0.011, this.nickelRodsMaterial);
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

    // --- Modern Side-Mounted Low B and Low Bb Keys (Right Side of Bell) ---
    const bellKeys = [
      { id: 'lowB', x: 0.061, y: 0.16, z: 0.015, radius: 0.017 },
      { id: 'lowBb', x: 0.057, y: 0.09, z: 0.012, radius: 0.019 }
    ];

    bellKeys.forEach(bk => {
      const chimney = new THREE.Mesh(
        new THREE.CylinderGeometry(bk.radius, bk.radius, 0.008, 18).rotateZ(Math.PI / 2),
        this.brassMaterial
      );
      chimney.position.set(bk.x - 0.011, bk.y, bk.z);
      bellGroup.add(chimney);

      const keyGroup = new THREE.Group();
      keyGroup.position.set(bk.x, bk.y, bk.z);

      const cup = new THREE.Mesh(
        new THREE.CylinderGeometry(bk.radius * 1.05, bk.radius * 1.05, 0.0045, 18).rotateZ(Math.PI / 2),
        this.brassMaterial
      );
      keyGroup.add(cup);

      const bezel = new THREE.Mesh(new THREE.TorusGeometry(bk.radius * 0.89, 0.0013, 8, 24).rotateY(Math.PI / 2), this.nickelRodsMaterial);
      bezel.position.x = 0.0025;
      keyGroup.add(bezel);
      const pad = new THREE.Mesh(
        new THREE.CylinderGeometry(bk.radius * 0.95, bk.radius * 0.95, 0.003, 16).rotateZ(Math.PI / 2),
        this.padMaterial
      );
      pad.position.set(-0.002, 0, 0);
      keyGroup.add(pad);

      bellGroup.add(keyGroup);
      this.auxKeys.push({ id: bk.id, group: keyGroup, baseX: bk.x, isBellKey: true });
    });

    // Raised guards leave clearance for the low keys and their leather pads.
    const keyGuard = new THREE.Group();
    for (const side of [-1, 1]) {
      const spine = new THREE.CatmullRomCurve3([
        [0.055, 0.035, 0.014], [0.072, 0.060, 0.014 + side * 0.016],
        [0.074, 0.093, 0.014 + side * 0.022], [0.076, 0.125, 0.014 + side * 0.008],
        [0.076, 0.158, 0.014 + side * 0.021], [0.074, 0.19, 0.014 + side * 0.013],
        [0.054, 0.21, 0.014]
      ].map(p => new THREE.Vector3(...p)));
      keyGuard.add(new THREE.Mesh(new THREE.TubeGeometry(spine, 36, 0.0026, 10), this.brassMaterial));
    }
    for (const y of [0.09, 0.16]) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.0026, 0.0026, 0.044, 12).rotateX(Math.PI / 2), this.nickelRodsMaterial);
      bar.position.set(0.075, y, 0.014);
      keyGuard.add(bar);
    }

    // Emerald Green Felt
    [0.05, 0.12, 0.19].forEach((sy) => {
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
    });

    // Emerald Green Felt Adjustment Bumpers
    [0.09, 0.16].forEach(by => {
      const feltBumper = new THREE.Mesh(
        new THREE.CylinderGeometry(0.005, 0.005, 0.006, 12).rotateZ(Math.PI / 2),
        this.feltGreenMaterial
      );
      feltBumper.position.set(0.070, by, 0.014);
      keyGuard.add(feltBumper);
    });
    bellGroup.add(keyGuard);

    sax.add(bellGroup);

    // ==========================================
    // 5. MECHANICAL KEYWORK: AXLE RODS & PRECISION POSTS
    // ==========================================
    // Helper to calculate body radius at any height y
    const getSaxRadius = (y) => {
      const tNorm = Math.max(0, Math.min(1, (bodyHeight / 2 - y) / bodyHeight));
      return rTop + (rBot - rTop) * tNorm;
    };

    // Helper to build a precision turned post connecting body tube to a rod
    const buildPost = (rodPos, postY) => {
      const postGroup = new THREE.Group();
      const rAtY = getSaxRadius(postY);
      const rodDist = Math.hypot(rodPos.x, rodPos.z);
      const postLen = Math.max(0.005, rodDist - rAtY);
      const angle = Math.atan2(rodPos.x, rodPos.z);

      // Solder mounting foot plate on sax tube
      const foot = new THREE.Mesh(
        new THREE.BoxGeometry(0.008, 0.005, 0.003),
        this.brassMaterial
      );
      foot.position.set(Math.sin(angle) * (rAtY + 0.0015), postY, Math.cos(angle) * (rAtY + 0.0015));
      foot.rotation.y = angle;
      postGroup.add(foot);

      // Turned pillar stem
      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0022, 0.0032, postLen, 10).rotateX(Math.PI / 2),
        this.brassMaterial
      );
      const midDist = rAtY + postLen * 0.5;
      stem.position.set(Math.sin(angle) * midDist, postY, Math.cos(angle) * midDist);
      stem.rotation.y = angle;
      postGroup.add(stem);

      // Transverse pivot head at the rod
      const head = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0036, 0.0036, 0.0065, 12),
        this.brassMaterial
      );
      head.position.set(rodPos.x, postY, rodPos.z);
      postGroup.add(head);

      // Nickel pivot screw
      const screw = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0020, 0.0020, 0.008, 8),
        this.nickelRodsMaterial
      );
      screw.position.set(rodPos.x, postY, rodPos.z);
      postGroup.add(screw);

      sax.add(postGroup);
    };

    // Upper Stack Hinge Rod (Mano Izquierda)
    const upperRodPos = { x: 0.033, z: 0.013 };
    const upperRodLen = 0.165;
    const upperRodY = 0.092;
    const upperRod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0018, 0.0018, upperRodLen, 12),
      this.nickelRodsMaterial
    );
    upperRod.position.set(upperRodPos.x, upperRodY, upperRodPos.z);
    sax.add(upperRod);
    [0.015, 0.092, 0.170].forEach(py => buildPost(upperRodPos, py));

    // Lower Stack Hinge Rod (Mano Derecha - Termina limpio en la llave de Re para despejar la sección del meñique)
    const lowerRodPos = { x: -0.034, z: 0.016 };
    const lowerRodLen = 0.135;
    const lowerRodY = -0.112;
    const lowerRod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0018, 0.0018, lowerRodLen, 12),
      this.nickelRodsMaterial
    );
    lowerRod.position.set(lowerRodPos.x, lowerRodY, lowerRodPos.z);
    sax.add(lowerRod);
    [-0.050, -0.115, -0.175].forEach(py => buildPost(lowerRodPos, py));

    // Left Palm Keys Rod
    const palmRodPos = { x: -0.032, z: 0.010 };
    const palmRod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0018, 0.0018, 0.090, 12),
      this.nickelRodsMaterial
    );
    palmRod.position.set(palmRodPos.x, 0.200, palmRodPos.z);
    sax.add(palmRod);
    [0.165, 0.235].forEach(py => buildPost(palmRodPos, py));

    // Right Side Keys Rod
    const sideRodPos = { x: 0.042, z: -0.006 };
    const sideRod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0018, 0.0018, 0.130, 12),
      this.nickelRodsMaterial
    );
    sideRod.position.set(sideRodPos.x, -0.020, sideRodPos.z);
    sax.add(sideRod);
    [-0.075, 0.035].forEach(py => buildPost(sideRodPos, py));

    // The long octave linkage and its pivots run along the player's right.
    const octaveRod = new THREE.Mesh(new THREE.CylinderGeometry(0.0021, 0.0021, 0.28, 14), this.nickelRodsMaterial);
    octaveRod.position.set(0.032, 0.18, -0.009);
    sax.add(octaveRod);
    for (const y of [0.043, 0.149, 0.256, 0.317]) buildPost(octaveRod.position, y);
    for (const y of [0.189, 0.224, 0.26]) {
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.009, 24).rotateZ(Math.PI / 2), this.brassMaterial);
      pad.position.set(getSaxRadius(y) + 0.003, y, 0.002);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.009, 0.0016, 8, 24).rotateY(Math.PI / 2), this.nickelRodsMaterial);
      rim.position.set(getSaxRadius(y) + 0.008, y, 0.002);
      sax.add(pad, rim);
    }

    // ==========================================
    // 7. PRIMARY FINGER BUTTONS & ARTICULATED MECHANISM
    // ==========================================
    const upperKeyAngle = 0.49;
    const lowerKeyAngle = 0.17;

    const stackKeys = [
      // UPPER STACK (Left Hand: B, Bis, A, G) - rod a la derecha, apertura hacia fuera con rotación positiva amplificada
      { id: 'B',   y: 0.140, cupR: 0.0132, pearlR: 0.0105, rod: upperRodPos, angle: upperKeyAngle, restAngle: 0.200, pressedAngle: 0.000 },
      { id: 'Bis', y: 0.115, cupR: 0.0084, pearlR: 0.0068, rod: upperRodPos, angle: upperKeyAngle, restAngle: 0.200, pressedAngle: 0.000 },
      { id: 'A',   y: 0.090, cupR: 0.0136, pearlR: 0.0105, rod: upperRodPos, angle: upperKeyAngle, restAngle: 0.200, pressedAngle: 0.000 },
      { id: 'G',   y: 0.040, cupR: 0.0142, pearlR: 0.0105, rod: upperRodPos, angle: upperKeyAngle, restAngle: 0.200, pressedAngle: 0.000 },
      // LOWER STACK (Right Hand: F, E, D) - apertura hacia fuera con rotación negativa amplificada (4mm de recorrido)
      { id: 'F',   y: -0.065, cupR: 0.0148, pearlR: 0.0110, rod: lowerRodPos, angle: lowerKeyAngle, restAngle: -0.200, pressedAngle: 0.000 },
      { id: 'E',   y: -0.115, cupR: 0.0152, pearlR: 0.0110, rod: lowerRodPos, angle: lowerKeyAngle, restAngle: -0.200, pressedAngle: 0.000 },
      { id: 'D',   y: -0.165, cupR: 0.0158, pearlR: 0.0110, rod: lowerRodPos, angle: lowerKeyAngle, restAngle: -0.200, pressedAngle: 0.000 }
    ];

    stackKeys.forEach(k => {
      const rBody = getSaxRadius(k.y);
      const ux = Math.sin(k.angle);
      const uz = Math.cos(k.angle);

      // --- 1. STATIONARY TONE HOLE CHIMNEY (Firmly Soldered to Sax Body) ---
      const chBaseX = ux * rBody;
      const chBaseZ = uz * rBody;

      // Chimney tube wall
      const chimney = new THREE.Mesh(
        new THREE.CylinderGeometry(k.cupR * 0.90, k.cupR * 0.90, 0.0055, 22).rotateX(Math.PI / 2),
        this.brassMaterial
      );
      chimney.position.set(chBaseX + ux * 0.00275, k.y, chBaseZ + uz * 0.00275);
      chimney.rotation.y = k.angle;
      sax.add(chimney);

      // Turned sealing rim lip at top of chimney
      const chimneyLip = new THREE.Mesh(
        new THREE.TorusGeometry(k.cupR * 0.90, 0.0008, 8, 22),
        this.brassMaterial
      );
      chimneyLip.position.set(chBaseX + ux * 0.0055, k.y, chBaseZ + uz * 0.0055);
      chimneyLip.rotation.y = k.angle;
      sax.add(chimneyLip);

      // Dark acoustic bore disc inside the chimney
      const boreDisc = new THREE.Mesh(
        new THREE.CircleGeometry(k.cupR * 0.86, 18),
        this.boreMaterial
      );
      boreDisc.position.set(chBaseX + ux * 0.0012, k.y, chBaseZ + uz * 0.0012);
      boreDisc.rotation.y = k.angle;
      sax.add(boreDisc);

      // --- 2. ARTICULATED KEY MECHANISM (Rotates on Axle Rod) ---
      const keyGroup = new THREE.Group();
      keyGroup.position.set(k.rod.x, k.y, k.rod.z);

      // Resting open position (lifts pad outward from body)
      keyGroup.rotation.y = k.restAngle;

      // Cup coordinates in closed state (when rotation.y = 0)
      const cupWorldX = ux * (rBody + 0.0070);
      const cupWorldZ = uz * (rBody + 0.0070);
      const lx = cupWorldX - k.rod.x;
      const lz = cupWorldZ - k.rod.z;
      const armLen = Math.hypot(lx, lz);
      const armAngle = Math.atan2(lx, lz);

      // Hinge Barrel (Brass sleeve wrapping around the nickel axle rod)
      const barrel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0032, 0.0032, 0.018, 16),
        this.brassMaterial
      );
      keyGroup.add(barrel);

      // Needle Spring Wire (Tempered blued steel)
      const spring = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0005, 0.0005, 0.020, 6).rotateZ(0.25),
        this.springMaterial
      );
      spring.position.set(-0.0025, 0, 0.001);
      keyGroup.add(spring);

      // Sculpted Key Arm (Solid brass bar connecting barrel to the RIM of the cup)
      const barLen = Math.max(0.006, armLen - k.cupR * 0.98);
      const midDist = barLen * 0.5;
      const arm = new THREE.Mesh(
        new THREE.BoxGeometry(0.0032, 0.0028, barLen),
        this.brassMaterial
      );
      arm.position.set(Math.sin(armAngle) * midDist, 0, Math.cos(armAngle) * midDist);
      arm.rotation.y = armAngle;
      keyGroup.add(arm);

      // Reinforcement gusset at barrel junction
      const gusset = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0038, 0.0030, 0.006, 10).rotateX(Math.PI / 2),
        this.brassMaterial
      );
      gusset.position.set(Math.sin(armAngle) * 0.004, 0, Math.cos(armAngle) * 0.004);
      gusset.rotation.y = armAngle;
      keyGroup.add(gusset);

      // Cup & Touch Assembly (Rotated to align with tone hole face)
      const cupGroup = new THREE.Group();
      cupGroup.position.set(lx, 0, lz);
      cupGroup.rotation.y = k.angle;

      // Brass Key Cup (Turned exterior cup body, spans z: -0.0018 to +0.0018)
      const cup = new THREE.Mesh(
        new THREE.CylinderGeometry(k.cupR, k.cupR * 0.96, 0.0036, 24).rotateX(Math.PI / 2),
        this.brassMaterial
      );
      cupGroup.add(cup);

      // Soft Italian Leather Tone Hole Pad (faces inwards towards tone hole chimney)
      const pad = new THREE.Mesh(
        new THREE.CylinderGeometry(k.cupR * 0.92, k.cupR * 0.92, 0.0020, 20).rotateX(Math.PI / 2),
        this.padMaterial
      );
      pad.position.z = -0.0016;
      cupGroup.add(pad);

      // Acoustic Domed Brass Resonator seated on the leather pad (facing chimney in -Z)
      const resonator = new THREE.Mesh(
        new THREE.CylinderGeometry(k.cupR * 0.52, k.cupR * 0.50, 0.0006, 18).rotateX(Math.PI / 2),
        this.brassMaterial
      );
      resonator.position.z = -0.0028;
      cupGroup.add(resonator);

      const rivet = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0012, 0.0012, 0.0008, 10).rotateX(Math.PI / 2),
        this.nickelRodsMaterial
      );
      rivet.position.z = -0.0033;
      cupGroup.add(rivet);

      // Raised Gold Brass Bezel Collar encircling the mother-of-pearl touchpiece
      const collar = new THREE.Mesh(
        new THREE.TorusGeometry(k.pearlR * 1.02, 0.0014, 8, 24),
        this.nickelRodsMaterial
      );
      collar.position.z = 0.0026;
      cupGroup.add(collar);

      // Concave Mother-of-Pearl Finger Button Inlay (Pure iridescent pearl bowl with independent touch luminescence)
      const pearlMat = this.pearlMaterial.clone();
      pearlMat.emissive.setHex(0xffb844);
      pearlMat.emissiveIntensity = 0;
      const pearl = new THREE.Mesh(
        this._createPearlGeometry(k.pearlR, 0.0014),
        pearlMat
      );
      pearl.position.z = 0.0020; // Elevated safely in front of cup face
      cupGroup.add(pearl);

      keyGroup.add(cupGroup);
      sax.add(keyGroup);

      // Register for musical MIDI animation
      this.keyPads.push({
        id: k.id,
        group: keyGroup,
        pearlMesh: pearl,
        restAngle: k.restAngle,
        pressedAngle: k.pressedAngle
      });
    });

    // ==========================================
    // 8. AUXILIARY KEYS: PALM, SIDE & PINKY TABLES
    // ==========================================
    // High Palm Keys (Left Hand: D, Eb, High F)
    const palmKeyData = [
      { y: 0.235, angle: 0.18, len: 0.026 },
      { y: 0.200, angle: 0.00, len: 0.024 },
      { y: 0.165, angle: -0.18, len: 0.022 }
    ];
    palmKeyData.forEach((pk, i) => {
      const palmGroup = new THREE.Group();
      palmGroup.position.set(-0.032, pk.y, 0.010);
      palmGroup.rotation.z = pk.angle;

      // Hinge sleeve on palm rod
      const barrel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0028, 0.0028, 0.014, 12),
        this.brassMaterial
      );
      palmGroup.add(barrel);

      // Sculpted spoon touch
      const spoon = new THREE.Mesh(
        new THREE.CylinderGeometry(0.006, 0.009, pk.len, 14),
        this.brassMaterial
      );
      spoon.position.set(-0.008, 0, 0.004);
      palmGroup.add(spoon);

      const arm = new THREE.Mesh(
        new THREE.BoxGeometry(0.014, 0.003, 0.004),
        this.brassMaterial
      );
      arm.position.set(-0.005, 0, 0.002);
      palmGroup.add(arm);

      sax.add(palmGroup);
      this.auxKeys.push({ id: 'palm_' + i, group: palmGroup, baseX: -0.032 });
    });

    // Right Hand Side Keys (Bb, C, High E)
    const sideKeyYs = [0.030, -0.020, -0.070];
    sideKeyYs.forEach((sy, i) => {
      const sideGroup = new THREE.Group();
      sideGroup.position.set(0.042, sy, -0.006);

      const barrel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0026, 0.0026, 0.016, 12),
        this.brassMaterial
      );
      sideGroup.add(barrel);

      const spatula = new THREE.Mesh(
        new THREE.BoxGeometry(0.004, 0.026, 0.008),
        this.brassMaterial
      );
      spatula.position.set(0.003, 0, 0.010);
      sideGroup.add(spatula);

      sax.add(sideGroup);
      this.auxKeys.push({ id: 'side_' + i, group: sideGroup });
    });

    // Left Pinky Table Cluster (Low Bb, B, C#, G#) with brass rollers
    const pinkyTableGroup = new THREE.Group();
    pinkyTableGroup.position.set(-0.038, 0.02, 0.022);

    for (let r = 0; r < 2; r++) {
      const spatula = new THREE.Mesh(
        new THREE.BoxGeometry(0.010, 0.018, 0.003),
        this.brassMaterial
      );
      spatula.position.set(r * 0.011, 0, 0);
      pinkyTableGroup.add(spatula);

      const roller = new THREE.Mesh(
        new THREE.CylinderGeometry(0.002, 0.002, 0.014, 10).rotateZ(Math.PI / 2),
        this.brassMaterial
      );
      roller.position.set(r * 0.011, -0.011, 0.002);
      pinkyTableGroup.add(roller);
    }
    sax.add(pinkyTableGroup);

    // ==========================================
    // RIGHT HAND PINKY TABLE: LOW Eb & LOW C SPATULAS & CUPS
    // ==========================================
    const rightPinkyGroup = new THREE.Group();
    // Positioned in the RED BOX on the left flank below D key (y = -0.204, azimuth = -1.80)
    const pinkyAzimuth = -1.80;
    const pinkyY = -0.204;
    const rTubePinky = getSaxRadius(pinkyY);
    const cosPA = Math.cos(pinkyAzimuth);
    const sinPA = Math.sin(pinkyAzimuth);
    const baseSaxX = rTubePinky * sinPA;
    const baseSaxZ = rTubePinky * cosPA;
    const baseRotX = -0.0155 * cosPA + (-0.017) * sinPA;
    const baseRotZ = -(-0.0155) * sinPA + (-0.017) * cosPA;
    rightPinkyGroup.position.set(baseSaxX - baseRotX, pinkyY, baseSaxZ - baseRotZ);
    rightPinkyGroup.rotation.y = pinkyAzimuth;

    const spatulaExtrudeSettings = {
      depth: 0.0022,
      bevelEnabled: true,
      bevelSegments: 4,
      steps: 1,
      bevelSize: 0.0006,
      bevelThickness: 0.0006
    };

    // Hinge axle is situated on the left of the spatulas
    const hingeX = -0.0155;
    const postTopY = 0.021; // Level with D button center (y = -0.165)
    const postBotY = -0.025;

    // 1. Turned Brass Mounting Standoff soldered to body tube with Spherical Ball Finial
    const topStandoff = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0024, 0.0028, 0.017, 12).rotateX(Math.PI / 2),
      this.brassMaterial
    );
    topStandoff.position.set(hingeX, postTopY, -0.0085);
    rightPinkyGroup.add(topStandoff);

    // Turned spherical ball finial on top of the post
    const ballFinial = new THREE.Mesh(
      new THREE.SphereGeometry(0.0036, 16, 16),
      this.brassMaterial
    );
    ballFinial.position.set(hingeX, postTopY + 0.0036, 0);
    rightPinkyGroup.add(ballFinial);

    // Turned neck/collar under the ball
    const finialCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0030, 0.0030, 0.0020, 14),
      this.brassMaterial
    );
    finialCollar.position.set(hingeX, postTopY + 0.0010, 0);
    rightPinkyGroup.add(finialCollar);

    // Hinge top socket
    const topSocket = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0034, 0.0034, 0.0032, 14),
      this.brassMaterial
    );
    topSocket.position.set(hingeX, postTopY - 0.0016, 0);
    rightPinkyGroup.add(topSocket);

    // Bottom horizontal standoff arm from body cone to lower post
    const botStandoff = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0024, 0.0028, 0.017, 12).rotateX(Math.PI / 2),
      this.brassMaterial
    );
    botStandoff.position.set(hingeX, postBotY, -0.0085);
    rightPinkyGroup.add(botStandoff);

    // Bottom acorn cap / socket
    const botCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0034, 0.0024, 0.0038, 14),
      this.brassMaterial
    );
    botCap.position.set(hingeX, postBotY - 0.0019, 0);
    rightPinkyGroup.add(botCap);

    // 2. Vertical Mechanical Pivot Axle Rod (Polished Nickel)
    const pinkyAxle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0015, 0.0015, postTopY - postBotY + 0.006, 12),
      this.nickelRodsMaterial
    );
    pinkyAxle.position.set(hingeX, (postTopY + postBotY) / 2, 0);
    rightPinkyGroup.add(pinkyAxle);

    // 3. Tempered Blued-Steel Needle Spring running vertically behind the spatulas
    const pinkySpring = new THREE.Mesh(
      new THREE.CylinderGeometry(0.00045, 0.00045, 0.038, 6),
      this.springMaterial
    );
    pinkySpring.position.set(hingeX + 0.0036, 0.002, -0.0025);
    rightPinkyGroup.add(pinkySpring);

    // Spring catch pin with miniature ball tip extending from lower sleeve
    const springCatchPin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0008, 0.0008, 0.0045, 8).rotateX(Math.PI / 2),
      this.brassMaterial
    );
    springCatchPin.position.set(hingeX + 0.0025, -0.012, -0.002);
    rightPinkyGroup.add(springCatchPin);

    const springCatchBall = new THREE.Mesh(
      new THREE.SphereGeometry(0.0011, 8, 8),
      this.brassMaterial
    );
    springCatchBall.position.set(hingeX + 0.0025, -0.012, -0.0042);
    rightPinkyGroup.add(springCatchBall);

    // Common roller direction vector (tilted -20° downwards to the right)
    const rollerAngle = -0.349;
    const rollerDir = new THREE.Vector3(Math.cos(rollerAngle), Math.sin(rollerAngle), 0).normalize();
    const rollerQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), rollerDir);
    const rollerLen = 0.0122;
    const rollerR = 0.0019;
    const rollerMidX = 0.0145; // Offset from hinge sleeve

    // 4. Low Eb Spatula Group (Upper spatula with upper barrel roller)
    const ebSpatulaGroup = new THREE.Group();
    ebSpatulaGroup.position.set(hingeX, 0.0048, 0);

    // Upper hinge sleeve wrapping around vertical axle
    const ebSleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0033, 0.0033, 0.0088, 14),
      this.brassMaterial
    );
    ebSpatulaGroup.add(ebSleeve);

    // Beveled brass spatula blade
    const ebGeom = new THREE.ExtrudeGeometry(this._createEbSpatulaShape(), spatulaExtrudeSettings);
    ebGeom.computeVertexNormals();
    const ebMesh = new THREE.Mesh(ebGeom, this.brassMaterial);
    ebMesh.position.set(0, 0, 0.0006);
    ebSpatulaGroup.add(ebMesh);

    // Upper Black Ebonite Barrel Roller
    const ebRollerGeom = this._createBarrelRollerGeometry(rollerLen, rollerR, rollerR * 0.82);
    const ebRoller = new THREE.Mesh(ebRollerGeom, this.eboniteMaterial);
    ebRoller.quaternion.copy(rollerQuat);
    ebRoller.position.set(rollerMidX, -0.0018, 0.0028);
    ebSpatulaGroup.add(ebRoller);

    // Roller axle pin (Nickel)
    const ebRollerPin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0006, 0.0006, rollerLen + 0.003, 8),
      this.nickelRodsMaterial
    );
    ebRollerPin.quaternion.copy(rollerQuat);
    ebRollerPin.position.set(rollerMidX, -0.0018, 0.0028);
    ebSpatulaGroup.add(ebRollerPin);

    rightPinkyGroup.add(ebSpatulaGroup);

    // Spacer collar between the two sleeves
    const midSpacer = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0026, 0.0026, 0.0016, 12),
      this.brassMaterial
    );
    midSpacer.position.set(hingeX, 0.000, 0);
    rightPinkyGroup.add(midSpacer);

    // 5. Low C Spatula Group (Lower spatula with lower barrel roller)
    const cSpatulaGroup = new THREE.Group();
    cSpatulaGroup.position.set(hingeX, -0.0048, 0);

    // Lower hinge sleeve wrapping around vertical axle
    const cSleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0033, 0.0033, 0.0088, 14),
      this.brassMaterial
    );
    cSpatulaGroup.add(cSleeve);

    // Beveled brass spatula blade
    const cGeom = new THREE.ExtrudeGeometry(this._createCSpatulaShape(), spatulaExtrudeSettings);
    cGeom.computeVertexNormals();
    const cMesh = new THREE.Mesh(cGeom, this.brassMaterial);
    cMesh.position.set(0, 0, 0.0006);
    cSpatulaGroup.add(cMesh);

    // Lower Black Ebonite Barrel Roller (Parallel to upper roller, snug 0.8mm clearance)
    const cRollerGeom = this._createBarrelRollerGeometry(rollerLen, rollerR, rollerR * 0.82);
    const cRoller = new THREE.Mesh(cRollerGeom, this.eboniteMaterial);
    cRoller.quaternion.copy(rollerQuat);
    cRoller.position.set(rollerMidX, 0.0018, 0.0028);
    cSpatulaGroup.add(cRoller);

    // Roller axle pin (Nickel)
    const cRollerPin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0006, 0.0006, rollerLen + 0.003, 8),
      this.nickelRodsMaterial
    );
    cRollerPin.quaternion.copy(rollerQuat);
    cRollerPin.position.set(rollerMidX, 0.0018, 0.0028);
    cSpatulaGroup.add(cRollerPin);

    rightPinkyGroup.add(cSpatulaGroup);

    sax.add(rightPinkyGroup);

    // --- Low Eb and Low C Tone Hole Chimneys & Articulated Key Cups ---
    const lowerBodyKeys = [
      { id: 'lowEb', y: -0.208, x: 0.041, z: 0.014, radius: 0.0155, spatulaGroup: ebSpatulaGroup },
      { id: 'lowC',  y: -0.252, x: 0.044, z: 0.016, radius: 0.0170, spatulaGroup: cSpatulaGroup }
    ];

    lowerBodyKeys.forEach(lbk => {
      // 1. Stationary Tone Hole Chimney on lower body wall
      const chimney = new THREE.Mesh(
        new THREE.CylinderGeometry(lbk.radius * 0.92, lbk.radius * 0.92, 0.006, 20).rotateZ(Math.PI / 2),
        this.brassMaterial
      );
      chimney.position.set(lbk.x * 0.88, lbk.y, lbk.z);
      sax.add(chimney);

      const rim = new THREE.Mesh(
        new THREE.TorusGeometry(lbk.radius * 0.92, 0.0008, 8, 20).rotateY(Math.PI / 2),
        this.brassMaterial
      );
      rim.position.set(lbk.x * 0.94, lbk.y, lbk.z);
      sax.add(rim);

      // 2. Articulated Key Cup
      const cupGroup = new THREE.Group();
      cupGroup.position.set(lbk.x, lbk.y, lbk.z);

      const cup = new THREE.Mesh(
        new THREE.CylinderGeometry(lbk.radius, lbk.radius * 0.95, 0.0042, 22).rotateZ(Math.PI / 2),
        this.brassMaterial
      );
      cupGroup.add(cup);

      const pad = new THREE.Mesh(
        new THREE.CylinderGeometry(lbk.radius * 0.92, lbk.radius * 0.92, 0.0022, 18).rotateZ(Math.PI / 2),
        this.padMaterial
      );
      pad.position.set(-0.0016, 0, 0);
      cupGroup.add(pad);

      // Brass resonator
      const resonator = new THREE.Mesh(
        new THREE.CylinderGeometry(lbk.radius * 0.50, lbk.radius * 0.50, 0.0006, 16).rotateZ(Math.PI / 2),
        this.brassMaterial
      );
      resonator.position.set(-0.0028, 0, 0);
      cupGroup.add(resonator);

      // Linkage arm from lower stack rod
      const arm = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0016, 0.0016, 0.018, 8).rotateZ(0.35),
        this.brassMaterial
      );
      arm.position.set(-0.006, 0.004, 0);
      cupGroup.add(arm);

      sax.add(cupGroup);
      this.auxKeys.push({
        id: lbk.id,
        group: cupGroup,
        spatulaGroup: lbk.spatulaGroup,

        baseX: lbk.x,

        isLowerBodyKey: true
      });
    });

    // Sculpted Brass Key Guard protecting Low Eb and Low C cups
    const lowerGuardGroup = new THREE.Group();
    const guardCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.055, -0.188, 0.013),
      new THREE.Vector3(0.060, -0.230, 0.016),
      new THREE.Vector3(0.056, -0.272, 0.018)
    ]);
    const guardRail = new THREE.Mesh(
      new THREE.TubeGeometry(guardCurve, 16, 0.0022, 8, false),
      this.brassMaterial
    );
    lowerGuardGroup.add(guardRail);

    // Anchor mounting struts
    [-0.190, -0.270].forEach(sy => {
      const strut = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0016, 0.0016, 0.020, 8).rotateZ(Math.PI / 2),
        this.brassMaterial
      );
      strut.position.set(0.048, sy, 0.015);
      lowerGuardGroup.add(strut);
    });

    // Emerald Green Felt Adjustment Bumpers
    [-0.208, -0.252].forEach(by => {
      const bumper = new THREE.Mesh(
        new THREE.CylinderGeometry(0.004, 0.004, 0.005, 10).rotateZ(Math.PI / 2),
        this.feltGreenMaterial
      );
      bumper.position.set(0.052, by, 0.015);
      lowerGuardGroup.add(bumper);
    });
    sax.add(lowerGuardGroup);

    // Front F Key (High auxiliary pearl touch attached via contoured brass arm)
    const frontFGroup = new THREE.Group();
    frontFGroup.position.set(upperRodPos.x, 0.170, upperRodPos.z);

    // Hinge sleeve on upper rod
    const fBarrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0028, 0.0028, 0.012, 12),
      this.brassMaterial
    );
    frontFGroup.add(fBarrel);

    // Contoured brass lever arm reaching over to front-center
    const fArm = new THREE.Mesh(
      new THREE.BoxGeometry(0.0026, 0.0024, 0.024),
      this.brassMaterial
    );
    const fArmAngle = Math.atan2(-0.022, 0.012);
    fArm.position.set(-0.011, 0.003, 0.006);
    fArm.rotation.y = fArmAngle;
    frontFGroup.add(fArm);

    // Touch cup & pearl
    const fCupGroup = new THREE.Group();
    fCupGroup.position.set(-0.022, 0.006, 0.012);
    fCupGroup.rotation.y = upperKeyAngle;

    const fCup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0065, 0.0060, 0.0032, 18).rotateX(Math.PI / 2),
      this.brassMaterial
    );
    fCupGroup.add(fCup);

    const fPearl = new THREE.Mesh(
      this._createPearlGeometry(0.0055, 0.0009),
      this.pearlMaterial
    );
    fPearl.position.z = 0.0016;
    fCupGroup.add(fPearl);

    frontFGroup.add(fCupGroup);
    sax.add(frontFGroup);

    // ==========================================
    // 9. REAR RESTS: THUMB HOOK, THUMB REST & STRAP RING
    // ==========================================
    const leftThumbRest = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, 0.004, 18).rotateX(Math.PI / 2),
      this.eboniteMaterial
    );
    leftThumbRest.position.set(0, 0.160, -0.027);
    sax.add(leftThumbRest);

    const octaveThumbLever = new THREE.Mesh(
      new THREE.BoxGeometry(0.007, 0.024, 0.003),
      this.brassMaterial
    );
    octaveThumbLever.position.set(-0.008, 0.180, -0.028);
    sax.add(octaveThumbLever);

    const strapRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.006, 0.002, 8, 14).rotateY(Math.PI / 2),
      this.brassMaterial
    );
    strapRing.position.set(0, 0.010, -0.038);
    sax.add(strapRing);

    const thumbHook = new THREE.Mesh(
      new THREE.TorusGeometry(0.011, 0.0035, 10, 16, Math.PI * 0.8).rotateY(Math.PI / 2),
      this.brassMaterial
    );
    thumbHook.position.set(0, -0.075, -0.040);
    sax.add(thumbHook);

    this.group.add(sax);
  }

  _batchHardware() {
    // Keep each hinge independent. Batch only the pieces that move together.
    const pivots = new Set([this.saxBody, this.octaveKey]);
    for (const key of [...this.keyPads, ...this.auxKeys]) {
      pivots.add(key.group);
      if (key.spatulaGroup) pivots.add(key.spatulaGroup);
    }
    const batches = new Map();
    this.saxBody.traverse(mesh => {
      if (!mesh.isMesh || mesh.material.transparent) return;
      let pivot = mesh.parent;
      while (!pivots.has(pivot)) pivot = pivot.parent;
      if (!batches.has(pivot)) batches.set(pivot, []);
      batches.get(pivot).push(mesh);
    });
    for (const [pivot, meshes] of batches) mergeStaticMeshes(pivot, meshes);
  }

  _getFingering(pitch) {
    // Map the concert pitch to written alto fingering. Fold only the visual
    // part into the instrument's range, leaving the original audio untouched.
    let p = pitch + 9;
    while (p < 58) p += 12;
    while (p > 90) p -= 12;
    const active = { octave: p >= 74 };
    if (p >= 86) {
      active.palm_0 = true;
      active.palm_1 = p >= 87;
      active.palm_2 = p >= 89;
      active.side_2 = p >= 88;
    } else if (p <= 61) {
      active.B = active.A = active.G = active.F = active.E = active.D = true;
      active.lowC = true;
      active.lowB = p <= 59;
      active.lowBb = p === 58;
    } else {
      const keys = ['A', '', 'BAGFED', 'BAGFED', 'BAGFE', 'BAGF', 'BAGE', 'BAG', 'BAG', 'BA', 'B', 'B'];
      for (const key of keys[p % 12]) active[key] = true;
      active.lowEb = p % 12 === 3;
      active.Bis = p % 12 === 10;
    }
    return active;
  }

  onNoteOn(pitch, velocity = 0.8, time, track, duration) {
    super.onNoteOn(pitch, velocity, time, track, duration);
    this.airIntake.start(velocity);
    this.waves.emit(this.airIntake.velocity);
  }

  onNoteOff(pitch, force, track) {
    super.onNoteOff(pitch, force, track);
    const player = this.players[0];
    if (player.note) this.airIntake.start(player.note.velocity);
    else if (!player.hold && !player.attack) this.airIntake.stop();
  }

  reset() {
    this.notes.length = 0;
    const player = this.players[0];
    player.note = player.pulse = null;
    player.attack = false;
    player.hold = this.pressure = this.accent = 0;
    this.waves.reset();
    this.airIntake.stop(true);
    this._pose(null, 1);
  }

  _pose(note, amount) {
    const move = (from, to) => THREE.MathUtils.lerp(from, to, amount);
    this.octaveKey.rotation.x = move(this.octaveKey.rotation.x, note?.octave ? 0.11 : 0);
    for (const k of this.keyPads) {
      const down = note?.[k.id];
      k.group.rotation.y = move(k.group.rotation.y, down ? k.pressedAngle : k.restAngle);
      const pearl = k.pearlMesh.material;
      pearl.emissiveIntensity = move(pearl.emissiveIntensity, down ? 0.82 * note.velocity : 0);
    }
    for (const k of this.auxKeys) {
      const down = !!note?.[k.id];
      if (k.isBellKey || k.isLowerBodyKey) {
        k.group.position.x = move(k.group.position.x, k.baseX - (down ? 0.004 : 0));
        if (k.spatulaGroup) k.spatulaGroup.rotation.y = move(k.spatulaGroup.rotation.y, down ? -0.28 : 0);
      } else {
        k.group.rotation.y = move(k.group.rotation.y, down ? -0.32 : 0);
      }
    }
    const lift = this.pressure * 0.022 + this.accent * 0.013;
    const sway = Math.sin(this.time * 1.43);
    this.saxBody.position.set(0, 0.014 * sway + lift, 0.4 * lift);
    this.saxBody.rotation.set(-0.19 - lift, -1.04 + 0.028 * Math.sin(this.time * 0.92),
      -0.055 + 0.012 * sway - lift, 'YXZ');
  }

  update(dt) {
    this.time += dt;
    const player = this.players[0];
    if (player.attack) {
      this.accent = player.pulse.velocity;
      player.hold = 0.055;
      player.attack = false;
    }
    const note = player.note || (player.hold > 0 ? player.pulse : null);
    player.hold = Math.max(0, player.hold - dt);
    this.pressure = THREE.MathUtils.damp(this.pressure, note?.velocity ?? 0, 14, dt);
    this.accent *= Math.exp(-8 * dt);
    this._pose(note, 1 - Math.exp(-dt * (note ? 55 : 38)));
    if (!player.note && !player.hold && this.airIntake.active) this.airIntake.stop();
    this.airIntake.update(dt);
    this.waves.update(dt);
  }
}
