import * as THREE from 'three';

export class TromboneModel {
  constructor(finishes) {
    this.group = new THREE.Group();
    this.finishes = finishes;
    // Mouthpiece cup interior depth material
    this.cupInteriorMaterial = new THREE.MeshStandardMaterial({
      color: 0x8a8e96,
      roughness: 0.40,
      metalness: 0.85
    });

    this.rubberMaterial = new THREE.MeshStandardMaterial({
      color: 0x161618,
      roughness: 0.75,
      metalness: 0.15
    });
    this.positionExtensions = [0, 0.08, 0.16, 0.25, 0.34, 0.43, 0.52];
    this._buildTrombone();
  }

  _buildTrombone() {
    // Tube radii
    const tr = 0.0075;       // Standard tubing outer radius (15mm OD)
    const trInner = 0.0062;  // Inner slide radius (12.4mm OD)
    const trOuter = 0.0078;  // Outer slide radius (15.6mm OD)
    const ferruleR = 0.0098; // Raised collar/ferrule radius

    // Vertical Y levels along X:
    const yBell = 0.170;         // Upper Level: Bell flare, bell pipe, upper tuning slide
    const yTuningLower = 0.090;  // Tuning Lower Level: Lower tuning slide pipe
    const ySlideUpper = 0.040;   // Slide Upper Level: Leadpipe with mouthpiece
    const ySlideLower = -0.040;  // Slide Lower Level: Lower slide tube

    // Overall instrument tilt pivot centered on middle tube axis (Y = 0.040, Z = 0)
    const pivot = new THREE.Group();
    pivot.position.set(0, ySlideUpper, 0);
    pivot.rotation.x = 0.16;

    const body = new THREE.Group();
    body.position.set(0, -ySlideUpper, 0);
    pivot.add(body);

    // Helper: Add straight horizontal tube along X
    const addXTube = (parent, xStart, xEnd, y, radius = tr, material = this.finishes.gold) => {
      const length = Math.abs(xEnd - xStart);
      const geom = new THREE.CylinderGeometry(radius, radius, length, 18);
      geom.rotateZ(Math.PI / 2);
      const mesh = new THREE.Mesh(geom, material);
      mesh.position.set((xStart + xEnd) / 2, y, 0);
      mesh.castShadow = true;
      parent.add(mesh);
      return mesh;
    };

    // Helper: Add 180° planar semicircular bend in XY plane at Z = 0
    const addXYBend = (parent, centerX, y1, y2, isLeftBend = false, radius = tr, material = this.finishes.gold) => {
      const bendR = Math.abs(y1 - y2) / 2;
      const centerY = (y1 + y2) / 2;
      const geom = new THREE.TorusGeometry(bendR, radius, 14, 28, Math.PI);
      geom.rotateZ(isLeftBend ? Math.PI / 2 : -Math.PI / 2);
      const mesh = new THREE.Mesh(geom, material);
      mesh.position.set(centerX, centerY, 0);
      mesh.castShadow = true;
      parent.add(mesh);
      return mesh;
    };

    // Helper: Add decorative ferrule / collar ring around horizontal tube
    const addFerrule = (parent, x, y, r = ferruleR, len = 0.014, material = this.finishes.gold) => {
      const geom = new THREE.CylinderGeometry(r, r, len, 16);
      geom.rotateZ(Math.PI / 2);
      const mesh = new THREE.Mesh(geom, material);
      mesh.position.set(x, y, 0);
      parent.add(mesh);
      return mesh;
    };

    // Helper: Add strictly vertical brace between two levels with end collar ferrules
    const addVerticalBrace = (parent, x, y1, y2, radius = 0.0045, material = this.finishes.gold) => {
      const length = Math.abs(y2 - y1);
      const geom = new THREE.CylinderGeometry(radius, radius, length, 16);
      const mesh = new THREE.Mesh(geom, material);
      mesh.position.set(x, (y1 + y2) / 2, 0);
      mesh.castShadow = true;
      parent.add(mesh);

      // Collar sleeves wrapping around horizontal pipes at joints
      const collarGeom = new THREE.CylinderGeometry(radius * 1.5, radius * 1.5, 0.014, 16);
      collarGeom.rotateZ(Math.PI / 2);

      const collarTop = new THREE.Mesh(collarGeom, material);
      collarTop.position.set(x, y1, 0);
      parent.add(collarTop);

      const collarBot = new THREE.Mesh(collarGeom, material);
      collarBot.position.set(x, y2, 0);
      parent.add(collarBot);

      return mesh;
    };

    // =========================================================================
    // 1. BELL SECTION (Y = 0.170): EXPONENTIAL FLARE & BELL PIPE
    // =========================================================================
    // Exponentially flared bell cone (opening pointing along -X)
    // Bell rim bottom is at Y = 0.170 - 0.095 = +0.075.
    // Upper slide tube is at Y = +0.040 (top surface at +0.048).
    // Result: ~2.7 cm of clean daylight space, ZERO clipping/penetration!
    const flarePoints = [];
    const segments = 32;
    const flareStartR = tr;   // 0.0075
    const flareEndR = 0.095;  // 19.0cm bell diameter
    const flareLength = 0.28;
    const bellThroatX = -0.100; // Throat starts at X = -0.100 and flares to X = -0.380

    for (let j = 0; j <= segments; j++) {
      const t = j / segments;
      // Smooth exponential flare curve matching reference photo media_1789189945850.png
      const r = flareStartR + (flareEndR - flareStartR) * Math.pow(t, 2.7);
      const x = t * flareLength;
      flarePoints.push(new THREE.Vector2(r, x));
    }

    const bellGeom = new THREE.LatheGeometry(flarePoints, 44);
    bellGeom.rotateZ(Math.PI / 2); // Opening points towards -X

    const bellOuter = new THREE.Mesh(bellGeom, this.finishes.gold);
    bellOuter.position.set(bellThroatX, yBell, 0);
    bellOuter.castShadow = true;
    body.add(bellOuter);

    const bellInner = new THREE.Mesh(bellGeom, this.finishes.bell);
    bellInner.position.set(bellThroatX, yBell, 0);
    body.add(bellInner);

    // Rolled rim bead at the bell opening (X = -0.380)
    const rimGeom = new THREE.TorusGeometry(flareEndR, 0.0035, 12, 44);
    rimGeom.rotateY(Math.PI / 2);
    const rim = new THREE.Mesh(rimGeom, this.finishes.gold);
    rim.position.set(bellThroatX - flareLength, yBell, 0);
    body.add(rim);
    this.bellRim = rim;

    // Bell Pipe running straight back from throat (X = -0.100) to rear tuning slide (X = 0.500)
    addXTube(body, bellThroatX, 0.280, yBell);
    addFerrule(body, 0.280, yBell);
    addXTube(body, 0.280, 0.500, yBell);

    // =========================================================================
    // 2. REAR TUNING SLIDE (FAR RIGHT, X = 0.060 to 0.500)
    // =========================================================================
    // The Middle Tube (Y = ySlideUpper = 0.040) is the continuous straight tube that connects
    // the rear tuning crook directly to the stationary inner slide tube!
    // NO GOOSENECK: Tube runs completely straight from X = 0.500 to X = 0.060 (gold brass)
    // and continues from X = 0.060 to X = -0.650 (nickel-silver inner slide tube).
    addXTube(body, 0.060, 0.280, ySlideUpper);
    addFerrule(body, 0.280, ySlideUpper);
    addXTube(body, 0.280, 0.500, ySlideUpper);

    // Rear 180° Semicircular Tuning Bow connecting Bell pipe (Y = 0.170) and Middle tube (Y = 0.040) at X = 0.500
    addXYBend(body, 0.500, yBell, ySlideUpper, false);

    // Rear Tuning Slide Vertical Braces (inside rear loop, matching reference render)
    addVerticalBrace(body, 0.440, yBell, ySlideUpper, 0.0042);
    addVerticalBrace(body, 0.340, yBell, ySlideUpper, 0.0042);

    // Counterweight Medallion (Circular Disc on rear brace at X = 0.440)
    const cwYCenter = (yBell + ySlideUpper) / 2; // Y = 0.105
    const cwDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.024, 0.024, 0.008, 28),
      this.finishes.gold
    );
    cwDisc.position.set(0.440, cwYCenter, 0);
    cwDisc.rotateX(Math.PI / 2);
    body.add(cwDisc);

    // Silver inner bezel ring on counterweight
    const cwBezel = new THREE.Mesh(
      new THREE.TorusGeometry(0.016, 0.0020, 10, 28),
      this.finishes.nickel
    );
    cwBezel.position.set(0.440, cwYCenter, 0.0045);
    body.add(cwBezel);

    // =========================================================================
    // 3. BRACES & JUNCTION SUPPORTS
    // =========================================================================
    // Main Bell Support Brace connecting Bell Pipe (Y = 0.170) to Middle tube (Y = 0.040) under the bell throat at X = 0.060
    addVerticalBrace(body, 0.060, yBell, ySlideUpper, 0.0050);

    // =========================================================================
    // 4. SLIDE ASSEMBLY (Rotated around Middle Tube axis: Y = 0.040, Z = 0)
    // =========================================================================
    // Offset the slide from the bell while keeping the inner and outer tubes aligned.
    const slideDist = Math.abs(ySlideUpper - ySlideLower); // 0.080m spacing
    const slideAssembly = new THREE.Group();
    slideAssembly.position.set(0, ySlideUpper, 0);

    slideAssembly.rotation.x = 0.26;

    // B. Inner Slide Brace at X = 0.020 connecting Upper slide tube (y = 0) and Lower slide tube (y = -slideDist)
    addVerticalBrace(slideAssembly, 0.020, 0, -slideDist, 0.0045, this.finishes.nickel);

    // =========================================================================
    // 5. MOUTHPIECE (BOQUILLA) - INCRUSTADA EN EL TUBO DE LA VARA (LEADPIPE)
    // =========================================================================
    // The Lower Slide Tube ends at X = 0.060 with a brass receiver collar ferrule.
    // The silver mouthpiece is inserted directly ("incrustada") into this collar pointing rearward (+X).
    // Completely unobstructed space behind the rim for AirIntakeEffect.
    const mpReceiver = new THREE.Mesh(
      new THREE.CylinderGeometry(tr * 1.35, tr * 1.18, 0.024, 16).rotateZ(Math.PI / 2),
      this.finishes.gold
    );
    mpReceiver.position.set(0.060, -slideDist, 0);
    slideAssembly.add(mpReceiver);

    const mpGroup = new THREE.Group();
    mpGroup.position.set(0.060, -slideDist, 0);

    // Mouthpiece Shank inserted into the receiver
    const mpShank = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0068, 0.0060, 0.028, 16).rotateZ(-Math.PI / 2),
      this.finishes.nickel
    );
    mpShank.position.x = 0.014;
    mpGroup.add(mpShank);

    // Throat collar ring
    const mpRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.0078, 0.0016, 8, 18).rotateY(Math.PI / 2),
      this.finishes.nickel
    );
    mpRing.position.x = 0.028;
    mpGroup.add(mpRing);

    // Flared Cup (Copa profunda de trombón tenor)
    const mpCupGeom = new THREE.CylinderGeometry(0.0185, 0.0078, 0.026, 24);
    mpCupGeom.rotateZ(-Math.PI / 2);
    const mpCup = new THREE.Mesh(mpCupGeom, this.finishes.nickel);
    mpCup.position.x = 0.041;
    mpGroup.add(mpCup);

    // Rounded comfortable mouthpiece rim facing +X
    const mpRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.0175, 0.0035, 12, 24).rotateY(Math.PI / 2),
      this.finishes.nickel
    );
    mpRim.position.x = 0.054;
    mpGroup.add(mpRim);

    // Cup interior depth cone
    const cupInterior = new THREE.Mesh(
      new THREE.ConeGeometry(0.0145, 0.020, 18).rotateZ(Math.PI / 2),
      this.cupInteriorMaterial
    );
    cupInterior.position.x = 0.044;
    mpGroup.add(cupInterior);

    this.mouthpieceRim = mpRim;
    slideAssembly.add(mpGroup);

    // =========================================================================
    // 6. STATIONARY INNER SLIDE (Nickel-Silver Tubes, X = 0.060 to -0.650)
    // =========================================================================
    // Upper inner slide tube (at rotation axis y = 0)
    addXTube(slideAssembly, 0.060, -0.650, 0, trInner, this.finishes.nickel);
    addFerrule(slideAssembly, 0.060, 0, ferruleR, 0.016);

    // Lower inner slide tube (Leadpipe, y = -slideDist)
    addXTube(slideAssembly, 0.060, -0.650, -slideDist, trInner, this.finishes.nickel);

    // =========================================================================
    // 7. MOVING OUTER SLIDE (Gold Brass Telescoping Slide)
    // =========================================================================
    this.slideGroup = new THREE.Group();

    // In 1st position (closed), outer slide extends from X = -0.020 down to X = -0.680
    // Upper outer tube (y = 0)
    addXTube(this.slideGroup, -0.020, -0.680, 0, trOuter, this.finishes.gold);
    addFerrule(this.slideGroup, -0.020, 0, ferruleR, 0.014);

    // Lower outer tube (y = -slideDist)
    addXTube(this.slideGroup, -0.020, -0.680, -slideDist, trOuter, this.finishes.gold);
    addFerrule(this.slideGroup, -0.020, -slideDist, ferruleR, 0.014);

    // Outer Slide 180° Semicircular U-Bow at the far front (X = -0.680)
    addXYBend(this.slideGroup, -0.680, 0, -slideDist, true, trOuter, this.finishes.gold);
    addFerrule(this.slideGroup, -0.672, 0, ferruleR, 0.012);
    addFerrule(this.slideGroup, -0.672, -slideDist, ferruleR, 0.012);

    // Rubber protective bumper tip at the very apex of the slide bow
    const slideBumper = new THREE.Mesh(
      new THREE.SphereGeometry(0.010, 12, 12),
      this.rubberMaterial
    );
    const slideBowApex = -0.680 - (slideDist / 2) - 0.004;
    slideBumper.position.set(slideBowApex, -slideDist / 2, 0);
    this.slideGroup.add(slideBumper);

    // Water Key (Llave de desagüe / spit valve) on the front slide bow
    const waterKeyArm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0018, 0.0018, 0.022, 10),
      this.finishes.gold
    );
    waterKeyArm.position.set(-0.702, -slideDist + 0.001, 0);
    waterKeyArm.rotateZ(Math.PI / 4);
    this.slideGroup.add(waterKeyArm);

    // Moving Outer Slide Grip Brace at X = -0.060 (where trombonist grips the slide)
    addVerticalBrace(this.slideGroup, -0.060, 0, -slideDist, 0.0050);

    slideAssembly.add(this.slideGroup);
    body.add(slideAssembly);
    this.group.add(pivot);
  }
}
