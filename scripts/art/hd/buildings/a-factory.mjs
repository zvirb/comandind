/**
 * Faction A Weapons Factory (GA-B06, sprite id `a-factory`, 5x5 tiles).
 * DS02 UNCC aesthetic: colossal wide-door armored vehicle assembly hangar
 * opening South (+Z) visibly sized for the 3x builder MCV and heavy tanks,
 * twin sawtooth roof bays with steel buttresses, exterior hazard apron,
 * animated internal welding flash and bay door warning beacons.
 */
import {
  createGroundPlate,
  createHazardStripeMaterial,
  createScaffoldGroup,
  createDamageScorchGroup,
  createRubbleGroup,
  applyStandardBuildingState
} from "/hd/building-parts.mjs";

export function buildBuilding(THREE, materials, { widthTiles = 5, heightTiles = 5, palette }) {
  const pal = palette || materials.PALETTES.gdi;
  const { markTeam } = materials;

  const armorPrimary = materials.createArmorMaterial(pal.armorPrimary, { seed: 461, seamCount: 4, rivetDensity: 1.0 });
  const armorHighlight = materials.createArmorMaterial(pal.armorHighlight, { seed: 462, seamCount: 3, rivetDensity: 0.8 });
  const armorMid = materials.createArmorMaterial(pal.armorMid, { seed: 463, seamCount: 4, rivetDensity: 0.9 });
  const armorDark = materials.createArmorMaterial(pal.armorShadow, { seed: 464, seamCount: 3, rivetDensity: 0.6 });
  const metal = materials.createMetalMaterial(pal.metal, { seed: 465, roughness: 0.44, metalness: 0.68 });
  const darkSteel = materials.createMetalMaterial(pal.darkSteel, { seed: 466, roughness: 0.56, metalness: 0.55 });
  const hazardMat = createHazardStripeMaterial(THREE, "#E0AC28", "#1F2329");
  const opticGlass = materials.createGlassMaterial(pal.accent || "#3BA4E8");

  const bayLight = materials.createEmissiveMaterial("#5CC8FF", 1.25);
  const beaconMat = materials.createEmissiveMaterial("#FFA822", 1.35);
  const weldMat = materials.createEmissiveMaterial("#FFF3B0", 2.2);
  const emissiveMats = [bayLight, beaconMat, weldMat];
  const baseEmissiveIntensities = [1.25, 1.35, 2.2];

  const root = new THREE.Group();

  // Exact 5x5 ground plate (240x240 px) with huge southern exit apron
  const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
    slabColor: "#616468",
    curbColor: "#282C31",
    seed: 460,
    dockStrip: { width: 3.3, offsetX: 0 }
  });
  root.add(plate);

  const body = new THREE.Group();
  root.add(body);

  // --- Colossal Main Vehicle Assembly Hangar ---
  // North rear bulkhead wall
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(4.36, 2.05, 2.45), armorPrimary);
  backWall.position.set(0, 1.12, -1.65);
  body.add(backWall);

  // Side armored assembly wings flanking the wide southern hangar exit
  for (const sx of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.85, 3.05), armorMid);
    wing.position.set(sx * 1.72, 1.02, 0.85);
    body.add(wing);

    const wingCap = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.16, 2.86), armorHighlight);
    wingCap.position.set(sx * 1.72, 2.02, 0.85);
    markTeam(wingCap);
    body.add(wingCap);

    // Exterior sloped armor buttress ribs along sides
    for (const rz of [-1.85, -0.55, 0.75, 1.85]) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.68, 0.34), armorDark);
      rib.position.set(sx * 2.22, 0.94, rz);
      body.add(rib);
    }
  }

  // Heavy Hangar Roof Span with twin team-colored armor plates & skylights
  const roofDeck = new THREE.Mesh(new THREE.BoxGeometry(4.42, 0.24, 4.10), armorDark);
  roofDeck.position.set(0, 2.15, -0.45);
  body.add(roofDeck);

  for (const rz of [-1.55, -0.15]) {
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(3.85, 0.36, 0.95), armorHighlight);
    ridge.position.set(0, 2.42, rz);
    markTeam(ridge);
    body.add(ridge);

    const skylight = new THREE.Mesh(new THREE.BoxGeometry(3.40, 0.14, 0.22), opticGlass);
    skylight.position.set(0, 2.44, rz + 0.50);
    body.add(skylight);
  }

  // Huge Overhead Door Header & Hazard Lintel (facing South +Z)
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.42, 0.48), armorMid);
  lintel.position.set(0, 2.02, 1.48);
  body.add(lintel);

  const lintelHazard = new THREE.Mesh(new THREE.BoxGeometry(2.96, 0.18, 0.52), hazardMat);
  lintelHazard.position.set(0, 1.78, 1.50);
  body.add(lintelHazard);

  // Dark recessed interior floor + exit apron (3.0 tiles wide for 3x MCV / heavy tank)
  const bayFloor = new THREE.Mesh(new THREE.BoxGeometry(2.86, 0.08, 4.10), darkSteel);
  bayFloor.position.set(0, 0.14, 0.88);
  body.add(bayFloor);

  // Interior guide rail strips
  for (const rx of [-0.92, 0.92]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 3.65), hazardMat);
    rail.position.set(rx, 0.19, 1.02);
    body.add(rail);
  }

  // Animated partial blast door shutter inside the giant southern bay
  const shutter = new THREE.Mesh(new THREE.BoxGeometry(2.68, 1.45, 0.14), darkSteel);
  shutter.position.set(0, 1.02, 1.15);
  body.add(shutter);

  // Animated welding spark flash inside hangar mouth
  const weldFlash = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), weldMat);
  weldFlash.position.set(0, 0.72, 1.55);
  weldFlash.visible = false;
  body.add(weldFlash);

  // Rear twin industrial vent stacks (low profile vs power plant)
  for (const sx of [-1.25, 1.25]) {
    const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.78, 10), metal);
    vent.position.set(sx, 2.66, -2.28);
    body.add(vent);
  }

  // Roof travelling hoist beam
  const hoist = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.22, 0.56), metal);
  hoist.position.set(0, 2.74, 0.82);
  body.add(hoist);

  // Twin side warning light strips & corner beacons
  for (const sx of [-1.52, 1.52]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.92, 0.14), bayLight);
    strip.position.set(sx, 1.02, 2.38);
    body.add(strip);

    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.18, 8), beaconMat);
    beacon.position.set(sx * 1.12, 2.18, 2.18);
    body.add(beacon);
  }

  // Scaffold, damage scorches, rubble
  const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 2.65, 468);
  root.add(scaffold);

  const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
    [-0.55, 2.62, -1.45, 0.52, false],
    [1.15, 2.62, -0.15, 0.44, false],
    [0.0, 2.62, -0.15, 0.58, true],
    [-1.72, 2.12, 0.85, 0.42, true],
    [0.0, 0.22, 1.85, 0.62, true]
  ]);
  body.add(lightScorch);
  body.add(heavyScorch);

  const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 469);
  root.add(rubble);

  return {
    root,
    applyPose(anim, frameIdx, totalFrames) {
      applyStandardBuildingState(
        {
          body,
          scaffold,
          rubble,
          lightScorch,
          heavyScorch,
          emissiveMats,
          baseEmissiveIntensities,
          animateMotion(mode, f, total) {
            if (mode === "idle") {
              shutter.position.y = 1.48; // half-open welcoming hangar
              hoist.position.x = 0;
              weldFlash.visible = false;
              beaconMat.emissiveIntensity = f % 2 === 0 ? 1.4 : 0.7;
            } else if (mode === "active") {
              const p = f / Math.max(1, total);
              shutter.position.y = 1.72; // wide open for rollout
              hoist.position.x = Math.sin(p * Math.PI * 2) * 0.95;
              weldFlash.visible = f % 2 === 1;
              weldFlash.position.x = Math.cos(p * Math.PI * 2) * 0.55;
              beaconMat.emissiveIntensity = f % 2 === 0 ? 1.9 : 0.9;
            } else {
              shutter.position.y = 1.10;
              weldFlash.visible = false;
            }
          }
        },
        anim,
        frameIdx,
        totalFrames
      );
    }
  };
}
