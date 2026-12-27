/**
 * Faction A 1950s UNCC Cherenkovite Power Station (GA-W03, sprite id `a-1950-crystal-power-station`, 3x3 tiles).
 * Real-world inspiration: Calder Hall (1956), story panel 4.4.
 * Burns Cherenkovite crystals stirred directly into its coal feed.
 * - West/north-west brutalist poured-concrete & brick turbine hall with tall industrial
 *   mullioned windows (warm amber glow, dark in `unpowered`), team-marked parapet fascia,
 *   and rooftop ceramic high-voltage porcelain insulators.
 * - East wide hyperbolic concrete cooling tower (`LatheGeometry`) standing on concrete
 *   intake struts, with a dark open throat, team-marked collar band, and a faintly glowing
 *   blue Cherenkovite steam plume drifting above the rim (`#7AC8FF`, GT09 — NEVER green).
 * - South-west step-up transformer yard & south-east coal-and-crystal hopper with small
 *   blue Cherenkovite chunks mixed into black coal feeding an angled conveyor chute.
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

export function buildBuilding(THREE, materials, { widthTiles = 3, heightTiles = 3, palette }) {
    const pal = palette || materials.PALETTES.gdi;
    const { markTeam } = materials;

    const concrete = materials.createArmorMaterial("#84867E", { seed: 2501, seamCount: 4, rivetDensity: 0.14 });
    const concreteDark = materials.createArmorMaterial("#5E615B", { seed: 2502, seamCount: 3, rivetDensity: 0.14 });
    const brick = materials.createArmorMaterial("#854C3D", { seed: 2503, seamCount: 5, rivetDensity: 0.08 });
    const slate = materials.createArmorMaterial("#464C52", { seed: 2504, seamCount: 3, rivetDensity: 0.18 });
    const bunkerHi = materials.createArmorMaterial(pal.armorHighlight || "#BDB696", { seed: 2505, seamCount: 2, rivetDensity: 0.36 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#282C30", { seed: 2506, roughness: 0.56, metalness: 0.68 });
    const ceramic = materials.createArmorMaterial("#D8D4C8", { seed: 2507, seamCount: 1, rivetDensity: 0.0 });
    const coalMat = materials.createArmorMaterial("#222426", { seed: 2508, seamCount: 0, rivetDensity: 0.0 });
    const hazardMat = createHazardStripeMaterial(THREE, "#D9A832", "#24272B");

    const winGlow = materials.createEmissiveMaterial("#F5CF82", 1.15);
    const lampAmber = materials.createEmissiveMaterial("#FFB84D", 1.35);
    // Cherenkovite blue — GT09, NEVER green!
    const crystalBlue = materials.createEmissiveMaterial("#0E94F5", 1.65);
    const steamBlueMat = new THREE.MeshStandardMaterial({
        color: "#A8DCFF",
        emissive: "#4DB8FF",
        emissiveIntensity: 0.72,
        roughness: 0.92,
        metalness: 0.0,
        transparent: true,
        opacity: 0.58,
        depthWrite: false
    });
    const emissiveMats = [winGlow, lampAmber, crystalBlue, steamBlueMat];
    const baseEmissiveIntensities = [1.15, 1.35, 1.65, 0.72];

    const root = new THREE.Group();

    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#636560",
        curbColor: "#2E302C",
        seed: 2500
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE;

    // --- West/North-West Brutalist Concrete & Brick Turbine Hall ---
    const hallX = -0.68;
    const hallZ = -0.34;
    const hallW = 1.44;
    const hallD = 1.88;

    const dado = new THREE.Mesh(new THREE.BoxGeometry(hallW + 0.06, 0.42, hallD + 0.06), brick);
    dado.position.set(hallX, 0.28, hallZ);
    body.add(dado);

    const hallWalls = new THREE.Mesh(new THREE.BoxGeometry(hallW, 1.06, hallD), concrete);
    hallWalls.position.set(hallX, 0.98, hallZ);
    body.add(hallWalls);

    // Tall industrial mullioned windows on west & south faces
    for (const wz of [-0.90, -0.34, 0.22]) {
        const w = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.58, 0.34), winGlow);
        w.position.set(hallX - hallW * 0.5 - 0.01, 1.00, wz);
        body.add(w);
        const mul = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.60, 0.04), darkSteel);
        mul.position.set(hallX - hallW * 0.5 - 0.015, 1.00, wz);
        body.add(mul);
    }
    for (const wx of [-1.04, -0.68, -0.32]) {
        const w = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.56, 0.05), winGlow);
        w.position.set(wx, 1.00, hallZ + hallD * 0.5 + 0.01);
        body.add(w);
    }

    // Flat slate roof & team-marked parapet fascia
    const hallRoof = new THREE.Mesh(new THREE.BoxGeometry(hallW + 0.14, 0.12, hallD + 0.14), slate);
    hallRoof.position.set(hallX, 1.56, hallZ);
    body.add(hallRoof);

    // Hollow team-marked perimeter parapet fascia strips
    for (const side of [-1, 1]) {
        const fNS = new THREE.Mesh(new THREE.BoxGeometry(hallW + 0.18, 0.11, 0.10), bunkerHi);
        fNS.position.set(hallX, 1.62, hallZ + side * (hallD * 0.5 + 0.04));
        markTeam(fNS);
        body.add(fNS);
        const fEW = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.11, hallD + 0.08), bunkerHi);
        fEW.position.set(hallX + side * (hallW * 0.5 + 0.04), 1.62, hallZ);
        markTeam(fEW);
        body.add(fEW);
    }

    // Rooftop ceramic HV insulators & twin box vents
    for (const iz of [-0.74, -0.34, 0.06]) {
        const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.34, 8), ceramic);
        ins.position.set(hallX - 0.34, 1.78, iz);
        body.add(ins);
    }
    const busBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.92), darkSteel);
    busBar.position.set(hallX - 0.34, 1.94, -0.34);
    body.add(busBar);
    const roofVent = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.64), concreteDark);
    roofVent.position.set(hallX + 0.26, 1.72, -0.46);
    body.add(roofVent);

    // --- South-West Step-Up Transformer Yard ---
    const xfBase = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.06, 0.68), concreteDark);
    xfBase.position.set(-0.74, 0.10, 0.98);
    body.add(xfBase);
    const xfTank = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.48, 0.44), darkSteel);
    xfTank.position.set(-0.76, 0.37, 0.96);
    body.add(xfTank);
    for (const bx of [-0.98, -0.76, -0.54]) {
        const bushing = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.28, 8), ceramic);
        bushing.position.set(bx, 0.72, 0.96);
        body.add(bushing);
    }
    const xfHaz = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.04, 0.12), hazardMat);
    xfHaz.position.set(-0.74, 0.11, 1.32);
    body.add(xfHaz);

    // --- East Wide Hyperbolic Concrete Cooling Tower (Calder Hall) ---
    const towX = 0.66;
    const towZ = -0.30;

    // Concrete base basin ring + diagonal intake struts
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.80, 0.14, 24), concreteDark);
    basin.position.set(towX, 0.14, towZ);
    body.add(basin);

    for (let i = 0; i < 10; i++) {
        const ang = (i / 10) * Math.PI * 2;
        const strut = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.30, 0.08), concrete);
        strut.position.set(towX + Math.cos(ang) * 0.68, 0.28, towZ + Math.sin(ang) * 0.68);
        strut.rotation.y = -ang;
        strut.rotation.z = 0.18;
        body.add(strut);
    }

    // Hyperbolic cooling tower shell (apex y ≈ 2.22, leaves plenty of headroom inside 2.8)
    const pts = [];
    for (let i = 0; i <= 14; i++) {
        const t = i / 14;
        const y = t * 1.92;
        const r = 0.44 + Math.pow((t - 0.72) / 0.72, 2) * 0.28;
        pts.push(new THREE.Vector2(r, y));
    }
    const towerMat = concrete.clone();
    towerMat.side = THREE.DoubleSide;
    const towerGeo = new THREE.LatheGeometry(pts, 24);
    const towerMesh = new THREE.Mesh(towerGeo, towerMat);
    towerMesh.position.set(towX, 0.32, towZ);
    body.add(towerMesh);

    // Dark recessed cooling tower throat inside rim
    const throat = new THREE.Mesh(new THREE.CircleGeometry(0.45, 22), darkSteel);
    throat.rotation.x = -Math.PI / 2;
    throat.position.set(towX, 2.10, towZ);
    body.add(throat);

    // Subtle open-ended team-marked collar band near cooling tower upper waist
    const towerBand = new THREE.Mesh(new THREE.CylinderGeometry(0.47, 0.48, 0.14, 24, 1, true), bunkerHi);
    towerBand.position.set(towX, 1.88, towZ);
    markTeam(towerBand);
    body.add(towerBand);

    // Faintly blue-glowing Cherenkovite steam plume rising above cooling tower rim
    const steamPuffs = [];
    for (let i = 0; i < 3; i++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(0.30 + i * 0.08, 12, 10), steamBlueMat);
        puff.scale.set(1.15, 0.56, 1.15);
        puff.position.set(towX + i * 0.08, 2.30 + i * 0.18, towZ - i * 0.06);
        body.add(puff);
        steamPuffs.push(puff);
    }

    // --- South-East Coal + Cherenkovite Feed Hopper & Conveyor Chute ---
    const hopX = 0.68;
    const hopZ = 0.94;
    const hopWall = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.36, 0.72), concreteDark);
    hopWall.position.set(hopX, 0.25, hopZ);
    body.add(hopWall);
    const coalPile = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.18, 0.60), coalMat);
    coalPile.position.set(hopX, 0.44, hopZ);
    body.add(coalPile);

    // Small glowing blue Cherenkovite chunks stirred into the black coal heap!
    for (const [cx, cy, cz, cs] of [
        [hopX - 0.20, 0.54, hopZ - 0.08, 0.09],
        [hopX + 0.14, 0.55, hopZ + 0.06, 0.10],
        [hopX + 0.02, 0.54, hopZ - 0.14, 0.08],
        [hopX + 0.24, 0.53, hopZ - 0.12, 0.07]
    ]) {
        const chunk = new THREE.Mesh(new THREE.OctahedronGeometry(cs, 0), crystalBlue);
        chunk.position.set(cx, cy, cz);
        body.add(chunk);
    }

    // Angled steel conveyor chute connecting hopper into turbine hall
    const chute = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.16, 0.28), darkSteel);
    chute.position.set(0.08, 0.72, 0.58);
    chute.rotation.z = -0.32;
    chute.rotation.y = 0.34;
    body.add(chute);

    const bayLamp = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), lampAmber);
    bayLamp.position.set(0.04, 1.46, 0.58);
    body.add(bayLamp);

    // Scaffold, damage scorches, rubble (3x3 footprint)
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 2.5, 2510);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [hallX, 1.66, hallZ - 0.20, 0.52, false],
        [towX, 2.18, towZ, 0.44, false],
        [-0.74, 0.62, 0.96, 0.46, true],
        [hopX, 0.56, hopZ, 0.42, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 2511);
    rubble.scale.set(0.92, 0.90, Math.min(0.90, (fullD - 0.1) / fullD));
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
                        const phase = (f / Math.max(1, total)) * Math.PI * 2;
                        const live = mode === "idle" || mode === "active";
                        for (let i = 0; i < steamPuffs.length; i++) {
                            steamPuffs[i].visible = live;
                            if (live) {
                                const drift = (phase + i * 2.09) % (Math.PI * 2);
                                const lift = Math.sin(drift) * 0.08;
                                steamPuffs[i].position.y = 2.30 + i * 0.16 + lift;
                                steamPuffs[i].position.x = towX + i * 0.09 + Math.cos(drift) * 0.06;
                                const sc = mode === "active" ? 1.12 + Math.sin(drift) * 0.12 : 0.92 + Math.sin(drift) * 0.08;
                                steamPuffs[i].scale.set(sc * 1.12, sc * 0.52, sc * 1.12);
                            }
                        }
                        if (mode === "active") {
                            steamBlueMat.emissiveIntensity = 0.92 + Math.sin(phase) * 0.22;
                            crystalBlue.emissiveIntensity = 1.95 + Math.cos(phase) * 0.35;
                        } else if (mode === "idle") {
                            steamBlueMat.emissiveIntensity = 0.68;
                            crystalBlue.emissiveIntensity = 1.55;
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
