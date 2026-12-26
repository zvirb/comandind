/**
 * GDI Humvee (Light Scout / Recon 4x4 Truck)
 * Spec: specs/units/gdi-humvee.spec.json
 * Facing North (-Z), +Y up, +X East. 12.0 px/m inside 96x96 (8.0m x 8.0m).
 * Compact ~3.8m long x ~2.12m wide (visibly lighter & sleeker than Medium Tank).
 */

export function buildUnit(THREE, materials, spec) {
  const pal = spec.palette || materials.PALETTES.gdi;

  const armorPrimary = materials.createArmorMaterial(pal.armorPrimary, { seed: 21, seamCount: 3, rivetDensity: 1.0 });
  const armorHighlight = materials.createArmorMaterial(pal.armorHighlight, { seed: 22, seamCount: 3, rivetDensity: 0.7 });
  const armorMid = materials.createArmorMaterial(pal.armorMid, { seed: 23, seamCount: 3, rivetDensity: 0.9 });
  const armorDark = materials.createArmorMaterial(pal.armorShadow, { seed: 24, seamCount: 2, rivetDensity: 0.5 });
  const metal = materials.createMetalMaterial(pal.metal, { seed: 25 });
  const darkSteel = materials.createMetalMaterial(pal.darkSteel, { seed: 26, roughness: 0.58 });
  const opticGlass = materials.createGlassMaterial(pal.accent);
  const headlightMat = materials.createEmissiveMaterial("#FFF1B8", 1.15);
  const taillightMat = materials.createEmissiveMaterial("#FF3B22", 1.0);

  const treadMatA = materials.createTreadMaterial(0.0, pal.darkSteel);
  const treadMatB = materials.createTreadMaterial(0.5, pal.darkSteel);

  const root = new THREE.Group();

  // ==========================
  // HULL LAYER (~3.8m L x ~2.12m W)
  // ==========================
  const hull = new THREE.Group();
  root.add(hull);

  // Lower chassis rails & skid pan (high ground clearance for scout 4x4)
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.24, 3.44), armorDark);
  chassis.position.set(0, 0.36, -0.02);
  hull.add(chassis);

  // Front & rear solid axles
  for (const az of [-1.24, 1.22]) {
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.82, 8), darkSteel);
    axle.rotation.z = Math.PI / 2;
    axle.position.set(0, 0.38, az);
    hull.add(axle);
  }

  // 4 Wide Knobby Tires + Dark Steel Rims + Wheel Hubs
  const treadMeshes = [];
  const wheelGroups = [];
  const wheelPositions = [
    { x: -0.88, z: -1.24 },
    { x: 0.88, z: -1.24 },
    { x: -0.88, z: 1.22 },
    { x: 0.88, z: 1.22 }
  ];

  for (const wp of wheelPositions) {
    const wheelGroup = new THREE.Group();
    wheelGroup.position.set(wp.x, 0.40, wp.z);
    hull.add(wheelGroup);
    wheelGroups.push(wheelGroup);

    // Wide knobby rubber tire (radius 0.40 -> bottom sits at y = 0.00)
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.40, 0.36, 16), treadMatA);
    tire.rotation.z = Math.PI / 2;
    wheelGroup.add(tire);
    treadMeshes.push(tire);

    // Knobby shoulder lugs around tire circumference so wheel spin reads cleanly
    for (let k = 0; k < 8; k++) {
      const ang = (k / 8) * Math.PI * 2;
      const lug = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.07, 0.08), darkSteel);
      lug.position.set(0, Math.cos(ang) * 0.385, Math.sin(ang) * 0.385);
      lug.rotation.x = -ang;
      wheelGroup.add(lug);
    }

    // Metal outer rim ring -> dark steel recessed dish -> gunmetal hub cap
    const rimRing = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.38, 12), metal);
    rimRing.rotation.z = Math.PI / 2;
    wheelGroup.add(rimRing);

    const rimDish = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.395, 12), darkSteel);
    rimDish.rotation.z = Math.PI / 2;
    wheelGroup.add(rimDish);

    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.42, 8), metal);
    hub.rotation.z = Math.PI / 2;
    wheelGroup.add(hub);
  }

  // Main central body tub (narrower between wheel wells)
  const midBody = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.46, 3.46), armorPrimary);
  midBody.position.set(0, 0.68, -0.02);
  hull.add(midBody);

  // Side rocker sills & step rails between front/rear wheel arches
  for (const side of [-1, 1]) {
    const sill = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.20, 1.44), armorMid);
    sill.position.set(side * 0.82, 0.56, -0.01);
    hull.add(sill);

    // Front & rear flared fender eyebrows over the tires
    const frontFender = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.88), armorMid);
    frontFender.position.set(side * 0.86, 0.88, -1.24);
    hull.add(frontFender);

    const rearFender = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.90), armorMid);
    rearFender.position.set(side * 0.86, 0.88, 1.22);
    hull.add(rearFender);
  }

  // Sloped desert-gold hood (-Z North)
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.18, 1.18), armorHighlight);
  hood.position.set(0, 0.93, -1.20);
  hood.rotation.x = 0.18;
  hull.add(hood);

  // Hood side fender shoulders
  for (const side of [-1, 1]) {
    const hoodWing = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.14, 1.06), armorPrimary);
    hoodWing.position.set(side * 0.72, 0.91, -1.20);
    hoodWing.rotation.x = 0.18;
    hull.add(hoodWing);
  }

  // Recessed hood air-intake louver grille
  const hoodVent = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.05, 0.26), darkSteel);
  hoodVent.position.set(0, 1.01, -1.30);
  hoodVent.rotation.x = 0.18;
  hull.add(hoodVent);

  // Front radiator grille & heavy bull-bar bumper
  const radiator = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.34, 0.14), darkSteel);
  radiator.position.set(0, 0.68, -1.78);
  hull.add(radiator);

  for (let g = -2; g <= 2; g++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.28, 0.16), metal);
    slat.position.set(g * 0.15, 0.68, -1.79);
    hull.add(slat);
  }

  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.16, 0.22), darkSteel);
  frontBumper.position.set(0, 0.48, -1.84);
  hull.add(frontBumper);

  // Front tubular brush guard bar
  const brushGuard = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.08, 0.10), metal);
  brushGuard.position.set(0, 0.74, -1.89);
  hull.add(brushGuard);

  // Twin front headlights (positioned cleanly on front fascia)
  for (const sx of [-0.58, 0.58]) {
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.14), darkSteel);
    bezel.position.set(sx, 0.78, -1.79);
    hull.add(bezel);

    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.11, 0.16), headlightMat);
    lamp.position.set(sx, 0.78, -1.80);
    hull.add(lamp);
  }

  // Armored Cab (center)
  const cabLower = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.44, 1.38), armorPrimary);
  cabLower.position.set(0, 1.06, -0.04);
  hull.add(cabLower);

  // Side armored doors + door handles/seams
  for (const side of [-1, 1]) {
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.38, 1.12), armorMid);
    door.position.set(side * 0.85, 1.04, -0.04);
    hull.add(door);

    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.08), darkSteel);
    mirror.position.set(side * 0.92, 1.18, -0.58);
    hull.add(mirror);
  }

  // Cab roof & upper cabin structure
  const cabUpper = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.26, 1.12), armorPrimary);
  cabUpper.position.set(0, 1.34, 0.04);
  hull.add(cabUpper);

  const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.10, 1.14), armorHighlight);
  cabRoof.position.set(0, 1.48, 0.04);
  hull.add(cabRoof);

  // Angled cyan-blue windshield (split-pane frame)
  const windshieldFrame = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.34, 0.12), armorPrimary);
  windshieldFrame.position.set(0, 1.28, -0.60);
  windshieldFrame.rotation.x = -0.44;
  hull.add(windshieldFrame);

  for (const wx of [-0.34, 0.34]) {
    const pane = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.24, 0.14), opticGlass);
    pane.position.set(wx, 1.28, -0.61);
    pane.rotation.x = -0.44;
    hull.add(pane);
  }

  // Side cyan-blue cab windows
  for (const side of [-1, 1]) {
    const sideWin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, 0.84), opticGlass);
    sideWin.position.set(side * 0.76, 1.32, 0.02);
    hull.add(sideWin);
  }

  // Rear Cargo Slant-Back Bed (+Z South)
  const cargoBedSides = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.26, 1.16), armorPrimary);
  cargoBedSides.position.set(0, 0.84, 1.15);
  hull.add(cargoBedSides);

  // Sloped slant-back rear armor hatch (continuous slope from cab roof to rear deck)
  const slantHatch = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.14, 1.28), armorHighlight);
  slantHatch.position.set(0, 1.20, 1.13);
  slantHatch.rotation.x = -0.457;
  hull.add(slantHatch);

  // Slant-back side buttress walls
  for (const side of [-1, 1]) {
    const buttress = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 1.24), armorMid);
    buttress.position.set(side * 0.74, 1.14, 1.13);
    buttress.rotation.x = -0.457;
    hull.add(buttress);
  }

  // Slant-back recessed cooling louvers
  for (let i = 0; i < 3; i++) {
    const rLouv = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.06, 0.12), darkSteel);
    rLouv.position.set(0, 1.33 - i * 0.11, 0.89 + i * 0.22);
    rLouv.rotation.x = -0.457;
    hull.add(rLouv);
  }

  // Rear bumper & twin red taillights
  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.16, 0.20), darkSteel);
  rearBumper.position.set(0, 0.48, 1.80);
  hull.add(rearBumper);

  for (const sx of [-0.66, 0.66]) {
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.10, 0.10), taillightMat);
    tail.position.set(sx, 0.78, 1.75);
    hull.add(tail);
  }

  // Rear-left whip radio antenna
  const antennaBase = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.10, 8), darkSteel);
  antennaBase.position.set(-0.72, 1.14, 1.62);
  hull.add(antennaBase);

  const antennaMast = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.84, 6), darkSteel);
  antennaMast.position.set(-0.72, 1.56, 1.62);
  hull.add(antennaMast);

  // Roof gun ring collar on cab roof
  const roofRingOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.50, 0.09, 16), darkSteel);
  roofRingOuter.position.set(0, 1.54, -0.02);
  hull.add(roofRingOuter);

  const roofRingInner = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.10, 14), metal);
  roofRingInner.position.set(0, 1.55, -0.02);
  hull.add(roofRingInner);

  // ==========================
  // TURRET LAYER (centered at its own pivot (0, 0, 0))
  // ==========================
  const turret = new THREE.Group();
  root.add(turret);

  // Gunmetal pintle ring & rotating cupola base
  const pintleRing = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.42, 0.08, 16), metal);
  pintleRing.position.set(0, 0.04, 0);
  turret.add(pintleRing);

  const ringLip = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.06, 14), darkSteel);
  ringLip.position.set(0, 0.09, 0);
  turret.add(ringLip);

  // Gunner shoulders & helmet (classic C&C exposed roof gunner silhouette)
  const gunnerTorso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.26), armorMid);
  gunnerTorso.position.set(0, 0.20, 0.14);
  turret.add(gunnerTorso);

  const gunnerHelmet = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), armorHighlight);
  gunnerHelmet.position.set(0, 0.40, 0.12);
  turret.add(gunnerHelmet);

  const gunnerGoggles = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.10), opticGlass);
  gunnerGoggles.position.set(0, 0.40, 0.01);
  turret.add(gunnerGoggles);

  // Gunmetal armored V-angled gun shield (contrasts clearly against cab roof)
  const shieldCenter = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.34, 0.08), metal);
  shieldCenter.position.set(0, 0.25, -0.28);
  turret.add(shieldCenter);

  for (const side of [-1, 1]) {
    const shieldWing = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.32, 0.07), darkSteel);
    shieldWing.position.set(side * 0.25, 0.24, -0.22);
    shieldWing.rotation.y = side * 0.48;
    turret.add(shieldWing);
  }

  // Pintle mount post
  const pintlePost = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.24, 8), darkSteel);
  pintlePost.position.set(0, 0.18, -0.22);
  turret.add(pintlePost);

  // Recoiling .50cal Heavy Machine Gun + Ammo Box
  const hmgGroup = new THREE.Group();
  turret.add(hmgGroup);

  // M2 .50cal receiver
  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.15, 0.50), metal);
  receiver.position.set(0, 0.32, -0.32);
  hmgGroup.add(receiver);

  // Rear spade grips
  const grips = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.08), darkSteel);
  grips.position.set(0, 0.32, -0.04);
  hmgGroup.add(grips);

  // Side ammo box + brass ammo feed belt
  const ammoBox = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.20, 0.28), darkSteel);
  ammoBox.position.set(-0.20, 0.28, -0.28);
  hmgGroup.add(ammoBox);

  const ammoBelt = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.07, 0.16), armorHighlight);
  ammoBelt.position.set(-0.11, 0.34, -0.28);
  hmgGroup.add(ammoBelt);

  // Perforated cooling barrel jacket
  const barrelJacket = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.072, 0.36, 10), darkSteel);
  barrelJacket.rotation.x = Math.PI / 2;
  barrelJacket.position.set(0, 0.34, -0.74);
  hmgGroup.add(barrelJacket);

  // .50cal heavy barrel
  const hmgBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.040, 0.044, 0.64, 10), metal);
  hmgBarrel.rotation.x = Math.PI / 2;
  hmgBarrel.position.set(0, 0.34, -1.04);
  hmgGroup.add(hmgBarrel);

  // Muzzle tip collar
  const muzzleTip = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.050, 0.10, 10), darkSteel);
  muzzleTip.rotation.x = Math.PI / 2;
  muzzleTip.position.set(0, 0.34, -1.35);
  hmgGroup.add(muzzleTip);

  // Crisp muzzle flash spark inside turret layer (shown only on turret col 1)
  const flashCoreMat = materials.createEmissiveMaterial("#FFF6B8", 2.5);
  const flashOuterMat = materials.createEmissiveMaterial("#FF7E1A", 2.0);

  const flashGroup = new THREE.Group();
  flashGroup.position.set(0, 0.34, -1.43);
  flashGroup.visible = false;
  turret.add(flashGroup);

  const flashCore = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), flashCoreMat);
  flashGroup.add(flashCore);

  const flashCone = new THREE.Mesh(new THREE.ConeGeometry(0.20, 0.52, 8), flashOuterMat);
  flashCone.rotation.x = -Math.PI / 2;
  flashCone.position.set(0, 0, -0.25);
  flashGroup.add(flashCone);

  const sparkH = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.07, 0.08), flashOuterMat);
  sparkH.position.set(0, 0, -0.04);
  flashGroup.add(sparkH);

  const sparkV = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.44, 0.08), flashOuterMat);
  sparkV.position.set(0, 0, -0.04);
  flashGroup.add(sparkV);

  return {
    root,
    layers: { hull, turret },
    markers: {
      turretPivot: new THREE.Vector3(0, 1.56, -0.02),
      muzzles: [new THREE.Vector3(0, 0.34, -1.40)]
    },
    applyFrame(layerName, colIdx) {
      if (layerName === "hull") {
        const mat = colIdx % 2 === 0 ? treadMatA : treadMatB;
        for (const m of treadMeshes) m.material = mat;
        const spin = colIdx % 2 === 1 ? 0.39 : 0;
        for (const wg of wheelGroups) wg.rotation.x = -spin;
      } else if (layerName === "turret") {
        // Col 1: .50cal + ammo box recoil back along +Z with crisp muzzle flash spark
        hmgGroup.position.z = colIdx === 1 ? 0.16 : 0;
        flashGroup.visible = colIdx === 1;
      }
    }
  };
}
