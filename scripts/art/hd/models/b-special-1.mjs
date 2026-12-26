/**
 * Nod Stealth Tank (Ezekiel's Wheel / F-117-inspired faceted stealth wedge)
 * Spec: specs/units/nod-stealth-tank.spec.json
 * Facing North (-Z), +Y up, +X East. 12.0 px/m inside 96x96 (8.0m x 8.0m).
 */

function buildFacetedGeometry(THREE, tris, outwardOrigin = [0, 0.45, 0]) {
  const positions = [];
  const uvs = [];
  const ox = outwardOrigin[0];
  const oy = outwardOrigin[1];
  const oz = outwardOrigin[2];

  const va = new THREE.Vector3();
  const vb = new THREE.Vector3();
  const vc = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const nrm = new THREE.Vector3();
  const out = new THREE.Vector3();

  for (const [p0, p1, p2] of tris) {
    va.set(p0[0], p0[1], p0[2]);
    vb.set(p1[0], p1[1], p1[2]);
    vc.set(p2[0], p2[1], p2[2]);

    ab.subVectors(vb, va);
    ac.subVectors(vc, va);
    nrm.crossVectors(ab, ac);

    const cx = (p0[0] + p1[0] + p2[0]) / 3 - ox;
    const cy = (p0[1] + p1[1] + p2[1]) / 3 - oy;
    const cz = (p0[2] + p1[2] + p2[2]) / 3 - oz;
    out.set(cx, cy, cz);

    const ordered = nrm.dot(out) >= 0 ? [p0, p1, p2] : [p0, p2, p1];
    for (const p of ordered) {
      positions.push(p[0], p[1], p[2]);
      // World-scaled planar UVs so procedural panel seams/rivets map cleanly
      uvs.push(p[0] * 0.32 + 0.5, p[2] * 0.24 + 0.5 + p[1] * 0.15);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

function mirrorTri(tri) {
  return tri.map(([x, y, z]) => [-x, y, z]);
}

function addSymQuad(tris, a, b, c, d) {
  tris.push([a, b, c], [a, c, d]);
  tris.push(mirrorTri([a, b, c]), mirrorTri([a, c, d]));
}

function addSymTri(tris, a, b, c) {
  tris.push([a, b, c]);
  tris.push(mirrorTri([a, b, c]));
}

/**
 * Constructs the faceted F-117 wedge geometry groups partitioned by armor shade.
 */
function createStealthChassisGeometries(THREE) {
  // Key symmetric vertices (right side +X, mirrored automatically to -X)
  const prowTip = [0, 0.42, -2.52];
  const prowUnder = [0, 0.24, -2.18];
  const noseRidge = [0, 0.68, -1.78];
  const canopyFront = [0, 0.94, -1.25];
  const canopyApex = [0, 1.15, -0.62];
  const spineMid = [0, 1.04, 0.42];
  const spineRear = [0, 0.88, 1.48];
  const tailNotch = [0, 0.62, 1.80];
  const tailBottom = [0, 0.28, 1.65];

  // Beltline / outer chine ridge (+X)
  const chineFore = [0.98, 0.54, -1.28];
  const chineWingFront = [1.82, 0.56, 0.18];
  const chineWingRear = [1.90, 0.54, 1.32];
  const chineTail = [1.08, 0.52, 1.98];

  // Lower skirt bevel (+X)
  const skirtFore = [0.84, 0.26, -1.18];
  const skirtWingFront = [1.66, 0.26, 0.22];
  const skirtWingRear = [1.74, 0.26, 1.28];
  const skirtTail = [0.96, 0.26, 1.82];

  // Upper deck shoulder crease (+X)
  const deckFore = [0.58, 0.84, -1.02];
  const deckMid = [1.12, 0.84, 0.24];
  const deckRear = [1.02, 0.78, 1.46];

  const highlightTris = [];
  const primaryTris = [];
  const midTris = [];
  const shadowTris = [];

  // Upper nose glacis & central stealth spine (Highlight armor)
  addSymTri(highlightTris, prowTip, noseRidge, chineFore);
  addSymTri(highlightTris, noseRidge, canopyFront, deckFore);
  addSymTri(highlightTris, noseRidge, deckFore, chineFore);
  addSymTri(highlightTris, canopyFront, canopyApex, deckFore);
  addSymQuad(highlightTris, canopyApex, spineMid, deckMid, deckFore);
  addSymQuad(highlightTris, spineMid, spineRear, deckRear, deckMid);

  // Main swept delta wings (Primary obsidian armor)
  addSymQuad(primaryTris, deckFore, deckMid, chineWingFront, chineFore);
  addSymQuad(primaryTris, deckMid, deckRear, chineWingRear, chineWingFront);
  addSymTri(primaryTris, deckRear, chineTail, chineWingRear);
  addSymTri(primaryTris, spineRear, tailNotch, deckRear);
  addSymTri(primaryTris, deckRear, tailNotch, chineTail);

  // Lower angled stealth skirts / tumblehome overhang (Mid-shadow armor)
  addSymTri(midTris, prowTip, chineFore, skirtFore);
  addSymTri(midTris, prowTip, skirtFore, prowUnder);
  addSymQuad(midTris, chineFore, chineWingFront, skirtWingFront, skirtFore);
  addSymQuad(midTris, chineWingFront, chineWingRear, skirtWingRear, skirtWingFront);
  addSymQuad(midTris, chineWingRear, chineTail, skirtTail, skirtWingRear);
  addSymQuad(midTris, chineTail, tailNotch, tailBottom, skirtTail);

  // Undercarriage belly pan (Deep shadow)
  addSymTri(shadowTris, prowUnder, skirtFore, [0, 0.22, -0.5]);
  addSymQuad(shadowTris, [0, 0.22, -0.5], skirtFore, skirtWingFront, [0, 0.22, 0.4]);
  addSymQuad(shadowTris, [0, 0.22, 0.4], skirtWingFront, skirtWingRear, [0, 0.22, 1.25]);
  addSymQuad(shadowTris, [0, 0.22, 1.25], skirtWingRear, skirtTail, tailBottom);

  return {
    highlightGeo: buildFacetedGeometry(THREE, highlightTris),
    primaryGeo: buildFacetedGeometry(THREE, primaryTris),
    midGeo: buildFacetedGeometry(THREE, midTris),
    shadowGeo: buildFacetedGeometry(THREE, shadowTris)
  };
}

export function buildUnit(THREE, materials, spec) {
  const pal = spec.palette || materials.PALETTES.nod;

  // Nod obsidian stealth armor materials
  const armorHighlight = materials.createArmorMaterial(pal.armorHighlight, {
    seed: 41,
    seamCount: 3,
    rivetDensity: 0.5,
    roughness: 0.48,
    metalness: 0.34
  });
  const armorPrimary = materials.createArmorMaterial(pal.armorPrimary, {
    seed: 42,
    seamCount: 4,
    rivetDensity: 0.6,
    roughness: 0.58,
    metalness: 0.28
  });
  const armorMid = materials.createArmorMaterial(pal.armorMid, {
    seed: 43,
    seamCount: 4,
    rivetDensity: 0.6,
    roughness: 0.62,
    metalness: 0.24
  });
  const armorShadow = materials.createArmorMaterial(pal.armorShadow, {
    seed: 44,
    seamCount: 2,
    rivetDensity: 0.2,
    roughness: 0.68,
    metalness: 0.20
  });

  const metal = materials.createMetalMaterial(pal.metal, { seed: 45, roughness: 0.38, metalness: 0.70 });
  const darkSteel = materials.createMetalMaterial(pal.darkSteel, { seed: 46, roughness: 0.54, metalness: 0.48 });

  const crimsonPrimary = materials.createArmorMaterial(pal.crimsonPrimary, {
    seed: 47,
    seamCount: 2,
    rivetDensity: 0.3,
    roughness: 0.44,
    metalness: 0.25
  });
  const crimsonHighlight = materials.createArmorMaterial(pal.crimsonHighlight, {
    seed: 48,
    seamCount: 2,
    rivetDensity: 0,
    roughness: 0.38,
    metalness: 0.30
  });
  const crimsonShadow = materials.createArmorMaterial(pal.crimsonShadow, {
    seed: 49,
    seamCount: 2,
    rivetDensity: 0,
    roughness: 0.52,
    metalness: 0.25
  });

  const opticGlow = materials.createEmissiveMaterial(pal.accent || "#FF3322", 1.9);
  const missileFlameMat = materials.createEmissiveMaterial("#FF7722", 2.2);
  const missileCoreMat = materials.createEmissiveMaterial("#FFE488", 2.4);

  const treadMatA = materials.createTreadMaterial(0.0, pal.darkSteel);
  const treadMatB = materials.createTreadMaterial(0.5, pal.darkSteel);

  const root = new THREE.Group();

  // Z-centering offset so the wide rear delta wedge balances the pointed prow near (0,0,0)
  const CHASSIS_Z_OFFSET = -0.14;

  // ==========================
  // HULL LAYER (Fixed Vehicle)
  // ==========================
  const hull = new THREE.Group();
  root.add(hull);

  const body = new THREE.Group();
  body.position.set(0, 0, CHASSIS_Z_OFFSET);
  hull.add(body);

  // 1. Faceted F-117 Wedge Chassis
  const chassisGeos = createStealthChassisGeometries(THREE);
  body.add(new THREE.Mesh(chassisGeos.highlightGeo, armorHighlight));
  body.add(new THREE.Mesh(chassisGeos.primaryGeo, armorPrimary));
  body.add(new THREE.Mesh(chassisGeos.midGeo, armorMid));
  body.add(new THREE.Mesh(chassisGeos.shadowGeo, armorShadow));

  // Sharp prow reinforced nose spine cap
  const noseCap = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.92), armorHighlight);
  noseCap.position.set(0, 0.58, -1.96);
  noseCap.rotation.x = 0.28;
  body.add(noseCap);

  // Nose laser targeter blister
  const noseSensor = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.16), darkSteel);
  noseSensor.position.set(0, 0.40, -2.38);
  body.add(noseSensor);

  const noseLaserEye = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.05, 0.08), opticGlow);
  noseLaserEye.position.set(0, 0.40, -2.46);
  body.add(noseLaserEye);

  // 2. F-117 Faceted Cockpit Housing & Glowing Red Visor Slits
  const canopyBase = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.24, 0.78), armorShadow);
  canopyBase.position.set(0, 1.00, -0.78);
  canopyBase.rotation.x = 0.20;
  body.add(canopyBase);

  const canopyRoof = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.58), armorHighlight);
  canopyRoof.position.set(0, 1.14, -0.62);
  body.add(canopyRoof);

  // Twin V-angled glowing crimson cockpit slits (#FF3322)
  for (const side of [-1, 1]) {
    const slitFrame = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.12, 0.18), crimsonShadow);
    slitFrame.position.set(side * 0.18, 1.03, -1.08);
    slitFrame.rotation.y = side * -0.44;
    slitFrame.rotation.x = 0.18;
    body.add(slitFrame);

    const slit = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.07, 0.08), opticGlow);
    slit.position.set(side * 0.18, 1.04, -1.16);
    slit.rotation.y = side * -0.44;
    slit.rotation.x = 0.18;
    body.add(slit);
  }

  // 3. Nod Crimson Forward Edge Chevrons & Wing Markings (flush inside swept facets)
  for (const side of [-1, 1]) {
    // Swept leading-edge chevron stripe (aligned with +0.58 rad wing sweep)
    const chevronOuter = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.055, 1.06), crimsonPrimary);
    chevronOuter.position.set(side * 0.98, 0.72, -0.58);
    chevronOuter.rotation.y = side * 0.54;
    chevronOuter.rotation.z = side * -0.18;
    body.add(chevronOuter);

    const chevronHighlight = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.80), crimsonHighlight);
    chevronHighlight.position.set(side * 1.00, 0.73, -0.56);
    chevronHighlight.rotation.y = side * 0.54;
    chevronHighlight.rotation.z = side * -0.18;
    body.add(chevronHighlight);

    // Secondary aft flank stripe (aligned with rear wing edge)
    const aftAccent = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.055, 0.50), crimsonPrimary);
    aftAccent.position.set(side * 1.38, 0.65, 0.86);
    aftAccent.rotation.y = side * 0.08;
    aftAccent.rotation.z = side * -0.18;
    body.add(aftAccent);
  }

  // 4. Twin Outward-Canted Stealth V-Tail Stabilizers + Baffled Exhausts
  for (const side of [-1, 1]) {
    const tailGroup = new THREE.Group();
    tailGroup.position.set(side * 0.86, 0.80, 1.54);
    tailGroup.rotation.z = side * -0.46;
    tailGroup.rotation.y = side * 0.08;
    body.add(tailGroup);

    const finMain = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.56, 0.72), armorMid);
    finMain.position.set(0, 0.24, 0);
    finMain.rotation.x = -0.32;
    tailGroup.add(finMain);

    const finLeading = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.52, 0.14), armorHighlight);
    finLeading.position.set(0, 0.24, -0.30);
    finLeading.rotation.x = -0.32;
    tailGroup.add(finLeading);

    const finCrimsonTip = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.14, 0.44), crimsonPrimary);
    finCrimsonTip.position.set(0, 0.46, 0.08);
    finCrimsonTip.rotation.x = -0.32;
    tailGroup.add(finCrimsonTip);

    // Baffled rear stealth exhaust slot
    const exhaustHood = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.22, 0.34), armorShadow);
    exhaustHood.position.set(side * 0.44, 0.66, 1.66);
    body.add(exhaustHood);

    const exhaustGrille = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.10), metal);
    exhaustGrille.position.set(side * 0.44, 0.64, 1.82);
    body.add(exhaustGrille);

    const exhaustCore = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 0.06), crimsonShadow);
    exhaustCore.position.set(side * 0.44, 0.63, 1.84);
    body.add(exhaustCore);
  }

  // Dorsal stealth intake louvers
  for (let i = 0; i < 3; i++) {
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.06, 0.14), darkSteel);
    vent.position.set(0, 0.96 - i * 0.03, 0.65 + i * 0.28);
    body.add(vent);
  }

  // 5. Recessed Armored Treads + Visible Front/Rear Drive Sprockets & Side Ports
  const treadMeshes = [];
  for (const side of [-1, 1]) {
    const trackX = side * 1.18;

    // Armored tread belt recessed under the overhanging stealth wing
    const treadBelt = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.48, 2.90), treadMatA);
    treadBelt.position.set(trackX, 0.26, 0.24);
    body.add(treadBelt);
    treadMeshes.push(treadBelt);

    // Protruding front & rear drive sprockets visible beyond the recessed skirt
    for (const endZ of [-1.22, 1.66]) {
      const sprocket = new THREE.Mesh(
        new THREE.CylinderGeometry(0.25, 0.25, 0.52, 12),
        treadMatA
      );
      sprocket.rotation.z = Math.PI / 2;
      sprocket.position.set(trackX, 0.26, endZ);
      body.add(sprocket);
      treadMeshes.push(sprocket);
    }

    // Brushed-silver road wheels visible along lower skirt cutout
    for (let w = 0; w < 4; w++) {
      const wheel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.18, 0.54, 10),
        metal
      );
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(trackX, 0.20, -0.78 + w * 0.68);
      body.add(wheel);
    }

    // Beveled outer track armor bumper bar (shows silhouette depth around recessed treads)
    const trackGuard = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 2.20), darkSteel);
    trackGuard.position.set(side * 1.48, 0.22, 0.48);
    body.add(trackGuard);
  }

  // 6. Twin Concealed Side Missile Pods (Closed in cols 0,1; Pop-up & Fire in cols 2,3)
  const bayDoors = [];
  const missilePods = [];
  const launchMissiles = [];
  const launchFlares = [];

  for (const side of [-1, 1]) {
    const bayX = side * 0.88;
    const bayY = 0.76;
    const bayZ = 0.14;

    // Recessed bay frame well
    const bayWell = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.10, 0.90), armorShadow);
    bayWell.position.set(bayX, bayY, bayZ);
    bayWell.rotation.z = side * -0.16;
    body.add(bayWell);

    // Hinged stealth bay hatch door (flush with stealth deck when closed)
    const doorPivot = new THREE.Group();
    doorPivot.position.set(side * 1.08, bayY + 0.03, bayZ);
    body.add(doorPivot);

    const doorPlate = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.06, 0.88), armorHighlight);
    doorPlate.position.set(side * -0.20, 0.015, 0);
    doorPlate.rotation.z = side * -0.16;
    doorPivot.add(doorPlate);

    const doorTrim = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.065, 0.82), crimsonPrimary);
    doorTrim.position.set(side * -0.05, 0.02, 0);
    doorTrim.rotation.z = side * -0.16;
    doorPivot.add(doorTrim);

    bayDoors.push({ pivot: doorPivot, side });

    // Pop-up Dual Missile Launcher Pod
    const podGroup = new THREE.Group();
    podGroup.position.set(bayX, bayY + 0.24, bayZ);
    podGroup.visible = false;
    body.add(podGroup);

    // Brushed-silver hydraulic elevator strut
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.36, 0.26), metal);
    strut.position.set(0, -0.14, 0.06);
    podGroup.add(strut);

    // Armored launcher casing
    const podCasing = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.30, 0.78), armorMid);
    podCasing.position.set(0, 0.06, 0);
    podGroup.add(podCasing);

    const podTop = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.08, 0.74), crimsonPrimary);
    podTop.position.set(0, 0.22, 0);
    podGroup.add(podTop);

    // Dual launch tubes + primed red-tipped missiles
    for (const tubeSide of [-0.11, 0.11]) {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.82, 10), metal);
      tube.rotation.x = Math.PI / 2;
      tube.position.set(tubeSide, 0.06, -0.04);
      podGroup.add(tube);

      // Glowing red warhead tip visible in col 2 (primed)
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.20, 8), opticGlow);
      tip.rotation.x = -Math.PI / 2;
      tip.position.set(tubeSide, 0.06, -0.50);
      podGroup.add(tip);
    }

    // Col 3 Firing salvo: surging forward missiles + rear rocket backblast flare
    const salvoGroup = new THREE.Group();
    salvoGroup.visible = false;
    podGroup.add(salvoGroup);

    for (const tubeSide of [-0.11, 0.11]) {
      const rocketBody = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.44, 8), metal);
      rocketBody.rotation.x = Math.PI / 2;
      rocketBody.position.set(tubeSide, 0.07, -0.86);
      salvoGroup.add(rocketBody);

      const rocketTip = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.18, 8), opticGlow);
      rocketTip.rotation.x = -Math.PI / 2;
      rocketTip.position.set(tubeSide, 0.07, -1.14);
      salvoGroup.add(rocketTip);

      const rocketPlume = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.36, 8), missileFlameMat);
      rocketPlume.rotation.x = Math.PI / 2;
      rocketPlume.position.set(tubeSide, 0.07, -0.54);
      salvoGroup.add(rocketPlume);
    }

    const flareGroup = new THREE.Group();
    flareGroup.visible = false;
    podGroup.add(flareGroup);

    const backblastOuter = new THREE.Mesh(new THREE.ConeGeometry(0.20, 0.46, 8), missileFlameMat);
    backblastOuter.rotation.x = Math.PI / 2;
    backblastOuter.position.set(0, 0.06, 0.56);
    flareGroup.add(backblastOuter);

    const backblastCore = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), missileCoreMat);
    backblastCore.position.set(0, 0.06, 0.42);
    flareGroup.add(backblastCore);

    missilePods.push(podGroup);
    launchMissiles.push(salvoGroup);
    launchFlares.push(flareGroup);
  }

  // ==========================
  // CLOAK LAYER (Cols 0..3 shimmer progression)
  // ==========================
  const cloak = new THREE.Group();
  root.add(cloak);

  const cloakBody = new THREE.Group();
  cloakBody.position.set(0, 0, CHASSIS_Z_OFFSET);
  cloak.add(cloakBody);

  const cloakShellMat = new THREE.MeshStandardMaterial({
    color: "#5C7890",
    emissive: "#2D6A92",
    emissiveIntensity: 0.45,
    roughness: 0.20,
    metalness: 0.72,
    transparent: true,
    opacity: 0.85,
    depthWrite: true
  });

  const cloakRidgeMat = new THREE.MeshStandardMaterial({
    color: "#B4E4FF",
    emissive: "#6CD4FF",
    emissiveIntensity: 0.90,
    roughness: 0.16,
    metalness: 0.82,
    transparent: true,
    opacity: 0.85,
    depthWrite: true
  });

  // Partitioned faceted distortion shell matching the exact stealth wedge silhouette
  const cloakGeos = createStealthChassisGeometries(THREE);
  const cloakShellGroup = new THREE.Group();
  cloakShellGroup.scale.set(1.03, 1.03, 1.03);
  cloakBody.add(cloakShellGroup);

  // Upper nose & spine catch bright cyan-silver stealth refraction; wings & skirts show main shell
  cloakShellGroup.add(new THREE.Mesh(cloakGeos.highlightGeo, cloakRidgeMat));
  cloakShellGroup.add(new THREE.Mesh(cloakGeos.primaryGeo, cloakShellMat));
  cloakShellGroup.add(new THREE.Mesh(cloakGeos.midGeo, cloakShellMat));
  cloakShellGroup.add(new THREE.Mesh(cloakGeos.shadowGeo, cloakShellMat));

  // Tail fin stealth distortion shells
  for (const side of [-1, 1]) {
    const finShell = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.56, 0.72), cloakRidgeMat);
    finShell.position.set(side * 0.88, 1.04, 1.56);
    finShell.rotation.z = side * -0.46;
    finShell.rotation.y = side * 0.08;
    finShell.rotation.x = -0.32;
    cloakBody.add(finShell);
  }

  // Flush canopy diamond refraction cap
  const cloakCanopy = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.16, 0.62), cloakRidgeMat);
  cloakCanopy.position.set(0, 1.15, -0.64);
  cloakBody.add(cloakCanopy);

  // Flush dorsal phase-shimmer ribs (contained strictly within spine width)
  const shimmerWave = new THREE.Group();
  cloakBody.add(shimmerWave);

  const waveBarCenter = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.24), cloakRidgeMat);
  waveBarCenter.position.set(0, 1.07, 0);
  shimmerWave.add(waveBarCenter);

  // Cloak shimmer progression table across cols 0..3
  const CLOAK_STEPS = [
    { shellOpacity: 0.85, shellColor: "#425060", shellEmissive: "#1E4258", ridgeOpacity: 0.90, ridgeColor: "#78A4C4", ridgeEmissive: "#3BA4E8", waveZ: -0.95 },
    { shellOpacity: 0.62, shellColor: "#5C7B96", shellEmissive: "#3888B8", ridgeOpacity: 0.72, ridgeColor: "#A0D4F4", ridgeEmissive: "#60C8FF", waveZ: -0.25 },
    { shellOpacity: 0.42, shellColor: "#7AB0D4", shellEmissive: "#55B8EB", ridgeOpacity: 0.54, ridgeColor: "#C0ECFF", ridgeEmissive: "#85E0FF", waveZ: 0.40 },
    { shellOpacity: 0.28, shellColor: "#9AD2EE", shellEmissive: "#78D8FF", ridgeOpacity: 0.38, ridgeColor: "#DCF6FF", ridgeEmissive: "#A6EEFF", waveZ: 1.05 }
  ];

  return {
    root,
    layers: { hull, cloak },
    markers: {
      muzzles: [
        new THREE.Vector3(0, 1.04, -0.96 + CHASSIS_Z_OFFSET),
        new THREE.Vector3(-0.88, 1.06, -0.68 + CHASSIS_Z_OFFSET),
        new THREE.Vector3(0.88, 1.06, -0.68 + CHASSIS_Z_OFFSET)
      ]
    },
    applyFrame(layerName, colIdx) {
      if (layerName === "hull") {
        // Tread link animation on move cols (odd cols shift phase)
        const treadMat = colIdx % 2 === 1 ? treadMatB : treadMatA;
        for (const m of treadMeshes) m.material = treadMat;

        const isFiringPhase = colIdx >= 2;
        const isSalvoPeak = colIdx === 3;

        for (const { pivot, side } of bayDoors) {
          pivot.rotation.z = isFiringPhase ? side * -1.35 : 0;
        }
        for (let i = 0; i < missilePods.length; i++) {
          missilePods[i].visible = isFiringPhase;
          missilePods[i].position.y = isSalvoPeak ? 1.04 : 1.00;
          missilePods[i].rotation.x = isSalvoPeak ? 0.08 : 0.02;
          launchMissiles[i].visible = isSalvoPeak;
          launchFlares[i].visible = isSalvoPeak;
        }
      } else if (layerName === "cloak") {
        const step = CLOAK_STEPS[Math.max(0, Math.min(CLOAK_STEPS.length - 1, colIdx))];
        cloakShellMat.opacity = step.shellOpacity;
        cloakShellMat.color.set(step.shellColor);
        cloakShellMat.emissive.set(step.shellEmissive);
        cloakRidgeMat.opacity = step.ridgeOpacity;
        cloakRidgeMat.color.set(step.ridgeColor);
        cloakRidgeMat.emissive.set(step.ridgeEmissive);
        shimmerWave.position.z = step.waveZ;
      }
    }
  };
}
