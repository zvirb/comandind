/**
 * GDI Orca VTOL Attack Aircraft (gdi-orca)
 * Spec: specs/units/gdi-orca.spec.json
 * Facing North (-Z), +Y up, +X East. 12.0 px/m inside 128x128 (10.667m x 10.667m).
 */

export function buildUnit(THREE, materials, spec) {
  const pal = spec.palette || materials.PALETTES.gdi;

  // Faction materials
  const armorPrimary = materials.createArmorMaterial(pal.armorPrimary, { seed: 41, seamCount: 4, rivetDensity: 1.1 });
  const armorHighlight = materials.createArmorMaterial(pal.armorHighlight, { seed: 42, seamCount: 3, rivetDensity: 0.8 });
  const armorMid = materials.createArmorMaterial(pal.armorMid, { seed: 43, seamCount: 4, rivetDensity: 1.0 });
  const armorDark = materials.createArmorMaterial(pal.armorShadow, { seed: 44, seamCount: 2, rivetDensity: 0.5 });
  const metal = materials.createMetalMaterial(pal.metal, { seed: 45 });
  const darkSteel = materials.createMetalMaterial(pal.darkSteel, { seed: 46, roughness: 0.52 });
  const opticGlass = materials.createGlassMaterial(pal.accent);

  // VTOL thruster & accent emissives
  const thrustCyanMat = materials.createEmissiveMaterial("#58EAFF", 2.1);
  const thrustCoreMat = materials.createEmissiveMaterial("#FF9428", 2.15);
  const navLightMat = materials.createEmissiveMaterial("#7AE4FF", 1.5);

  const root = new THREE.Group();

  // ==========================
  // HULL LAYER
  // ==========================
  const hull = new THREE.Group();
  root.add(hull);

  // Main hovering airframe group (animated for hover bob and forward flight pitch)
  const airframe = new THREE.Group();
  airframe.position.set(0, 0.62, 0);
  airframe.scale.set(1.15, 1.10, 1.15);
  hull.add(airframe);

  // --- 1. Dolphin-Nosed Fuselage ---
  // Central armored fuselage core
  const centerFuse = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.72, 2.35), armorPrimary);
  centerFuse.position.set(0, 0.14, 0.08);
  airframe.add(centerFuse);

  // Upper spine ridge & avionics hump (highlight bevel)
  const dorsalSpine = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.24, 2.05), armorHighlight);
  dorsalSpine.position.set(0, 0.54, 0.24);
  airframe.add(dorsalSpine);

  // Angled side fuselage cheek armor
  for (const side of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.54, 2.20), armorMid);
    cheek.position.set(side * 0.66, 0.08, 0.05);
    cheek.rotation.z = side * -0.24;
    airframe.add(cheek);

    // Side air intake scoop ahead of wing root
    const intake = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.30, 0.58), darkSteel);
    intake.position.set(side * 0.74, 0.22, -0.35);
    airframe.add(intake);

    const intakeLip = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.42), armorHighlight);
    intakeLip.position.set(side * 0.74, 0.38, -0.38);
    airframe.add(intakeLip);
  }

  // Forward dolphin nose (-Z), stepped & tapered downward
  const noseUpper = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.48, 1.15), armorPrimary);
  noseUpper.position.set(0, 0.04, -1.48);
  noseUpper.rotation.x = 0.20;
  airframe.add(noseUpper);

  const noseTip = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.30, 0.86), armorHighlight);
  noseTip.position.set(0, -0.11, -2.18);
  noseTip.rotation.x = 0.30;
  airframe.add(noseTip);

  // Rounded dolphin snout cap
  const radome = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), armorMid);
  radome.scale.set(0.85, 0.62, 1.50);
  radome.position.set(0, -0.19, -2.56);
  airframe.add(radome);

  // Chin sensor / FLIR ball turret under nose
  const chinHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.16, 0.18, 10), darkSteel);
  chinHousing.position.set(0, -0.32, -2.10);
  airframe.add(chinHousing);

  const chinLens = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), opticGlass);
  chinLens.position.set(0, -0.36, -2.20);
  airframe.add(chinLens);

  // Ventral armored belly plate
  const bellyPlate = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.20, 2.40), armorDark);
  bellyPlate.position.set(0, -0.26, -0.18);
  airframe.add(bellyPlate);

  // --- 2. Armored Cyan Cockpit Canopy ---
  const canopyBase = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.16, 1.32), darkSteel);
  canopyBase.position.set(0, 0.36, -1.26);
  canopyBase.rotation.x = 0.22;
  airframe.add(canopyBase);

  const canopyMain = new THREE.Mesh(new THREE.BoxGeometry(0.70, 0.32, 1.08), opticGlass);
  canopyMain.position.set(0, 0.50, -1.22);
  canopyMain.rotation.x = 0.24;
  airframe.add(canopyMain);

  const canopyNose = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.24, 0.52), opticGlass);
  canopyNose.position.set(0, 0.35, -1.78);
  canopyNose.rotation.x = 0.42;
  airframe.add(canopyNose);

  // Canopy steel framing ribs (makes cockpit crisp at 1x)
  const canopyCenterStrut = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 1.14), darkSteel);
  canopyCenterStrut.position.set(0, 0.51, -1.24);
  canopyCenterStrut.rotation.x = 0.24;
  airframe.add(canopyCenterStrut);

  const canopyCrossBow = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.35, 0.10), metal);
  canopyCrossBow.position.set(0, 0.51, -1.25);
  canopyCrossBow.rotation.x = 0.24;
  airframe.add(canopyCrossBow);

  // --- 3. Rear Tail Boom & Twin Canted Tail Fins ---
  const tailBoom = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.42, 1.55), armorPrimary);
  tailBoom.position.set(0, 0.24, 1.72);
  tailBoom.rotation.x = -0.06;
  airframe.add(tailBoom);

  const tailTopDeck = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.14, 1.35), armorHighlight);
  tailTopDeck.position.set(0, 0.46, 1.70);
  tailTopDeck.rotation.x = -0.06;
  airframe.add(tailTopDeck);

  // Rear APU exhaust nozzle
  const rearExhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.24, 0.34, 10), darkSteel);
  rearExhaust.rotation.x = Math.PI / 2;
  rearExhaust.position.set(0, 0.22, 2.52);
  airframe.add(rearExhaust);

  // Horizontal tailplane
  const hStab = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.10, 0.56), armorMid);
  hStab.position.set(0, 0.36, 2.22);
  airframe.add(hStab);

  // Twin canted vertical tail fins
  for (const side of [-1, 1]) {
    const finGroup = new THREE.Group();
    finGroup.position.set(side * 0.72, 0.40, 2.18);
    finGroup.rotation.z = side * -0.26;
    airframe.add(finGroup);

    const finBody = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.78, 0.68), armorPrimary);
    finBody.position.set(0, 0.36, 0.04);
    finBody.rotation.x = -0.28;
    finGroup.add(finBody);

    const finTip = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.16, 0.48), armorHighlight);
    finTip.position.set(0, 0.74, 0.16);
    finTip.rotation.x = -0.28;
    finGroup.add(finTip);

    // GDI cyan ID stripe on tail fin
    const finStripe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.46), navLightMat);
    finStripe.position.set(0, 0.56, 0.10);
    finStripe.rotation.x = -0.28;
    finGroup.add(finStripe);
  }

  // --- 4. Stub Wings & Underslung Rocket Pods ---
  for (const side of [-1, 1]) {
    // Swept stub wing
    const wing = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.18, 1.12), armorPrimary);
    wing.position.set(side * 1.16, 0.16, -0.05);
    wing.rotation.y = side * 0.14;
    airframe.add(wing);

    const wingTopPlate = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.08, 0.84), armorHighlight);
    wingTopPlate.position.set(side * 1.14, 0.26, -0.02);
    wingTopPlate.rotation.y = side * 0.14;
    airframe.add(wingTopPlate);

    const wingLeading = new THREE.Mesh(new THREE.BoxGeometry(1.30, 0.14, 0.20), darkSteel);
    wingLeading.position.set(side * 1.16, 0.15, -0.60);
    wingLeading.rotation.y = side * 0.14;
    airframe.add(wingLeading);

    // Wing-mounted pivot pylon for VTOL nacelle
    const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.62, 10), metal);
    pylon.rotation.z = Math.PI / 2;
    pylon.position.set(side * 1.72, 0.18, 0.02);
    airframe.add(pylon);

    // Underslung / cheek-mounted Rocket Launcher Pod
    const podGroup = new THREE.Group();
    podGroup.position.set(side * 1.05, -0.18, -0.78);
    airframe.add(podGroup);

    const podStrut = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.28, 0.62), darkSteel);
    podStrut.position.set(0, 0.18, 0.12);
    podGroup.add(podStrut);

    const podBody = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 1.24, 10), metal);
    podBody.rotation.x = Math.PI / 2;
    podGroup.add(podBody);

    const podArmorCap = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 1.06), armorMid);
    podArmorCap.position.set(0, 0.18, 0.04);
    podGroup.add(podArmorCap);

    // Recessed dark rocket tube cluster face at front (-Z)
    const podFace = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.08, 10), darkSteel);
    podFace.rotation.x = Math.PI / 2;
    podFace.position.set(0, 0, -0.62);
    podGroup.add(podFace);

    // Visible rocket warhead tips inside pod face
    const warheadOffsets = [
      [0, 0.08],
      [-0.08, -0.06],
      [0.08, -0.06]
    ];
    for (const [wx, wy] of warheadOffsets) {
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 6), armorHighlight);
      tip.position.set(wx, wy, -0.65);
      podGroup.add(tip);
    }
  }

  // --- 5. Twin Tilting Ducted-Fan VTOL Engine Nacelles ---
  const nacellePivots = [];
  const fanRotors = [];
  const thrustGlowRings = [];

  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 2.18, 0.22, 0.02);
    airframe.add(pivot);
    nacellePivots.push(pivot);

    // Outer armored duct shroud (thick cylinder wall built from ring + outer armor panels)
    const shroudOuter = new THREE.Mesh(
      new THREE.CylinderGeometry(0.66, 0.62, 0.68, 20, 1, true),
      armorPrimary
    );
    pivot.add(shroudOuter);

    // Top intake lip torus (bold readable ring at 1x)
    const topLip = new THREE.Mesh(
      new THREE.TorusGeometry(0.60, 0.10, 10, 22),
      armorHighlight
    );
    topLip.rotation.x = Math.PI / 2;
    topLip.position.y = 0.34;
    pivot.add(topLip);

    // Bottom exhaust nozzle collar
    const bottomLip = new THREE.Mesh(
      new THREE.TorusGeometry(0.56, 0.09, 10, 20),
      darkSteel
    );
    bottomLip.rotation.x = Math.PI / 2;
    bottomLip.position.y = -0.34;
    pivot.add(bottomLip);

    // Inner dark duct wall (open-ended so fan blades & thruster rings inside are visible)
    const innerDuctMat = darkSteel.clone();
    innerDuctMat.side = THREE.DoubleSide;
    const innerDuct = new THREE.Mesh(
      new THREE.CylinderGeometry(0.52, 0.50, 0.66, 18, 1, true),
      innerDuctMat
    );
    pivot.add(innerDuct);

    // Lower baffle plate inside duct below rotor & glow rings
    const ductBaffle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.49, 0.48, 0.08, 16),
      darkSteel
    );
    ductBaffle.position.y = -0.10;
    pivot.add(ductBaffle);

    // Outboard armored nacelle fairing & nav vane
    const outerFairing = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.60, 0.88), armorMid);
    outerFairing.position.set(side * 0.62, 0.02, 0.04);
    pivot.add(outerFairing);

    const nacelleWinglet = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.10, 0.64), armorHighlight);
    nacelleWinglet.position.set(side * 0.72, 0.24, 0.08);
    nacelleWinglet.rotation.z = side * 0.30;
    pivot.add(nacelleWinglet);

    // Central turbine hub / spinner cone
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.56, 12), metal);
    hub.position.y = 0.04;
    pivot.add(hub);

    const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.22, 12), armorHighlight);
    spinner.position.y = 0.40;
    pivot.add(spinner);

    // Spinning fan rotor blades inside top intake
    const rotor = new THREE.Group();
    rotor.position.y = 0.24;
    pivot.add(rotor);
    fanRotors.push(rotor);

    for (let b = 0; b < 4; b++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.04, 0.12), metal);
      blade.rotation.y = (b * Math.PI) / 4;
      rotor.add(blade);
    }

    // Glowing cyan/orange VTOL thruster discs (visible inside intake and out bottom)
    const glowGroup = new THREE.Group();
    pivot.add(glowGroup);
    thrustGlowRings.push(glowGroup);

    const upperCyanRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.36, 0.065, 8, 20),
      thrustCyanMat
    );
    upperCyanRing.rotation.x = Math.PI / 2;
    upperCyanRing.position.y = 0.20;
    glowGroup.add(upperCyanRing);

    const innerOrangeRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.22, 0.055, 8, 16),
      thrustCoreMat
    );
    innerOrangeRing.rotation.x = Math.PI / 2;
    innerOrangeRing.position.y = 0.14;
    glowGroup.add(innerOrangeRing);

    const lowerThrustDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.24, 0.26, 16),
      thrustCoreMat
    );
    lowerThrustDisc.position.y = -0.38;
    glowGroup.add(lowerThrustDisc);

    const lowerCyanHalo = new THREE.Mesh(
      new THREE.TorusGeometry(0.46, 0.055, 8, 18),
      thrustCyanMat
    );
    lowerCyanHalo.rotation.x = Math.PI / 2;
    lowerCyanHalo.position.y = -0.36;
    glowGroup.add(lowerCyanHalo);
  }

  // ==========================
  // FX LAYER (Rocket Pod Muzzle Flash / Launch Plume)
  // ==========================
  const fx = new THREE.Group();
  root.add(fx);

  const flashCoreMat = materials.createEmissiveMaterial("#FFF6B8", 2.4);
  const flashOuterMat = materials.createEmissiveMaterial("#FF7B1C", 1.9);
  const flashCyanMat = materials.createEmissiveMaterial("#4CE0FF", 1.6);

  const fxGroup = new THREE.Group();
  fx.add(fxGroup);

  for (const side of [-1, 1]) {
    const podFlash = new THREE.Group();
    // Matches scaled underslung rocket pod nose at hover_1 height (0.70 - 1.10 * 0.18 = 0.502)
    podFlash.position.set(side * 1.21, 0.50, -1.70);
    fxGroup.add(podFlash);

    const coreSphere = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), flashCoreMat);
    podFlash.add(coreSphere);

    const forwardCone = new THREE.Mesh(new THREE.ConeGeometry(0.30, 0.90, 8), flashOuterMat);
    forwardCone.rotation.x = -Math.PI / 2;
    forwardCone.position.set(0, 0, -0.42);
    podFlash.add(forwardCone);

    const innerFlame = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.56, 8), flashCoreMat);
    innerFlame.rotation.x = -Math.PI / 2;
    innerFlame.position.set(0, 0, -0.28);
    podFlash.add(innerFlame);

    // Subtle backblast puff at rear of rocket pod
    const backBlast = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.46, 8), flashCyanMat);
    backBlast.rotation.x = Math.PI / 2;
    backBlast.position.set(0, 0, 1.56);
    podFlash.add(backBlast);
  }

  return {
    root,
    layers: { hull, fx },
    markers: {
      muzzles: [
        new THREE.Vector3(-1.21, 0.50, -1.70),
        new THREE.Vector3(1.21, 0.50, -1.70)
      ]
    },
    applyFrame(layerName, colIdx) {
      if (layerName === "hull") {
        if (colIdx === 0) {
          // hover_0: baseline hover height, vertical-ish nacelles
          airframe.position.y = 0.62;
          airframe.rotation.x = 0.0;
          for (const p of nacellePivots) p.rotation.x = -0.08;
          for (const r of fanRotors) r.rotation.y = 0.0;
          for (const g of thrustGlowRings) g.scale.set(1.0, 1.0, 1.0);
        } else if (colIdx === 1) {
          // hover_1: slight vertical bob +0.08m & ducted fan pulse
          airframe.position.y = 0.70;
          airframe.rotation.x = 0.015;
          for (const p of nacellePivots) p.rotation.x = -0.06;
          for (const r of fanRotors) r.rotation.y = Math.PI / 6;
          for (const g of thrustGlowRings) g.scale.set(1.08, 1.08, 1.08);
        } else {
          // bank_thrust: nacelles tilted forward -0.45 rad, subtle nose-down pitch -0.08 rad
          airframe.position.y = 0.64;
          airframe.rotation.x = -0.08;
          for (const p of nacellePivots) p.rotation.x = -0.45;
          for (const r of fanRotors) r.rotation.y = Math.PI / 3;
          for (const g of thrustGlowRings) g.scale.set(1.12, 1.18, 1.12);
        }
      } else if (layerName === "fx") {
        fxGroup.visible = colIdx === 1;
      }
    }
  };
}
