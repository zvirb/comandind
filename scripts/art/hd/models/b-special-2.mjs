/**
 * Nod Flame Tank (Fixed-Hull Heavy Assault Vehicle)
 * Spec: specs/units/nod-flame-tank.spec.json
 * Facing North (-Z), +Y up, +X East. 12.0 px/m inside 96x96 (8.0m x 8.0m).
 */

export function buildUnit(THREE, materials, spec) {
  const pal = spec.palette || materials.PALETTES.nod;

  // Obsidian charcoal armor & brushed steel materials
  const armorPrimary = materials.createArmorMaterial(pal.armorPrimary, {
    seed: 41,
    seamCount: 4,
    rivetDensity: 1.2
  });
  const armorHighlight = materials.createArmorMaterial(pal.armorHighlight, {
    seed: 42,
    seamCount: 3,
    rivetDensity: 0.9
  });
  const armorMid = materials.createArmorMaterial(pal.armorMid, {
    seed: 43,
    seamCount: 4,
    rivetDensity: 1.0
  });
  const armorDark = materials.createArmorMaterial(pal.armorShadow, {
    seed: 44,
    seamCount: 2,
    rivetDensity: 0.5
  });

  // Nod crimson pressurized fuel tank & trim materials
  const crimsonPrimary = materials.createArmorMaterial(pal.crimsonPrimary, {
    seed: 45,
    seamCount: 3,
    rivetDensity: 0.7,
    roughness: 0.42,
    metalness: 0.32
  });
  const crimsonHighlight = materials.createArmorMaterial(pal.crimsonHighlight, {
    seed: 46,
    seamCount: 2,
    rivetDensity: 0.4,
    roughness: 0.36,
    metalness: 0.30
  });
  const crimsonShadow = materials.createArmorMaterial(pal.crimsonShadow, {
    seed: 47,
    seamCount: 2,
    rivetDensity: 0.5,
    roughness: 0.52,
    metalness: 0.25
  });

  const metal = materials.createMetalMaterial(pal.metal, { seed: 48, roughness: 0.38, metalness: 0.68 });
  const darkSteel = materials.createMetalMaterial(pal.darkSteel, { seed: 49, roughness: 0.55, metalness: 0.55 });
  const opticGlass = materials.createGlassMaterial(pal.accent);

  const pilotIdleMat = materials.createEmissiveMaterial("#EE1E16", 0.85);
  const pilotFireMat = materials.createEmissiveMaterial("#FF9A22", 2.6);
  const pilotRecoverMat = materials.createEmissiveMaterial("#FF5A14", 2.0);
  const nozzleHeatMat = materials.createEmissiveMaterial("#FF7818", 2.2);

  const treadMatA = materials.createTreadMaterial(0.0, pal.darkSteel);
  const treadMatB = materials.createTreadMaterial(0.5, pal.darkSteel);

  const root = new THREE.Group();

  // ==========================
  // HULL LAYER (Fixed Assault Chassis)
  // ==========================
  const hull = new THREE.Group();
  root.add(hull);

  const hullBody = new THREE.Group();
  hull.add(hullBody);

  // Lower armored tub chassis
  const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.50, 3.92), armorDark);
  lowerHull.position.set(0, 0.40, 0.04);
  hullBody.add(lowerHull);

  // Main upper casemate hull block
  const upperHull = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.48, 3.30), armorPrimary);
  upperHull.position.set(0, 0.84, 0.12);
  hullBody.add(upperHull);

  // Forward heavy sloped casemate roof & top bevel plate
  const casemateTop = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.20, 2.02), armorHighlight);
  casemateTop.position.set(0, 1.14, -0.34);
  hullBody.add(casemateTop);

  // Nod crimson armored shoulder trim stripes along casemate flanks
  for (const side of [-1, 1]) {
    const flankTrim = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.06, 1.48), crimsonPrimary);
    flankTrim.position.set(side * 0.72, 1.25, -0.38);
    hullBody.add(flankTrim);
  }

  // Central armored roof intake grille
  const roofGrille = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.06, 0.74), darkSteel);
  roofGrille.position.set(0, 1.25, -0.18);
  hullBody.add(roofGrille);

  // Sloped front glacis plate (-Z North)
  const glacis = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.32, 1.04), armorHighlight);
  glacis.position.set(0, 0.72, -1.62);
  glacis.rotation.x = 0.44;
  hullBody.add(glacis);

  // Driver crimson-glow visor slit recessed into upper glacis
  const visorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.16, 0.22), darkSteel);
  visorFrame.position.set(0, 0.96, -1.28);
  hullBody.add(visorFrame);

  const visorGlass = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.08, 0.16), opticGlass);
  visorGlass.position.set(0, 0.96, -1.32);
  hullBody.add(visorGlass);

  // Heavy Armored Dozer Prow (-Z North)
  const dozerCenter = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.44, 0.36), armorMid);
  dozerCenter.position.set(0, 0.36, -2.06);
  dozerCenter.rotation.x = 0.26;
  hullBody.add(dozerCenter);

  // Angled dozer wedge cheeks
  for (const side of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.42, 0.34), armorPrimary);
    cheek.position.set(side * 1.18, 0.36, -1.96);
    cheek.rotation.y = side * -0.34;
    cheek.rotation.x = 0.22;
    hullBody.add(cheek);

    // Steel dozer blade lip & reinforcement ribs
    const bladeLip = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.10, 0.18), metal);
    bladeLip.position.set(side * 1.16, 0.18, -2.06);
    bladeLip.rotation.y = side * -0.34;
    hullBody.add(bladeLip);
  }

  // Center brushed-steel dozer ram & twin vertical pusher struts
  const centerBlade = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.12, 0.22), metal);
  centerBlade.position.set(0, 0.18, -2.18);
  hullBody.add(centerBlade);

  for (const sx of [-0.74, 0, 0.74]) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.36, 0.22), darkSteel);
    rib.position.set(sx, 0.38, -2.12);
    rib.rotation.x = 0.24;
    hullBody.add(rib);
  }

  // Crimson hazard/faction chevrons on front prow shoulders
  for (const side of [-1, 1]) {
    const prowBadge = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.10, 0.26), crimsonHighlight);
    prowBadge.position.set(side * 0.94, 0.62, -1.90);
    prowBadge.rotation.x = 0.30;
    hullBody.add(prowBadge);
  }

  // ==========================
  // TWIN FORWARD FLAME NOZZLES & IGNITERS
  // ==========================
  const pilotMeshes = [];
  const nozzleGlowMeshes = [];
  const nozzleX = 0.48;
  const nozzleY = 0.64;

  for (const side of [-1, 1]) {
    const nx = side * nozzleX;

    // Armored sponson housing emerging from front glacis
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 0.58), armorMid);
    housing.position.set(nx, nozzleY, -1.84);
    hullBody.add(housing);

    // Brushed-silver flame barrel & perforated heat shroud
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.145, 0.78, 12), metal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(nx, nozzleY, -2.14);
    hullBody.add(barrel);

    // Dark steel cooling jacket collar
    const jacket = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.165, 0.26, 10), darkSteel);
    jacket.rotation.x = Math.PI / 2;
    jacket.position.set(nx, nozzleY, -2.06);
    hullBody.add(jacket);

    // Flared brushed-silver nozzle bell tip (visible even on North facing)
    const nozzleTip = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.115, 0.20, 12), metal);
    nozzleTip.rotation.x = Math.PI / 2;
    nozzleTip.position.set(nx, nozzleY, -2.46);
    hullBody.add(nozzleTip);

    // Under-slung igniter bracket & glowing red pilot light
    const igniterArm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.26), darkSteel);
    igniterArm.position.set(nx, nozzleY - 0.15, -2.38);
    hullBody.add(igniterArm);

    const pilotLight = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 8), pilotIdleMat);
    pilotLight.position.set(nx, nozzleY - 0.12, -2.52);
    hullBody.add(pilotLight);
    pilotMeshes.push(pilotLight);

    // Inner nozzle ignition flare (only visible on hull fire frames cols 2, 3)
    const innerGlow = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), nozzleHeatMat);
    innerGlow.position.set(nx, nozzleY, -2.52);
    innerGlow.visible = false;
    hullBody.add(innerGlow);
    nozzleGlowMeshes.push(innerGlow);

    // Brushed-silver pressurized fuel pipe running from front nozzle back to rear tank
    const feedPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.95, 8), metal);
    feedPipe.rotation.x = Math.PI / 2;
    feedPipe.position.set(side * 0.72, 0.88, -0.78);
    hullBody.add(feedPipe);

    const pipeElbow = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.10, 0.12), darkSteel);
    pipeElbow.position.set(side * 0.60, 0.74, -1.72);
    hullBody.add(pipeElbow);
  }

  // ==========================
  // DUAL PRESSURIZED CRIMSON FUEL TANKS (Signature Landmark)
  // ==========================
  for (const side of [-1, 1]) {
    const tx = side * 0.84;
    const ty = 1.04;
    const tz = 1.02;

    // Armored tank cradle saddle
    const cradle = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.24, 1.38), armorDark);
    cradle.position.set(tx, 0.74, tz);
    hullBody.add(cradle);

    // Main crimson pressurized cylinder
    const tankCyl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.41, 0.41, 1.46, 16),
      crimsonPrimary
    );
    tankCyl.rotation.x = Math.PI / 2;
    tankCyl.position.set(tx, ty, tz);
    hullBody.add(tankCyl);

    // Front & rear hemispherical tank caps
    for (const capZ of [tz - 0.73, tz + 0.73]) {
      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.405, 14, 10),
        crimsonShadow
      );
      cap.scale.set(1, 1, 0.65);
      cap.position.set(tx, ty, capZ);
      hullBody.add(cap);
    }

    // Lit crimson top highlight ridge (enhances cylindrical readability at 50 deg pitch)
    const tankTopStrip = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.08, 1.24), crimsonHighlight);
    tankTopStrip.position.set(tx, ty + 0.39, tz);
    hullBody.add(tankTopStrip);

    // Twin brushed-silver retaining clamp bands around each tank
    for (const bandZ of [tz - 0.42, tz + 0.42]) {
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(0.435, 0.435, 0.12, 16),
        metal
      );
      band.rotation.x = Math.PI / 2;
      band.position.set(tx, ty, bandZ);
      hullBody.add(band);
    }

    // Top pressure valve / gauge cap
    const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 0.14, 8), metal);
    valve.position.set(tx, ty + 0.44, tz - 0.16);
    hullBody.add(valve);
  }

  // Central cross-manifold pipe linking the two fuel tanks + rear engine louvers
  const crossPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.40, 8), metal);
  crossPipe.rotation.z = Math.PI / 2;
  crossPipe.position.set(0, 1.12, 0.50);
  hullBody.add(crossPipe);

  const rearDeck = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.24, 1.45), armorMid);
  rearDeck.position.set(0, 1.00, 1.16);
  hullBody.add(rearDeck);

  for (let i = 0; i < 4; i++) {
    const louver = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.06, 0.14), darkSteel);
    louver.position.set(0, 1.13, 0.72 + i * 0.26);
    hullBody.add(louver);
  }

  // Rear heavy exhaust stacks
  for (const sx of [-0.34, 0.34]) {
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 0.32, 8), darkSteel);
    exhaust.position.set(sx, 0.92, 2.02);
    exhaust.rotation.x = 0.28;
    hullBody.add(exhaust);
  }

  // Commander's armored cupola & crimson periscope on casemate roof
  const cupola = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.38, 0.18, 12), armorMid);
  cupola.position.set(0.38, 1.30, -0.32);
  hullBody.add(cupola);

  const cupolaHatch = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.28, 0.08, 10), metal);
  cupolaHatch.position.set(0.38, 1.40, -0.32);
  hullBody.add(cupolaHatch);

  const cupolaOptic = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.07, 0.12), opticGlass);
  cupolaOptic.position.set(0.38, 1.33, -0.62);
  hullBody.add(cupolaOptic);

  // Left roof hatch & stubby comms antenna
  const leftHatch = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.10, 10), armorHighlight);
  leftHatch.position.set(-0.44, 1.27, -0.36);
  hullBody.add(leftHatch);

  const antennaBase = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.10, 0.12, 8), darkSteel);
  antennaBase.position.set(-0.66, 1.18, 0.18);
  hullBody.add(antennaBase);

  const antennaMast = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.95, 6), darkSteel);
  antennaMast.position.set(-0.66, 1.66, 0.18);
  hullBody.add(antennaMast);

  // ==========================
  // TRACK ASSEMBLIES & ARMORED SIDE SKIRTS
  // ==========================
  const treadMeshes = [];
  for (const side of [-1, 1]) {
    const trackX = side * 1.28;

    // Tread belt core
    const treadBelt = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.72, 4.18), treadMatA);
    treadBelt.position.set(trackX, 0.38, 0.0);
    hullBody.add(treadBelt);
    treadMeshes.push(treadBelt);

    // Front & rear beveled track sprockets
    for (const endZ of [-2.06, 2.06]) {
      const sprocket = new THREE.Mesh(
        new THREE.CylinderGeometry(0.33, 0.33, 0.62, 12),
        treadMatA
      );
      sprocket.rotation.z = Math.PI / 2;
      sprocket.position.set(trackX, 0.40, endZ);
      hullBody.add(sprocket);
      treadMeshes.push(sprocket);
    }

    // Road wheels visible beneath skirt
    for (let w = 0; w < 5; w++) {
      const wheel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.23, 0.23, 0.68, 10),
        metal
      );
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(trackX, 0.25, -1.44 + w * 0.72);
      hullBody.add(wheel);
    }

    // Heavy obsidian side skirt + bright top track fender
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.46, 4.26), armorPrimary);
    skirt.position.set(side * 1.58, 0.60, 0.0);
    hullBody.add(skirt);

    const skirtCap = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.12, 4.24), armorHighlight);
    skirtCap.position.set(trackX, 0.78, 0.0);
    hullBody.add(skirtCap);

    // Crimson Nod skirt accent stripe
    const skirtStripe = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.10, 1.75), crimsonPrimary);
    skirtStripe.position.set(side * 1.59, 0.62, -0.58);
    hullBody.add(skirtStripe);

    // Vertical armor ribs along side skirt
    for (let r = 0; r < 5; r++) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.42, 0.09), armorDark);
      rib.position.set(side * 1.59, 0.60, -1.48 + r * 0.74);
      hullBody.add(rib);
    }
  }

  // ==========================
  // FX LAYER (Twin Forward Flame-Jet Cones)
  // ==========================
  const fx = new THREE.Group();
  root.add(fx);

  const flameCoreMat = materials.createEmissiveMaterial("#FFF6B8", 2.5);
  const flameMidMat = materials.createEmissiveMaterial("#FF941A", 2.0);
  const flameOuterMat = materials.createEmissiveMaterial("#FF420E", 1.6);

  const flameGroup = new THREE.Group();
  flameGroup.visible = false;
  fx.add(flameGroup);

  for (const side of [-1, 1]) {
    const nx = side * nozzleX;
    const jet = new THREE.Group();
    jet.position.set(nx, nozzleY, -2.52);
    flameGroup.add(jet);

    // Hot white-yellow inner core cone right at nozzle mouth
    const coreCone = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.62, 10), flameCoreMat);
    coreCone.rotation.x = Math.PI / 2;
    coreCone.position.set(0, 0, -0.28);
    jet.add(coreCone);

    // Main bright orange-gold flame jet cone expanding forward (-Z)
    const midCone = new THREE.Mesh(new THREE.ConeGeometry(0.31, 0.98, 12), flameMidMat);
    midCone.rotation.x = Math.PI / 2;
    midCone.position.set(0, 0.02, -0.50);
    jet.add(midCone);

    // Outer fiery red-orange plume tip + turbulent flame billows (safely inside ±3.75m)
    const tipBillow = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), flameOuterMat);
    tipBillow.scale.set(1.05, 0.95, 1.45);
    tipBillow.position.set(0, 0.04, -0.84);
    jet.add(tipBillow);

    const sideLick = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.56, 8), flameOuterMat);
    sideLick.rotation.x = Math.PI / 2;
    sideLick.rotation.z = side * -0.20;
    sideLick.position.set(side * 0.09, 0.06, -0.68);
    jet.add(sideLick);

    const coreBall = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 8), flameCoreMat);
    coreBall.position.set(0, 0, -0.06);
    jet.add(coreBall);
  }

  return {
    root,
    layers: { hull, fx },
    markers: {
      muzzles: [
        new THREE.Vector3(-nozzleX, nozzleY, -2.52),
        new THREE.Vector3(nozzleX, nozzleY, -2.52)
      ]
    },
    applyFrame(layerName, colIdx) {
      if (layerName === "hull") {
        // Tread link phase alternates between even and odd frames
        const treadMat = colIdx % 2 === 0 ? treadMatA : treadMatB;
        for (const m of treadMeshes) m.material = treadMat;

        const isFirePeak = colIdx === 2;
        const isFireRecover = colIdx === 3;

        // Slight chassis brace backward along +Z on fire frames
        hullBody.position.z = isFirePeak ? 0.06 : isFireRecover ? 0.025 : 0;

        // Bright orange pilot ignition glow on fire frames, red pilot on drive/idle
        const pMat = isFirePeak
          ? pilotFireMat
          : isFireRecover
            ? pilotRecoverMat
            : pilotIdleMat;
        for (const p of pilotMeshes) p.material = pMat;

        for (const g of nozzleGlowMeshes) {
          g.visible = isFirePeak || isFireRecover;
          g.scale.setScalar(isFirePeak ? 1.15 : 0.8);
        }
      } else if (layerName === "fx") {
        flameGroup.visible = colIdx === 1;
      }
    }
  };
}
