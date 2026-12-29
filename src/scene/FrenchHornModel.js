import * as THREE from 'three';

export class FrenchHornModel {
  static moveRotor = moveRotor;

  constructor(finishes) {
    this.group = new THREE.Group();
    this.finishes = finishes;
    this.valves = [];
    this._buildFrenchHorn();
    hornMechanics(this);
  }

  _buildFrenchHorn() {
    const horn = new THREE.Group();
    this.hornBody = horn;
    horn.position.set(0, 0, 0);

    const tubeRadius = 0.009;
    const coilRadius = 0.16;

    // 1. Outer Coil Loop (Main Body Circular Hoop in XY plane)
    const outerCoil = new THREE.Mesh(
      new THREE.TorusGeometry(coilRadius, tubeRadius, 16, 48),
      this.finishes.gold
    );
    horn.add(outerCoil);

    // 2. Inner Secondary Coil Loop (F-attachment branch)
    const innerCoil = new THREE.Mesh(
      new THREE.TorusGeometry(coilRadius * 0.72, tubeRadius * 0.90, 16, 40),
      this.finishes.gold
    );
    innerCoil.position.set(0.012, -0.010, -0.006);
    horn.add(innerCoil);

    // 3. Third Inner Loop
    const thirdCoil = new THREE.Mesh(
      new THREE.TorusGeometry(coilRadius * 0.48, tubeRadius * 0.85, 14, 32),
      this.finishes.gold
    );
    thirdCoil.position.set(-0.010, -0.018, 0.006);
    horn.add(thirdCoil);

    // 4. Leadpipe & Conical Mouthpiece (runs up the left side towards 10 o'clock)
    const leadCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.04, 0.02, 0.041),
      new THREE.Vector3(-0.10, 0.07, 0.015),
      new THREE.Vector3(-0.16, 0.12, 0.020),
      new THREE.Vector3(-0.21, 0.16, 0.025)
    ]);
    const leadpipe = new THREE.Mesh(
      new THREE.TubeGeometry(leadCurve, 20, 0.0075, 14, false),
      this.finishes.gold
    );
    horn.add(leadpipe);

    // Conical French Horn Mouthpiece pointing up and left
    const mpGroup = new THREE.Group();
    mpGroup.position.set(-0.21, 0.16, 0.025);
    mpGroup.rotation.z = 0.68;
    mpGroup.rotation.x = -0.15;

    // Conical cup
    const mpCup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.0055, 0.035, 16),
      this.finishes.nickel
    );
    mpCup.position.y = 0.018;
    mpGroup.add(mpCup);

    // Mouthpiece Rim
    const mpRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.012, 0.0025, 8, 16),
      this.finishes.nickel
    );
    mpRim.position.y = 0.035;
    mpRim.rotation.x = Math.PI / 2;
    mpGroup.add(mpRim);
    this.mouthpieceRim = mpRim;
    // Shank
    const mpShank = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0050, 0.0042, 0.025, 14),
      this.finishes.nickel
    );
    mpShank.position.y = -0.012;
    mpGroup.add(mpShank);

    horn.add(mpGroup);

    // 5. Rotary Valve Cluster (3 rotary valves inside the upper-left of the hoop)
    const valveCluster = new THREE.Group();
    valveCluster.position.set(-0.02, 0.02, 0.041);

    for (let i = 0; i < 3; i++) {
      const vGroup = new THREE.Group();
      const xOff = (i - 1) * 0.032;
      const yOff = -(i - 1) * 0.012;
      vGroup.position.set(xOff, yOff, 0);

      // Cylindrical rotor casing oriented along Z
      const rotorCasing = new THREE.Mesh(
        new THREE.CylinderGeometry(0.014, 0.014, 0.022, 18).rotateX(Math.PI / 2),
        this.finishes.gold
      );
      vGroup.add(rotorCasing);

      // Silver rotor end caps with spindle screws
      const capFront = new THREE.Mesh(
        new THREE.CylinderGeometry(0.011, 0.011, 0.003, 16).rotateX(Math.PI / 2),
        this.finishes.nickel
      );
      capFront.position.z = 0.012;
      vGroup.add(capFront);

      const capBack = new THREE.Mesh(
        new THREE.CylinderGeometry(0.011, 0.011, 0.003, 16).rotateX(Math.PI / 2),
        this.finishes.nickel
      );
      capBack.position.z = -0.012;
      vGroup.add(capBack);

      // Spatula lever extending upwards towards 11 o'clock
      const spatulaGroup = new THREE.Group();
      spatulaGroup.position.set(0, 0.018, 0.006);

      const spatulaStem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0022, 0.0022, 0.038, 8),
        this.finishes.nickel
      );
      spatulaStem.position.set(-0.006, 0.018, 0);
      spatulaStem.rotation.z = 0.35;
      spatulaGroup.add(spatulaStem);

      // Oval paddle button for finger
      const spatulaPaddle = new THREE.Mesh(
        new THREE.SphereGeometry(1, 18, 10).scale(0.010, 0.0025, 0.013),
        this.finishes.nickel
      );
      spatulaPaddle.position.set(-0.012, 0.038, 0.002);
      spatulaPaddle.rotation.z = 0.35;
      spatulaGroup.add(spatulaPaddle);

      vGroup.add(spatulaGroup);

      valveCluster.add(vGroup);
      this.valves.push({
        group: spatulaGroup,
        baseY: 0.018
      });
    }

    horn.add(valveCluster);

    // Cross braces connecting the coils in the XY plane
    const brace1 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0028, 0.0028, 0.045, 8).rotateZ(0.5),
      this.finishes.nickel
    );
    brace1.position.set(-0.105, -0.082, -0.003);
    brace1.rotation.z = -1.48;
    brace1.scale.y = 1.32;
    horn.add(brace1);

    const brace2 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0028, 0.0028, 0.045, 8).rotateZ(-0.5),
      this.finishes.nickel
    );
    brace2.position.set(0.103, -0.106, -0.003);
    brace2.rotation.z = 1.28;
    horn.add(brace2);

    // Bell branch and flared bell
    const rBranch = tubeRadius * 1.35; // ~0.012
    // Curves smoothly from top of outer coil (12 o'clock) around to the right and forward (+Z) towards the audience
    const bellCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, coilRadius, 0.005),
      new THREE.Vector3(0.10, coilRadius * 0.90, 0.040),
      new THREE.Vector3(0.16, coilRadius * 0.50, 0.120),
      new THREE.Vector3(0.17, 0.06, 0.220)
    ]);
    const bellBranch = new THREE.Mesh(
      new THREE.TubeGeometry(bellCurve, 24, rBranch, 16, false),
      this.finishes.gold
    );
    horn.add(bellBranch);

    // Flared Bell ("Trompa / Pavillon"):
    // Seamlessly aligned with the end tangent of bellBranch, flaring forward into an authentic French horn bell
    const endPoint = bellCurve.getPointAt(1);
    const endTangent = bellCurve.getTangentAt(1).normalize();

    const bellFlareGroup = new THREE.Group();
    bellFlareGroup.position.copy(endPoint);
    // Align local +Y axis directly along endTangent (projecting forward towards audience):
    bellFlareGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), endTangent);

    // Profile curve for authentic exponential bell flare:
    // Starts at rBranch (seamless connection) and curves smoothly into wide 29cm flare
    const bellLength = 0.19;
    const rRim = 0.145;
    const bellProfilePoints = [];
    const bellSegments = 32;

    for (let s = 0; s <= bellSegments; s++) {
      const t = s / bellSegments; // 0 to 1 along length
      // Exponential flare: gentle expansion in throat, dramatic flare at rim
      const r = rBranch + (rRim - rBranch) * Math.pow(t, 3.4);
      const y = t * bellLength;
      bellProfilePoints.push(new THREE.Vector2(r, y));
    }

    // Outer bell lathe geometry (double-sided reflective brass)
    const bellGeom = new THREE.LatheGeometry(bellProfilePoints, 40);
    const bellOuter = new THREE.Mesh(bellGeom, this.finishes.gold);
    bellFlareGroup.add(bellOuter);

    // Inner bell lining with warm darker gold for acoustic cavity depth
    const innerPoints = bellProfilePoints.map(p => new THREE.Vector2(Math.max(0.002, p.x - 0.0012), p.y));
    const bellInnerGeom = new THREE.LatheGeometry(innerPoints, 40);
    const bellInner = new THREE.Mesh(bellInnerGeom, this.finishes.bell);
    bellFlareGroup.add(bellInner);

    // Traditional rolled wire bead rim at the lip of the bell
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(rRim, 0.0045, 12, 40),
      this.finishes.gold
    );
    rim.position.y = bellLength;
    rim.rotation.x = Math.PI / 2;
    bellFlareGroup.add(rim);
    this.bellRim = rim;

    horn.add(bellFlareGroup);

    this.group.add(horn);
  }
}

// The two pins and the fixed-length link are measured in metres.
const leverPin = new THREE.Vector3(-0.005, 0.014, 0.010);
const crankPin = new THREE.Vector3(0.005, 0, 0.002);
const linkLength = 0.0288;
const axis = new THREE.Vector3(0, 1, 0);
const pivot = new THREE.Vector3();
const offset = new THREE.Vector3();

function moveRotor({ group, rotor, link, travel }) {
  rotor.rotation.z = travel * Math.PI / 2;
  pivot.copy(crankPin).applyQuaternion(rotor.quaternion).add(rotor.position);
  offset.subVectors(group.position, pivot);
  // Solve |offset + Rx(angle) * leverPin| = linkLength for the lever angle.
  // This keeps the rod rigid during the full quarter turn of the eccentric.
  const u = offset.y * leverPin.y + offset.z * leverPin.z;
  const v = offset.z * leverPin.y - offset.y * leverPin.z;
  const w = (linkLength ** 2 - offset.lengthSq() - leverPin.lengthSq()) / 2 - offset.x * leverPin.x;
  group.rotation.x = Math.atan2(v, u) + Math.acos(THREE.MathUtils.clamp(w / Math.hypot(u, v), -1, 1));
  offset.copy(leverPin).applyQuaternion(group.quaternion).add(group.position).sub(pivot);
  link.position.copy(pivot).addScaledVector(offset, 0.5);
  link.quaternion.setFromUnitVectors(axis, offset.normalize());
}

function hornMechanics(model) {
  const part = (parent, geometry, material, x, y, z) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  const nickel = model.finishes.nickel;
  const winding = new THREE.CatmullRomCurve3([
    [0.012, 0.009, 0.041], [0.071, 0.052, 0.02], [0.092, 0.098, 0.018],
    [0.04, 0.131, 0.018], [-0.074, 0.108, 0.016], [-0.121, 0.035, 0.024],
    [-0.116, -0.071, 0.03], [-0.044, -0.117, 0.018], [0.058, -0.083, 0],
    [0.056, -0.023, -0.008], [0.012, 0.009, 0.033]
  ].map(point => new THREE.Vector3(...point)));
  part(model.hornBody, new THREE.TubeGeometry(winding, 90, 0.0068, 12), model.finishes.gold, 0, 0, 0);
  part(model.hornBody, new THREE.CylinderGeometry(0.004, 0.004, 0.095, 12).rotateZ(-1.18),
    nickel, 0.108, 0.032, 0);
  model.valves.forEach(({ group }, i) => {
    const casing = group.parent;
    // Separate valve loops of different lengths, with paired nickel ferrules.
    const length = [0.092, 0.061, 0.112][i];
    const curve = new THREE.CatmullRomCurve3([
      [-0.008, -0.005, 0], [-0.012, -0.019, 0.024], [-0.012, -length, 0.031],
      [0, -length - 0.012, 0.031], [0.012, -length, 0.031], [0.012, -0.019, 0.024], [0.008, -0.005, 0]
    ].map(p => new THREE.Vector3(...p)));
    part(casing, new THREE.TubeGeometry(curve, 48, 0.0048, 10), model.finishes.gold, 0, 0, 0);
    for (const x of [-0.012, 0.012]) {
      part(casing, new THREE.CylinderGeometry(0.0058, 0.0058, 0.01, 16), nickel, x, -0.034, 0.027);
    }
    part(casing, new THREE.CylinderGeometry(0.003, 0.003, 0.026, 12), nickel, 0, 0.012, 0.005);
    part(casing, new THREE.CylinderGeometry(0.003, 0.003, 0.03, 12).rotateZ(Math.PI / 2), nickel, 0, 0.018, 0.006);
    if (i !== 2) {
      part(casing, new THREE.CylinderGeometry(0.005, 0.005, 0.029, 14).rotateZ(1.212),
        model.finishes.gold, 0.016, -0.006, 0);
    }
    // Crank and ball joint on the lever. Keep the link independent of both pivots.
    part(group, new THREE.CylinderGeometry(0.0022, 0.0022, 0.012, 12).rotateX(Math.PI / 2),
      nickel, leverPin.x, leverPin.y, leverPin.z / 2);
    const link = part(casing, new THREE.CylinderGeometry(0.0015, 0.0015, linkLength, 10), nickel, 0, 0, 0);
    link.name = 'link-' + i;
    const rotor = new THREE.Group();
    rotor.name = 'rotor-' + i;
    rotor.position.z = 0.015;
    casing.add(rotor);
    part(rotor, new THREE.BoxGeometry(0.011, 0.005, 0.004), model.finishes.gold, 0.0025, 0, 0);
    part(rotor, new THREE.CylinderGeometry(0.003, 0.003, 0.004, 12).rotateX(Math.PI / 2), nickel, crankPin.x, crankPin.y, crankPin.z);
  });
}
