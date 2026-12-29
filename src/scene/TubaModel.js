import { pistonDetails, pistonRing } from './PistonDetails.js';
import * as THREE from 'three';

export class TubaModel {
  constructor(finishes) {
    this.group = new THREE.Group();
    this.finishes = finishes;
    this.valves = [];
    // Pearl button caps for finger buttons
    this.pearlMaterial = new THREE.MeshPhysicalMaterial({
      color: 0xf4f6f8,
      roughness: 0.22,
      metalness: 0.10,
      clearcoat: 0.95
    });

    // Mouthpiece cup interior depth
    this.cupInteriorMaterial = new THREE.MeshStandardMaterial({
      color: 0x7a7e86,
      roughness: 0.42,
      metalness: 0.80
    });
    this._buildTuba();
    pistonDetails(this, 'tuba');
    const ring = pistonRing(this.finishes.nickel);
    // Protection bands on the bottom bow, and a second tuning branch.
    const body = this.bellGroup.parent;
    for (const x of [-0.14, 0.14]) {
      ring(body, 0.025, x, -0.16, 0, 0.0022);
      ring(body, 0.026, x, -0.132, 0, 0.0016);
    }
    ring(body, 0.046, 0.14, 0.318, 0, 0.002);
    const path = new THREE.CatmullRomCurve3([
      [-0.074, 0.04, 0.081], [-0.107, 0.07, 0.095], [-0.107, 0.18, 0.099],
      [-0.082, 0.205, 0.099], [-0.057, 0.18, 0.099], [-0.057, 0.04, 0.083]
    ].map(point => new THREE.Vector3(...point)));
    body.add(new THREE.Mesh(new THREE.TubeGeometry(path, 48, 0.009, 16), this.finishes.gold));
    for (const x of [-0.107, -0.057]) ring(body, 0.010, x, 0.154, 0.099, 0.0015);
  }

  _buildTuba() {
    const tuba = new THREE.Group();

    // Helper: Straight brass tube between two points with cylinder
    const addTube = (parent, p1, p2, radius, material = this.finishes.gold) => {
      const v1 = new THREE.Vector3(...p1);
      const v2 = new THREE.Vector3(...p2);
      const distance = v1.distanceTo(v2);
      const geom = new THREE.CylinderGeometry(radius, radius, distance, 18);
      const mesh = new THREE.Mesh(geom, material);
      const mid = v1.clone().add(v2).multiplyScalar(0.5);
      mesh.position.copy(mid);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v2.clone().sub(v1).normalize());
      mesh.castShadow = true;
      parent.add(mesh);
      return mesh;
    };

    // Helper: Semicircular bend (torus segment)
    const addBend = (parent, center, radiusMajor, radiusTube, rotX = 0, rotY = 0, rotZ = 0, arc = Math.PI, material = this.finishes.gold) => {
      const geom = new THREE.TorusGeometry(radiusMajor, radiusTube, 16, 32, arc);
      const mesh = new THREE.Mesh(geom, material);
      mesh.position.set(...center);
      mesh.rotation.set(rotX, rotY, rotZ);
      mesh.castShadow = true;
      parent.add(mesh);
      return mesh;
    };

    // Helper: Collar ferrule
    const addCollar = (parent, x, y, z, r, len = 0.018, material = this.finishes.nickel) => {
      const geom = new THREE.CylinderGeometry(r * 1.25, r * 1.25, len, 16);
      const mesh = new THREE.Mesh(geom, material);
      mesh.position.set(x, y, z);
      parent.add(mesh);
      return mesh;
    };

    // =========================================================================
    // 1. MAIN CONICAL BODY & LARGE BOTTOM BOW (GRAN CODO INFERIOR)
    // =========================================================================
    // The bottom bow sweeps around the bottom of the instrument (Y = -0.16)
    // resting securely in the cradle
    const rBottomMajor = 0.14;
    const rBottomTube = 0.024; // Thick 48mm OD resonant bottom bow
    addBend(tuba, [0, -0.16, 0], rBottomMajor, rBottomTube, 0, 0, -Math.PI, Math.PI);

    // Left ascending branch (leads toward the upper loop)
    addTube(tuba, [-rBottomMajor, -0.16, 0], [-rBottomMajor, 0.22, 0], rBottomTube);

    // Right ascending branch: Main expansive branch flaring into the bell throat
    // Conical cylinder expanding from r=0.024 up to r=0.045 with 48 segments matching bell
    const mainBranchGeom = new THREE.CylinderGeometry(0.045, rBottomTube, 0.46, 48);
    const mainBranch = new THREE.Mesh(mainBranchGeom, this.finishes.gold);
    mainBranch.position.set(rBottomMajor, 0.07, 0);
    mainBranch.castShadow = true;
    tuba.add(mainBranch);

    // Top loop connecting left branch back into the inner body
    // Tube radius rBottomTube (0.024) precisely matches both left branch and middle return tube
    addBend(tuba, [-0.07, 0.22, 0], 0.07, rBottomTube, 0, 0, 0, Math.PI);

    // Decorative brass joining collar rings for the top loop junctions (Y = 0.22, Z = 0)
    const topCollarGeom = new THREE.TorusGeometry(rBottomTube + 0.0015, 0.0022, 14, 36);
    topCollarGeom.rotateX(Math.PI / 2);

    const topCollarLeft = new THREE.Mesh(topCollarGeom, this.finishes.gold);
    topCollarLeft.position.set(-rBottomMajor, 0.22, 0);
    topCollarLeft.castShadow = true;
    tuba.add(topCollarLeft);

    const topCollarRight = new THREE.Mesh(topCollarGeom, this.finishes.gold);
    topCollarRight.position.set(0, 0.22, 0);
    topCollarRight.castShadow = true;
    tuba.add(topCollarRight);

    // Middle body vertical return (coaxial with top loop at [0, 0.22, 0], in main plane Z = 0)
    // Tapers gently from r = 0.024 at top to r = 0.020 at bottom (Y = -0.10)
    const middleReturnGeom = new THREE.CylinderGeometry(0.024, 0.020, 0.32, 24);
    const middleReturn = new THREE.Mesh(middleReturnGeom, this.finishes.gold);
    middleReturn.position.set(0, 0.06, 0);
    middleReturn.castShadow = true;
    tuba.add(middleReturn);

    // Inner bottom bend connecting middle tube to the inner ascending tube
    addBend(tuba, [0.04, -0.10, 0], 0.04, 0.020, 0, 0, -Math.PI, Math.PI);

    // Inner ascending tube
    addTube(tuba, [0.08, -0.10, 0], [0.08, 0.12, 0], 0.020);

    // Smooth return crook connecting the inner tube into the 4th valve casing
    const valveExitCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.08, 0.12, 0),
      new THREE.Vector3(0.08, 0.09, 0.04),
      new THREE.Vector3(0.058, 0.05, 0.068),
      new THREE.Vector3(0.037, 0.04, 0.08)
    ]);
    const valveExitGeom = new THREE.TubeGeometry(valveExitCurve, 20, 0.013, 16, false);
    const valveExitMesh = new THREE.Mesh(valveExitGeom, this.finishes.gold);
    valveExitMesh.castShadow = true;
    tuba.add(valveExitMesh);

    // Braces reinforcing the main body branches in the body plane (Z = 0)
    const addBrace = (p1, p2) => {
      addTube(tuba, p1, p2, 0.0055, this.finishes.nickel);
    };
    addBrace([-rBottomMajor + 0.01, 0.12, 0], [0.0, 0.12, 0]);
    addBrace([-rBottomMajor + 0.01, -0.06, 0], [0.0, -0.06, 0]);
    addBrace([0.08, 0.02, 0], [rBottomMajor - 0.01, 0.02, 0]);

    // =========================================================================
    // 2. MONUMENTAL VERTICAL FLARED BELL ("CAMPANA")
    // =========================================================================
    // The bell rises coaxially and flush from the top of the main branch at (rBottomMajor, 0.30, 0),
    // expanding upward into the monumental upright flare
    const bellGroup = new THREE.Group();
    bellGroup.position.set(rBottomMajor, 0.30, 0);
    bellGroup.rotation.set(0, 0, 0); // Perfectly aligned and coaxial with main branch
    this.bellGroup = bellGroup;

    // Brass decorative joining collar ring at the seam (Y = 0.30)
    const bellCollarGeom = new THREE.TorusGeometry(0.0455, 0.0025, 12, 48);
    bellCollarGeom.rotateX(Math.PI / 2);
    const bellCollar = new THREE.Mesh(bellCollarGeom, this.finishes.gold);
    bellCollar.position.set(rBottomMajor, 0.30, 0);
    bellCollar.castShadow = true;
    tuba.add(bellCollar);

    const flarePoints = [];
    const segments = 32;
    const flareStartR = 0.045;  // Starts from throat radius
    const flareEndR = 0.215;    // Massive 43cm bell diameter
    const bellHeight = 0.38;

    for (let j = 0; j <= segments; j++) {
      const t = j / segments;
      // Exponential flare curve
      const r = flareStartR + (flareEndR - flareStartR) * Math.pow(t, 2.5);
      const y = t * bellHeight;
      flarePoints.push(new THREE.Vector2(r, y));
    }

    const bellGeom = new THREE.LatheGeometry(flarePoints, 48);
    const bellOuter = new THREE.Mesh(bellGeom, this.finishes.gold);
    bellOuter.castShadow = true;
    bellGroup.add(bellOuter);

    const bellInner = new THREE.Mesh(bellGeom, this.finishes.bell);
    bellGroup.add(bellInner);

    // Traditional rolled wire bead rim at the lip of the bell
    const bellRimGeom = new THREE.TorusGeometry(flareEndR, 0.006, 14, 48);
    bellRimGeom.rotateX(Math.PI / 2);
    const bellRim = new THREE.Mesh(bellRimGeom, this.finishes.gold);
    bellRim.position.y = bellHeight;
    bellGroup.add(bellRim);
    this.bellRim = bellRim;

    tuba.add(bellGroup);

    // =========================================================================
    // 3. FRONT-ACTION 4-VALVE BLOCK & SLIDES
    // =========================================================================
    // 4 front-action valves angled forward on the front of the body
    const valveBlockGroup = new THREE.Group();
    valveBlockGroup.position.set(-0.02, 0.04, 0.08);
    valveBlockGroup.rotation.set(0.18, 0, 0); // Angled comfortably forward

    const valveSpacing = 0.038;
    const casingRadius = 0.014;
    const casingHeight = 0.11;

    for (let i = 0; i < 4; i++) {
      const vx = (i - 1.5) * valveSpacing;

      // Outer valve casing (brass)
      const casing = new THREE.Mesh(
        new THREE.CylinderGeometry(casingRadius, casingRadius, casingHeight, 20),
        this.finishes.gold
      );
      casing.position.set(vx, 0, 0);
      casing.castShadow = true;
      valveBlockGroup.add(casing);

      // Nickel-silver bottom screw cap
      const bottomCap = new THREE.Mesh(
        new THREE.CylinderGeometry(casingRadius * 1.15, casingRadius * 1.15, 0.014, 18),
        this.finishes.nickel
      );
      bottomCap.position.set(vx, -casingHeight / 2 - 0.007, 0);
      valveBlockGroup.add(bottomCap);

      // Nickel-silver top screw cap / bushing
      const topCap = new THREE.Mesh(
        new THREE.CylinderGeometry(casingRadius * 1.15, casingRadius * 1.15, 0.014, 18),
        this.finishes.nickel
      );
      topCap.position.set(vx, casingHeight / 2 + 0.007, 0);
      valveBlockGroup.add(topCap);

      // Animated Piston Assembly (stem + finger button)
      const pistonGroup = new THREE.Group();
      pistonGroup.position.set(vx, casingHeight / 2 + 0.014, 0);

      // Nickel stem
      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0035, 0.0035, 0.032, 14),
        this.finishes.nickel
      );
      stem.scale.y = 1.45;
      stem.position.y = 0.009;
      pistonGroup.add(stem);

      // Flanged finger button base
      const buttonBase = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0125, 0.011, 0.008, 20),
        this.finishes.nickel
      );
      buttonBase.position.y = 0.032;
      pistonGroup.add(buttonBase);

      // Mother-of-pearl inlay disc
      const pearlInlay = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0105, 0.0105, 0.002, 20),
        this.pearlMaterial
      );
      pearlInlay.position.y = 0.036;
      pistonGroup.add(pearlInlay);

      valveBlockGroup.add(pistonGroup);

      this.valves.push({
        group: pistonGroup,
        baseY: casingHeight / 2 + 0.014
      });

      // Valve Tuning Slides (graduating loop lengths for valves 1, 2, 3, 4)
      const slideLengths = [0.08, 0.045, 0.12, 0.16];
      const sLen = slideLengths[i];
      const slideR = 0.0085;
      const slideBowR = 0.014;

      const slideGroup = new THREE.Group();
      slideGroup.position.set(vx, -0.02, 0);

      // Twin slide tubes pointing down
      addTube(slideGroup, [-slideBowR, 0, 0], [-slideBowR, -sLen, 0], slideR);
      addTube(slideGroup, [slideBowR, 0, 0], [slideBowR, -sLen, 0], slideR);
      // Semicircular bottom crook
      addBend(slideGroup, [0, -sLen, 0], slideBowR, slideR, 0, 0, -Math.PI, Math.PI);
      // Silver slide ferrules
      addCollar(slideGroup, -slideBowR, -0.01, 0, slideR);
      addCollar(slideGroup, slideBowR, -0.01, 0, slideR);

      valveBlockGroup.add(slideGroup);
    }

    tuba.add(valveBlockGroup);

    // =========================================================================
    // 4. LEADPIPE & SILVER MOUTHPIECE (BOQUILLA)
    // =========================================================================
    // Smooth curved leadpipe from valve 1 leading around to the tubist's mouth
    const leadpipeGroup = new THREE.Group();
    const lpPoints = [
      new THREE.Vector3(-0.08, 0.04, 0.08),
      new THREE.Vector3(-0.14, 0.06, 0.10),
      new THREE.Vector3(-0.18, 0.14, 0.14),
      new THREE.Vector3(-0.19, 0.22, 0.20),
      new THREE.Vector3(-0.18, 0.28, 0.26)
    ];
    const lpCurve = new THREE.CatmullRomCurve3(lpPoints);
    const lpGeom = new THREE.TubeGeometry(lpCurve, 28, 0.009, 14, false);
    const lpMesh = new THREE.Mesh(lpGeom, this.finishes.gold);
    lpMesh.castShadow = true;
    leadpipeGroup.add(lpMesh);

    // Receiver collar
    const receiverPos = lpPoints[lpPoints.length - 1];
    const receiver = new THREE.Mesh(
      new THREE.CylinderGeometry(0.013, 0.011, 0.028, 16),
      this.finishes.gold
    );
    receiver.position.copy(receiverPos);
    receiver.rotation.set(-0.35, 0, 0.12);
    leadpipeGroup.add(receiver);

    // Orchestral Deep Cup Mouthpiece (Boquilla de Tuba)
    const mpGroup = new THREE.Group();
    mpGroup.position.copy(receiverPos);
    mpGroup.rotation.set(-0.35, 0, 0.12);

    // Shank inserted into receiver
    const mpShank = new THREE.Mesh(
      new THREE.CylinderGeometry(0.009, 0.0075, 0.038, 16),
      this.finishes.nickel
    );
    mpShank.position.y = 0.024;
    mpGroup.add(mpShank);

    // Deep bell-shaped cup
    const mpCupGeom = new THREE.CylinderGeometry(0.022, 0.010, 0.034, 24);
    const mpCup = new THREE.Mesh(mpCupGeom, this.finishes.nickel);
    mpCup.position.y = 0.052;
    mpGroup.add(mpCup);

    // Wide rounded rim for comfortable embouchure
    const mpRimGeom = new THREE.TorusGeometry(0.021, 0.004, 14, 28);
    mpRimGeom.rotateX(Math.PI / 2);
    const mpRim = new THREE.Mesh(mpRimGeom, this.finishes.nickel);
    mpRim.position.y = 0.069;
    mpGroup.add(mpRim);

    // Interior depth cone
    const cupInterior = new THREE.Mesh(
      new THREE.ConeGeometry(0.017, 0.026, 20),
      this.cupInteriorMaterial
    );
    cupInterior.position.y = 0.056;
    cupInterior.rotation.x = Math.PI;
    mpGroup.add(cupInterior);

    this.mouthpieceRim = mpRim;
    leadpipeGroup.add(mpGroup);
    tuba.add(leadpipeGroup);

    this.group.add(tuba);
  }
}
