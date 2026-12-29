/**
 * Faction C 1950s GEC Terraced Greenhouses (GC-W18, sprite id `c-1950-alpine-greenhouse`, 3x3 tiles).
 * Period look (Alpine agricultural research stations, 1947-1956): three
 * long stepped pitched steel-mullioned glasshouses rising slightly from south
 * to north on crisp alpine granite terrace plinths, showing lush green crop
 * bed rows and brass-headered steel heating pipes inside translucent glazing;
 * small granite-and-ivory boiler house on the NE corner with a slim steel flue
 * emitting gentle steam wisps in `idle`/`active`; round precast concrete water
 * cistern on the SE corner with an open-ended team-marked band, brass level
 * gauge and steel access ladder; stacked wooden seed crates along the apron.
 * Distinct layout vs UNCC red Dutch barn and NALF desert oasis.
 * No Cherenkovite cyan glow or bare copper at Tier 1.
 */
import {
    Z_DEPTH_SCALE,
    createGroundPlate,
    createScaffoldGroup,
    createDamageScorchGroup,
    createRubbleGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

export function buildBuilding(THREE, materials, { widthTiles = 3, heightTiles = 3, palette }) {
    const pal = palette || materials.PALETTES.voltaic;
    const { markTeam } = materials;

    const ivory = materials.createArmorMaterial(pal.armorPrimary || "#DED8C8", { seed: 1241, seamCount: 3, rivetDensity: 0.14 });
    const ivoryHi = materials.createArmorMaterial("#EDE9DD", { seed: 1242, seamCount: 2, rivetDensity: 0.10 });
    const granite = materials.createArmorMaterial("#7D8182", { seed: 1243, seamCount: 3, rivetDensity: 0.14 });
    const slateRoof = materials.createArmorMaterial("#4D565E", { seed: 1244, seamCount: 2, rivetDensity: 0.16 });
    const pipeSteel = materials.createMetalMaterial("#92A0AA", { seed: 1245, roughness: 0.42, metalness: 0.62 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#343B42", { seed: 1246, roughness: 0.48, metalness: 0.68 });
    const brass = materials.createMetalMaterial("#B89A58", { seed: 1247, roughness: 0.34, metalness: 0.78 });
    const timber = materials.createArmorMaterial("#7D5C3B", { seed: 1248, seamCount: 1, rivetDensity: 0 });
    const soilMat = materials.createArmorMaterial("#4A3A2C", { seed: 1249, seamCount: 1, rivetDensity: 0 });
    const cropMat = new THREE.MeshStandardMaterial({ color: "#4D8A46", roughness: 0.86, metalness: 0.02 });
    const cropLight = new THREE.MeshStandardMaterial({ color: "#6BA858", roughness: 0.84, metalness: 0.02 });
    const greenhouseGlass = new THREE.MeshStandardMaterial({
        color: "#B6D6E2",
        roughness: 0.14,
        metalness: 0.22,
        transparent: true,
        opacity: 0.44
    });
    const steamMat = new THREE.MeshStandardMaterial({
        color: "#DCE3E8",
        roughness: 0.96,
        metalness: 0.0,
        transparent: true,
        opacity: 0.45
    });

    const boilerGlow = materials.createEmissiveMaterial("#FFD57E", 1.55);
    const growLamp = materials.createEmissiveMaterial("#FFD982", 1.45);
    const emissiveMats = [boilerGlow, growLamp];
    const baseEmissiveIntensities = [1.55, 1.45];

    const root = new THREE.Group();

    // Clean alpine stone 3x3 terrace compound plate
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#848680",
        curbColor: "#3D4245",
        seed: 1240
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE;

    // --- Three Stepped Pitched Steel-Mullioned Glasshouses (West/Center) ---
    const ghX = -0.36;
    const ghLen = 1.94;
    const terraces = [
        { z: -0.78, hBase: 0.24 },
        { z: 0.02, hBase: 0.16 },
        { z: 0.82, hBase: 0.08 }
    ];

    const roofVents = [];
    for (let i = 0; i < terraces.length; i++) {
        const t = terraces[i];
        const gh = new THREE.Group();
        gh.position.set(ghX, t.hBase, t.z);
        body.add(gh);

        // Granite terrace foundation wall
        const plinth = new THREE.Mesh(new THREE.BoxGeometry(ghLen + 0.08, 0.20, 0.64), granite);
        plinth.position.set(0, 0.08, 0);
        gh.add(plinth);

        // Interior dark soil + two lush green raised crop bed rows
        const soil = new THREE.Mesh(new THREE.BoxGeometry(ghLen - 0.10, 0.06, 0.50), soilMat);
        soil.position.set(0, 0.20, 0);
        gh.add(soil);
        for (const bz of [-0.14, 0.14]) {
            const bed = new THREE.Mesh(new THREE.BoxGeometry(ghLen - 0.18, 0.12, 0.16), i % 2 === 0 ? cropMat : cropLight);
            bed.position.set(0, 0.26, bz);
            gh.add(bed);
        }

        // Translucent glazed box walls
        const walls = new THREE.Mesh(new THREE.BoxGeometry(ghLen, 0.36, 0.58), greenhouseGlass);
        walls.position.set(0, 0.36, 0);
        gh.add(walls);

        // Pitched glass roof panes (two angled slabs meeting at ridge)
        for (const side of [-1, 1]) {
            const pane = new THREE.Mesh(new THREE.BoxGeometry(ghLen, 0.04, 0.34), greenhouseGlass);
            pane.position.set(0, 0.62, side * 0.15);
            pane.rotation.x = side * 0.48;
            gh.add(pane);
        }

        // Crisp dark-steel glazing ridge, eaves & vertical mullion ribs
        const ridge = new THREE.Mesh(new THREE.BoxGeometry(ghLen + 0.04, 0.045, 0.05), darkSteel);
        ridge.position.set(0, 0.70, 0);
        gh.add(ridge);
        for (const mx of [-0.94, -0.47, 0.0, 0.47, 0.94]) {
            const rib = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.38, 0.60), darkSteel);
            rib.position.set(mx, 0.36, 0);
            gh.add(rib);
        }
        // Warm interior horticultural filament lamp glowing cleanly beneath glass panes
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(ghLen - 0.24, 0.055, 0.065), growLamp);
        lamp.position.set(0, 0.55, 0);
        gh.add(lamp);

        // Articulated roof vent flap (opens slightly in active)
        const vent = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.14), ivoryHi);
        vent.position.set(-0.22 + i * 0.22, 0.66, 0.12);
        vent.rotation.x = 0.48;
        gh.add(vent);
        roofVents.push(vent);

        // East-end steel door frame connecting to manifold pipe walkway
        const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.34, 0.22), darkSteel);
        doorFrame.position.set(ghLen * 0.5 + 0.01, 0.32, 0);
        gh.add(doorFrame);
    }

    // Main north-south exterior heating manifold pipe feeding all 3 terraces
    const mainPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.98, 8), pipeSteel);
    mainPipe.rotation.x = Math.PI / 2;
    mainPipe.position.set(0.74, 0.32, 0.02);
    body.add(mainPipe);
    for (const tz of [-0.78, 0.02, 0.82]) {
        const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.22, 8), brass);
        branch.rotation.z = Math.PI / 2;
        branch.position.set(0.66, 0.32, tz);
        body.add(branch);
    }

    // --- Small Granite-and-Ivory Boiler House (NE corner) ---
    const bX = 1.04;
    const bZ = -0.78;
    const bPlinth = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.18, 0.72), granite);
    bPlinth.position.set(bX, 0.17, bZ);
    body.add(bPlinth);

    const bWalls = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.58, 0.64), ivory);
    bWalls.position.set(bX, 0.55, bZ);
    body.add(bWalls);

    const bWin = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.20, 0.05), boilerGlow);
    bWin.position.set(bX, 0.58, bZ + 0.325);
    body.add(bWin);
    const bLantern = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 6), boilerGlow);
    bLantern.position.set(bX - 0.32, 0.50, bZ + 0.30);
    body.add(bLantern);

    const bRoof = new THREE.Mesh(new THREE.BoxGeometry(0.70, 0.09, 0.74), slateRoof);
    bRoof.position.set(bX, 0.88, bZ);
    body.add(bRoof);

    // Team-marked crisp fascia band on boiler house roofline
    const bTeamBand = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.085, 0.10), ivoryHi);
    bTeamBand.position.set(bX, 0.88, bZ + 0.35);
    markTeam(bTeamBand);
    body.add(bTeamBand);

    // Slim painted-steel flue stack + rising steam puffs
    const flue = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.082, 0.82, 12), pipeSteel);
    flue.position.set(bX + 0.12, 1.32, bZ - 0.12);
    body.add(flue);
    const flueCap = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.06, 12), darkSteel);
    flueCap.position.set(bX + 0.12, 1.74, bZ - 0.12);
    body.add(flueCap);

    const steamPuffs = [];
    for (let i = 0; i < 3; i++) {
        const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(0.085, 0), steamMat);
        puff.position.set(bX + 0.12, 1.84 + i * 0.14, bZ - 0.12);
        body.add(puff);
        steamPuffs.push({ mesh: puff, bx: bX + 0.12, by: 1.84, bz: bZ - 0.12, off: i * 0.33 });
    }

    // --- Round Precast Concrete Water Cistern (SE corner) ---
    const cX = 1.04;
    const cZ = 0.62;
    const cisternBase = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.12, 16), granite);
    cisternBase.position.set(cX, 0.14, cZ);
    body.add(cisternBase);

    const cisternBody = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.56, 16), ivory);
    cisternBody.position.set(cX, 0.48, cZ);
    body.add(cisternBody);

    const cisternCap = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.30, 0.07, 16), slateRoof);
    cisternCap.position.set(cX, 0.78, cZ);
    body.add(cisternCap);

    // Open-ended team-marked collar band around water cistern (no hidden cylinder cap!)
    const cBand = new THREE.Mesh(new THREE.CylinderGeometry(0.292, 0.292, 0.10, 16, 1, true), ivoryHi);
    cBand.position.set(cX, 0.56, cZ);
    markTeam(cBand);
    body.add(cBand);

    // Steel access ladder & brass gauge on cistern flank
    const ladder = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.58, 0.04), darkSteel);
    ladder.position.set(cX - 0.29, 0.48, cZ);
    body.add(ladder);
    const gauge = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.05, 8), brass);
    gauge.rotation.x = Math.PI / 2;
    gauge.position.set(cX, 0.42, cZ + 0.29);
    body.add(gauge);

    // Stacked wooden seed crates near south cistern walk
    const crate1 = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.20), timber);
    crate1.position.set(0.76, 0.16, 1.04);
    body.add(crate1);
    const crate2 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.18), timber);
    crate2.position.set(1.06, 0.15, 1.06);
    body.add(crate2);

    // Scaffold, damage scorches, rubble (3x3 footprint)
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 1.56, 1250);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [ghX, 0.90, -0.78, 0.52, false],
        [ghX + 0.30, 0.80, 0.02, 0.48, false],
        [bX, 0.94, bZ, 0.38, true],
        [cX, 0.82, cZ, 0.34, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 1251);
    rubble.scale.set(0.92, 0.90, Math.min(0.92, (fullD - 0.10) / fullD));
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
                        const t = f / Math.max(1, total);
                        for (const p of steamPuffs) {
                            if (mode === "active") {
                                p.mesh.visible = true;
                                const cycle = (t + p.off) % 1;
                                p.mesh.position.set(p.bx + cycle * 0.10, p.by + cycle * 0.22, p.bz);
                                const sc = 0.72 + cycle * 0.48;
                                p.mesh.scale.set(sc, sc * 0.76, sc);
                            } else if (mode === "idle") {
                                p.mesh.visible = true;
                                const cycle = (t * 0.5 + p.off) % 1;
                                p.mesh.position.set(p.bx + cycle * 0.05, p.by + cycle * 0.12, p.bz);
                                p.mesh.scale.set(0.60, 0.52, 0.60);
                            } else {
                                p.mesh.visible = false;
                            }
                        }
                        for (let i = 0; i < roofVents.length; i++) {
                            roofVents[i].rotation.x = mode === "active"
                                ? 0.26 + Math.sin(t * Math.PI * 2 + i) * 0.08
                                : 0.48;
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
