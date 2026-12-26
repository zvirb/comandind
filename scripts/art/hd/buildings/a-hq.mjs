/**
 * Faction A Construction Yard / HQ (GA-B01, sprite id `a-hq`, 5x5 tiles).
 * DS02 UNCC aesthetic: heavy desert-tan / olive-drab armored command hall,
 * twin gantry crane framing an open reinforced vehicle fabrication bay facing
 * South (+Z) sized generously for the 3x builder MCV and heavy tanks, twin
 * communications masts, side turbine generators, and crisp team-colored roof
 * armor plates (15-25% of visible building).
 */
import {
  Z_DEPTH_SCALE,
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

  const armorPrimary = materials.createArmorMaterial(pal.armorPrimary, { seed: 401, seamCount: 4, rivetDensity: 1.0 });
  const armorHighlight = materials.createArmorMaterial(pal.armorHighlight, { seed: 402, seamCount: 3, rivetDensity: 0.8 });
  const armorMid = materials.createArmorMaterial(pal.armorMid, { seed: 403, seamCount: 4, rivetDensity: 0.9 });
  const armorDark = materials.createArmorMaterial(pal.armorShadow, { seed: 404, seamCount: 3, rivetDensity: 0.6 });
  const metal = materials.createMetalMaterial(pal.metal, { seed: 405, roughness: 0.44, metalness: 0.65 });
  const darkSteel = materials.createMetalMaterial(pal.darkSteel, { seed: 406, roughness: 0.56, metalness: 0.55 });
  const hazardMat = createHazardStripeMaterial(THREE, "#E0AC28", "#1F2329");
  const opticGlass = materials.createGlassMaterial(pal.accent || "#3BA4E8");

  const beaconMat = materials.createEmissiveMaterial("#FFB020", 1.35);
  const bayLightMat = materials.createEmissiveMaterial("#5CC8FF", 1.2);
  const weldMat = materials.createEmissiveMaterial("#FFF3B0", 2.0);
  const emissiveMats = [beaconMat, bayLightMat, weldMat];
  const baseEmissiveIntensities = [1.35, 1.2, 2.0];

  const root = new THREE.Group();
  const depth = heightTiles * Z_DEPTH_SCALE;

  // Exact 5x5 ground plate (projects to 240x240 px) with southern exit dock stripes
  const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
    slabColor: "#63666A",
    curbColor: "#292D32",
    seed: 400,
    dockStrip: { width: 2.8, offsetX: 0.5 }
  });
  root.add(plate);

  // Main building body (sits inset >= 0.2 tiles inside plate perimeter)
  const body = new THREE.Group();
  root.add(body);

  // --- North Command & Fabrication Hall ---
  const mainHall = new THREE.Mesh(new THREE.BoxGeometry(4.25, 1.55, 2.55), armorPrimary);
  mainHall.position.set(0, 0.88, -1.65);
  body.add(mainHall);

  const mainRoof = new THREE.Mesh(new THREE.BoxGeometry(4.10, 0.18, 2.40), armorHighlight);
  mainRoof.position.set(0, 1.72, -1.65);
  markTeam(mainRoof);
  body.add(mainRoof);

  // Stepped Command Tower (NW corner)
  const tower = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.25, 1.65), armorMid);
  tower.position.set(-1.12, 2.38, -1.85);
  body.add(tower);

  const towerRoof = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.18, 1.52), armorHighlight);
  towerRoof.position.set(-1.12, 3.06, -1.85);
  markTeam(towerRoof);
  body.add(towerRoof);

  // Armored command window strip facing South
  const windowStrip = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.30, 0.12), opticGlass);
  windowStrip.position.set(-1.12, 2.58, -1.00);
  body.add(windowStrip);

  // Twin comms masts + rotating radar dish
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 1.35, 8), darkSteel);
  mast.position.set(-1.58, 3.72, -2.18);
  body.add(mast);

  const dishPivot = new THREE.Group();
  dishPivot.position.set(-0.78, 3.32, -1.82);
  body.add(dishPivot);
  const dishPedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.34, 8), darkSteel);
  dishPivot.add(dishPedestal);
  const dishBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.18, 0.18, 12), metal);
  dishBowl.rotation.x = Math.PI / 2 - 0.38;
  dishBowl.position.set(0, 0.24, 0.14);
  dishPivot.add(dishBowl);

  // East Reactor / Generator Cooling Bay on main hall
  const genWing = new THREE.Mesh(new THREE.BoxGeometry(1.70, 0.85, 1.55), armorDark);
  genWing.position.set(1.05, 2.15, -1.78);
  body.add(genWing);
  for (const fx of [0.58, 1.05, 1.52]) {
    const fanRim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.14, 10), darkSteel);
    fanRim.position.set(fx, 2.62, -1.78);
    body.add(fanRim);
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.16, 8), bayLightMat);
    core.position.set(fx, 2.62, -1.78);
    body.add(core);
  }

  // --- Side Wing Buttresses flanking the Southern Fabrication Bay ---
  const leftWing = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.12, 2.95), armorMid);
  leftWing.position.set(-1.68, 0.68, 1.08);
  body.add(leftWing);
  const leftCap = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.14, 2.75), armorHighlight);
  leftCap.position.set(-1.68, 1.30, 1.08);
  markTeam(leftCap);
  body.add(leftCap);

  const rightWing = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.92, 2.95), armorMid);
  rightWing.position.set(1.88, 0.58, 1.08);
  body.add(rightWing);
  const rightCap = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.12, 2.75), hazardMat);
  rightCap.position.set(1.88, 1.08, 1.08);
  body.add(rightCap);

  // Dark recessed vehicle fabrication floor (large enough for 3x MCV / heavy tank)
  const bayFloor = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.08, 3.05), darkSteel);
  bayFloor.position.set(0.16, 0.16, 1.10);
  body.add(bayFloor);

  // Bay side strip lights
  for (const lz of [0.15, 1.15, 2.15]) {
    const lStrip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.10, 0.42), bayLightMat);
    lStrip.position.set(-1.14, 0.72, lz);
    body.add(lStrip);
    const rStrip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.10, 0.42), bayLightMat);
    rStrip.position.set(1.46, 0.72, lz);
    body.add(rStrip);
  }

  // --- Articulated Overhead Gantry Crane spanning the Assembly Bay ---
  const railZ = 0.25;
  for (const sx of [-1.22, 1.54]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 2.85), metal);
    rail.position.set(sx, 1.56, 1.08);
    body.add(rail);
    for (const pz of [-0.15, 1.08, 2.28]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.92, 0.16), darkSteel);
      leg.position.set(sx, 1.12, pz);
      body.add(leg);
    }
  }

  const gantryBridge = new THREE.Group();
  gantryBridge.position.set(0.16, 1.80, railZ + 0.8);
  body.add(gantryBridge);

  const bridgeBeam = new THREE.Mesh(new THREE.BoxGeometry(3.02, 0.28, 0.42), hazardMat);
  gantryBridge.add(bridgeBeam);
  const trolley = new THREE.Group();
  trolley.position.set(0, -0.24, 0);
  gantryBridge.add(trolley);
  const trolleyBox = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.28, 0.48), darkSteel);
  trolley.add(trolleyBox);
  const hook = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.56, 0.18), metal);
  hook.position.set(0, -0.38, 0);
  trolley.add(hook);
  const weldFlash = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), weldMat);
  weldFlash.position.set(0, -0.72, 0);
  weldFlash.visible = false;
  trolley.add(weldFlash);

  // Corner warning beacons
  const beaconMeshes = [];
  for (const [bx, by, bz] of [[-1.68, 1.44, 2.38], [1.88, 1.22, 2.38], [-1.72, 3.22, -1.25]]) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 0.16, 8), beaconMat);
    b.position.set(bx, by, bz);
    body.add(b);
    beaconMeshes.push(b);
  }

  // Scaffold, scorch damage decals, and destroyed rubble
  const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 2.75, 410);
  root.add(scaffold);

  const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
    [-0.4, 1.82, -1.5, 0.52, false],
    [1.1, 1.82, -1.1, 0.42, false],
    [-1.15, 3.16, -1.75, 0.48, true],
    [0.2, 0.20, 1.15, 0.65, true],
    [1.7, 1.16, 0.9, 0.40, true]
  ]);
  body.add(lightScorch);
  body.add(heavyScorch);

  const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 420);
  root.add(rubble);

  // Ensure no unused var warnings
  void depth;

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
              dishPivot.rotation.y = (f / Math.max(1, total)) * Math.PI * 2;
              gantryBridge.position.z = 1.05;
              trolley.position.x = 0;
              weldFlash.visible = false;
              beaconMat.emissiveIntensity = f % 2 === 0 ? 1.45 : 0.65;
            } else if (mode === "active") {
              const p = f / Math.max(1, total);
              dishPivot.rotation.y = p * Math.PI * 2;
              gantryBridge.position.z = 0.35 + Math.sin(p * Math.PI * 2) * 0.95;
              trolley.position.x = Math.cos(p * Math.PI * 2) * 0.68;
              weldFlash.visible = f % 2 === 1;
              beaconMat.emissiveIntensity = f % 2 === 0 ? 1.85 : 0.9;
            } else {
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
