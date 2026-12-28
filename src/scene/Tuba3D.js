import * as THREE from 'three';
import gsap from 'gsap';
import { AirIntakeEffect } from './AirIntakeEffect.js';

/**
 * Tuba3D: Concert Grand BBb/CC Tuba
 * - Authentic large conical brass body with progressive bottom bow and expansive branches
 * - Monumental vertical flared bell ("campana") with rolled wire bead rim
 * - 4 animated front-action valve pistons with mother-of-pearl buttons and graduated valve slides
 * - Swept leadpipe with deep cup silver orchestral tuba mouthpiece and AirIntakeEffect
 * - Coaxial concert stage stand with heavy chrome base and padded cradle
 * - Interactive note-on acoustics: valve depression, low-frequency body recoil, and upward shockwave rings
 */
export class Tuba3D {
  constructor(scene, { section = false } = {}) {
    this.scene = scene;
    this.group = new THREE.Group();

    // Placed in the brass section (stage right, resonant bass anchor)
    this.group.position.set(4.55, 1.25, 0.45);
    // Angled slightly toward conductor and audience
    this.group.rotation.set(0.04, -0.28, 0.02);

    this.valves = [];
    this.bellMesh = null;
    this.tubaBody = null;
    this.shockwaveRings = [];
    this.airIntake = null;
    this.activeNoteCount = 0;
    this._airStopTimer = null;

    this._buildMaterials();
    if (!section) this._buildStand();
    this._buildTuba(section);
    if (!section) this._buildShockwaveRings();

    this.scene.add(this.group);
  }

  _buildMaterials() {
    // Rich, warm polished orchestral gold brass lacquer
    this.brassMaterial = new THREE.MeshPhysicalMaterial({
      color: 0xedba32,
      roughness: 0.13,
      metalness: 0.90,
      clearcoat: 0.85,
      clearcoatRoughness: 0.05
    });

    // Darker warm inner bell shade for acoustic depth
    this.innerBellMaterial = new THREE.MeshStandardMaterial({
      color: 0xc48c1a,
      roughness: 0.28,
      metalness: 0.82,
      side: THREE.BackSide
    });

    // Nickel-plated silver for valve casings, pistons, braces, and mouthpiece
    this.silverMaterial = new THREE.MeshPhysicalMaterial({
      color: 0xebedf2,
      roughness: 0.10,
      metalness: 0.95,
      clearcoat: 0.90,
      clearcoatRoughness: 0.04
    });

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

    // Heavy studio cast chrome base
    this.chromeMaterial = new THREE.MeshPhysicalMaterial({
      color: 0xe6e9ee,
      roughness: 0.12,
      metalness: 0.95,
      clearcoat: 0.90,
      clearcoatRoughness: 0.06
    });

    // Protective rubber pads and floor feet
    this.rubberMaterial = new THREE.MeshStandardMaterial({
      color: 0x141416,
      roughness: 0.80,
      metalness: 0.15
    });
  }

  _buildStand() {
    const stand = new THREE.Group();
    // Base rests on stage floor (world y = 0, group y = -1.25)
    stand.position.set(0, -1.25, 0);

    // 1. Heavy cast round chrome base with beveled edge
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.26, 0.035, 32),
      this.chromeMaterial
    );
    base.position.y = 0.0175;
    base.castShadow = true;
    stand.add(base);

    // 3 Black rubber floor feet
    for (let i = 0; i < 3; i++) {
      const angle = (i * Math.PI * 2) / 3;
      const foot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.020, 0.020, 0.010, 14),
        this.rubberMaterial
      );
      foot.position.set(Math.cos(angle) * 0.21, -0.005, Math.sin(angle) * 0.21);
      stand.add(foot);
    }

    // 2. Central vertical telescopic mast rising from base center
    const lowerMast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, 0.50, 18),
      this.chromeMaterial
    );
    lowerMast.position.set(0, 0.28, 0);
    stand.add(lowerMast);

    // Locking collar
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 0.045, 18),
      this.rubberMaterial
    );
    collar.position.set(0, 0.53, 0);
    stand.add(collar);

    const upperMast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.014, 0.40, 18),
      this.chromeMaterial
    );
    upperMast.position.set(0, 0.73, 0);
    stand.add(upperMast);

    // 3. Padded dual-prong cradle supporting the tuba's lower bow at Y = 0.92 in stand (group Y = -0.33)
    const cradleGroup = new THREE.Group();
    cradleGroup.position.set(0, 0.92, 0);

    const crossBar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, 0.24, 16),
      this.chromeMaterial
    );
    crossBar.rotation.z = Math.PI / 2;
    cradleGroup.add(crossBar);

    // Left and right padded prongs
    [-0.10, 0.10].forEach(x => {
      const prong = new THREE.Mesh(
        new THREE.CylinderGeometry(0.010, 0.010, 0.09, 14),
        this.rubberMaterial
      );
      prong.position.set(x, 0.045, 0);
      cradleGroup.add(prong);

      const tip = new THREE.Mesh(
        new THREE.SphereGeometry(0.013, 12, 12),
        this.rubberMaterial
      );
      tip.position.set(x, 0.09, 0);
      cradleGroup.add(tip);
    });

    stand.add(cradleGroup);
    this.group.add(stand);
  }

  _buildTuba(section) {
    const tuba = new THREE.Group();
    this.tubaBody = tuba;

    // Helper: Straight brass tube between two points with cylinder
    const addTube = (parent, p1, p2, radius, material = this.brassMaterial) => {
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
    const addBend = (parent, center, radiusMajor, radiusTube, rotX = 0, rotY = 0, rotZ = 0, arc = Math.PI, material = this.brassMaterial) => {
      const geom = new THREE.TorusGeometry(radiusMajor, radiusTube, 16, 32, arc);
      const mesh = new THREE.Mesh(geom, material);
      mesh.position.set(...center);
      mesh.rotation.set(rotX, rotY, rotZ);
      mesh.castShadow = true;
      parent.add(mesh);
      return mesh;
    };

    // Helper: Collar ferrule
    const addCollar = (parent, x, y, z, r, len = 0.018, material = this.silverMaterial) => {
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
    const mainBranch = new THREE.Mesh(mainBranchGeom, this.brassMaterial);
    mainBranch.position.set(rBottomMajor, 0.07, 0);
    mainBranch.castShadow = true;
    tuba.add(mainBranch);

    // Top loop connecting left branch back into the inner body
    // Tube radius rBottomTube (0.024) precisely matches both left branch and middle return tube
    addBend(tuba, [-0.07, 0.22, 0], 0.07, rBottomTube, 0, 0, 0, Math.PI);

    // Decorative brass joining collar rings for the top loop junctions (Y = 0.22, Z = 0)
    const topCollarGeom = new THREE.TorusGeometry(rBottomTube + 0.0015, 0.0022, 14, 36);
    topCollarGeom.rotateX(Math.PI / 2);

    const topCollarLeft = new THREE.Mesh(topCollarGeom, this.brassMaterial);
    topCollarLeft.position.set(-rBottomMajor, 0.22, 0);
    topCollarLeft.castShadow = true;
    tuba.add(topCollarLeft);

    const topCollarRight = new THREE.Mesh(topCollarGeom, this.brassMaterial);
    topCollarRight.position.set(0, 0.22, 0);
    topCollarRight.castShadow = true;
    tuba.add(topCollarRight);

    // Middle body vertical return (coaxial with top loop at [0, 0.22, 0], in main plane Z = 0)
    // Tapers gently from r = 0.024 at top to r = 0.020 at bottom (Y = -0.10)
    const middleReturnGeom = new THREE.CylinderGeometry(0.024, 0.020, 0.32, 24);
    const middleReturn = new THREE.Mesh(middleReturnGeom, this.brassMaterial);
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
    const valveExitMesh = new THREE.Mesh(valveExitGeom, this.brassMaterial);
    valveExitMesh.castShadow = true;
    tuba.add(valveExitMesh);

    // Braces reinforcing the main body branches in the body plane (Z = 0)
    const addBrace = (p1, p2) => {
      addTube(tuba, p1, p2, 0.0055, this.silverMaterial);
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
    const bellCollar = new THREE.Mesh(bellCollarGeom, this.brassMaterial);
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
    const bellOuter = new THREE.Mesh(bellGeom, this.brassMaterial);
    bellOuter.castShadow = true;
    bellGroup.add(bellOuter);
    this.bellMesh = bellOuter;

    const bellInner = new THREE.Mesh(bellGeom, this.innerBellMaterial);
    bellGroup.add(bellInner);

    // Traditional rolled wire bead rim at the lip of the bell
    const bellRimGeom = new THREE.TorusGeometry(flareEndR, 0.006, 14, 48);
    bellRimGeom.rotateX(Math.PI / 2);
    const bellRim = new THREE.Mesh(bellRimGeom, this.brassMaterial);
    bellRim.position.y = bellHeight;
    bellGroup.add(bellRim);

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
        this.brassMaterial
      );
      casing.position.set(vx, 0, 0);
      casing.castShadow = true;
      valveBlockGroup.add(casing);

      // Nickel-silver bottom screw cap
      const bottomCap = new THREE.Mesh(
        new THREE.CylinderGeometry(casingRadius * 1.15, casingRadius * 1.15, 0.014, 18),
        this.silverMaterial
      );
      bottomCap.position.set(vx, -casingHeight / 2 - 0.007, 0);
      valveBlockGroup.add(bottomCap);

      // Nickel-silver top screw cap / bushing
      const topCap = new THREE.Mesh(
        new THREE.CylinderGeometry(casingRadius * 1.15, casingRadius * 1.15, 0.014, 18),
        this.silverMaterial
      );
      topCap.position.set(vx, casingHeight / 2 + 0.007, 0);
      valveBlockGroup.add(topCap);

      // Animated Piston Assembly (stem + finger button)
      const pistonGroup = new THREE.Group();
      pistonGroup.position.set(vx, casingHeight / 2 + 0.014, 0);

      // Nickel stem
      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0035, 0.0035, 0.032, 14),
        this.silverMaterial
      );
      if (section) stem.scale.y = 1.45;
      stem.position.y = section ? 0.009 : 0.016;
      pistonGroup.add(stem);

      // Flanged finger button base
      const buttonBase = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0125, 0.011, 0.008, 20),
        this.silverMaterial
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
    const lpMesh = new THREE.Mesh(lpGeom, this.brassMaterial);
    lpMesh.castShadow = true;
    leadpipeGroup.add(lpMesh);

    // Receiver collar
    const receiverPos = lpPoints[lpPoints.length - 1];
    const receiver = new THREE.Mesh(
      new THREE.CylinderGeometry(0.013, 0.011, 0.028, 16),
      this.brassMaterial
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
      this.silverMaterial
    );
    mpShank.position.y = 0.024;
    mpGroup.add(mpShank);

    // Deep bell-shaped cup
    const mpCupGeom = new THREE.CylinderGeometry(0.022, 0.010, 0.034, 24);
    const mpCup = new THREE.Mesh(mpCupGeom, this.silverMaterial);
    mpCup.position.y = 0.052;
    mpGroup.add(mpCup);

    // Wide rounded rim for comfortable embouchure
    const mpRimGeom = new THREE.TorusGeometry(0.021, 0.004, 14, 28);
    mpRimGeom.rotateX(Math.PI / 2);
    const mpRim = new THREE.Mesh(mpRimGeom, this.silverMaterial);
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

    // Air intake effect in front of mouthpiece rim (inactive by default)
    if (!section) this.airIntake = new AirIntakeEffect(mpGroup, {
      origin: new THREE.Vector3(0, 0.075, 0),
      outwardDirection: new THREE.Vector3(0, 1, 0),
      distance: 0.18
    });
    this.airIntake?.stop(true);

    leadpipeGroup.add(mpGroup);
    tuba.add(leadpipeGroup);

    this.group.add(tuba);
  }

  _buildShockwaveRings() {
    // 4 concentric acoustic shockwave rings emerging upward from the bell flare
    for (let i = 0; i < 4; i++) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.07, 0.12, 28),
        new THREE.MeshBasicMaterial({
          color: 0xffe27a,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide
        })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, 0.39, 0);
      if (this.bellGroup) {
        this.bellGroup.add(ring);
      } else {
        this.group.add(ring);
      }
      this.shockwaveRings.push(ring);
    }
  }

  /**
   * Note-On Trigger:
   * - Animates 4 front-action valves using standard BBb/CC tuba fingerings
   * - Starts air intake particle stream entering the mouthpiece
   * - Heavy low-frequency body recoil kick
   * - Emits upward acoustic shockwave rings from the bell
   */
  onNoteOn(midiPitch, velocity = 0.8, eventTime = null, trackIndex = null, duration = 0.5) {
    const vel = Math.min(1.0, Math.max(0.2, velocity));

    // Clear any previous auto-stop timer and trigger air stream
    if (this._airStopTimer) {
      clearTimeout(this._airStopTimer);
      this._airStopTimer = null;
    }
    this.activeNoteCount = (this.activeNoteCount || 0) + 1;
    this.airIntake?.start(vel);

    // Fallback auto-stop if note duration elapses without a note-off event
    const noteDurationMs = (typeof duration === 'number' && duration > 0) ? Math.max(150, duration * 1000) : 600;
    this._airStopTimer = setTimeout(() => {
      this.activeNoteCount = 0;
      this.airIntake?.stop();
      this._airStopTimer = null;
    }, noteDurationMs);

    const pitchInOctave = midiPitch % 12;

    // Authentic Tuba 4-Valve Fingering Model (BBb/CC standard):
    // Open (0): Bb (10), F (5), D (2)
    // Valve 1 (whole step): 0, 3, 5, 7, 10
    // Valve 2 (half step): 1, 4, 6, 8, 11
    // Valve 3 (minor 3rd): 0, 2, 4, 7, 9
    // Valve 4 (fourth / low register extension): lower octave notes or low C/B/Bb
    const isLowRegister = midiPitch < 40;
    const v1 = [0, 3, 5, 7, 10].includes(pitchInOctave);
    const v2 = [1, 4, 6, 8, 11].includes(pitchInOctave);
    const v3 = [0, 2, 4, 7, 9].includes(pitchInOctave) && !v1;
    const v4 = isLowRegister && (pitchInOctave === 0 || pitchInOctave === 11 || pitchInOctave === 1);

    const valveStates = [v1, v2, v3, v4];

    this.valves.forEach((v, idx) => {
      const isDown = valveStates[idx] || (idx === 0 && Math.random() > 0.6);
      const targetY = isDown ? v.baseY - 0.016 : v.baseY;

      gsap.killTweensOf(v.group.position);
      gsap.to(v.group.position, {
        y: targetY,
        duration: 0.04,
        ease: 'power2.out',
        onComplete: () => {
          gsap.to(v.group.position, {
            y: v.baseY,
            duration: 0.16,
            delay: 0.08,
            ease: 'power1.in'
          });
        }
      });
    });

    // Heavy Low-Frequency Acoustic Recoil Kick
    if (this.tubaBody) {
      gsap.killTweensOf(this.tubaBody.position);
      gsap.killTweensOf(this.tubaBody.rotation);

      gsap.to(this.tubaBody.position, {
        y: -0.016 * vel, // Heavy downward pulse
        z: -0.012 * vel,
        duration: 0.06,
        ease: 'power2.out',
        yoyo: true,
        repeat: 1
      });

      gsap.to(this.tubaBody.rotation, {
        x: 0.022 * vel,
        duration: 0.07,
        ease: 'power2.out',
        yoyo: true,
        repeat: 1
      });
    }

    // Concentric Acoustic Shockwave Ring Ejection from the Bell
    const ring = this.shockwaveRings.find(r => r.material.opacity === 0) || this.shockwaveRings[0];
    if (ring) {
      gsap.killTweensOf(ring.position);
      gsap.killTweensOf(ring.scale);
      gsap.killTweensOf(ring.material);

      ring.position.set(0, 0.39, 0);
      ring.scale.set(1.0, 1.0, 1.0);
      ring.material.opacity = 0.85 * vel;

      gsap.to(ring.position, {
        y: 0.85 + (vel * 0.35),
        duration: 0.75,
        ease: 'power1.out'
      });

      gsap.to(ring.scale, {
        x: 2.8,
        y: 2.8,
        z: 2.8,
        duration: 0.75,
        ease: 'power1.out'
      });

      gsap.to(ring.material, {
        opacity: 0,
        duration: 0.75,
        ease: 'power2.in'
      });
    }
  }

  onNoteOff(midiPitch, force = false) {
    if (force) {
      this.activeNoteCount = 0;
      if (this._airStopTimer) {
        clearTimeout(this._airStopTimer);
        this._airStopTimer = null;
      }
      this.airIntake?.stop();
      return;
    }

    this.activeNoteCount = Math.max(0, (this.activeNoteCount || 0) - 1);
    if (this.activeNoteCount === 0) {
      if (this._airStopTimer) {
        clearTimeout(this._airStopTimer);
        this._airStopTimer = null;
      }
      this.airIntake?.stop();
    }
  }

  update(delta) {
    this.airIntake?.update(delta);

    // Subtle gentle orchestral idle breathing sway
    if (this.tubaBody) {
      this.tubaBody.rotation.y = Math.sin(Date.now() * 0.0014) * 0.008;
    }
  }

  dispose() {
    if (this._airStopTimer) {
      clearTimeout(this._airStopTimer);
      this._airStopTimer = null;
    }
    this.airIntake?.dispose();
    this.group.traverse(child => {
      if (child.isMesh) {
        if (child.geometry) child.geometry.dispose();
        if (child.material) {
          if (Array.isArray(child.material)) {
            child.material.forEach(m => m.dispose());
          } else {
            child.material.dispose();
          }
        }
      }
    });
    this.scene.remove(this.group);
  }
}
